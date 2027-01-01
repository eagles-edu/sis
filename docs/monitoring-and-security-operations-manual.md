# Monitoring and Host Security Operations Manual

**Reviewed:** 2026-11-28 (Asia/Ho_Chi_Minh)
**Purpose:** describe the configured SIS monitoring, Grafana, public reachability checks, host security collection/enforcement, Viettel ASN treatment, scheduled reports, and operational checks.
**Scope:** SIS source at `/home/eagles/dockerz/sis` and the separate security dashboard source at `/home/eagles/dockerz/security-dashboard`.

This manual records the checked source and the live observations from the reviewed host. Runtime state, provider availability, dashboards in Grafana Cloud, and timer enablement can change; re-run the checks below before an incident decision. The existing detailed runbooks remain authoritative for their focused workflows: [SIS Monitoring Operations](monitoring.md), [SIS Test Mirror Monitoring Suite](test-mirror-monitoring.md), and [Standalone Host Security Dashboard](../../security-dashboard/docs/Standalone%20Host%20Security%20Dashboard.md).

## 1. System map and trust boundaries

```text
Students and public Internet
       |
       +---- public website routes ----> Nginx / upstream services
       |                                      ^
       |                                      |
       |                      Globalping, independent VN/US/GB probes
       |
       +---- Nginx access logs ---> security-dashboard (127.0.0.1:4311)
                                           | read-only collection/API/UI
                                           +--> SQLite aggregates/history
                                           +--> root helper over Unix socket
                                                  | CrowdSec / Fail2ban
                                                  | nftables exact-IP set

Host metrics/textfile files --> node-exporter --> Prometheus --> Alertmanager
                                                     |               +--> Slack
                                                     |               +--> ntfy topic
                                                     +--> local Grafana (127.0.0.1:3030)
                                                     +--> Grafana Cloud via private PDC
```

These components have different jobs:

| Component | Responsibility | Access boundary |
| --- | --- | --- |
| Prometheus | Scrapes time-series metrics, evaluates alert rules, retains local history. | `127.0.0.1:9090`; private Compose network for container targets. |
| Grafana | Queries Prometheus and Loki and renders operational dashboards. | `127.0.0.1:3030`, authenticated, anonymous access disabled. |
| Alertmanager | Groups, routes, repeats and resolves Prometheus alerts. | `127.0.0.1:9093`; webhook destinations are private mounted secret files. |
| Grafana Alloy and Loki | Collect an allowlist of monitoring-container logs and retain searchable logs. | Alloy `127.0.0.1:12345`; Loki only on private Compose network. |
| Independent public monitor | Checks the seven public website routes from Globalping locations in Vietnam, US and UK every seven minutes. | The websites are probed publicly; no monitoring console is exposed. |
| Security dashboard | Shows origin Nginx/security signals, review notices and public-site probe status; exposes explicit operator actions. | UI/API `127.0.0.1:4311`; use host-local browser or SSH tunnel. |
| Root security helper | Collects CrowdSec/Fail2ban decisions and performs narrowly scoped persistent/manual enforcement operations. | Root-owned Unix socket with peer credential checks; not a network API. |
| Grafana Cloud PDC agent | Makes the private Prometheus datasource available to the separately hosted Grafana Cloud instance. | Outbound/private PDC path; Prometheus remains loopback-bound. |

**Public verification boundary:** the independent probes verify public website routes, not the Grafana UI, Prometheus UI, Alertmanager UI, or security-dashboard UI. Those interfaces intentionally remain loopback-only. Public site checks and a private/loopback dashboard check answer different questions. The public endpoint is the student-facing site; exposing an operations console is not the way to test that endpoint.

## 2. Source of truth and configuration

### SIS monitoring files

| Setting | Source |
| --- | --- |
| Container definitions, image versions, port bindings, persistence | `ops/monitoring/docker-compose.yml` |
| Scrape jobs, targets, global scrape/evaluation cadence | `ops/monitoring/prometheus.yml` |
| Alert expressions and pending durations | `ops/monitoring/alerts.yml` |
| Alert grouping, routing, repeat cadence and destinations | `ops/monitoring/alertmanager.yml` |
| Probe methods, valid response codes, timeouts and body limits | `ops/monitoring/blackbox.yml` |
| Dashboard datasource/folder provisioning | `ops/monitoring/grafana/provisioning/` |
| Dashboard definitions | `ops/monitoring/grafana/dashboards/` |
| Local ignored runtime settings | `ops/monitoring/.env` and the separately ignored Alertmanager webhook files; never copy values into Git or this manual. |
| Host metrics textfiles | `runtime-data/prometheus/*.prom` |
| Installed scheduled jobs | `ops/monitoring/systemd/` plus the installed systemd unit and timer state |

Prometheus global scrape and rule-evaluation intervals are **30 seconds**. The public website blackbox jobs scrape every **60 seconds**; cAdvisor is explicitly scraped every 30 seconds. Never infer a monitor’s own run cadence from the scrape cadence: for example, the independent Globalping service runs every seven minutes and publishes a textfile snapshot for Prometheus to scrape.

