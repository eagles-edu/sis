#!/usr/bin/env python3
"""Apply SIS mailbox commands on the eagles.vn mail host."""

import base64
import hashlib
import hmac
import http.client
import http.cookies
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import ipaddress
import json
import os
import re
import secrets
import select
import socket
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

import pymysql

DOMAIN = "eagles.vn"
LOCAL_RE = re.compile(r"^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?$")
HASH_RE = re.compile(r"^\{BLF-CRYPT\}\$2[aby]\$[0-9]{2}\$[./A-Za-z0-9]{53}$")
VMAIL_ROOT = Path("/home/vmail")
SESSION_TTL = 300
SESSIONS = {}


class PermanentCommandError(Exception):
    pass


def required(name):
    value = os.environ.get(name, "").strip()
    if not value:
        raise RuntimeError(f"Missing required setting: {name}")
    return value


def provisioning_secret(value=None):
    configured = required("MAIL_SIS_PROVISIONING_SECRET") if value is None else str(value).strip()
    if len(configured.encode("utf-8")) < 32:
        raise RuntimeError("MAIL_SIS_PROVISIONING_SECRET must contain at least 32 bytes")
    return configured


def validated_sis_api_connect_ip(value):
    address = str(value or "").strip()
    if not address:
        return ""
    try:
        return str(ipaddress.ip_address(address))
    except ValueError as error:
        raise RuntimeError("MAIL_SIS_API_CONNECT_IP must be an IP address") from error


def database():
    return pymysql.connect(
        host=os.environ.get("MAIL_DATABASE_HOST", "127.0.0.1"),
        port=int(os.environ.get("MAIL_DATABASE_PORT", "3306")),
        user=required("MAIL_DATABASE_USER"),
        password=required("MAIL_DATABASE_PASSWORD"),
        database=os.environ.get("MAIL_DATABASE_NAME", "eagles_mail"),
        charset="utf8mb4",
        autocommit=False,
        connect_timeout=5,
        read_timeout=15,
        write_timeout=15,
        cursorclass=pymysql.cursors.DictCursor,
    )


def signature(timestamp, nonce, raw):
    message = f"{timestamp}\n{nonce}\n".encode() + raw
    return hmac.new(provisioning_secret().encode(), message, hashlib.sha256).hexdigest()


def validated_sis_api_origin(value):
    origin = str(value or "").strip()
    try:
        parsed = urlsplit(origin)
        parsed.port
    except ValueError as error:
        raise RuntimeError("MAIL_SIS_API_ORIGIN must be a valid HTTPS origin") from error
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password or parsed.path not in ("", "/") or parsed.query or parsed.fragment:
        raise RuntimeError("MAIL_SIS_API_ORIGIN must be a valid HTTPS origin")
    return origin.rstrip("/")


class NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, response, code, message, headers, new_url):
        return None


class PinnedHTTPSConnection(http.client.HTTPSConnection):
    def __init__(self, host, connect_ip, **kwargs):
        super().__init__(host, **kwargs)
        self.connect_ip = connect_ip

    def connect(self):
        self.sock = socket.create_connection((self.connect_ip, self.port), self.timeout, self.source_address)
        if self._tunnel_host:
            self._tunnel()
        self.sock = self._context.wrap_socket(self.sock, server_hostname=self.host)


class PinnedHTTPSHandler(urllib.request.HTTPSHandler):
    def __init__(self, connect_ip):
        super().__init__()
        self.connect_ip = connect_ip

    def https_open(self, request):
        return self.do_open(lambda host, **kwargs: PinnedHTTPSConnection(host, self.connect_ip, **kwargs), request)


def decode_sis_response(response_raw):
    payload = json.loads(response_raw)
    if not isinstance(payload, dict) or payload.get("environment") != "production":
        raise RuntimeError("SIS response is not from the production environment")
    return payload


def call_sis(path, payload):
    raw = json.dumps(payload, separators=(",", ":")).encode()
    timestamp = str(int(time.time()))
    nonce = secrets.token_urlsafe(24)
    request = urllib.request.Request(validated_sis_api_origin(required("MAIL_SIS_API_ORIGIN")) + path, data=raw, method="POST", headers={
        "Content-Type": "application/json", "User-Agent": "EaglesMailHostAgent/1.0", "X-SIS-Source": "mail-host", "X-SIS-Timestamp": timestamp,
        "X-SIS-Nonce": nonce, "X-SIS-Signature": signature(timestamp, nonce, raw),
    })
    connect_ip = validated_sis_api_connect_ip(os.environ.get("MAIL_SIS_API_CONNECT_IP"))
    handlers = [NoRedirectHandler()]
    if connect_ip:
        handlers.append(PinnedHTTPSHandler(connect_ip))
    with urllib.request.build_opener(*handlers).open(request, timeout=20) as response:
        response_raw = response.read()
        response_timestamp = response.headers.get("X-SIS-Timestamp", "")
        response_nonce = response.headers.get("X-SIS-Nonce", "")
        response_signature = response.headers.get("X-SIS-Signature", "")
        expected = signature(response_timestamp, response_nonce, response_raw)
        if not response_timestamp.isdigit() or abs(int(time.time()) - int(response_timestamp)) > 300 or not hmac.compare_digest(expected, response_signature):
            raise RuntimeError("SIS response signature validation failed")
        return decode_sis_response(response_raw)


