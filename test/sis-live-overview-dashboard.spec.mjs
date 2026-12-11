import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const DASHBOARD_PATH = path.join(ROOT, "ops/monitoring/grafana/dashboards/sis-live-overview.json")

test("SIS Live Overview uses concise names on cards and titles that clip at mobile width", () => {
  const dashboard = JSON.parse(fs.readFileSync(DASHBOARD_PATH, "utf8"))
  const shortenedPanelTitles = new Map([
    [1, "01 · /admin"],
    [2, "02 · Exercise"],
    [3, "03 · SIS API"],
    [4, "04 · Postgres"],
    [5, "05 · Redis"],
    [6, "06 · Smoke"],
    [7, "07 · Admin availability"],
    [8, "08 · Student-record writes"],
    [9, "09 · Student-write time"],
    [10, "10 · Host CPU and memory"],
    [11, "11 · Alerts sent · 24h"],
    [12, "12 · Alert failures · 24h"],
    [13, "13 · Firing alerts"],
    [14, "14 · Alertmanager status"],
    [15, "15 · Portal traffic and errors"],
  ])
  const affectedPanels = dashboard.panels
    .filter((panel) => shortenedPanelTitles.has(panel.id))
    .sort((left, right) => left.id - right.id)

  assert.deepEqual(affectedPanels.map(({ id, title }) => [id, title]), [...shortenedPanelTitles])
  assert.ok(affectedPanels.every((panel) => panel.description.trim().length > 0), "short titles must retain their detailed signal descriptions")
})
