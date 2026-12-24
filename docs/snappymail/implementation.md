# SIS student mail implementation

## Runtime flow

The SIS transaction creates or updates one student and queues a mailbox command. The mail host polls the SIS command endpoint over HTTPS using a host-only `MAIL_SIS_PROVISIONING_SECRET`. Commands carry an authenticated, encrypted password only when SIS has the plaintext password during account creation or a later password change. The host clears the encrypted value when it records a terminal receipt. Mailbox work is retried and does not roll back the student profile.

Provisioning is fail-closed: set `MAIL_SIS_PROVISIONING_ENABLED=true` and `MAIL_SIS_PROVISIONING_SECRET` only in the intended environment. Missing configuration, a secret shorter than 32 bytes, or any value other than explicit `true`/`1`/`yes`/`on` leaves mailbox commands disabled. The host agent requires a plain HTTPS origin, rejects redirects, and validates the response signature before parsing the signed runtime environment. SIS includes that environment in every HMAC-signed success response; the production mail host accepts only `environment=production`, so signed development or test responses are rejected before commands are applied.

The Student Portal launch endpoint requires the student session and an active mailbox. The Parent Portal launch endpoint requires the parent session and verifies the requested student is linked to that parent before opening the child's same mailbox. Both return a short-lived, single-use ticket in the URL fragment. The mail launch page consumes the ticket through the loopback mail agent; the agent trades it with SIS and sets a five-minute, HTTP-only session cookie. Install `ops/mail/nginx-admin-student-mail-location.conf` in the live admin vhost so signed host-agent requests reach SIS through the local API upstream. Nginx performs an internal auth request for SnappyMail requests, strips any browser-supplied `Remote-User`, and forwards only the username from the agent. SIS credentials and tickets are never stored in browser storage.

Student-directed notification queue entries retain the student record IDs. At delivery time SIS resolves the current `Student.email`, falling back to lowercase `eaglesId@eagles.vn`; matched exercise-completion emails use the same current address. Explicit parent recipients remain separate. Already-sent records and their engagement addresses are not rewritten. Parent report and parent invitation routing remains on guardian fields.

## Environment-owned cutover

Run the cutover preview against one environment, with each command loading only its owned environment file:

```sh
node ops/mail/student-mail-cutover.mjs --environment dev
node ops/mail/student-mail-cutover.mjs --environment test
node ops/mail/student-mail-cutover.mjs --environment live
```

Queueing is opt-in. The live command reads only `.env` and uses `NODE_ENV=production`:

```sh
node ops/mail/student-mail-cutover.mjs --environment dev --enqueue
node ops/mail/student-mail-cutover.mjs --environment live --enqueue
```

The tool filters to active, unended enrollment periods in the configured current school year. It does not create a second student profile. Do not point the host agent at dev or test from the production mail host. Those environments must use distinct secrets and must never receive the production mail-host secret.

## Mail-host installation

Install `ops/mail/mail-host-agent.py`, `ops/mail/requirements.txt`, and `ops/mail/schema.sql` under `/opt/eagles-mail-host-agent`, in a root-owned virtual environment. Provision a standalone MariaDB database named `eagles_mail`; this integration does not use CyberPanel or its private tables. Apply `schema.sql` to that database. Create separate database identities: the host agent needs `SELECT`, `INSERT`, and `UPDATE`; Dovecot and Postfix need `SELECT` only. Install `ops/mail/eagles-mail-host-agent.service` as a systemd unit. Keep `/etc/eagles-mail-host-agent.env` root-readable only, with:

```ini
MAIL_SIS_API_ORIGIN=https://admin.eagles.edu.vn
MAIL_SIS_PROVISIONING_SECRET=<independently generated 32-byte-or-stronger secret>
MAIL_DATABASE_HOST=127.0.0.1
MAIL_DATABASE_PORT=3306
MAIL_DATABASE_NAME=eagles_mail
MAIL_DATABASE_USER=eagles_mail_agent
MAIL_DATABASE_PASSWORD=<host-only database password>
```

Set the SIS origin and secret to the authoritative live SIS only after the live database migration and SIS release have been authorized separately. Do not store either password in this repository. The listener binds only to `127.0.0.1:8094`; ports `8091` and `8092` are reserved for LanguageTool on this host. When the public admin hostname is blocked from the mail host, `MAIL_SIS_API_CONNECT_IP=127.0.0.1` pins the TCP connection to local Nginx while retaining the HTTPS hostname for certificate verification. The agent writes only to `mail_domains` and `mail_users`, and retains disabled mailbox rows instead of deleting mailbox data. It expects Dovecot virtual-mail user ID/group ID `5000` and the `/home/vmail/eagles.vn/<local>/Maildir` layout.

