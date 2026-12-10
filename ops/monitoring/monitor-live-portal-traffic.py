#!/usr/bin/env python3
from __future__ import annotations

import os
import re
import gzip
import sqlite3
import tempfile
import time
import hashlib
from collections import Counter
from datetime import date, datetime, time as datetime_time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo


METRICS_FILE = Path("/home/eagles/dockerz/sis/runtime-data/prometheus/sis-live-portal-traffic.prom")
LOGIN_DATABASE = Path("/home/eagles/dockerz/sis/runtime-data/prometheus/sis-live-portal-logins.sqlite3")
LOG_FILES = (
    Path("/var/log/nginx/admin_eagles_edu_access_443.log"),
    Path("/var/log/nginx/admin_eagles_edu_access_443.log.1"),
)
WINDOW_SECONDS = 300
ANALYTICS_WINDOW_SECONDS = 24 * 60 * 60
SESSION_GAP_SECONDS = 30 * 60
PORTALS = ("admin", "parent", "student")
REQUEST_PORTALS = (*PORTALS, "unattributed")
VISIT_DURATION_BUCKETS = (10, 30, 60, 180, 300, 600, 1800)
REQUEST_DURATION_BUCKETS = (0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10)
LOGIN_HISTORY_DAYS = 21
LOCAL_TIME_ZONE = ZoneInfo("Asia/Ho_Chi_Minh")
WEEKDAYS = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
PORTAL_LOGIN_PATHS = {
    "/api/admin/auth/login": "admin",
    "/api/admin/login": "admin",
    "/api/parent/auth/login": "parent",
    "/api/student/auth/login": "student",
}
LINE_PATTERN = re.compile(
    r'^(?P<client_ip>\S+)\s+\S+\s+\S+\s+\[(?P<timestamp>[^\]]+)\]\s+"(?P<method>\S+)\s+(?P<target>\S+)\s+[^\"]+"\s+'
    r'(?P<status>\d{3})\s+\S+\s+"(?P<referer>[^\"]*)"\s+"(?P<user_agent>[^\"]*)"(?:\s+"[^\"]*")?(?:\s+request_time=(?P<duration>[0-9.]+|-))?$'
)
PARENT_PATH = re.compile(r"^/parent(?:/|$)", re.IGNORECASE)
STUDENT_PATH = re.compile(r"^/student(?:/|$)", re.IGNORECASE)
ADMIN_PATH = re.compile(r"^/(?:admin|sis-admin)(?:/|$)", re.IGNORECASE)
PARENT_API_PATH = re.compile(r"^/api/parent(?:/|$)", re.IGNORECASE)
STUDENT_API_PATH = re.compile(r"^/api/student(?:/|$)", re.IGNORECASE)
ADMIN_API_PATH = re.compile(r"^/api/(?:admin|sis-admin)(?:/|$)", re.IGNORECASE)
AUTH_PATH = re.compile(r"^/api/(?:(?:admin|parent|student)/)?auth/", re.IGNORECASE)
ASSET_PATH = re.compile(r"\.(?:css|js|mjs|map|png|jpe?g|gif|svg|ico|woff2?|ttf|eot|mp4|mp3|pdf)$", re.IGNORECASE)
BOT_USER_AGENT = re.compile(r"bot|crawler|spider|slurp|headless|preview|monitoring|blackbox|prometheus|curl|wget|go-http-client|python-requests", re.IGNORECASE)


def portal_for_path(path: str) -> str | None:
    if PARENT_PATH.match(path) or PARENT_API_PATH.match(path):
        return "parent"
    if STUDENT_PATH.match(path) or STUDENT_API_PATH.match(path):
        return "student"
    if ADMIN_PATH.match(path) or ADMIN_API_PATH.match(path):
        return "admin"
    return None