The local Prometheus TSDB retains **28 days**. Loki retains **168 hours (7 days)**; Alloy persists Docker log read offsets and its ingest configuration filters stale backlog. Loki pauses WAL writes when filesystem use reaches 95%. Prometheus, Grafana, Loki, Alloy, and Alertmanager state have persistent mounts/volumes. Do not use `docker compose down -v` for routine operations; it deletes data volumes.

Compose image versions at review: Prometheus `v3.5.0`, Alertmanager `v0.35.0`, Grafana `12.1.1`, node-exporter `v1.9.1`, blackbox-exporter `v0.27.0`, cAdvisor `v0.60.6`, Loki `3.7.8`, Alloy `v1.21.3`. Recheck the compose file before upgrades.

### Environment and secrets

SIS application credentials are not monitoring credentials. `.env.dev`, `.env.test`, and `.env` retain their fixed dev/test/live ownership. The monitoring Compose environment is `ops/monitoring/.env`. Alertmanager reads ntfy and Slack webhooks from separate ignored files mounted read-only at `/run/secrets`; the ntfy topic name is itself a bearer secret. Keep all values out of shell output, chat, Git, screenshots, dashboard labels and logs.

Prometheus textfile metrics must use fixed, low-cardinality labels. Do not add student names, IDs, emails, request bodies, cookies, session IDs, credentials, SQL text, user-controlled paths, or provider response content to metric labels/logs. Current SIS instrumentation intentionally reports aggregate workflow and request-stage timing only after authorized requests.

## 3. Local Prometheus and Grafana

### Service endpoints and access

| Service | Endpoint | Check |
| --- | --- | --- |
| Grafana | `http://127.0.0.1:3030` | `curl -fsS http://127.0.0.1:3030/api/health` |
| Prometheus | `http://127.0.0.1:9090` | `curl -fsS http://127.0.0.1:9090/-/ready` |
| Prometheus targets | `http://127.0.0.1:9090/targets` | API: `/api/v1/targets` |
| Prometheus alerts | `http://127.0.0.1:9090/alerts` | API: `/api/v1/alerts` |
| Alertmanager | `http://127.0.0.1:9093` | Check `/api/v2/status` and `/api/v2/alerts` |
| Blackbox exporter | `http://127.0.0.1:9115` | Probe via Prometheus target; not a website UI |
| node-exporter | `http://127.0.0.1:9100/metrics` | Host and textfile metrics |
| cAdvisor | `http://127.0.0.1:8089` | Docker metrics; current container health is separately exposed |
| Alloy | `http://127.0.0.1:12345` | Collector readiness/metrics |
| Loki | `loki:3100` on Compose network | No host-published port |

Remote operator access is an SSH local tunnel, for example `ssh -L 3030:127.0.0.1:3030 user@server`, then browse to `http://127.0.0.1:3030`. Use the local Grafana account stored in the ignored monitoring env file. Do not turn on anonymous access or bind an operations endpoint publicly.

Grafana provisions `SIS Prometheus` (UID `sis-prometheus`, default, read-only provisioning) and `SIS Loki` (UID `sis-loki`) into the `SIS` folder. File dashboard provisioning reloads every 30 seconds and does not delete provisioned dashboards. Most domain dashboards refresh every 30 seconds and default to 24 hours. The paired environment reports use their dashboard-specific one-minute refresh and 28-day history. Dashboard panels are a view; source JSON and generators are the durable definitions.

### Dashboard map

| Dashboard | Use |
| --- | --- |
| SIS Resource Overview | Host and container CPU/memory context. |
| SIS Operations | Authenticated student-write throughput and measured request-stage timing; timing is absent until a real eligible write occurs. |
| SIS Live/Admin Mirror · Operations | Live read-only health and dependency/vendor signals, not synthetic live writes. |
| SIS Test Mirror · Operations | Test public route, API/worker/static process signals, authenticated test workflow groups and dependencies. |
| Site Availability and domain dashboards | Public HTTPS, route/API/auth-guard, TLS/response phases, regional public monitor where provisioned, and documented domain-specific dependencies. |
| Ubuntu Host Overview | Host CPU, memory, swap, filesystem, networking and systemd service state. |
| Host Security Overview | CrowdSec/Fail2ban decisions, bans and policy/system state, plus site reachability, when its host metrics feed exists. |
| Nightly Subsystem Reports | Per-environment check history/report views; the dashboard itself does not run the scheduled smoke test. |
| On-demand Diagnostics: Processes and Redis | Optional short investigation exporters. They are not continuously scraped while disabled. |

The test mirror’s public probe is `https://test.eagles.edu.vn/admin`, not `/healthz`: the public edge deliberately returns 403 for `/healthz`. This GET returning HTTP 200 confirms DNS, TLS, edge routing, static web delivery and that public route; it does not authenticate or save data. Separate probes check selected SIS API routes (expected 404 Not Found), the session auth guard (expected 401), media byte-range responses (expected 206), and an ERPNext ping (expected JSON pong). A success result is the configured expected response, not always HTTP 200.

