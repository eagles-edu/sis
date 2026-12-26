import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import test from "node:test"

const root = process.cwd()
const agent = fs.readFileSync(path.join(root, "ops/mail/mail-host-agent.py"), "utf8")
const schema = fs.readFileSync(path.join(root, "ops/mail/schema.sql"), "utf8")
const implementation = fs.readFileSync(path.join(root, "docs/snappymail/implementation.md"), "utf8")

test("mail host provisioning uses the standalone Eagles mailbox schema", () => {
  assert.match(schema, /CREATE TABLE IF NOT EXISTS mail_domains/u)
  assert.match(schema, /CREATE TABLE IF NOT EXISTS mail_users/u)
  assert.match(schema, /UNIQUE KEY mail_users_domain_local_part_key/u)
  assert.match(agent, /MAIL_DATABASE_USER/u)
  assert.match(agent, /MAIL_DATABASE_PASSWORD/u)
  assert.match(agent, /FROM mail_users WHERE email=%s/u)
  assert.match(agent, /INSERT IGNORE INTO mail_domains/u)
  assert.match(agent, /INSERT INTO mail_users/u)
  assert.doesNotMatch(agent, /cyberpanel|e_users|e_domains|mysqld\.sock/iu)
  assert.match(implementation, /does not use CyberPanel or its private tables/u)
})

