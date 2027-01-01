import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import test from "node:test"
import {
  assertLiveEnvironment,
  classifyLiveProbe,
  LIVE_READ_ONLY_PROBES,
  LIVE_SMOKE_STEPS,
  renderLiveAdminSmokeMetrics,
} from "../tools/run-live-admin-smoke.mjs"

const LIVE_ENVIRONMENT = Object.freeze({
  SIS_ENV_FILE: ".env",
  DOTENV_CONFIG_PATH: ".env",
  NODE_ENV: "production",
  SIS_LIVE_SMOKE_ENABLED: "1",
})

test("live admin smoke requires the explicit production-owned environment", () => {
  assert.doesNotThrow(() => assertLiveEnvironment(LIVE_ENVIRONMENT))
  for (const override of [
    { SIS_ENV_FILE: ".env.test" },
    { DOTENV_CONFIG_PATH: ".env.test" },
    { NODE_ENV: "test" },
    { SIS_LIVE_SMOKE_ENABLED: "0" },
  ]) {
    assert.throws(() => assertLiveEnvironment({ ...LIVE_ENVIRONMENT, ...override }), /explicit live environment/u)
  }
})

test("live edge smoke contains only fixed public GET probes", () => {
  assert.deepEqual(LIVE_READ_ONLY_PROBES.map(({ method }) => method), Array(LIVE_READ_ONLY_PROBES.length).fill("GET"))
  assert.deepEqual(LIVE_READ_ONLY_PROBES.map(({ path: route }) => route), ["/admin"])
  assert.equal(LIVE_READ_ONLY_PROBES.every(({ path: route }) => route.startsWith("/")), true)
})

test("OneShield bot challenge and edge blocks have bounded failure categories", () => {
  assert.deepEqual(classifyLiveProbe({
    status: 503,
    contentType: "text/html; charset=utf-8",
    body: "<title>Bot Detection</title>",
    expectedStatus: 401,
  }), { success: false, failureCode: "edge_challenge" })
  assert.deepEqual(classifyLiveProbe({ status: 403, expectedStatus: 401 }), { success: false, failureCode: "edge_block" })
  assert.deepEqual(classifyLiveProbe({ status: 401, contentType: "application/json", body: "{\"error\":\"Unauthorized\"}", expectedStatus: 401 }), {
    success: true,
    failureCode: "none",
  })
})

test("live admin smoke metrics are low-cardinality and retain the previous success timestamp", () => {
  const metrics = renderLiveAdminSmokeMetrics({
    checkedAt: 200,
    durationSeconds: 3.5,
    success: false,
    lastSuccessTimestamp: 100,
    failureCode: "edge_challenge",
  })
  assert.match(metrics, /sis_live_admin_smoke_success\{environment="live"\} 0/u)
  assert.match(metrics, /sis_live_admin_smoke_last_check_timestamp_seconds\{environment="live"\} 200\.000000/u)
  assert.match(metrics, /sis_live_admin_smoke_last_success_timestamp_seconds\{environment="live"\} 100\.000000/u)
  assert.match(metrics, /sis_live_admin_smoke_failure_info\{environment="live",code="edge_challenge"\} 1/u)
  assert.doesNotMatch(metrics, /student|parent|token|password/iu)
  assert.throws(() => renderLiveAdminSmokeMetrics({
    checkedAt: 1,
    durationSeconds: 0,
    success: false,
    lastSuccessTimestamp: 0,
    failureCode: "raw edge response",
  }), /bounded vocabulary/u)
})

test("live admin smoke emits step gauges for every step, with skipped steps at zero", () => {
  const metrics = renderLiveAdminSmokeMetrics({
    checkedAt: 200,
    durationSeconds: 3.5,
    success: false,
    lastSuccessTimestamp: 100,
    failureCode: "timeout",
    steps: [
      { name: "browser_launch", success: true, durationSeconds: 1.25 },
      { name: "admin_page_navigation", success: false, durationSeconds: 20.5 },
    ],
  })
  assert.deepEqual(LIVE_SMOKE_STEPS, ["browser_launch", "admin_page_navigation", "admin_page_content", "login_form_render"])
  const expected = {
    browser_launch: { success: 1, duration: "1.250000" },
    admin_page_navigation: { success: 0, duration: "20.500000" },
    admin_page_content: { success: 0, duration: "0.000000" },
    login_form_render: { success: 0, duration: "0.000000" },
  }
  for (const [step, { success, duration }] of Object.entries(expected)) {
    assert.match(metrics, new RegExp(`^sis_live_admin_smoke_step_success\\{environment="live",step="${step}"\\} ${success}$`, "mu"))
    assert.match(metrics, new RegExp(`^sis_live_admin_smoke_step_duration_seconds\\{environment="live",step="${step}"\\} ${duration}$`, "mu"))
  }
  assert.throws(() => renderLiveAdminSmokeMetrics({
    checkedAt: 1,
    durationSeconds: 0,
    success: false,
    lastSuccessTimestamp: 0,
    failureCode: "suite_failed",
    steps: [{ name: "student_search_42", success: true, durationSeconds: 1 }],
  }), /bounded vocabulary/u)
})

test("live systemd units pin production, use the live-only metric file and schedule separately from test", () => {
  const service = fs.readFileSync(path.resolve("ops/monitoring/systemd/sis-keepalive-nightly-smoke-live.service"), "utf8")
  const timer = fs.readFileSync(path.resolve("ops/monitoring/systemd/sis-keepalive-nightly-smoke-live.timer"), "utf8")
  assert.match(service, /^Environment=SIS_ENV_FILE=\.env$/mu)
  assert.match(service, /^Environment=DOTENV_CONFIG_PATH=\.env$/mu)
  assert.match(service, /^Environment=NODE_ENV=production$/mu)
  assert.match(service, /^Environment=SIS_LIVE_SMOKE_ENABLED=1$/mu)
  assert.match(service, /^ExecStart=.* tools\/run-live-admin-smoke\.mjs$/mu)
  assert.doesNotMatch(service, /--env-file/u)
  assert.match(timer, /^OnCalendar=\*-\*-\* 04:30:00$/mu)
  assert.match(timer, /^Unit=sis-keepalive-nightly-smoke-live\.service$/mu)
})

test("live admin dashboard displays the dedicated read-only smoke metrics", () => {
  const dashboard = JSON.parse(fs.readFileSync(path.resolve("ops/monitoring/grafana/dashboards/live-admin-mirror-overview.json"), "utf8"))
  const smokePanel = dashboard.panels.find((panel) => panel.id === 23)
  assert.equal(smokePanel?.title, "Nightly read-only admin smoke")
  assert.ok(smokePanel.targets.some((target) => target.expr === 'sis_live_admin_smoke_success{environment="live"}'))
  assert.ok(smokePanel.targets.some((target) => target.expr === 'time() - sis_live_admin_smoke_last_check_timestamp_seconds{environment="live"}'))
})