Prometheus has one current target for each configured scrape/probe; target health must be checked before interpreting missing application metrics. On the review snapshot, Prometheus was ready and all **20 active targets were UP**. That count is not a fixed contract. On-demand process/Redis exporters have no target while stopped. PostgreSQL and Redis exporters are not enabled: authenticated dependency monitors record database/Redis status and timing, and cAdvisor/dependency monitor record shared container resource usage. A direct Redis exporter still needs a persistent least-privilege ACL account; do not reuse application credentials.

## 4. Public reachability and alerts

### Two independent public-test paths

1. **Host-origin blackbox checks:** Prometheus runs public HTTPS probes from this host every minute for the configured domains/routes. They are useful for DNS, TLS, response phase and this host’s path to the Internet. They do not represent student ISP paths.
2. **Independent Globalping checks:** `public-availability-monitor.timer` runs every seven minutes across VN, US and GB locations for seven routes: `eagles.edu.vn`, `admin.eagles.edu.vn`, `test.eagles.edu.vn/admin`, `ltd.eagles.vn`, `ielts.eagles.edu.vn`, `thuvien.eagles.edu.vn`, and `moodle.eagles.edu.vn`. At least two locations must return HTTP 2xx or 3xx for a pass. It writes region, HTTP code, latency, state and timestamp to a node-exporter textfile; it does not save response bodies. Failed, stale, missing and inconclusive results are distinct and must not be called healthy.

The standalone security dashboard reads the independent monitor’s Prometheus data, including each region and result age. A result older than 720 seconds (12 minutes), missing result, or unreadable Prometheus response is `unverified`; the UI describes the 2-of-3 rule. This continuous site monitor is **not** the security helper’s per-ban before/after check: the per-ban gate independently probes `https://eagles.edu.vn/index.php` at each enforcement attempt.

The current source timer and installed timer are seven minutes. `docs/history.md` contains an earlier same-day milestone describing a five-minute monitor; use the current `public-availability-monitor.timer` setting as the cadence authority.

The repo documentation says Grafana Cloud reads these metrics over a private PDC connection. On the reviewed host, a `sis-pdc-agent` container was running on the monitoring network, and there was no public Prometheus listener. On 2026-12-10, an authenticated Cloud check found that Alloy used the wrong metrics instance ID and the `grafanacloud-prom` datasource had only 8 active series. Alloy now uses the current stack's stack-scoped `metrics:write` token and sends the filtered set: the local filter query returned 8,998 series and Cloud returned 8,926 active series, both below the 10,000 ceiling. Alloy reported zero failed and retried samples at that check. At 14:03 ICT, the Grafana Cloud Prometheus datasource returned `sis_live_admin_smoke_success{environment="live"}=1` and 9,002 active series; Alloy's remote queue was empty with zero failed or retried samples. The new live suite adds five bounded series, keeping the observed Cloud total below 10,000. This confirms current metric ingestion and query visibility, but not alert delivery. PDC provides private datasource access; it does not make the Grafana Cloud dashboard a public website endpoint.

The 2026-11-28 history entry records an earlier validation with 7/7 sites and 21/21 regions passing and says the Cloud Service Health dashboard displayed the feed. That is historical evidence for that check, not a substitute for checking the live cloud datasource/dashboard during a later incident.

### On-demand independent checks

The separate local `eagles-external-checks` MCP toolset can run read-only Check-Host and Globalping HTTP/DNS checks. By default HTTP targets must be HTTPS on `eagles.edu.vn` or its subdomains; additional hostnames require an explicit `EXTERNAL_CHECK_ALLOWED_HOSTS` setting. Its `verify_external_site` returns every attempt and per-node result after up to three Globalping attempts then up to two Check-Host attempts. Pending nodes remain pending, conflicting/incomplete outcomes are unverified, and the check never returns the target response body or changes a firewall. DNS checks return parsed records and public provider measurement details; for IP targets the default is PTR. Do not send private hostnames, credentials, or secret-bearing query strings to public measurement providers.

### Alert routing

Prometheus evaluates the configured alert rules every 30 seconds. Alertmanager groups by `alertname`, `instance` and `job`, waits 30 seconds before a group notification, groups updates at five minutes, and has a four-hour default repeat interval. Critical web/service alerts in the explicit matcher list route to both:

- **ntfy** (with resolved notices): critical public website, probe coverage/staleness, key web services, SIS API/auth routes, media, and dependencies listed in `alertmanager.yml`;
- **Slack `#sis-alert`** (with resolved notices): all alerts, with critical alerts repeated every 30 minutes and warnings every four hours. Critical alert inhibits the matching warning.

Webhook values are read from ignored files, never documented here. Phone delivery depends on ntfy subscription, phone notification permission, sound/vibration policy and device battery/background settings; a delivered message alone does not prove the phone buzzed. Check Alertmanager notification success/failure counters and the receiver status instead of assuming delivery. Slack/ntfy are notification paths, not availability probes.

The rules include public-site down/missing/stale coverage, web server/upstream services, SIS and test process/workflow health, dependency probes, queue/grade/feed/workflow failures and host resource conditions. Read `alerts.yml` for exact expressions, `for:` delays, labels and summaries before changing a threshold. An alert fires only after its pending duration. Alert delivery does not restart a service or take an enforcement action.