def decrypt_password(value):
    packed = base64.b64decode(value, validate=True)
    if len(packed) < 29:
        raise ValueError("invalid encrypted password")
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.kdf.hkdf import HKDF
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    key = HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=b"eagles-sis-mail-password-v1").derive(provisioning_secret().encode())
    return AESGCM(key).decrypt(packed[:12], packed[28:] + packed[12:28], None).decode()


def dovecot_hash(password):
    import pty
    import signal
    pid, master = pty.fork()
    if pid == 0:
        os.execvp("doveadm", ["doveadm", "pw", "-s", "BLF-CRYPT"])
    output = bytearray()
    first = second = False
    deadline = time.monotonic() + 30
    status = None
    try:
        while time.monotonic() < deadline:
            readable, _, _ = select.select([master], [], [], 0.5)
            if readable:
                try:
                    output.extend(os.read(master, 4096))
                except OSError:
                    pass
                text = output.decode("utf-8", "replace")
                if not first and "Enter new password:" in text:
                    os.write(master, password.encode() + b"\n")
                    first = True
                if not second and "Retype new password:" in text:
                    os.write(master, password.encode() + b"\n")
                    second = True
            child, child_status = os.waitpid(pid, os.WNOHANG)
            if child:
                status = child_status
                break
        if status is None:
            os.kill(pid, signal.SIGKILL)
            os.waitpid(pid, 0)
            raise RuntimeError("doveadm password hashing timed out")
        import os as os_module
        lines = output.decode("utf-8", "replace").splitlines()
        hashes = [line.strip() for line in lines if HASH_RE.fullmatch(line.strip())]
        if os_module.waitstatus_to_exitcode(status) != 0 or not first or not second or len(hashes) != 1:
            raise RuntimeError("doveadm password hashing failed")
        return hashes[0]
    finally:
        os.close(master)


def mailbox(value):
    address = str(value).strip().lower()
    if "@" not in address:
        address += "@" + DOMAIN
    local, domain = address.rsplit("@", 1)
    if domain != DOMAIN or not LOCAL_RE.fullmatch(local):
        raise PermanentCommandError("invalid_eagles.vn_mailbox")
    return address, local


def create_maildir(path):
    path.parent.mkdir(mode=0o750, parents=True, exist_ok=True)
    path.mkdir(mode=0o700, exist_ok=True)
    for folder in ("cur", "new", "tmp"):
        (path / folder).mkdir(mode=0o700, exist_ok=True)
    for target in (path.parent, path, path / "cur", path / "new", path / "tmp"):
        os.chown(target, 5000, 5000)
        os.chmod(target, 0o750 if target == path.parent else 0o700)


def dovecot_user_has_maildir(output, maildir):
    fields = {}
    for line in str(output).splitlines():
        if "\t" in line:
            name, value = line.split("\t", 1)
        elif "=" in line:
            name, value = line.split("=", 1)
        else:
            continue
        fields[name.strip()] = value.strip()
    return fields.get("mail") == f"maildir:{maildir}"


