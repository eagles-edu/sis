import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { chromium } from "playwright"

const ROOT = process.cwd()
const BASE_URL = "https://admin.eagles.edu.vn"
const METRICS_FILE = path.join(ROOT, "runtime-data/prometheus/sis-live-admin-smoke.prom")
const CHROMIUM_CANDIDATES = Object.freeze([
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome-stable",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium-browser",
  "/usr/bin/chromium",
])

export const LIVE_READ_ONLY_PROBES = Object.freeze([
  Object.freeze({ name: "admin-page", path: "/admin", method: "GET", expectedStatus: 200, kind: "html" }),
])

// Bounded step vocabulary for sis_live_admin_smoke_step_* metrics; steps that never run report 0.
export const LIVE_SMOKE_STEPS = Object.freeze([
  "browser_launch",
  "admin_page_navigation",
  "admin_page_content",
  "login_form_render",
])

const FAILURE_CODES = new Set([
  "none",
  "suite_failed",
  "dependency_unavailable",
  "configuration_invalid",
  "edge_block",
  "edge_challenge",
  "timeout",
])

export function assertLiveEnvironment(environment = process.env) {
  if (
    String(environment.NODE_ENV || "").trim() !== "production" ||
    String(environment.SIS_ENV_FILE || "").trim() !== ".env" ||
    String(environment.DOTENV_CONFIG_PATH || "").trim() !== ".env" ||
    String(environment.SIS_LIVE_SMOKE_ENABLED || "").trim() !== "1"
  ) throw new Error("Live admin smoke requires the explicit live environment")
}

export function classifyLiveProbe({ status, contentType = "", body = "", expectedStatus }) {
  const bodyText = String(body)
  if (/bot detection|verify you are human|one.?shield challenge|attention required/iu.test(bodyText)) {
    return { success: false, failureCode: "edge_challenge" }
  }
  if (status === 403 || status === 429) return { success: false, failureCode: "edge_block" }
  if (status >= 500) return { success: false, failureCode: "dependency_unavailable" }
  if (status !== expectedStatus) return { success: false, failureCode: "suite_failed" }
  if (String(contentType).includes("text/html") && /bot detection/iu.test(bodyText)) {
    return { success: false, failureCode: "edge_challenge" }
  }
  return { success: true, failureCode: "none" }
}

function executableFile(filePath) {
  if (!filePath) return false
  try {
    fs.accessSync(filePath, fs.constants.X_OK)
    return fs.statSync(filePath).isFile()
  } catch {
    return false
  }
}

export function resolveLiveChromiumExecutablePath(environment = process.env) {
  return [
    environment.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    environment.CHROME_PATH,
    ...CHROMIUM_CANDIDATES.slice(2),
  ].find(executableFile) || ""
}

function previousLastSuccess(metricsFile) {
  if (!fs.existsSync(metricsFile)) return 0
  const contents = fs.readFileSync(metricsFile, "utf8")
  const match = contents.match(/^sis_live_admin_smoke_last_success_timestamp_seconds\{environment="live"\} ([0-9]+(?:\.[0-9]+)?)$/mu)
  return match ? Number(match[1]) : 0
}

function metricNumber(value) {
  const number = Number(value)
  if (!Number.isFinite(number) || number < 0) throw new TypeError("Metric values must be finite non-negative numbers")
  return number.toFixed(6)
}

function renderStepMetrics(steps) {
  const recorded = new Map()
  for (const step of steps) {
    if (!LIVE_SMOKE_STEPS.includes(step.name)) throw new TypeError("Live admin smoke step is not in the bounded vocabulary")
    recorded.set(step.name, step)
  }
  const successLines = []
  const durationLines = []
  for (const name of LIVE_SMOKE_STEPS) {
    const step = recorded.get(name)
    const labels = `environment="live",step="${name}"`
    successLines.push(`sis_live_admin_smoke_step_success{${labels}} ${step?.success ? 1 : 0}`)
    durationLines.push(`sis_live_admin_smoke_step_duration_seconds{${labels}} ${metricNumber(step?.durationSeconds ?? 0)}`)
  }
  return [
    "# HELP sis_live_admin_smoke_step_success Whether each live admin smoke step passed in the latest run (0 when failed or skipped).",
    "# TYPE sis_live_admin_smoke_step_success gauge",
    ...successLines,
    "# HELP sis_live_admin_smoke_step_duration_seconds Duration of each live admin smoke step in the latest run.",
    "# TYPE sis_live_admin_smoke_step_duration_seconds gauge",
    ...durationLines,
  ]
}