### Periodic monitor cadences

The installed source timer definitions specify these cadences; `systemctl list-timers` is the authority for whether they are enabled and when they last/next ran:

| Check | Cadence in unit source |
| --- | ---: |
| Security-dashboard root enforcement collector | Every 30 seconds |
| SIS live/test dependency monitor | Every 60 seconds |
| SIS dev/test engagement workflow monitors | Every 60 seconds |
| Independent public website reachability | Every 7 minutes |
| SIS grade/feed, Library, News monitors | Every 5 minutes |
| SIS parent-profile monitors | Every 15 minutes |
| SIS vendor checks | Every 15 minutes |
| Security-dashboard ban-guardrail contract suite | Nightly 03:30 host local time |
| SIS keepalive nightly smoke test | Nightly 04:00 host local time |
| SIS live admin read-only edge smoke | Nightly 04:30 host local time |
| Security country/network set refresh | Daily around 03:17 plus up to 30-minute randomized delay |

The SIS dev/test engagement monitors run at second 10 and second 40 of each
minute. The five-minute Library and Student News monitors run at minutes 00,
01, 02, and 03 of each five-minute cycle so their browser checks do not launch
together. `AccuracySec=1s` keeps systemd from coalescing those runs.

Always inspect timer state as well as source files. A checked-in `.timer` file does not mean systemd has loaded or enabled it.

## 5. Automated SIS reports and CrowdSec reputation reporting

“Report” refers to more than one mechanism. Keep them separate:

### SIS scheduled smoke and Grafana report views

`sis-keepalive-nightly-smoke-test.timer` runs the full test-mirror keepalive smoke suite nightly at 04:00. The runner is pinned to `.env.test` / `NODE_ENV=test` / `sis-test`, requires the exact configured `mark001` student, `cmmark001` parent and admin credentials plus executable Chromium, strips outbound SMTP/Brevo credentials from test child processes, pins mail endpoints to an unbound loopback port, and compares message/notification/provider-delivery aggregates before and after. Missing prerequisites fail closed and publish `configuration_invalid`; passing requires the complete suite plus unchanged message state (`no_external_message_proof=1`). Its metrics expose last result, last success, duration and bounded failure category/file. Prometheus alerts on a failed run, failed/unverifiable message isolation, and no result for 26 hours. Dev/test logical workflow monitors separately run on their individual cadence above. Grafana’s live/test nightly-subsystem-report dashboards visualize collected check outcomes/history; opening the dashboard does not execute checks. Live scheduled workflow writes and outbound messages are intentionally not inferred from read-only live probes.

`sis-keepalive-nightly-smoke-live.timer` runs a separate live admin edge smoke nightly at 04:30. It is pinned to `https://admin.eagles.edu.vn` and the `.env` / `NODE_ENV=production` tuple, but does not load or require live credentials. A fresh Chromium context makes one fixed `GET` navigation to `/admin` and verifies the page and its username/password login controls render. Normal page resource loading tests the linked assets; no extra scripted fetches or login requests are sent. No SIS login or authenticated session is created. The suite reads no customer records, accesses no database, and cannot invoke writes or message delivery. A OneShield bot challenge is recorded as bounded `edge_challenge`, other edge blocks as `edge_block`, and service failures separately. The existing blackbox monitor continues to check the admin authentication guard independently. The dedicated `sis_live_admin_smoke_*` metrics feed the live dashboard and alert on failure or a result older than 26 hours. The test-only full-suite runner remains pinned to `.env.test` / `sis-test`.

### SIS grade-feed data and tabulator coverage

The live site-dependency monitor reads grade and exercise-submission aggregates from PostgreSQL and publishes `sis_grade_feed_readonly_data_available`; `LiveGradeFeedAggregateUnavailable` alerts when that query is missing or fails. The metrics contain counts and timestamps only, and do not prove that the admin tabulator rendered the data. The live admin edge smoke remains page-only. The test-mirror nightly suite runs the signed grade-submission/retry integration against synthetic data, verifies that the student-detail data source returns one grade, and runs a DOM-level tabulator regression for single-school profiles with missing school names. This does not provide authenticated-browser proof of the complete tabulator page; production probes do not submit or modify grades.

### Security dashboard automatic bulk reporting

The standalone security-dashboard service queues distinct, timestamped CrowdSec alerts by public source IP. Events mature in **6.2-hour reporting windows**; the dashboard’s normal 30-second collector checks for due batches and submits aggregated CSV to:

- ISIPSafe `/api/v1/bulk-report` when `ISIPSAFE_KEY` is configured;
- AbuseIPDB `/api/v2/bulk-report` when `ABUSEIPDB_KEY` is configured and the account has bulk-report privileges.

The queue is stored in SQLite tables `crowdsec_auto_reports` and `crowdsec_auto_report_events`, with alert de-duplication, reporting window, scenario, category mapping, event count, first/last timestamps, per-provider sent status, retry time and last error. Only globally routable, non-protected source IPs with a parseable event timestamp from the preceding reporting window are queued. The batch comment records the scenario, count and observation time interval; it omits request paths and personal data. Unknown scenarios map to the generic hacking category. Provider keys are server-only. A failed provider submission is retried after another 6.2 hours, while the other provider can be marked sent independently.