Configure Dovecot's SQL passdb to select `email AS user, password` from `mail_users` where `email = '%u' AND active = 1`. Configure its SQL userdb to select UID `5000`, GID `5000`, `home = CONCAT('/home/vmail/', domain, '/', local_part)`, and `mail = CONCAT('maildir:/home/vmail/', domain, '/', local_part, '/Maildir')` for the same active mailbox. Configure the Postfix domain SQL map to select `domain` from `mail_domains` by exact domain and `active = 1`; configure its virtual mailbox SQL map to select `CONCAT(domain, '/', local_part, '/')` from `mail_users` by exact email and `active = 1`. Use the read-only SQL identities in the Dovecot and Postfix configuration files, and test each query with `doveadm user` and `postmap -q` before enabling the SIS agent.

Copy `deploy/mail/mail-sso-launch.html` to `/home/eagles.vn/public_html/mail-sso-launch.html` and install `deploy/nginx/mail.eagles.vn.conf`, which contains both the HTTP challenge/redirect server and the TLS SSO/mail proxy. `deploy/nginx/mail.eagles.vn_ssl.conf` is the HTTP challenge/redirect issuance vhost; it does not contain the SSO routes and must not replace the complete vhost after certificate issuance. Test and reload Nginx after installing the complete vhost. The `/snappymail/` upstream must not be reachable from public interfaces except through this Nginx vhost; close its published port or bind it to loopback. Browser-provided `Remote-User` is cleared by Nginx.

## SnappyMail Proxy Auth and Dovecot

Install and enable SnappyMail's Proxy Auth extension. Set its header name to `Remote-User`, its master-user separator to `*` (matching `auth_master_user_separator = *` in Dovecot), and automatic login on so `/snappymail/?ProxyAuth` consumes the identity from Nginx. Add the upstream-recommended Sec-Fetch navigation values in Admin > Config > Security > `secfetch_allow`: `mode=navigate,dest=document,site=cross-site,user=true;mode=navigate,dest=document,site=same-site,user=true`. Set the extension's master username/password in SnappyMail's admin panel; do not put the cleartext password in SIS or this repository. Configure `custom_logout_link` to the school's chosen mail-session exit page if staff require a logout destination.

Dovecot must have a dedicated master-user passdb, a non-default separator, and a master account allowed only from SnappyMail's actual private source address. Use the matching Dovecot 2.3 or 2.4 syntax from the [SnappyMail Proxy Auth documentation](https://github.com/the-djmaze/snappymail/blob/master/plugins/proxy-auth/README.md). Generate and install the master password hash on the mail host, restrict the file to root, validate with `doveconf -n`, and restart Dovecot in a maintenance window. Do not copy the example Docker subnet from upstream without checking the actual SnappyMail source address. Confirm that direct access to port 8090 and a client-supplied `Remote-User` cannot authenticate.

## Cutover boundary

The first live cutover must be separately scheduled. Preview the eligible roster, review duplicate/existing mailbox conflicts, confirm host DNS and reverse DNS, make a database and mail-data backup, then run the live SIS migration/release and only afterward enable the live host agent. Existing students receive no password reset at cutover; they use portal SSO. The mail host creates a high-entropy password for new cutover mailboxes, never returns or stores it in SIS, and preserves the password of a mailbox that already exists. New accounts and later SIS password changes synchronize passwords through the encrypted command queue. No plaintext password CSV or welcome email is generated by this middleware.

## Verification

- Confirm the migration in the selected dev/test database and verify command idempotency and retry receipts.
- Test student create, import, optional personal email, later email update, and password update without creating another Student row.
- Confirm a queued student send resolves the latest SIS email, while a parent send still uses guardian addresses and sent history remains unchanged.
- Test ticket expiry/replay, inactive mailbox denial, Nginx header stripping, and direct upstream denial.
- Verify the 36px EagleMail button beside the student name in authenticated desktop and mobile sessions. It must stay disabled until the mailbox is active and open the mail SSO flow in a new tab.
- Verify the Parent Portal button follows the selected linked child, opens that child's active mailbox in a new tab, and rejects requests for children not linked to the authenticated parent.
- Keep production provisioning disabled until the separate live cutover authorization and host validation are complete.
