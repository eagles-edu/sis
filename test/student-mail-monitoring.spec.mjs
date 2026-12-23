import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"

const root = process.cwd()

test("local Grafana provisions student mail, SSO, transport, queue, and nightly mail panels", () => {
  const dashboard = JSON.parse(fs.readFileSync(path.join(root, "ops/monitoring/grafana/dashboards/student-mail.json"), "utf8"))
  assert.equal(dashboard.uid, "sis-student-mail")
  const expressions = dashboard.panels.flatMap((panel) => panel.targets.map((target) => target.expr))
  assert.ok(expressions.some((expr) => expr.includes("blackbox-student-mail") && expr.includes("sso-launch")))
  assert.ok(expressions.some((expr) => expr.includes("sis_student_mail_oldest_due_command_age_seconds")))
  assert.ok(expressions.some((expr) => expr.includes("sis_student_mail_monitor_success")))
  assert.ok(expressions.some((expr) => expr.includes("sis_student_mail_monitor_last_check_timestamp_seconds")))
  assert.ok(expressions.some((expr) => expr.includes("sis_keepalive_nightly_mail_contract_success")))
})

test("mail monitoring uses explicit environment-owned config and publishes no student identifiers", () => {
  const monitor = fs.readFileSync(path.join(root, "tools/monitor-student-mail.mjs"), "utf8")
  assert.match(monitor, /dev: \{ file: "\.env\.dev", nodeEnv: "development", database: "sis_dev" \}/u)
  assert.match(monitor, /test: \{ file: "\.env\.test", nodeEnv: "test", database: "sis-test" \}/u)
  assert.match(monitor, /live: \{ file: "\.env", nodeEnv: "production"/u)
  assert.match(monitor, /isStudentMailProvisioningEnabled\(\)/u)
  assert.match(monitor, /studentMailProvisioningNonce\.findFirst/u)
  assert.doesNotMatch(monitor, /eaglesId|mailboxEmail|studentRefId/u)
})

test("Prometheus scrapes mail TLS, SMTP, and IMAPS probes with actionable alerts", () => {
  const prometheus = fs.readFileSync(path.join(root, "ops/monitoring/prometheus.yml"), "utf8")
  const blackbox = fs.readFileSync(path.join(root, "ops/monitoring/blackbox.yml"), "utf8")
  const alerts = fs.readFileSync(path.join(root, "ops/monitoring/alerts.yml"), "utf8")
  assert.match(prometheus, /https:\/\/mail\.eagles\.vn\/sso\/launch/u)
  for (const port of ["25", "465", "587", "993"]) assert.match(prometheus, new RegExp(`mail\\.eagles\\.vn:${port}`, "u"))
  assert.match(blackbox, /tcp_connect:\n\s+prober: tcp/u)
  assert.match(alerts, /StudentMailSsoLaunchUnavailable/u)
  assert.match(alerts, /StudentMailHostAgentStale/u)
  assert.match(alerts, /StudentMailProvisioningBacklogOld/u)
  assert.match(alerts, /StudentMailMonitorFailed/u)
  assert.match(alerts, /StudentMailMonitorStale/u)
})

test("local mail-monitor timers pin each runtime to its owned SIS environment", () => {
  const directory = path.join(root, "ops/monitoring/systemd")
  const pairs = [["dev", ".env.dev", "development"], ["test", ".env.test", "test"], ["live", ".env", "production"]]
  for (const [environment, envFile, nodeEnv] of pairs) {
    const service = fs.readFileSync(path.join(directory, `sis-student-mail-monitor-${environment}.service`), "utf8")
    assert.match(service, new RegExp(`^Environment=SIS_ENV_FILE=${envFile.replaceAll(".", "\\.")}$`, "mu"))
    assert.match(service, new RegExp(`^Environment=DOTENV_CONFIG_PATH=${envFile.replaceAll(".", "\\.")}$`, "mu"))
    assert.match(service, new RegExp(`^Environment=NODE_ENV=${nodeEnv}$`, "mu"))
  }
})