def classify(target: str) -> tuple[str, str, str]:
    path = target.partition("?")[0]
    portal = portal_for_path(path) or ("admin" if path == "/" else "unattributed")
    if AUTH_PATH.match(path):
        request_class = "auth"
    elif path.startswith("/api/"):
        request_class = "api"
    elif ASSET_PATH.search(path):
        request_class = "asset"
    else:
        request_class = "page"
    lowered_path = path.lower()
    if path == "/api/exercise-submission":
        endpoint_group = "exercise_submission"
    elif "news-reports" in lowered_path or "student-news" in lowered_path:
        endpoint_group = "student_news"
    elif "new-words" in lowered_path or "/library" in lowered_path:
        endpoint_group = "library_new_words"
    elif "moodle" in lowered_path and any(part in lowered_path for part in ("user", "provision", "enrol")):
        endpoint_group = "moodle_user"
    elif "grammar" in lowered_path or "language-tool" in lowered_path:
        endpoint_group = "grammar_check"
    else:
        endpoint_group = "other"
    return portal, request_class, endpoint_group


def browser_family(user_agent: str) -> str:
    lowered = user_agent.lower()
    if "edg/" in lowered or "edge/" in lowered:
        return "Edge"
    if "opr/" in lowered or "opera" in lowered:
        return "Opera"
    if "firefox/" in lowered:
        return "Firefox"
    if "crios/" in lowered or "chrome/" in lowered or "chromium/" in lowered:
        return "Chrome"
    if "safari/" in lowered:
        return "Safari"
    return "Other"


def device_family(user_agent: str) -> str:
    lowered = user_agent.lower()
    if "ipad" in lowered or "tablet" in lowered:
        return "Tablet"
    if "mobile" in lowered or "iphone" in lowered or "ipod" in lowered or "android" in lowered:
        return "Mobile"
    if "windows" in lowered or "macintosh" in lowered or "x11" in lowered or "linux" in lowered:
        return "Desktop"
    return "Other"


def visitor_signature(portal: str, client_ip: str, user_agent: str) -> str:
    source = f"{portal}\0{client_ip}\0{user_agent}".encode("utf-8", errors="replace")
    return hashlib.blake2s(source, digest_size=16).hexdigest()


def read_window(now: datetime) -> tuple[Counter, Counter, Counter, Counter, list[tuple[datetime, str, str, str, str]], datetime | None]:
    counts: Counter = Counter()
    duration_sums: Counter = Counter()
    duration_counts: Counter = Counter()
    duration_buckets: Counter = Counter()
    visitor_records: list[tuple[datetime, str, str, str, str]] = []
    cutoff = now - timedelta(seconds=max(WINDOW_SECONDS, ANALYTICS_WINDOW_SECONDS))
    oldest_event: datetime | None = None
    for path in LOG_FILES:
        try:
            with path.open("r", encoding="utf-8", errors="replace") as source:
                for line in source:
                    match = LINE_PATTERN.match(line)
                    if not match:
                        continue
                    try:
                        timestamp = datetime.strptime(match.group("timestamp"), "%d/%b/%Y:%H:%M:%S %z")
                    except ValueError:
                        continue
                    if timestamp < cutoff or timestamp > now + timedelta(seconds=60):
                        continue
                    if oldest_event is None or timestamp < oldest_event:
                        oldest_event = timestamp
                    portal, request_class, endpoint_group = classify(match.group("target"))
                    status_class = f'{match.group("status")[0]}xx'
                    if timestamp >= now - timedelta(seconds=WINDOW_SECONDS):
                        key = (portal, request_class, endpoint_group, status_class)
                        counts[key] += 1
                        duration = match.group("duration")
                        if duration and duration != "-":
                            request_duration = float(duration)
                            duration_sums[key] += request_duration
                            duration_counts[key] += 1
                            for bound in (*REQUEST_DURATION_BUCKETS, float("inf")):
                                if request_duration <= bound:
                                    duration_buckets[(key, bound)] += 1
                    user_agent = match.group("user_agent")
                    if request_class == "page" and user_agent and user_agent != "-" and not BOT_USER_AGENT.search(user_agent):
                        visitor_records.append((timestamp, portal, visitor_signature(portal, match.group("client_ip"), user_agent), browser_family(user_agent), device_family(user_agent)))
        except FileNotFoundError:
            continue
    return counts, duration_sums, duration_counts, duration_buckets, visitor_records, oldest_event