An HTTP-successful provider response marks the included batch rows handled; individual `invalidReports` are counted and logged as rejected. A transport/HTTP failure leaves that provider’s rows pending until a later retry interval. One provider may succeed while the other fails; their sent flags are independent. Provider rate limits treat a duplicate report inside 15 minutes as already received for manual ISIPSafe reporting. Reports make public claims about suspected abuse, so verify that evidence supports them. Automatic reports do not themselves add firewall rules.

Reputation review is supporting evidence, never an automatic enforcement rule: red/keep recommendation requires score >=75, at least 3 reports, and at least 2 distinct reporters; three local ban episodes can also recommend keeping an existing block. Amber means limited/unavailable/absent evidence. No reports does not prove safety. Green is reserved for exact match in the configured protected-network file. ASN/ISP identity alone does not change firewall policy.

**Observed in this review:** the security dashboard log at 2026-11-28 19:00 (+07) reported `isipsafe batch: 3 saved, 0 rejected` and `abuseipdb batch: 3 saved, 0 rejected`. This proves those batches were accepted per the service/provider response at that time, not that every future batch will succeed or that every CrowdSec event is reportable.

## 6. Security dashboard: collection, review and enforcement

### Data paths and retained data

The installed Node dashboard runs as `eagles` with supplementary `adm` group, Node v22.22.1, `NODE_ENV=production`, `PORT=4311`, application data under `/var/lib/security-dashboard/app`, Nginx logs under `/var/log/nginx`, local GeoLite country data, and the helper socket path supplied by systemd. It restarts on process failure after three seconds. It reads Nginx access logs, CrowdSec detections/decisions, Fail2ban state and available firewall counters. It stores aggregates and up to 90 days of per-IP signal history in SQLite under its configured data directory (`data/security-dashboard.sqlite` in the source checkout; `/var/lib/security-dashboard/app` at runtime). Raw request lines are not copied into SQLite. OneShield edge events are not connected; displayed origin-side counts are not edge-wide totals. Geo/country names use the local GeoLite database only; missing enrichment is `Unknown` rather than an external lookup or a guess.

The visible dashboard and collection refresh every 30 seconds; returning to a backgrounded tab triggers a refresh. A source collection response older than 120 seconds is marked stale. The UI/API listens only on `127.0.0.1:4311`. The Node process is unprivileged; state-changing operations are sent to the root helper through the Unix socket at `/run/security-dashboard/dashboard.sock`. The helper runs as root with `CAP_NET_ADMIN`, checks peer credentials and accepts a small fixed operation set. It owns the nftables mutations and action audit. Dashboard APIs include read views for health, summary, trends, bans, sources, public availability, review/reputation data and explicit same-origin mutating requests. Same-origin checks and loopback binding are defense layers; there is no separate application login, so host-user/SSH access to the local UI is privileged access and must be protected accordingly.

Persistent helper state is `/var/lib/security-dashboard/blocks.json`; audit is `/var/log/security-dashboard/audit.log`. State updates use a temporary file and atomic rename with mode 0600. Existing persistent blocks are preserved by installation; initialization records them as `existing_block_observed` rather than inventing their original creation times. Per-IP signal history is retained through 90 days after unban. Dashboard SQLite metrics are pruned after 90 days; event/alert de-duplication is also pruned on that horizon. CrowdSec source-level decisions retain their own configured expiry.

### Signals are not the same as blocks

The UI separates raw requests, suspicious Nginx signals, CrowdSec detections/alerts, active CrowdSec decisions, Fail2ban bans, persistent dashboard blocks, and observed firewall packet counters. A hit or a reputation score by itself is not an active block. Persistent dashboard entries are exact IPv4/IPv6 addresses in the dashboard’s nftables set and survive source decision expiry and service restart; they remain until an operator unbans them. Manual one-hour temporary bans create a CrowdSec decision only and do not enter the persistent dashboard set.

Persistent actions reject loopback, host-owned and configured protected/trusted addresses. `config/protected-networks.txt` is the dashboard’s allow/protection list and is installed as `/etc/security-dashboard/protected-networks.txt`; do not replace its contents from memory. It contains host-specific network policy, including the configured iNET/Cloudflare protection context. Refresh Cloudflare ranges from its official published list before making changes. This list is distinct from the Viettel ASN review file.

### Automatic action classes

The 30-second root collector reconciles active source decisions and alerts:

1. **Immediate/high-confidence candidates:** Fail2ban, CrowdSec CAPI/community origins and scenario strings matching the helper’s high-confidence patterns (brute-force, exploit/CVE/RCE, traversal, SQLi/XSS, known scanning/probing fingerprints and related signatures) are candidates for an exact-IP persistent dashboard entry, subject to protection rules, the Viettel review branch, and the external pre/post gate.
2. **Ambiguous CrowdSec decisions:** one strike per distinct active ban episode, not one strike per 30-second poll. Three distinct episodes for the same address in a rolling 30-day window escalate to a persistent exact-IP block/review notice, subject to the same gates. An active episode is tracked so it does not repeatedly add strikes. An operator unban clears active source decisions and matching pending notices; a later new detection may ban again.
3. **Portal login failures:** generic auth-failure/401/403 scenario handling excludes ordinary failed credentials on student, parent and admin login paths/aliases. Request logging, portal rate limits, and independent probing/exploit scenarios remain active. The documented host has an SSH Fail2ban jail, not a web-login Fail2ban jail.
4. **Manual choices:** `Ban IP` is persistent and gated; `Temp Ban` is a one-hour CrowdSec decision; `Unban IP` removes exact-IP dashboard state and attempts exact-IP cleanup of CrowdSec and every active Fail2ban jail. A cleanup failure is returned/audited and must be treated as incomplete, not as a successful unban.

Immediate detection means eligible for action; it is not a bypass around the persistent-ban availability safety gate. Existing source decisions are not globally cleared when a new candidate is deferred. Failed checks attempt exact-IP cleanup as described below; unrelated IPs are untouched.

There is also a narrow source override for `crowdsecurity/http-crawl-non_statics`: on the admin and test Nginx log sources it excludes only successful HTTP 200 `GET /api/admin/students/<single-id>` reads. It does not exclude HEAD, failed status, nested report routes, or other dynamic paths. This specific exception was introduced after ordinary successful student reads were mistaken for aggressive crawling. It is separate from login exclusions and the Viettel ASN review. Before relying on it for a live incident, compare the repository scenario with `/etc/crowdsec/scenarios/http-crawl-non_statics.yaml` and confirm which CrowdSec scenario file is active.

### Viettel ASN context and actual current branch

The configured ASN review list is exactly **AS7552 and AS135905**, in `config/review-asns.txt` (installed copy `/etc/security-dashboard/review-asns.txt`). The helper resolves the candidate IP’s origin ASN at decision time using RIPEstat network-info. `scripts/inspect-viettel-ip.py` additionally gathers APNIC RDAP and reverse DNS as context. These are routing/registry/name evidence only; its result stays `classification: unverified` because public ASN, RDAP and PTR data cannot determine whether a specific address is Viettel transport infrastructure or a residential/business customer.

An ASN match is neither an ASN-wide allowlist nor an ASN-wide ban. It applies only to the candidate exact IP’s decision review. The general `inspect-viettel-ip.py <IP>` tool is informational; exit status 0 means a matched Viettel ASN, 2 means no match, and neither is a ban verdict.

**Important current implementation detail and policy mismatch:** `add_persistent()` checks a matched ASN before running the site probes. If the reason/scenario does not match the helper’s narrower `ATTACK_SIGNATURE` regex, it records a yellow `asn-review-warning` and declines a persistent block. It does this regardless of whether the event was actually multiple hits; `hit_count` is displayed as evidence but is not a required threshold. That field is calculated from the number of metadata entries across events in a CrowdSec alert, not a verified count of distinct requests/hits. Because the helper returns before `external_site_probe()`, the before/after gate is not run on this deferred branch. The helper’s `ATTACK_SIGNATURE` is narrower/different from the separate high-confidence detector, so a high-confidence label such as brute-force is not automatically equivalent to a matching ASN attack signature. This does **not** implement the complete stated rule “multiple hits + no other hacking signature + positive before/after results -> yellow warning.” The actual deployed behavior must be treated as this source-defined behavior until implementation and tests are reconciled.

When ASN lookup is unavailable, the helper records lookup failure and proceeds through ordinary attack classification and the external site gate; it does not invent an ASN. A match with a signature that passes the ASN warning check continues to the external gate.

### Per-ban before/after availability gate

For a new or renewed persistent candidate that reaches the gate, the helper probes `https://eagles.edu.vn/index.php` **before** adding the dashboard firewall entry and **immediately after** adding it. It requires at least two successful public nodes returning HTTP 2xx or 3xx. It does not test from the candidate IP and cannot prove that the candidate personally can or cannot access the sites.

Probe order and thresholds:

1. Globalping: up to three fresh HTTPS measurements, requested in VN, US and GB; waits up to 12 seconds for each measurement result.
2. If no pass, Check-Host: up to two fresh checks, with up to three nodes and a 2-of-3 success threshold; polls pending nodes for up to 15 seconds.
3. Pending nodes are not HTTP failures. If providers disagree (for example, Globalping has completed failures while Check-Host passes), result is `unverified` and the permanent action fails closed. Exhausted incomplete/conflicting results are also `unverified`.
4. Failed/unverified pre-check: do not add a new persistent entry; attempt exact-IP cleanup across CrowdSec, Fail2ban and dashboard firewall and retain evidence. If after-check fails, roll back only the new dashboard entry; preserve a pre-existing dashboard entry and existing CrowdSec/Fail2ban decisions. If rollback/cleanup fails, the review notice and audit show the partial failure for operator action.
5. Passing both checks: retain per-provider attempts, node status, timestamps/report URLs and ASN context with the decision/review evidence.

This gate observes general public website availability; it is a guardrail against a new block coinciding with a broad site outage. It cannot establish that the candidate caused an outage, nor can it identify the candidate as a router/customer.