export function renderLiveAdminSmokeMetrics({ checkedAt, durationSeconds, success, lastSuccessTimestamp, failureCode, steps = [] }) {
  const code = success ? "none" : String(failureCode || "suite_failed")
  if (!FAILURE_CODES.has(code)) throw new TypeError("Live admin smoke failure code is not in the bounded vocabulary")
  const labels = 'environment="live"'
  return [
    "# HELP sis_live_admin_smoke_success Whether the latest live admin read-only edge smoke passed.",
    "# TYPE sis_live_admin_smoke_success gauge",
    `sis_live_admin_smoke_success{${labels}} ${success ? 1 : 0}`,
    "# HELP sis_live_admin_smoke_last_check_timestamp_seconds Unix timestamp of the latest live admin smoke run.",
    "# TYPE sis_live_admin_smoke_last_check_timestamp_seconds gauge",
    `sis_live_admin_smoke_last_check_timestamp_seconds{${labels}} ${metricNumber(checkedAt)}`,
    "# HELP sis_live_admin_smoke_last_success_timestamp_seconds Unix timestamp of the latest successful live admin smoke run.",
    "# TYPE sis_live_admin_smoke_last_success_timestamp_seconds gauge",
    `sis_live_admin_smoke_last_success_timestamp_seconds{${labels}} ${metricNumber(lastSuccessTimestamp)}`,
    "# HELP sis_live_admin_smoke_duration_seconds Duration of the latest live admin smoke run.",
    "# TYPE sis_live_admin_smoke_duration_seconds gauge",
    `sis_live_admin_smoke_duration_seconds{${labels}} ${metricNumber(durationSeconds)}`,
    "# HELP sis_live_admin_smoke_failure_info Bounded failure category for the latest live admin smoke run.",
    "# TYPE sis_live_admin_smoke_failure_info gauge",
    `sis_live_admin_smoke_failure_info{${labels},code="${code}"} 1`,
    ...renderStepMetrics(steps),
    "",
  ].join("\n")
}

function writeMetricsAtomically(metricsFile, contents) {
  const directory = path.dirname(metricsFile)
  fs.mkdirSync(directory, { recursive: true, mode: 0o750 })
  const temporaryFile = `${metricsFile}.${process.pid}.${Date.now()}.tmp`
  try {
    fs.writeFileSync(temporaryFile, contents, { encoding: "utf8", flag: "wx", mode: 0o644 })
    fs.renameSync(temporaryFile, metricsFile)
  } catch (error) {
    fs.rmSync(temporaryFile, { force: true })
    throw error
  }
}

function elapsedSeconds(startedAt) {
  return Math.max(0, (performance.now() - startedAt) / 1000)
}

async function runStep(steps, name, action) {
  const startedAt = performance.now()
  let outcome
  try {
    outcome = await action()
  } catch (error) {
    steps.push({ name, success: false, durationSeconds: elapsedSeconds(startedAt) })
    throw error
  }
  steps.push({ name, success: outcome.success, durationSeconds: elapsedSeconds(startedAt) })
  return outcome
}

