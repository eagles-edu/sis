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

export function renderLiveAdminSmokeMetrics({ checkedAt, durationSeconds, success, lastSuccessTimestamp, failureCode }) {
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

async function inspectPage(page) {
  let response
  try {
    const probe = LIVE_READ_ONLY_PROBES[0]
    response = await page.goto(`${BASE_URL}${probe.path}`, { waitUntil: "domcontentloaded", timeout: 20000 })
  } catch (error) {
    if (error?.name === "TimeoutError") return { success: false, failureCode: "timeout", probe: "admin-page", status: 0 }
    return { success: false, failureCode: "dependency_unavailable", probe: "admin-page", status: 0 }
  }
  const status = response?.status() || 0
  const contentType = response?.headers()["content-type"] || ""
  const title = await page.title().catch(() => "")
  const pageText = await page.locator("body").innerText({ timeout: 5000 }).catch(() => "")
  const probe = LIVE_READ_ONLY_PROBES[0]
  const classification = classifyLiveProbe({ status, contentType, body: pageText, expectedStatus: probe.expectedStatus })
  if (!classification.success) return { ...classification, probe: probe.name, status }
  if (!title.trim() || !/admin|login/iu.test(`${title} ${pageText.slice(0, 3000)}`)) {
    return { success: false, failureCode: "suite_failed", probe: probe.name, status }
  }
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
}

async function runProbes(environment) {
  const executablePath = resolveLiveChromiumExecutablePath(environment)
  if (!executablePath) return { success: false, failureCode: "configuration_invalid", probe: "chromium", status: 0 }
  let browser
  try {
    browser = await chromium.launch({ headless: true, executablePath })
    const context = await browser.newContext({ serviceWorkers: "block" })
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    const pageResult = await inspectPage(page)
    return pageResult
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
  let result
  try {
    result = await runProbes(environment)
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