### Review queue and reputation

The dashboard groups notices by address and event stage while retaining each notice/probe/strike evidence inline. Selected notices can be acknowledged together; unban remains an individual confirmed exact-IP action. Existing entries may need manual review/unban. The automatic exact-IP reputation history lookup is bounded to up to 20 unique pending addresses at a time and covers the preceding 30 days. Manual ISIPSafe reports are available from queue items, with provider category validation, IP validation, protected/whitelist rejection and duplicate/rate-limit handling. Reputation labels recommend operator review; they do not mutate enforcement.

### Separate country/firewall filter

`security-dashboard-country-block.timer` is a separate daily mechanism from CrowdSec and the dashboard’s per-IP persistent nftables set. Its script fetches and validates IPdeny Nigeria IPv4/IPv6 ranges, uses the last valid saved feed only when refresh fails, maintains non-empty bounded ipsets via temporary sets and swap, and applies the configured manual-network and SSH filter chains. The unit description identifies Nigeria/manual-network/SSH filtering. It is not a Viettel ASN rule and should not be conflated with the address-specific review branch. Before changing it, inspect the currently installed script, saved range files, and actual firewall chains/sets; no country feed should be replaced by a guessed range.

## 7. Installation, operations, and incident procedures

### Safe status checks

Run read-only checks first:

```bash
cd /home/eagles/dockerz/sis
docker compose --env-file ops/monitoring/.env -f ops/monitoring/docker-compose.yml ps
curl -fsS http://127.0.0.1:9090/-/ready
curl -fsS http://127.0.0.1:3030/api/health
curl -fsS http://127.0.0.1:9090/api/v1/targets
curl -fsS http://127.0.0.1:9090/api/v1/alerts
curl -fsS http://127.0.0.1:9093/api/v2/status
curl -fsS http://127.0.0.1:4311/api/health
systemctl list-timers --all --no-pager | rg -i 'monitor|security|public|country|smoke'
ss -ltnp | rg ':(3030|4311|9090|9093|9100|9115)\b'
```

For each Prometheus target, inspect `health`, `lastError`, last scrape time and the expected job set. Do not use a target count from an old incident. Then check alert state and `Alertmanager` receiver/notification failure metrics. Query public-route state and timestamp independently from host blackbox success. When checking a website outage, use an external location plus the host probe; isolate DNS/TLS/edge/upstream before touching firewall policy.

### Starting and validating monitoring configuration

From the SIS repo, source-owned Compose operations are:

```bash
docker compose --env-file ops/monitoring/.env -f ops/monitoring/docker-compose.yml up -d
docker compose --env-file ops/monitoring/.env -f ops/monitoring/docker-compose.yml ps
docker compose --env-file ops/monitoring/.env -f ops/monitoring/docker-compose.yml logs --tail=200 -f
docker compose --env-file ops/monitoring/.env -f ops/monitoring/docker-compose.yml config --quiet
```

After changing only `prometheus.yml` or `alerts.yml`, validate and reload Prometheus with `curl -fsS -X POST http://127.0.0.1:9090/-/reload`, then check rules/targets. After a provisioned dashboard change, restart only Grafana if needed and confirm the dashboard loaded. Avoid stack-wide restarts for an isolated file change; never remove volumes as cleanup.

### Public web outage / suspected security self-block

1. Record local time, affected public URLs, student-reported source/path/status, and current public check results from at least two regions. Compare the host blackbox probe with the independent Globalping probe.
2. Check Nginx, upstream service state, DNS/TLS, Prometheus target/rule health, alert freshness, disk pressure, and recent security decisions/bans. A failed dashboard page is not proof that the public website itself is down; test the public website directly.
3. In the local security dashboard, inspect the exact address, source, reason/scenario, ASN lookup result/time, whether the address is currently active in CrowdSec/Fail2ban/nftables, all before/after probe attempts, and cleanup status. Do not treat a yellow review notice as an active block.
4. If the site is failing broadly and an exact address is blocked, use the dashboard’s explicit exact-IP Unban operation only after recording the evidence. Confirm CrowdSec deletion, all Fail2ban jails checked, nftables removal and notice resolution. If any cleanup step fails, escalate and inspect the specific mechanism manually; the API result is not a completed unban.
5. Re-run public checks after the exact-address action and record time/status per region. Never clear a whole ASN or broad carrier prefix based on a single report.
6. Preserve logs and state; do not restart/reload Nginx, alter firewall sets, or bulk-unban as a first diagnostic step.

### Controlled security guardrail test

`security-dashboard-guardrail-test.timer` runs the Python helper contract suite and Node security-monitoring contract suite nightly at 03:30. Its service runs as `eagles`, uses isolated test fixtures, has write access only to `/tmp`, and must not create real CrowdSec/Fail2ban/nftables blocks. Verify the timer’s last/next activation, service exit status, journal and alert/metrics. A timer’s existence alone is not a passing test. Manual test execution is documented by the service `ExecStart` lines; do not use production helper operations as a test.

## 8. Verified host snapshot and uncovered items

Read-only checks on 2026-11-28 observed:

