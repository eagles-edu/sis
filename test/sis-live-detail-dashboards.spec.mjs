import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const DASHBOARDS = path.join(ROOT, "ops/monitoring/grafana/dashboards")

function readDashboard(filename) {
  return JSON.parse(fs.readFileSync(path.join(DASHBOARDS, filename), "utf8"))
}

test("SIS Live detail dashboards use concise titles and retain described panels", () => {
  const expectedTitles = new Map([
    ["sis-live-edge.json", new Map([
      [1, "01 · Web services"], [2, "02 · Admin page"], [3, "03 · Nginx config"],
      [4, "04 · Admin vhost req/s"], [5, "05 · Admin response time"], [6, "06 · Portal HTTP results"],
      [7, "07 · Admin vhost requests"], [8, "08 · Portal HTTP errors"], [9, "09 · OLS exporter"],
      [10, "10 · OLS scrape failures · 5m"],
    ])],
    ["sis-live-portals.json", new Map([
      [1, "01 · Admin requests"], [2, "02 · Parent requests"], [3, "03 · Student requests"],
      [4, "04 · Admin auth guard"], [5, "05 · Exercise API"], [6, "06 · Visitors · 24h"],
      [7, "07 · Admin response time"], [8, "08 · Admin logins by hour"], [9, "09 · Browser mix"],
      [10, "10 · Device mix"], [11, "11 · Median visit span"], [12, "12 · Single-request visits"],
      [13, "13 · Log coverage"], [14, "08 · Parent logins by hour"], [15, "08 · Student logins by hour"],
      [16, "14 · Dates available · $weekday"],
    ])],
    ["sis-live-workflows.json", new Map([
      [1, "01 · Student News HTTP results"], [2, "02 · Dictionary sources"], [3, "03 · Moodle health"],
      [4, "04 · Moodle check time"], [5, "05 · Exercise API"], [6, "06 · Grammar URL requests"],
      [7, "07 · Dictionary check time"], [8, "08 · Exercise + Moodle requests"], [9, "09 · New Words HTTP results"],
    ])],
  ])

  for (const [filename, expected] of expectedTitles) {
    const dashboard = readDashboard(filename)
    const actual = new Map(dashboard.panels.map(({ id, title }) => [id, title]))
    assert.deepEqual(actual, expected, `${filename} panel titles`)
    assert.ok(dashboard.panels.every(({ title }) => title.length <= 32), `${filename} titles stay concise`)
    assert.ok(dashboard.panels.every(({ description }) => typeof description === "string" && description.trim()), `${filename} keeps detailed descriptions`)
  }
})

test("SIS Live nightly report keeps concise cards and trend headings", () => {
  const dashboard = readDashboard("live-nightly-subsystem-report.json")
  const expectedCheckNames = [
    "Admin page", "SIS API", "Auth guard", "SIS runtime", "Postgres container", "Postgres query",
    "Redis app", "Redis sessions", "Redis cache", "Grade feed", "CMUdict", "MW Collegiate",
    "MW Learner's", "LanguageTool 1", "LanguageTool 2", "Email", "Google Forms key",
    "Moodle health", "IELTS health", "Vendor monitor",
  ]
  const expectedTrendNames = [
    "Admin page · daily", "SIS API · daily", "Auth guard · daily", "SIS runtime · daily",
    "Postgres container · daily", "Postgres query · daily", "Redis app · daily", "Redis sessions · daily",
    "Redis cache · daily", "Grade feed · daily", "CMUdict · daily", "MW Collegiate · daily",
    "MW Learner's · daily", "LanguageTool 1 · daily", "LanguageTool 2 · daily", "Email · daily",
    "Google Forms key · daily", "Moodle health · daily", "IELTS · daily", "Vendor monitor · daily",
  ]
  const checkPanels = dashboard.panels.filter(({ id }) => id >= 2 && id <= 59 && id % 3 === 2)
  const trendPanels = dashboard.panels.filter(({ id }) => id >= 4 && id <= 61 && id % 3 === 1)
  assert.deepEqual(checkPanels.map(({ title }) => title), expectedCheckNames)
  assert.deepEqual(trendPanels.map(({ title }) => title), expectedTrendNames)
  assert.ok(dashboard.panels.every(({ title }) => title.length <= 32), "all report titles fit the concise-label limit")
  assert.ok(checkPanels.every(({ description }) => typeof description === "string" && description.trim()), "compact cards retain detailed descriptions")
})