def apply_command(command):
    action = command["action"]
    address, local = mailbox(command["payload"]["mailboxEmail"])
    synced_password = bool(command.get("encryptedPayload"))
    password = decrypt_password(command["encryptedPayload"]) if synced_password else ""
    if action == "provision" and not password:
        password = secrets.token_urlsafe(48)
    maildir = VMAIL_ROOT / DOMAIN / local / "Maildir"
    connection = database()
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT email, maildir, active FROM mail_users WHERE email=%s", (address,))
            existing = cursor.fetchone()
            if action == "provision":
                cursor.execute("INSERT IGNORE INTO mail_domains (domain, active) VALUES (%s, 1)", (DOMAIN,))
                if existing:
                    if not existing["active"] or existing["maildir"] != str(maildir):
                        raise PermanentCommandError("mailbox_configuration_conflict")
                    if synced_password:
                        cursor.execute("UPDATE mail_users SET password=%s, updated_at=CURRENT_TIMESTAMP WHERE email=%s AND active=1", (dovecot_hash(password), address))
                else:
                    if not password:
                        raise PermanentCommandError("initial_password_missing")
                    create_maildir(maildir)
                    cursor.execute("INSERT INTO mail_users (email, domain, local_part, password, maildir, active) VALUES (%s,%s,%s,%s,%s,1)", (address, DOMAIN, local, dovecot_hash(password), str(maildir)))
            elif action == "set_password":
                if not existing or not existing["active"] or not password:
                    raise PermanentCommandError("mailbox_or_password_missing")
                cursor.execute("UPDATE mail_users SET password=%s, updated_at=CURRENT_TIMESTAMP WHERE email=%s AND active=1", (dovecot_hash(password), address))
            elif action == "disable":
                if existing and existing["active"]:
                    cursor.execute("UPDATE mail_users SET active=0, updated_at=CURRENT_TIMESTAMP WHERE email=%s", (address,))
            else:
                raise PermanentCommandError("unsupported_mailbox_action")
        connection.commit()
        if action != "disable":
            user = subprocess.run(["doveadm", "user", address], text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False)
            if user.returncode != 0 or not dovecot_user_has_maildir(user.stdout, maildir):
                raise RuntimeError("dovecot_userdb_verification_failed")
            domain = subprocess.run(["postmap", "-q", DOMAIN, "mysql:/etc/postfix/eagles-mail-domains.cf"], text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False)
            target = subprocess.run(["postmap", "-q", address, "mysql:/etc/postfix/eagles-mail-users.cf"], text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False)
            if domain.returncode or domain.stdout.strip() != DOMAIN or target.returncode or target.stdout.strip() != f"{DOMAIN}/{local}/":
                raise RuntimeError("postfix_virtual_mailbox_verification_failed")
        return {"mailboxEmail": address}
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def process_commands():
    batch = call_sis("/api/student-mail/provisioning/poll", {"limit": 25})
    for command in batch.get("commands", []):
        try:
            result = apply_command(command)
            receipt = {"commandId": command["id"], "outcome": "disabled" if command["action"] == "disable" else "applied", "result": result}
        except PermanentCommandError as error:
            code = re.sub(r"[^a-z0-9_]+", "_", str(error).lower())[:80] or "mail_command_rejected"
            receipt = {"commandId": command["id"], "outcome": "rejected", "errorCode": code}
        except Exception as error:
            code = re.sub(r"[^a-z0-9_]+", "_", str(error).lower())[:80] or "mail_host_error"
            receipt = {"commandId": command["id"], "outcome": "retry", "errorCode": code, "retryAfterSeconds": 120}
        call_sis("/api/student-mail/provisioning/receipt", receipt)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, _format, *_args):
        return

    def do_POST(self):
        if self.path != "/sso/consume":
            self.send_error(404)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 2 or length > 4096:
                raise ValueError("invalid request size")
            ticket = json.loads(self.rfile.read(length)).get("ticket", "")
            result = call_sis("/api/student-mail/sso/redeem", {"ticket": ticket})
            address, _ = mailbox(result["mailboxEmail"])
            token = secrets.token_urlsafe(32)
            SESSIONS[token] = (address, time.time() + SESSION_TTL)
            self.send_response(204)
            self.send_header("Cache-Control", "no-store")
            self.send_header("Set-Cookie", f"EaglesMailSession={token}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age={SESSION_TTL}")
            self.end_headers()
        except Exception:
            self.send_response(401)
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"error":"mail_sign_in_rejected"}')

    def do_GET(self):
        if self.path != "/sso/auth":
            self.send_error(404)
            return
        cookies = http.cookies.SimpleCookie(self.headers.get("Cookie", ""))
        token = cookies.get("EaglesMailSession")
        session = SESSIONS.get(token.value) if token else None
        if not session or session[1] <= time.time():
            if token:
                SESSIONS.pop(token.value, None)
            self.send_response(401)
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            return
        self.send_response(204)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Remote-User", session[0])
        self.end_headers()


def run():
    while True:
        try:
            process_commands()
        except Exception:
            time.sleep(30)
        time.sleep(15)


if __name__ == "__main__":
    validated_sis_api_origin(required("MAIL_SIS_API_ORIGIN"))
    validated_sis_api_connect_ip(os.environ.get("MAIL_SIS_API_CONNECT_IP"))
    provisioning_secret()
    server = ThreadingHTTPServer(("127.0.0.1", 8094), Handler)
    import threading
    threading.Thread(target=server.serve_forever, daemon=True).start()
    run()