- Grafana health returned version `12.1.1`; Prometheus returned Ready.
- All seven external-site state series were `1` at the instant checked. This is one snapshot, not a durable uptime guarantee.
- Twenty Prometheus active targets were `UP` at the instant checked.
- `sis-grafana`, `sis-prometheus`, Alloy, Loki, cAdvisor, blackbox exporter and node-exporter were running; their published host listeners were loopback-bound.
- `security-dashboard.service` and its privileged helper were active; `/api/health` returned `ok` at `127.0.0.1:4311`.
- The 30-second security enforcement, seven-minute public availability, nightly 03:30 guardrail, and daily country-block timers were loaded and waiting.
- The independent public availability API returned seven domains and 21 VN/US/GB regional results, all `up`; the oldest sample was 217 seconds old. This is a point-in-time check.
- The SIS full test-mirror smoke timer ran at 04:00, but its latest result was **failed** (`suite_failed`), `success=0`, and `no_external_message_proof=1`; the failure metric names `admin-performance-regression.playwright.spec.mjs`. The unit exit status was 1. Its journal had no entries in the inspected window, so the metric identifies the failed spec but does not establish the underlying assertion or exception. Treat this as a red result, not a successful nightly report.
- PDC agent container was running on `monitoring_default`. Its presence alone is not end-to-end cloud proof.
- Both external report providers logged a batch result of three saved and zero rejected at 19:00 (+07).

### Confirmed gaps / do-not-misstate items

1. **Grafana security metric exporter is missing on this host:** source files `ops/monitoring/systemd/eagles-security-metrics.{service,timer}` exist, but `systemctl cat eagles-security-metrics.timer` reported no installed unit, no matching timer was listed, and `runtime-data/prometheus/security-overview.prom` was absent. No Prometheus alert rule currently matches `eagles_security_*` freshness, so the Grafana Host Security Overview’s CrowdSec/Fail2ban panels may be empty/stale without a corresponding alert. Installing/enabling that timer and adding a monitor for the feed are operational changes and were not performed while authoring this manual.
2. **Viettel rule mismatch:** the deployed helper warns every matched-ASN decision without the narrower attack-signature regex, not only multiple-hit/no-other-signature cases; that branch bypasses the before/after probe. This conflicts with the precise policy statement recorded above and needs a separately authorized implementation reconciliation and focused regression proof.
3. **Grafana Cloud presentation and alert delivery remain unverified:** current authenticated metrics queries confirm ingestion into `grafanacloud-prom`; dashboard rendering and alert receipt were not checked.
4. **Before/after guardrail run evidence:** the nightly suite is scheduled and its current timer is active, but this documentation pass did not execute the suite or validate a fresh real test event. Do not cite timer-active status as a current test-pass result.
5. **SIS nightly suite failure:** the latest full test-mirror run failed in `admin-performance-regression.playwright.spec.mjs`; the cause requires examining that run’s preserved runner output/artifacts. Message-isolation proof passed, but the suite is not green.
6. **Public dashboards and local probes:** independent probes validate public website routes only. They do not expose or prove public availability for Grafana/Prometheus/Security Dashboard. The latter are loopback-only by design.

Resolve items 1 and 2 through their normal change process, with targeted evidence and post-change checks. Do not silently mark them complete from this manual.

## 9. Security dashboard quick reference

| Operator intent | Dashboard action/route | Expected evidence |
| --- | --- | --- |
| Check service | `GET /api/health` | `ok`, local host/port and latest update time |
| Check source freshness | `GET /api/sources` | Per-source health/error and collection timestamp |
| Review live bans | `GET /api/bans` | Exact IP, source, reason, persistence and update time |
| Review public availability | `GET /api/public-availability` | Seven domains, VN/US/GB state, age and explicit unknown/unverified; older than 720 seconds is unverified |
| Persistent exact-IP block | UI `Ban IP` / same-origin `POST /api/bans` | Reason, ASN evidence, passing pre/post probe, audit record |
| One-hour source decision | UI `Temp Ban` / same-origin `POST /api/temp-bans` | CrowdSec decision and audit; no persistent nftables item |
| Exact-IP removal | UI `Unban IP` / same-origin `DELETE /api/bans/<ip>` | CrowdSec, all Fail2ban jails and nftables cleanup; result must be fully successful |
| Manual abuse report | Review queue / same-origin ISIPSafe report endpoint | Validated categories, exact public IP, provider response or duplicate result |

The API’s same-origin requirement is not an operator authentication system. Do not proxy port 4311 onto a public hostname. Use host access controls and an SSH tunnel.

## 10. Change control checklist

Before a monitoring/security change, record: affected environment; source file and installed copy; active service/timer; current target/rule/dashboard behavior; protected data/secrets involved; rollback method; and whether the change touches public routing or enforcement. Validate configuration before reload/install. Afterward, check the service and timer state, Prometheus target/rules, public probes from independent regions, relevant dashboard/metric freshness, notification receiver result, and—if enforcement changed—exact-IP before/after evidence and cleanup. Keep code tests, monitoring telemetry, public probe evidence, cloud Grafana evidence, and authenticated user-browser proof as distinct evidence types.
