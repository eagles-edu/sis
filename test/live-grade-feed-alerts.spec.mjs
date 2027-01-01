import assert from "node:assert/strict"
import fs from "node:fs"
import test from "node:test"

const alertRules = fs.readFileSync(new URL("../ops/monitoring/alerts.yml", import.meta.url), "utf8")

test("live grade-feed aggregate outage and missing samples have an alert", () => {
  assert.match(alertRules, /alert: LiveGradeFeedAggregateUnavailable\s+expr: absent\(sis_grade_feed_readonly_data_available\{environment="live"\}\) or sis_grade_feed_readonly_data_available\{environment="live"\} == 0/u)
  assert.match(alertRules, /alert: LiveGradeFeedAggregateUnavailable[\s\S]*?for: 2m[\s\S]*?environment: live/u)
})