def summarize_visits(records: list[tuple[datetime, str, str, str, str]]) -> tuple[Counter, Counter, Counter, Counter, Counter, Counter, Counter, Counter]:
    visitors: dict[str, set[str]] = {portal: set() for portal in PORTALS}
    browsers: dict[tuple[str, str], set[str]] = {}
    devices: dict[tuple[str, str], set[str]] = {}
    sessions: dict[str, list[tuple[datetime, str]]] = {portal: [] for portal in PORTALS}
    for timestamp, portal, signature, browser, device in records:
        if portal not in PORTALS:
            continue
        visitors[portal].add(signature)
        browsers.setdefault((portal, browser), set()).add(signature)
        devices.setdefault((portal, device), set()).add(signature)
        sessions[portal].append((timestamp, signature))

    visitor_counts = Counter({portal: len(signatures) for portal, signatures in visitors.items()})
    browser_counts = Counter({key: len(signatures) for key, signatures in browsers.items()})
    device_counts = Counter({key: len(signatures) for key, signatures in devices.items()})
    visits_by_hour: Counter = Counter()
    duration_counts: Counter = Counter()
    duration_sums: Counter = Counter()
    duration_buckets: Counter = Counter()
    single_request_visits: Counter = Counter()
    for portal, portal_sessions in sessions.items():
        by_visitor: dict[str, list[datetime]] = {}
        for timestamp, signature in portal_sessions:
            by_visitor.setdefault(signature, []).append(timestamp)
        for timestamps in by_visitor.values():
            timestamps.sort()
            session_start = timestamps[0]
            session_end = timestamps[0]
            request_count = 0
            for timestamp in timestamps:
                if request_count and (timestamp - session_end).total_seconds() > SESSION_GAP_SECONDS:
                    visits_by_hour[(portal, session_start.strftime("%H"))] += 1
                    if request_count == 1:
                        single_request_visits[portal] += 1
                    else:
                        duration = (session_end - session_start).total_seconds()
                        duration_counts[portal] += 1
                        duration_sums[portal] += duration
                        for bound in (*VISIT_DURATION_BUCKETS, float("inf")):
                            if duration <= bound:
                                duration_buckets[(portal, bound)] += 1
                    session_start = timestamp
                    request_count = 0
                session_end = timestamp
                request_count += 1
            visits_by_hour[(portal, session_start.strftime("%H"))] += 1
            if request_count == 1:
                single_request_visits[portal] += 1
            else:
                duration = (session_end - session_start).total_seconds()
                duration_counts[portal] += 1
                duration_sums[portal] += duration
                for bound in (*VISIT_DURATION_BUCKETS, float("inf")):
                    if duration <= bound:
                        duration_buckets[(portal, bound)] += 1
    return visitor_counts, browser_counts, device_counts, visits_by_hour, duration_counts, duration_sums, duration_buckets, single_request_visits


def read_login_events(now: datetime) -> tuple[Counter, dict[date, tuple[datetime, datetime, int]]]:
    login_counts: Counter = Counter()
    day_bounds: dict[date, tuple[datetime, datetime, int]] = {}
    lower_bound = now.date() - timedelta(days=LOGIN_HISTORY_DAYS)
    for path in sorted(Path("/var/log/nginx").glob("admin_eagles_edu_access_443.log*")):
        try:
            source = gzip.open(path, "rt", encoding="utf-8", errors="replace") if path.name.endswith(".gz") else path.open("r", encoding="utf-8", errors="replace")
        except OSError:
            continue
        with source:
            for line in source:
                match = LINE_PATTERN.match(line)
                if not match:
                    continue
                try:
                    timestamp = datetime.strptime(match.group("timestamp"), "%d/%b/%Y:%H:%M:%S %z").astimezone(LOCAL_TIME_ZONE)
                except ValueError:
                    continue
                if timestamp.date() < lower_bound or timestamp.date() >= now.date():
                    continue
                day = timestamp.date()
                previous = day_bounds.get(day)
                if previous is None:
                    day_bounds[day] = (timestamp, timestamp, 1)
                else:
                    day_bounds[day] = (min(previous[0], timestamp), max(previous[1], timestamp), previous[2] + 1)
                path_name = match.group("target").partition("?")[0].lower()
                portal = PORTAL_LOGIN_PATHS.get(path_name)
                if portal and match.group("method").upper() == "POST" and 200 <= int(match.group("status")) < 300:
                    login_counts[(day.isoformat(), portal, timestamp.hour)] += 1
    return login_counts, day_bounds


