import assert from "node:assert/strict"
import test from "node:test"
import { JSDOM } from "jsdom"

const { initReportSettingsIsland } = await import(
  "../web-asset/admin/report-settings-island.mjs"
)

test("report settings island wires import, settings, and report controls", async () => {
  const dom = new JSDOM(
    `<!doctype html>
      <html>
        <body>
          <button id="importBtn" type="button"></button>
          <button id="importTemplateBtn" type="button"></button>
          <button id="moodleRosterExcelBtn" type="button"></button>
          <button id="moodleRosterCsvBtn" type="button"></button>
          <button id="moodleRosterFixesBtn" type="button"></button>
          <input id="moodleFallbackPasswordEnabled" type="checkbox">
          <input id="moodleFallbackPassword" type="text" disabled>
          <button id="settingsSaveBtn" type="button"></button>
          <button id="settingsResetBtn" type="button"></button>
          <button id="reportSaveBtn" type="button"></button>
          <button id="reportGenerateBtn" type="button"></button>
          <button id="reportCardBtn" type="button"></button>
          <button id="reportClearBtn" type="button"></button>
          <select id="reportSortField"><option value="generatedAt">Generated</option></select>
          <button id="reportSortDirBtn" type="button"></button>
          <input id="reportDataSearch" type="search">
          <button id="reportArchiveToggleBtn" type="button"></button>
          <button id="reportExportXlsxBtn" type="button"></button>
          <button id="reportPrintPdfBtn" type="button"></button>
        </body>
      </html>`,
    { pretendToBeVisual: true, url: "http://127.0.0.1/" },
  )

  const events = []
  initReportSettingsIsland({
    document: dom.window.document,
    onImportSpreadsheet() {
      events.push("import")
    },
    onImportTemplate() {
      events.push("import-template")
    },
    onMoodleExcelExport() {
      events.push("moodle-excel")
    },
    onMoodleCsvExport() {
      events.push("moodle-csv")
    },
    onMoodleFixesExport() {
      events.push("moodle-fixes")
    },
    onSettingsSave() {
      events.push("settings-save")
    },
    onSettingsReset() {
      events.push("settings-reset")
    },
    onReportSave() {
      events.push("report-save")
    },
    onReportGenerate() {
      events.push("report-generate")
    },
    onReportCard() {
      events.push("report-card")
    },
    onReportClear() {
      events.push("report-clear")
    },
    onReportSortFieldChange(value) {
      events.push(["sort-field", value])
    },
    onReportSortDirToggle() {
      events.push("sort-dir")
    },
    onReportDataSearchInput(value) {
      events.push(["search", value])
    },
    onReportArchiveToggle() {
      events.push("archive")
    },
    onReportExportXlsx() {
      events.push("export")
    },
    onReportPrintPdf() {
      events.push("print")
    },
  })

  const document = dom.window.document
  const fallbackToggle = document.getElementById("moodleFallbackPasswordEnabled")
  const fallbackPassword = document.getElementById("moodleFallbackPassword")
  fallbackToggle.checked = true
  fallbackToggle.dispatchEvent(new dom.window.Event("change", { bubbles: true }))
  assert.equal(fallbackPassword.disabled, false)
  fallbackPassword.value = "temporary-test-password"
  fallbackToggle.checked = false
  fallbackToggle.dispatchEvent(new dom.window.Event("change", { bubbles: true }))
  assert.equal(fallbackPassword.disabled, true)
  assert.equal(fallbackPassword.value, "")
  document.getElementById("importBtn").click()
  document.getElementById("importTemplateBtn").click()
  document.getElementById("moodleRosterExcelBtn").click()
  document.getElementById("moodleRosterCsvBtn").click()
  document.getElementById("moodleRosterFixesBtn").click()
  document.getElementById("settingsSaveBtn").click()
  document.getElementById("settingsResetBtn").click()
  document.getElementById("reportSaveBtn").click()
  document.getElementById("reportGenerateBtn").click()
  document.getElementById("reportCardBtn").click()
  document.getElementById("reportClearBtn").click()
  document.getElementById("reportSortField").dispatchEvent(
    new dom.window.Event("change", { bubbles: true }),
  )
  document.getElementById("reportSortDirBtn").click()
  document.getElementById("reportDataSearch").value = "science"
  document.getElementById("reportDataSearch").dispatchEvent(
    new dom.window.Event("input", { bubbles: true }),
  )
  document.getElementById("reportArchiveToggleBtn").click()
  document.getElementById("reportExportXlsxBtn").click()
  document.getElementById("reportPrintPdfBtn").click()

  assert.deepEqual(events, [
    "import",
    "import-template",
    "moodle-excel",
    "moodle-csv",
    "moodle-fixes",
    "settings-save",
    "settings-reset",
    "report-save",
    "report-generate",
    "report-card",
    "report-clear",
    ["sort-field", "generatedAt"],
    "sort-dir",
    ["search", "science"],
    "archive",
    "export",
    "print",
  ])

  dom.window.close()
})