async function inspectPage(page, steps) {
  const probe = LIVE_READ_ONLY_PROBES[0]
  let response
  const navigation = await runStep(steps, "admin_page_navigation", async () => {
    try {
      response = await page.goto(`${BASE_URL}${probe.path}`, { waitUntil: "domcontentloaded", timeout: 20000 })
      return { success: true }
    } catch (error) {
      const failureCode = error?.name === "TimeoutError" ? "timeout" : "dependency_unavailable"
      return { success: false, failureCode, probe: probe.name, status: 0 }
    }
  })
  if (!navigation.success) return navigation
  const status = response?.status() || 0
  const contentType = response?.headers()["content-type"] || ""
  const content = await runStep(steps, "admin_page_content", async () => {
    const title = await page.title().catch(() => "")
    const pageText = await page.locator("body").innerText({ timeout: 5000 }).catch(() => "")
    const classification = classifyLiveProbe({ status, contentType, body: pageText, expectedStatus: probe.expectedStatus })
    if (!classification.success) return { ...classification, probe: probe.name, status }
    if (!title.trim() || !/admin|login/iu.test(`${title} ${pageText.slice(0, 3000)}`)) {
      return { success: false, failureCode: "suite_failed", probe: probe.name, status }
    }
    return { success: true, failureCode: "none", probe: probe.name, status }
  })
  if (!content.success) return content
  return runStep(steps, "login_form_render", async () => {
    const loginHeading = await page.locator("#authPanel h1").textContent().catch(() => "")
    const stylesheetCount = await page.locator('link[rel="stylesheet"]').evaluateAll((links) => links.filter((link) => Boolean(link.sheet)).length).catch(() => 0)
    const formVisible = await page.locator("#loginForm").isVisible().catch(() => false)
    const usernameVisible = await page.locator("#loginUser").isVisible().catch(() => false)
    const passwordVisible = await page.locator("#loginPass").isVisible().catch(() => false)
    const loginFormReady = /Administration Login/u.test(loginHeading || "") &&
      stylesheetCount > 0 &&
      formVisible &&
      await page.locator("#loginUser").count() === 1 &&
      await page.locator("#loginPass").count() === 1 &&
      usernameVisible &&
      passwordVisible
    if (!loginFormReady) return { success: false, failureCode: "suite_failed", probe: "admin-login-form", status }
    return { success: true, failureCode: "none", probe: probe.name, status }
  })
}

async function runProbes(environment, steps) {
  const executablePath = resolveLiveChromiumExecutablePath(environment)
  if (!executablePath) return { success: false, failureCode: "configuration_invalid", probe: "chromium", status: 0 }
  let browser
  try {
    let page
    await runStep(steps, "browser_launch", async () => {
      browser = await chromium.launch({ headless: true, executablePath })
      const context = await browser.newContext({ serviceWorkers: "block" })
      page = await context.newPage()
      page.setDefaultTimeout(10000)
      return { success: true }
    })
    return await inspectPage(page, steps)
  } catch (error) {
    if (error?.name === "TimeoutError") return { success: false, failureCode: "timeout", probe: "browser", status: 0 }
    return { success: false, failureCode: "dependency_unavailable", probe: "browser", status: 0 }
  } finally {
    if (browser) await browser.close().catch(() => {})
  }
}

export async function runLiveAdminSmoke({ environment = process.env, metricsFile = METRICS_FILE, now = () => Date.now() } = {}) {
  assertLiveEnvironment(environment)
  const startedAt = performance.now()
  const checkedAt = now() / 1000
  const steps = []
  let result
  try {
    result = await runProbes(environment, steps)
  } catch {
    result = { success: false, failureCode: "suite_failed", probe: "runner", status: 0 }
  }
  const durationSeconds = Math.max(0, (performance.now() - startedAt) / 1000)
  const lastSuccessTimestamp = result.success ? checkedAt : previousLastSuccess(metricsFile)
  writeMetricsAtomically(metricsFile, renderLiveAdminSmokeMetrics({
    checkedAt,
    durationSeconds,
    success: result.success,
    lastSuccessTimestamp,
    failureCode: result.failureCode,
    steps,
  }))
  process.stdout.write(`live admin read-only smoke ${result.success ? "passed" : `failed (${result.failureCode} at ${result.probe})`}; probes=${result.success ? LIVE_READ_ONLY_PROBES.length : result.probe}; status=${result.status}; ${durationSeconds.toFixed(1)}s\n`)
  return result.success
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    process.exitCode = await runLiveAdminSmoke() ? 0 : 1
  } catch {
    process.stderr.write("live admin smoke refused: environment configuration invalid\n")
    process.exitCode = 2
  }
}