def refresh_login_history(now: datetime) -> tuple[list[tuple[str, str, int, str, str, float]], Counter]:
    current_day = now.date()
    first_day = current_day - timedelta(days=LOGIN_HISTORY_DAYS)
    last_day = current_day - timedelta(days=1)
    scanned_counts, scanned_bounds = read_login_events(now)
    LOGIN_DATABASE.parent.mkdir(parents=True, exist_ok=True)
    values: list[tuple[str, str, int, str, str, float]] = []
    days_available: Counter = Counter()
    with sqlite3.connect(LOGIN_DATABASE, timeout=10) as database:
        database.execute("PRAGMA journal_mode=WAL")
        database.execute("CREATE TABLE IF NOT EXISTS portal_login_hour (day TEXT NOT NULL, portal TEXT NOT NULL, hour INTEGER NOT NULL, logins INTEGER NOT NULL, PRIMARY KEY (day, portal, hour))")
        database.execute("CREATE TABLE IF NOT EXISTS portal_login_coverage (day TEXT PRIMARY KEY, first_event TEXT NOT NULL, last_event TEXT NOT NULL, access_lines INTEGER NOT NULL, complete INTEGER NOT NULL)")
        database.execute("DELETE FROM portal_login_hour WHERE day < ?", (first_day.isoformat(),))
        database.execute("DELETE FROM portal_login_coverage WHERE day < ?", (first_day.isoformat(),))
        for day, bounds in scanned_bounds.items():
            if day < first_day or day > last_day:
                continue
            first_event, last_event, access_lines = bounds
            day_start = datetime.combine(day, datetime_time.min, LOCAL_TIME_ZONE)
            day_end = datetime.combine(day + timedelta(days=1), datetime_time.min, LOCAL_TIME_ZONE)
            complete = first_event <= day_start + timedelta(minutes=15) and last_event >= day_end - timedelta(minutes=15)
            database.execute(
                "INSERT INTO portal_login_coverage(day, first_event, last_event, access_lines, complete) VALUES (?, ?, ?, ?, ?) ON CONFLICT(day) DO UPDATE SET first_event=excluded.first_event, last_event=excluded.last_event, access_lines=excluded.access_lines, complete=excluded.complete",
                (day.isoformat(), first_event.isoformat(), last_event.isoformat(), access_lines, int(complete)),
            )
            if not complete:
                continue
            database.execute("DELETE FROM portal_login_hour WHERE day = ?", (day.isoformat(),))
            rows = [
                (day.isoformat(), portal, hour, scanned_counts[(day.isoformat(), portal, hour)])
                for portal in PORTALS
                for hour in range(24)
            ]
            database.executemany("INSERT INTO portal_login_hour(day, portal, hour, logins) VALUES (?, ?, ?, ?)", rows)
        database.commit()
        stored = database.execute(
            "SELECT day, portal, hour, logins FROM portal_login_hour WHERE day >= ? AND day <= ? ORDER BY day, portal, hour",
            (first_day.isoformat(), last_day.isoformat()),
        ).fetchall()

    by_portal_day: dict[tuple[str, str], list[int]] = {}
    for day_text, portal, hour, logins in stored:
        day = date.fromisoformat(day_text)
        weekday = WEEKDAYS[day.weekday()]
        by_portal_day.setdefault((portal, day_text), [0] * 24)[hour] = logins
        values.append((portal, weekday, hour, "day", day_text, logins))
        values.append((portal, "All", hour, "day", day_text, logins))

    grouped_days: dict[str, list[str]] = {"All": []}
    for weekday in WEEKDAYS:
        grouped_days[weekday] = []
    for day_text in sorted({day_text for _, day_text in by_portal_day}):
        day = date.fromisoformat(day_text)
        grouped_days["All"].append(day_text)
        grouped_days[WEEKDAYS[day.weekday()]].append(day_text)
    for weekday, day_texts in grouped_days.items():
        if not day_texts:
            continue
        for portal in PORTALS:
            portal_days = [by_portal_day[(portal, day_text)] for day_text in day_texts if (portal, day_text) in by_portal_day]
            if not portal_days:
                continue
            days_available[(portal, weekday)] = len(portal_days)
            for hour in range(24):
                observations = [day_values[hour] for day_values in portal_days]
                frequencies = Counter(observations)
                mode_frequency = max(frequencies.values())
                mode_value = min(value for value, frequency in frequencies.items() if frequency == mode_frequency)
                statistics = (
                    ("mean", sum(observations) / len(observations)),
                    ("range", max(observations) - min(observations)),
                    ("mode", mode_value),
                )
                for statistic, value in statistics:
                    values.append((portal, weekday, hour, statistic, "aggregate", value))
    return values, days_available