test("mail host and MTA lookup contracts use active mailbox rows and retain disabled data", () => {
  assert.match(agent, /UPDATE mail_users SET active=0/u)
  assert.match(agent, /path\.mkdir\(mode=0o700, exist_ok=True\)/u)
  assert.match(agent, /except PermanentCommandError as error/u)
  assert.match(agent, /if synced_password:/u)
  assert.match(agent, /mysql:\/etc\/postfix\/eagles-mail-domains\.cf/u)
  assert.match(agent, /mysql:\/etc\/postfix\/eagles-mail-users\.cf/u)
  assert.match(implementation, /Dovecot's SQL passdb/u)
  assert.match(implementation, /Postfix domain SQL map/u)
  assert.match(implementation, /virtual mailbox SQL map/u)
  assert.match(implementation, /preserves the password of a mailbox that already exists/u)
})

test("mail host verifies Dovecot's tab-separated user fields", () => {
  const sourcePath = path.join(root, "ops/mail/mail-host-agent.py")
  const python = [
    "import ast, pathlib, sys",
    "tree = ast.parse(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8'))",
    "function = next(node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == 'dovecot_user_has_maildir')",
    "namespace = {}",
    "exec(compile(ast.Module(body=[function], type_ignores=[]), sys.argv[1], 'exec'), namespace)",
    "verify = namespace['dovecot_user_has_maildir']",
    "assert verify('field\\tvalue\\nuid\\t5000\\ngid\\t5000\\nmail\\tmaildir:/home/vmail/eagles.vn/stu1/Maildir', '/home/vmail/eagles.vn/stu1/Maildir')",
    "assert verify('mail=maildir:/home/vmail/eagles.vn/stu1/Maildir', '/home/vmail/eagles.vn/stu1/Maildir')",
    "assert not verify('mail\\tmaildir:/home/vmail/eagles.vn/stu2/Maildir', '/home/vmail/eagles.vn/stu1/Maildir')",
  ].join("\n")
  assert.equal(execFileSync("python3", ["-c", python, sourcePath], { encoding: "utf8" }), "")
})

test("mail host validates the signed SIS response before accepting production commands", () => {
  assert.match(agent, /def decode_sis_response\(response_raw\):[\s\S]*?payload\.get\("environment"\) != "production"/u)
  assert.match(agent, /return decode_sis_response\(response_raw\)/u)
  assert.ok(agent.indexOf("SIS response signature validation failed") < agent.indexOf("return decode_sis_response(response_raw)"))
  assert.match(implementation, /signed development or test responses are rejected before commands are applied/u)
  const sourcePath = path.join(root, "ops/mail/mail-host-agent.py")
  const python = [
    "import ast, json, pathlib, sys",
    "tree = ast.parse(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8'))",
    "function = next(node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == 'decode_sis_response')",
    "namespace = {'json': json}",
    "exec(compile(ast.Module(body=[function], type_ignores=[]), sys.argv[1], 'exec'), namespace)",
    "decode = namespace['decode_sis_response']",
    "assert decode(b'{\\\"environment\\\":\\\"production\\\",\\\"commands\\\":[]}')['environment'] == 'production'",
    "for environment in ('development', 'test', 'unknown', None):",
    "    try:",
    "        decode(json.dumps({'environment': environment}).encode())",
    "    except RuntimeError:",
    "        continue",
    "    raise AssertionError(f'accepted non-production SIS response: {environment}')",
  ].join("\n")
  assert.equal(execFileSync("python3", ["-c", python, sourcePath], { encoding: "utf8" }), "")
})

test("mail host SIS transport requires an HTTPS origin and refuses redirects", () => {
  assert.match(agent, /handlers = \[NoRedirectHandler\(\)\]/u)
  assert.match(agent, /build_opener\(\*handlers\)\.open\(request, timeout=20\)/u)
  assert.match(agent, /"User-Agent": "EaglesMailHostAgent\/1\.0"/u)
  assert.match(agent, /validated_sis_api_origin\(required\("MAIL_SIS_API_ORIGIN"\)\)/u)
  assert.match(agent, /PinnedHTTPSConnection\(host, self\.connect_ip, \*\*kwargs\)/u)
  assert.match(agent, /validated_sis_api_connect_ip\(os\.environ\.get\("MAIL_SIS_API_CONNECT_IP"\)\)/u)
  const sourcePath = path.join(root, "ops/mail/mail-host-agent.py")
  const python = [
    "import ast, pathlib, sys",
    "from urllib.parse import urlsplit",
    "tree = ast.parse(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8'))",
    "function = next(node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == 'validated_sis_api_origin')",
    "namespace = {'urlsplit': urlsplit}",
    "exec(compile(ast.Module(body=[function], type_ignores=[]), sys.argv[1], 'exec'), namespace)",
    "validate = namespace['validated_sis_api_origin']",
    "assert validate('https://admin.eagles.edu.vn/') == 'https://admin.eagles.edu.vn'",
    "for origin in ('http://admin.eagles.edu.vn', 'https://user:pass@admin.eagles.edu.vn', 'https://admin.eagles.edu.vn/path', 'https://admin.eagles.edu.vn?next=http://example.invalid', 'https://admin.eagles.edu.vn#fragment', 'https://admin.eagles.edu.vn:bad'):",
    "    try:",
    "        validate(origin)",
    "    except RuntimeError:",
    "        continue",
    "    raise AssertionError(f'accepted unsafe SIS origin: {origin}')",
  ].join("\n")
  assert.equal(execFileSync("python3", ["-c", python, sourcePath], { encoding: "utf8" }), "")
  const ipValidation = [
    "import ast, ipaddress, pathlib, sys",
    "tree = ast.parse(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8'))",
    "function = next(node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == 'validated_sis_api_connect_ip')",
    "namespace = {'ipaddress': ipaddress}",
    "exec(compile(ast.Module(body=[function], type_ignores=[]), sys.argv[1], 'exec'), namespace)",
    "validate = namespace['validated_sis_api_connect_ip']",
    "assert validate('127.0.0.1') == '127.0.0.1'",
    "assert validate('') == ''",
    "for value in ('admin.eagles.edu.vn', '127.0.0.999', 'https://127.0.0.1'):",
    "    try:",
    "        validate(value)",
    "    except RuntimeError:",
    "        continue",
    "    raise AssertionError('accepted invalid SIS API connect IP')",
  ].join("\n")
  assert.equal(execFileSync("python3", ["-c", ipValidation, sourcePath], { encoding: "utf8" }), "")
})

test("mail host refuses a provisioning secret shorter than 32 bytes", () => {
  assert.match(agent, /provisioning_secret\(\)/u)
  const sourcePath = path.join(root, "ops/mail/mail-host-agent.py")
  const python = [
    "import ast, pathlib, sys",
    "tree = ast.parse(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8'))",
    "function = next(node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == 'provisioning_secret')",
    "namespace = {'required': lambda name: 'x' * 32}",
    "exec(compile(ast.Module(body=[function], type_ignores=[]), sys.argv[1], 'exec'), namespace)",
    "validate = namespace['provisioning_secret']",
    "assert validate('x' * 32) == 'x' * 32",
    "for secret in ('', 'short-secret', 'é' * 15):",
    "    try:",
    "        validate(secret)",
    "    except RuntimeError:",
    "        continue",
    "    raise AssertionError('accepted a short provisioning secret')",
  ].join("\n")
  assert.equal(execFileSync("python3", ["-c", python, sourcePath], { encoding: "utf8" }), "")
})

test("mail-host SSO agent binds locally and issues a short-lived protected cookie", () => {
  assert.match(agent, /ThreadingHTTPServer\(\("127\.0\.0\.1", 8094\), Handler\)/u)
  assert.match(agent, /EaglesMailSession=.*Secure; HttpOnly; SameSite=Lax; Max-Age=\{SESSION_TTL\}/u)
  assert.match(agent, /SESSION_TTL = 300/u)
  assert.match(agent, /self\.send_header\("X-Remote-User", session\[0\]\)/u)
})

test("mail-host SSO consume issues a short-lived cookie and auth returns only its mailbox identity", () => {
  const sourcePath = path.join(root, "ops/mail/mail-host-agent.py")
  const python = [
    "import ast, http, http.client, http.cookies, json, pathlib, secrets, sys, threading, time",
    "from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer",
    "tree = ast.parse(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8'))",
    "handler = next(node for node in tree.body if isinstance(node, ast.ClassDef) and node.name == 'Handler')",
    "calls = []",
    "sessions = {}",
    "def call_sis(path, payload):",
    "    calls.append((path, payload))",
    "    return {'mailboxEmail': 'student-1@eagles.vn'}",
    "namespace = {'BaseHTTPRequestHandler': BaseHTTPRequestHandler, 'SESSIONS': sessions, 'SESSION_TTL': 300, 'http': http, 'time': time, 'json': json, 'secrets': secrets, 'call_sis': call_sis, 'mailbox': lambda value: (value, value.rsplit('@', 1)[0])}",
    "exec(compile(ast.Module(body=[handler], type_ignores=[]), sys.argv[1], 'exec'), namespace)",
    "server = ThreadingHTTPServer(('127.0.0.1', 0), namespace['Handler'])",
    "worker = threading.Thread(target=server.serve_forever, daemon=True)",
    "worker.start()",
    "try:",
    "    host, port = server.server_address",
    "    connection = http.client.HTTPConnection(host, port, timeout=5)",
    "    connection.request('POST', '/sso/consume', body=json.dumps({'ticket': 'A' * 48}), headers={'Content-Type': 'application/json'})",
    "    response = connection.getresponse()",
    "    assert response.status == 204",
    "    cookie_header = response.getheader('Set-Cookie', '')",
    "    parsed = http.cookies.SimpleCookie()",
    "    parsed.load(cookie_header)",
    "    cookie = parsed['EaglesMailSession']",
    "    assert cookie['secure'] and cookie['httponly'] and cookie['samesite'] == 'Lax'",
    "    assert cookie['path'] == '/' and cookie['max-age'] == '300'",
    "    token = cookie.value",
    "    assert token and 'A' * 48 not in cookie_header",
    "    response.read()",
    "    connection.close()",
    "    connection = http.client.HTTPConnection(host, port, timeout=5)",
    "    connection.request('GET', '/sso/auth', headers={'Cookie': 'EaglesMailSession=' + token})",
    "    response = connection.getresponse()",
    "    assert response.status == 204 and response.getheader('X-Remote-User') == 'student-1@eagles.vn'",
    "    response.read()",
    "    connection.close()",
    "    connection = http.client.HTTPConnection(host, port, timeout=5)",
    "    connection.request('GET', '/sso/auth')",
    "    response = connection.getresponse()",
    "    assert response.status == 401",
    "    response.read()",
    "    connection.close()",
    "    sessions['expired-token'] = ('student-2@eagles.vn', time.time() - 1)",
    "    connection = http.client.HTTPConnection(host, port, timeout=5)",
    "    connection.request('GET', '/sso/auth', headers={'Cookie': 'EaglesMailSession=expired-token'})",
    "    response = connection.getresponse()",
    "    assert response.status == 401 and 'expired-token' not in sessions",
    "    response.read()",
    "    connection.close()",
    "    assert calls == [('/api/student-mail/sso/redeem', {'ticket': 'A' * 48})]",
    "finally:",
    "    server.shutdown()",
    "    server.server_close()",
    "    worker.join(timeout=5)",
    "    assert not worker.is_alive()",
  ].join("\n")
  assert.equal(execFileSync("python3", ["-c", python, sourcePath], { encoding: "utf8" }), "")
})

test("mail Nginx keeps the auth endpoint internal and overwrites browser identity headers", () => {
  const vhost = fs.readFileSync(path.join(root, "deploy/nginx/mail.eagles.vn.conf"), "utf8")
  const apiLocation = fs.readFileSync(path.join(root, "ops/mail/nginx-admin-student-mail-location.conf"), "utf8")
  assert.match(vhost, /location = \/_mail_sso_auth\s*\{\s*internal;/u)
  assert.match(vhost, /proxy_pass http:\/\/127\.0\.0\.1:8094\/sso\/auth;/u)
  assert.match(vhost, /proxy_set_header Remote-User "";/u)
  assert.match(vhost, /location \/snappymail\/\s*\{\s*auth_request \/_mail_sso_auth;/u)
  assert.match(vhost, /auth_request_set \$mail_remote_user \$upstream_http_x_remote_user;/u)
  assert.match(vhost, /proxy_pass https:\/\/127\.0\.0\.1:8090\/snappymail\//u)
  assert.match(vhost, /proxy_set_header Remote-User \$mail_remote_user;/u)
  assert.doesNotMatch(vhost, /listen\s+8090\b/u)
  assert.match(apiLocation, /location \^~ \/api\/student-mail\//u)
  assert.match(apiLocation, /location \^~ \/api\/student-mail\/provisioning\/\s*\{\s*allow 103\.56\.163\.145\/32;\s*deny all;/u)
  assert.match(apiLocation, /location = \/api\/student-mail\/sso\/redeem\s*\{\s*allow all;/u)
  assert.match(apiLocation, /proxy_pass http:\/\/sis_api_upstream;/u)
  assert.match(apiLocation, /sis-api-proxy-common\.conf/u)
})

test("mail host agent sandbox permits Postfix network interface discovery", () => {
  const service = fs.readFileSync(path.join(root, "ops/mail/eagles-mail-host-agent.service"), "utf8")
  assert.match(service, /^RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6 AF_NETLINK$/mu)
})

test("mail launch page keeps the SIS ticket in the fragment and consumes it without browser storage", () => {
  const page = fs.readFileSync(path.join(root, "deploy/mail/mail-sso-launch.html"), "utf8")
  assert.match(page, /window\.location\.hash\.slice\(1\)/u)
  assert.match(page, /history\.replaceState\(null, "", window\.location\.pathname\)/u)
  assert.match(page, /fetch\("\/sso\/consume",\s*\{[\s\S]*?method: "POST"/u)
  assert.match(page, /credentials: "same-origin"/u)
  assert.match(page, /cache: "no-store"/u)
  assert.match(page, /window\.location\.replace\("\/snappymail\/\?ProxyAuth"\)/u)
  assert.doesNotMatch(page, /localStorage|sessionStorage/u)
})