def render_metrics(
    now: float,
    counts: Counter,
    duration_sums: Counter,
    duration_counts: Counter,
    duration_buckets: Counter,
    visitor_counts: Counter,
    browser_counts: Counter,
    device_counts: Counter,
    visits_by_hour: Counter,
    visit_duration_counts: Counter,
    visit_duration_sums: Counter,
    visit_duration_buckets: Counter,
    single_request_visits: Counter,
    log_coverage_seconds: float,
    login_hour_values: list[tuple[str, str, int, str, str, float]],
    login_days_available: Counter,
) -> str:
    lines = [
        "# HELP sis_live_portal_requests_5m Total live Nginx requests in the rolling five minute window, grouped by explicit portal path and HTTP status class; unattributed paths remain separate.",
        "# TYPE sis_live_portal_requests_5m gauge",
    ]
    for portal in REQUEST_PORTALS:
        for status_class in ("2xx", "3xx", "4xx", "5xx"):
            total = sum(value for (p, _, _, status), value in counts.items() if p == portal and status == status_class)
            lines.append(f'sis_live_portal_requests_5m{{portal="{portal}",status_class="{status_class}"}} {total}')
    endpoint_groups = ("student_news", "grammar_check", "library_new_words", "exercise_submission", "moodle_user", "other")
    lines.extend([
        "# HELP sis_live_portal_endpoint_requests_5m Endpoint-group Nginx requests in the rolling five minute window, grouped by explicit portal, fixed functional area, and HTTP status class.",
        "# TYPE sis_live_portal_endpoint_requests_5m gauge",
    ])
    for portal in REQUEST_PORTALS:
        for endpoint_group in endpoint_groups:
            for status_class in ("2xx", "3xx", "4xx", "5xx"):
                total = sum(value for (p, _, group, status), value in counts.items() if p == portal and group == endpoint_group and status == status_class)
                lines.append(f'sis_live_portal_endpoint_requests_5m{{portal="{portal}",endpoint_group="{endpoint_group}",status_class="{status_class}"}} {total}')
    lines.extend([
        "# HELP sis_live_portal_http_requests_5m Nginx requests observed in the rolling five minute window, grouped without visitor identity.",
        "# TYPE sis_live_portal_http_requests_5m gauge",
    ])
    keys = sorted(set(counts) | set(duration_sums) | set(duration_counts))
    for portal, request_class, endpoint_group, status_class in keys:
        labels = f'portal="{portal}",request_class="{request_class}",endpoint_group="{endpoint_group}",status_class="{status_class}"'
        lines.append(f"sis_live_portal_http_requests_5m{{{labels}}} {counts[(portal, request_class, endpoint_group, status_class)]}")
    lines.extend([
        "# HELP sis_live_portal_http_request_duration_seconds Nginx request durations in the rolling five minute window; the current live log format does not always include request_time.",
        "# TYPE sis_live_portal_http_request_duration_seconds histogram",
    ])
    request_keys = sorted(set(counts) | set(duration_sums) | set(duration_counts))
    for portal, request_class, endpoint_group, status_class in request_keys:
        labels = f'portal="{portal}",request_class="{request_class}",endpoint_group="{endpoint_group}",status_class="{status_class}"'
        for bound in (*REQUEST_DURATION_BUCKETS, float("inf")):
            le_label = "+Inf" if bound == float("inf") else f"{bound:g}"
            lines.append(f'sis_live_portal_http_request_duration_seconds_bucket{{{labels},le="{le_label}"}} {duration_buckets[((portal, request_class, endpoint_group, status_class), bound)]}')
        lines.append(f'sis_live_portal_http_request_duration_seconds_sum{{{labels}}} {duration_sums[(portal, request_class, endpoint_group, status_class)]:.6f}')
        lines.append(f'sis_live_portal_http_request_duration_seconds_count{{{labels}}} {duration_counts[(portal, request_class, endpoint_group, status_class)]}')
    lines.extend([
        "# HELP sis_live_portal_unique_visitors_24h Approximate unique browser/network signatures per live portal in the rolling 24-hour window. Signatures are process-local and never exported.",
        "# TYPE sis_live_portal_unique_visitors_24h gauge",
    ])
    for portal in PORTALS:
        lines.append(f'sis_live_portal_unique_visitors_24h{{portal="{portal}"}} {visitor_counts[portal]}')
    lines.extend([
        "# HELP sis_live_portal_unique_visitors_by_browser_24h Approximate distinct browser/network signatures by browser family and portal in the rolling 24-hour window.",
        "# TYPE sis_live_portal_unique_visitors_by_browser_24h gauge",
    ])
    for portal in PORTALS:
        for browser in ("Chrome", "Edge", "Firefox", "Opera", "Safari", "Other"):
            lines.append(f'sis_live_portal_unique_visitors_by_browser_24h{{portal="{portal}",browser="{browser}"}} {browser_counts[(portal, browser)]}')
    lines.extend([
        "# HELP sis_live_portal_unique_visitors_by_device_24h Approximate distinct browser/network signatures by user-agent device class and portal in the rolling 24-hour window.",
        "# TYPE sis_live_portal_unique_visitors_by_device_24h gauge",
    ])
    for portal in PORTALS:
        for device in ("Desktop", "Mobile", "Tablet", "Other"):
            lines.append(f'sis_live_portal_unique_visitors_by_device_24h{{portal="{portal}",device="{device}"}} {device_counts[(portal, device)]}')
    lines.extend([
        "# HELP sis_live_portal_visits_by_start_hour_24h Portal visits by local (Asia/Ho_Chi_Minh) start hour in the rolling 24-hour window; inferred from page requests with a 30-minute inactivity split.",
        "# TYPE sis_live_portal_visits_by_start_hour_24h gauge",
    ])
    for portal in PORTALS:
        for hour in range(24):
            hour_label = f"{hour:02d}"
            lines.append(f'sis_live_portal_visits_by_start_hour_24h{{portal="{portal}",hour="{hour_label}"}} {visits_by_hour[(portal, hour_label)]}')
    lines.extend([
        "# HELP sis_live_portal_visit_duration_24h Observed page-request span for multi-request visits in the rolling 24-hour window; one-request visits are reported separately.",
        "# TYPE sis_live_portal_visit_duration_24h histogram",
    ])
    for portal in PORTALS:
        for bound in (*VISIT_DURATION_BUCKETS, float("inf")):
            le_label = "+Inf" if bound == float("inf") else str(bound)
            lines.append(f'sis_live_portal_visit_duration_24h_bucket{{portal="{portal}",le="{le_label}"}} {visit_duration_buckets[(portal, bound)]}')
        lines.append(f'sis_live_portal_visit_duration_24h_sum{{portal="{portal}"}} {visit_duration_sums[portal]:.3f}')
        lines.append(f'sis_live_portal_visit_duration_24h_count{{portal="{portal}"}} {visit_duration_counts[portal]}')
    lines.extend([
        "# HELP sis_live_portal_single_request_visits_24h Visits with one page request; actual dwell time cannot be inferred from access logs.",
        "# TYPE sis_live_portal_single_request_visits_24h gauge",
    ])
    for portal in PORTALS:
        lines.append(f'sis_live_portal_single_request_visits_24h{{portal="{portal}"}} {single_request_visits[portal]}')
    lines.extend([
        "# HELP sis_live_portal_logins_by_local_start_hour_21d Successful live portal login requests by Ho Chi Minh local start hour across the previous 21 local calendar dates; only dates with access-log records within 15 minutes of both local midnight boundaries are included.",
        "# TYPE sis_live_portal_logins_by_local_start_hour_21d gauge",
    ])
    for portal, weekday, hour, statistic, day_text, value in login_hour_values:
        lines.append(
            f'sis_live_portal_logins_by_local_start_hour_21d{{portal="{portal}",weekday="{weekday}",hour="{hour:02d}",statistic="{statistic}",date="{day_text}"}} {value:.6f}'
        )
    lines.extend([
        "# HELP sis_live_portal_login_complete_samples_21d Daily access-log samples with boundary evidence available for portal login summaries across the previous 21 local calendar dates, grouped by selected weekday.",
        "# TYPE sis_live_portal_login_complete_samples_21d gauge",
    ])
    for portal in PORTALS:
        for weekday in ("All", *WEEKDAYS):
            lines.append(f'sis_live_portal_login_complete_samples_21d{{portal="{portal}",weekday="{weekday}"}} {login_days_available[(portal, weekday)]}')
    lines.extend([
        "# HELP sis_live_portal_analytics_log_coverage_seconds How far back the current live access logs reach, capped at 24 hours; visitor values may be incomplete below 86400.",
        "# TYPE sis_live_portal_analytics_log_coverage_seconds gauge",
        f"sis_live_portal_analytics_log_coverage_seconds {log_coverage_seconds:.3f}",
        "# HELP sis_live_portal_http_metrics_last_refresh_timestamp_seconds Last successful aggregate refresh timestamp.",
        "# TYPE sis_live_portal_http_metrics_last_refresh_timestamp_seconds gauge",
        f"sis_live_portal_http_metrics_last_refresh_timestamp_seconds {now:.3f}",
    ])
    return "\n".join(lines) + "\n"


def main() -> None:
    now = datetime.now(LOCAL_TIME_ZONE)
    counts, duration_sums, duration_counts, duration_buckets, visitor_records, oldest_event = read_window(now)
    visitor_counts, browser_counts, device_counts, visits_by_hour, visit_duration_counts, visit_duration_sums, visit_duration_buckets, single_request_visits = summarize_visits(visitor_records)
    coverage = min(ANALYTICS_WINDOW_SECONDS, max(0.0, (now - oldest_event).total_seconds())) if oldest_event else 0.0
    login_hour_values, login_days_available = refresh_login_history(now)
    output = render_metrics(
        time.time(), counts, duration_sums, duration_counts, duration_buckets, visitor_counts, browser_counts,
        device_counts, visits_by_hour, visit_duration_counts, visit_duration_sums,
        visit_duration_buckets, single_request_visits, coverage, login_hour_values, login_days_available,
    )
    METRICS_FILE.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary_path = tempfile.mkstemp(prefix=".sis-live-portal-traffic-", dir=METRICS_FILE.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as destination:
            destination.write(output)
            destination.flush()
            os.fsync(destination.fileno())
        os.chmod(temporary_path, 0o644)
        os.replace(temporary_path, METRICS_FILE)
    finally:
        if os.path.exists(temporary_path):
            os.unlink(temporary_path)


if __name__ == "__main__":
    main()
