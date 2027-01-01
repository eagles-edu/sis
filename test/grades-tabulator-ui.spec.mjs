import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import test from "node:test"
import { JSDOM } from "jsdom"

const TABULATOR_HTML_PATH = path.resolve(process.cwd(), "web-asset/admin/grades-tabulator.html")
const TABULATOR_JS = fs.readFileSync(path.resolve(process.cwd(), "web-asset/admin/grades-tabulator.js"), "utf8")
const TABULATOR_HTML = fs
  .readFileSync(TABULATOR_HTML_PATH, "utf8")
  .replace(/<script src="\/web-asset\/shared\/portal-theme-state\.js"><\/script>\s*/i, "")
  .replace(/<script src="\/web-asset\/shared\/portal-(?:action-feedback|preferences|password-visibility|navigation)\.js"><\/script>\s*/gi, "")
  .replace(/<link[^>]*tabulator\.min\.css[^>]*>\s*/ig, "")
  .replace(/<link rel="stylesheet" href="\.\.\/vendor\/tabulatorz\/tabulator\.min\.css">\s*/i, "")
  .replace(/<link rel="stylesheet" href="\/web-asset\/vendor\/tabulatorz\/tabulator\.min\.css">\s*/i, "")
  .replace(/<link[^>]*portal-theme\.min\.css[^>]*>\s*/i, "")
  .replace(/<script src="\.\.\/vendor\/tabulatorz\/tabulator\.min\.js"><\/script>\s*/i, "")
  .replace(/<script src="\/web-asset\/vendor\/tabulatorz\/tabulator\.min\.js"><\/script>\s*/i, "")
  .replace(/<script src="\/web-asset\/shared\/portal-environment\.js"><\/script>\s*/i, "")
  .replace(/<script src="\/web-asset\/admin\/admin-b612-mono-loader\.js"[^>]*><\/script>\s*/i, "")
  .replace(/<link rel="stylesheet" href="\/web-asset\/admin\/grades-tabulator\.min\.css">\s*/i, "")
  .replace(/<script src="\/web-asset\/admin\/grades-tabulator\.min\.js"><\/script>/i, () => `<script>${TABULATOR_JS}</script>`)
const SHARED_THEME_PATH = path.resolve(process.cwd(), "web-asset/shared/portal-theme.min.css")
const SHARED_THEME = fs.readFileSync(SHARED_THEME_PATH, "utf8")
const TABULATOR_HTML_FOR_TEST = TABULATOR_HTML.replace("</head>", `<style>${SHARED_THEME}</style></head>`)
const TABULATOR_UI_PREFS_KEY = "sis.grades-tabulator.ui-prefs.v1"
const ADMIN_UI_SETTINGS_KEY = "sis.admin.uiSettings"

function selectHasCurrentOption(selectEl) {
  if (!selectEl || typeof selectEl !== "object" || !("options" in selectEl)) return false
  return Array.from(selectEl.options).some((entry) => String(entry.value) === "2026-2027")
}

function jsonResponse(status, payload = {}) {
  return {
    status,
    ok: status >= 200 && status < 300,
    async json() {
      return payload
    },
  }
}

async function waitFor(assertion, timeoutMs = 1800) {
  const startedAt = Date.now()
  while (Date.now() - startedAt < timeoutMs) {
    try {
      assertion()
      return
    } catch (error) {
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
  }
  assertion()
}

function makeTabulatorFetchHandler({
  authenticated = true,
  gradeRecords,
  settingsSchoolYear = "2026-2027",
  settingsSchoolName = "",
  settingsMultiSchool = false,
  profileSchoolName = "Main",
  settingsMeta = null,
} = {}) {
  const records = Array.isArray(gradeRecords) && gradeRecords.length
    ? gradeRecords
    : [
        {
          id: "grade-1",
          assignmentName: "Quiz 1",
          dueAt: "2026-03-03T00:00:00.000Z",
          submittedAt: "2026-03-04T00:00:00.000Z",
          score: 8,
          maxScore: 10,
          homeworkCompleted: true,
          homeworkOnTime: false,
          schoolYear: "2026-2027",
          quarter: "q1",
        },
      ]

  return async (resource, init = {}) => {
    const urlText =
      typeof resource === "string"
        ? resource
        : resource && typeof resource === "object" && "url" in resource
          ? String(resource.url)
          : ""
    const parsed = new URL(urlText, "http://127.0.0.1")
    const pathname = parsed.pathname
    const method = String(init.method || "GET").toUpperCase()

    if (pathname === "/api/admin/auth/me" && method === "GET") {
      if (!authenticated) return jsonResponse(401, { error: "Unauthorized" })
      return jsonResponse(200, {
        authenticated: true,
        user: { username: "admin", role: "admin" },
      })
    }

    if (pathname === "/api/admin/settings/ui" && method === "GET") {
      return jsonResponse(200, {
        uiSettings: {
          schoolProfile: {
            schoolName: settingsSchoolName,
          },
          multiSchool: settingsMultiSchool,
          schoolSetup: {
            schoolYear: settingsSchoolYear,
            startDate: "2026-08-10",
            endDate: "2027-05-28",
            quarters: [
              { quarter: "q1", startDate: "2026-08-10", endDate: "2026-10-31" },
              { quarter: "q2", startDate: "2026-11-01", endDate: "2027-01-31" },
              { quarter: "q3", startDate: "2027-02-01", endDate: "2027-03-31" },
              { quarter: "q4", startDate: "2027-04-01", endDate: "2027-05-28" },
            ],
          },
        },
        meta: settingsMeta || {
          schoolSetupStoredQuarterCount: 4,
          schoolSetupStoredQuartersPresent: true,
          schoolSetupStoredQuartersMissing: false,
        },
      })
    }

    if (pathname === "/api/admin/students" && method === "GET") {
      return jsonResponse(200, {
        items: [
          {
            id: "student-1",
            counts: { gradeRecords: 1 },
          },
        ],
      })
    }

    if (pathname === "/api/admin/students/student-1" && method === "GET") {
      return jsonResponse(200, {
        student: {
          id: "student-1",
          eaglesId: "SIS-001",
          profile: {
            englishName: "Starter Student",
            currentGrade: "Pre-A1 Starters",
            ...(profileSchoolName ? { schoolName: profileSchoolName } : {}),
          },
          gradeRecords: records,
        },
      })
    }

    return jsonResponse(404, { error: "Not found" })
  }
}

async function createTabulatorDom(fetchHandler, url, options = {}) {
  const dom = new JSDOM(TABULATOR_HTML_FOR_TEST, {
    runScripts: "dangerously",
    resources: "usable",
    pretendToBeVisual: true,
    url,
    beforeParse(window) {
      if (typeof options.beforeParse === "function") options.beforeParse(window)
      window.fetch = (resource, init = {}) => fetchHandler(resource, init)
    },
  })
  await new Promise((resolve) => setTimeout(resolve, 35))
  return dom
}

test("tabulator query filters override persisted preferences for school-year and quarter", async () => {
  const dom = await createTabulatorDom(
    makeTabulatorFetchHandler({ authenticated: true }),
    "http://127.0.0.1/web-asset/admin/grades-tabulator.html?apiOrigin=http://127.0.0.1&currentSchoolYear=2026-2027&schoolYear=2026-2027&period=quarter&quarter=q1",
    {
      beforeParse(window) {
        window.localStorage.setItem(
          TABULATOR_UI_PREFS_KEY,
          JSON.stringify({
            filters: {
              period: "quarter",
              schoolYear: "2024-2025",
              quarter: "q3",
            },
          }),
        )
      },
    },
  )

  await waitFor(() => {
    const statusText = String(dom.window.document.getElementById("statusLine")?.textContent || "")
    assert.match(statusText, /SIS load complete/i)
  }, 5000)

  const document = dom.window.document
  const schoolYearEl = document.getElementById("schoolYear")
  const quarterEl = document.getElementById("quarter")
  assert.ok(schoolYearEl instanceof dom.window.HTMLSelectElement)
  assert.ok(quarterEl instanceof dom.window.HTMLSelectElement)
  assert.equal(schoolYearEl.value, "2026-2027")
  assert.equal(quarterEl.value, "q1")
  assert.equal(
    Array.from(schoolYearEl.options).some((entry) => String(entry.value) === "2026-2027"),
    true,
  )
  assert.equal(selectHasCurrentOption(schoolYearEl), true)
  assert.equal(
    document.querySelector('[data-period="quarter"]')?.classList.contains("is-active"),
    true,
  )

  dom.window.close()
})

test("single-school tabulator keeps grades when profile school names are blank", async () => {
  const dom = await createTabulatorDom(
    makeTabulatorFetchHandler({
      authenticated: true,
      settingsSchoolName: "The Eagles Club",
      profileSchoolName: "",
    }),
    "http://127.0.0.1/web-asset/admin/grades-tabulator.html?apiOrigin=http://127.0.0.1&schoolYear=2026-2027&period=sytd",
  )

  await waitFor(() => {
    const statusText = String(dom.window.document.getElementById("statusLine")?.textContent || "")
    assert.match(statusText, /SIS load complete/i)
  }, 5000)

  const document = dom.window.document
  assert.equal(String(document.getElementById("metricRows")?.textContent || ""), "1")
  assert.equal(String(document.getElementById("schoolFilter")?.value || ""), "The Eagles Club")
  assert.equal(
    Array.from(document.getElementById("classFilter")?.options || []).some((entry) => entry.textContent === "Pre-A1 Starters"),
    true,
  )

  dom.window.close()
})

test("tabulator reports failed student detail requests as incomplete", async () => {
  const baseHandler = makeTabulatorFetchHandler({ authenticated: true })
  const fetchHandler = async (resource, init = {}) => {
    const urlText = typeof resource === "string" ? resource : String(resource?.url || "")
    if (new URL(urlText, "http://127.0.0.1").pathname === "/api/admin/students/student-1") {
      return jsonResponse(503, { error: "Student detail unavailable" })
    }
    return baseHandler(resource, init)
  }
  const dom = await createTabulatorDom(
    fetchHandler,
    "http://127.0.0.1/web-asset/admin/grades-tabulator.html?apiOrigin=http://127.0.0.1",
  )

  await waitFor(() => {
    const statusText = String(dom.window.document.getElementById("statusLine")?.textContent || "")
    assert.match(statusText, /SIS load incomplete/i)
    assert.match(statusText, /1 student detail request failed/i)
  }, 5000)

  assert.equal(dom.window.document.getElementById("statusLine")?.classList.contains("is-error"), true)
  dom.window.close()
})

test("tabulator warns when persisted quarter dates are missing and links to school setup", async () => {
  const dom = await createTabulatorDom(
    makeTabulatorFetchHandler({
      authenticated: true,
      settingsMeta: {
        schoolSetupStoredQuarterCount: 0,
        schoolSetupStoredQuartersPresent: false,
        schoolSetupStoredQuartersMissing: true,
      },
    }),
    "http://127.0.0.1/web-asset/admin/grades-tabulator.html?apiOrigin=http://127.0.0.1&currentSchoolYear=2026-2027&schoolYear=2026-2027&period=quarter&quarter=q1",
  )

  await waitFor(() => {
    const warning = dom.window.document.getElementById("schoolSetupWarning")
    assert.ok(warning && !warning.classList.contains("hidden"))
    assert.match(String(warning.textContent || warning.innerHTML || ""), /Quarter setup is incomplete or invalid/i)
    assert.match(String(warning.innerHTML || ""), /\/admin(?:\?apiOrigin=.*)?#schoolSetupPanel/i)
    const maintenance = dom.window.document.getElementById("gradeGrid")?.querySelector(".grade-grid-maintenance")
    assert.ok(maintenance)
    assert.ok(maintenance?.querySelector('img[src="/web-asset/shared/maintenance.svg"]'))
    assert.equal(Boolean(dom.window.document.querySelector(".tabulator")), false)
  }, 5000)

  dom.window.close()
})

test("tabulator warns when portal issue metadata flags setup issues", async () => {
  const dom = await createTabulatorDom(
    makeTabulatorFetchHandler({
      authenticated: true,
      settingsMeta: {
        schoolSetupStoredQuarterCount: 4,
        schoolSetupStoredQuartersPresent: true,
        schoolSetupStoredQuartersMissing: false,
        schoolSetupHasIssues: true,
      },
    }),
    "http://127.0.0.1/web-asset/admin/grades-tabulator.html?apiOrigin=http://127.0.0.1&currentSchoolYear=2026-2027&schoolYear=2026-2027&period=quarter&quarter=q1",
  )

  await waitFor(() => {
    const warning = dom.window.document.getElementById("schoolSetupWarning")
    assert.ok(warning && !warning.classList.contains("hidden"))
    assert.match(String(warning.textContent || warning.innerHTML || ""), /Quarter setup is incomplete or invalid/i)
    const maintenance = dom.window.document.getElementById("gradeGrid")?.querySelector(".grade-grid-maintenance")
    assert.ok(maintenance)
    assert.ok(maintenance?.querySelector('img[src="/web-asset/shared/maintenance.svg"]'))
    assert.equal(Boolean(dom.window.document.querySelector(".tabulator")), false)
  }, 5000)

  dom.window.close()
})

test("tabulator preserves an explicit quarter query even when matching rows are absent", async () => {
  const dom = await createTabulatorDom(
    makeTabulatorFetchHandler({
      authenticated: true,
      gradeRecords: [
        {
          id: "grade-1",
          assignmentName: "Quiz 1",
          dueAt: "2026-09-03T00:00:00.000Z",
          submittedAt: "2026-09-04T00:00:00.000Z",
          score: 8,
          maxScore: 10,
          homeworkCompleted: true,
          homeworkOnTime: true,
          schoolYear: "2026-2027",
          quarter: "q1",
        },
      ],
    }),
    "http://127.0.0.1/web-asset/admin/grades-tabulator.html?apiOrigin=http://127.0.0.1&currentSchoolYear=2026-2027&schoolYear=2026-2027&period=quarter&quarter=q3",
  )

  await waitFor(() => {
    const statusText = String(dom.window.document.getElementById("statusLine")?.textContent || "")
    assert.match(statusText, /SIS load complete/i)
  }, 5000)

  const document = dom.window.document
  const quarterEl = document.getElementById("quarter")
  assert.ok(quarterEl instanceof dom.window.HTMLSelectElement)
  assert.equal(quarterEl.value, "q3")

  dom.window.close()
})

test("tabulator seeds current school-year even when auth is required", async () => {
  const dom = await createTabulatorDom(
    makeTabulatorFetchHandler({ authenticated: false }),
    "http://127.0.0.1/web-asset/admin/grades-tabulator.html?apiOrigin=http://127.0.0.1&currentSchoolYear=2026-2027&schoolYear=2026-2027&period=quarter&quarter=q1",
  )

  await waitFor(() => {
    const statusText = String(dom.window.document.getElementById("statusLine")?.textContent || "")
    assert.match(statusText, /Login required/i)
  })

  const document = dom.window.document
  const schoolYearEl = document.getElementById("schoolYear")
  const quarterEl = document.getElementById("quarter")
  assert.ok(schoolYearEl instanceof dom.window.HTMLSelectElement)
  assert.ok(quarterEl instanceof dom.window.HTMLSelectElement)
  assert.equal(schoolYearEl.value, "2026-2027")
  assert.equal(quarterEl.value, "q1")
  assert.equal(
    Array.from(schoolYearEl.options).some((entry) => String(entry.value) === "2026-2027"),
    true,
  )
  assert.equal(selectHasCurrentOption(schoolYearEl), true)

  dom.window.close()
})

test("tabulator no-query load seeds current school-year over stale all preference", async () => {
  const dom = await createTabulatorDom(
    makeTabulatorFetchHandler({ authenticated: false }),
    "http://127.0.0.1/web-asset/admin/grades-tabulator.html?apiOrigin=http://127.0.0.1",
    {
      beforeParse(window) {
        window.localStorage.setItem(
          TABULATOR_UI_PREFS_KEY,
          JSON.stringify({
            filters: {
              period: "quarter",
              schoolYear: "all",
              quarter: "q3",
            },
          }),
        )
      },
    },
  )

  await waitFor(() => {
    const statusText = String(dom.window.document.getElementById("statusLine")?.textContent || "")
    assert.match(statusText, /Login required/i)
  })

  const document = dom.window.document
  const schoolYearEl = document.getElementById("schoolYear")
  assert.ok(schoolYearEl instanceof dom.window.HTMLSelectElement)
  assert.equal(schoolYearEl.value, "2026-2027")
  assert.equal(
    Array.from(schoolYearEl.options).some((entry) => String(entry.value) === "2026-2027"),
    true,
  )

  dom.window.close()
})

test("tabulator no-query load uses school setup year from local settings", async () => {
  const expectedSchoolYear = "2026-2027"
  const dom = await createTabulatorDom(
    makeTabulatorFetchHandler({ authenticated: false }),
    "http://127.0.0.1/web-asset/admin/grades-tabulator.html?apiOrigin=http://127.0.0.1",
    {
      beforeParse(window) {
        window.localStorage.setItem(
          ADMIN_UI_SETTINGS_KEY,
          JSON.stringify({
            schoolSetup: {
              schoolYear: expectedSchoolYear,
            },
          }),
        )
        window.localStorage.setItem(
          TABULATOR_UI_PREFS_KEY,
          JSON.stringify({
            filters: {
              period: "quarter",
              schoolYear: "all",
              quarter: "q1",
            },
          }),
        )
      },
    },
  )

  await waitFor(() => {
    const statusText = String(dom.window.document.getElementById("statusLine")?.textContent || "")
    assert.match(statusText, /Login required/i)
  })

  const document = dom.window.document
  const schoolYearEl = document.getElementById("schoolYear")
  assert.ok(schoolYearEl instanceof dom.window.HTMLSelectElement)
  assert.equal(schoolYearEl.value, "2026-2027")
  assert.equal(
    Array.from(schoolYearEl.options).some((entry) => String(entry.value) === "2026-2027"),
    true,
  )

  dom.window.close()
})

test("tabulator query schoolYear=current still resolves current school-year default", async () => {
  const dom = await createTabulatorDom(
    makeTabulatorFetchHandler({ authenticated: false }),
    "http://127.0.0.1/web-asset/admin/grades-tabulator.html?apiOrigin=http://127.0.0.1&period=quarter&schoolYear=current&quarter=q3",
  )

  await waitFor(() => {
    const statusText = String(dom.window.document.getElementById("statusLine")?.textContent || "")
    assert.match(statusText, /Login required/i)
  })

  const document = dom.window.document
  const schoolYearEl = document.getElementById("schoolYear")
  const quarterEl = document.getElementById("quarter")
  assert.ok(schoolYearEl instanceof dom.window.HTMLSelectElement)
  assert.ok(quarterEl instanceof dom.window.HTMLSelectElement)
  assert.equal(schoolYearEl.value, "2026-2027")
  assert.equal(quarterEl.value, "q3")
  assert.equal(
    Array.from(schoolYearEl.options).some((entry) => String(entry.value) === "2026-2027"),
    true,
  )
  assert.equal(selectHasCurrentOption(schoolYearEl), true)

  dom.window.close()
})

test("tabulator schoolYear=current quarter query preserves the explicit quarter", async () => {
  const expectedSchoolYear = "2026-2027"
  const dom = await createTabulatorDom(
    makeTabulatorFetchHandler({
      authenticated: true,
      settingsSchoolYear: expectedSchoolYear,
      gradeRecords: [
        {
          id: "grade-q1",
          assignmentName: "Q1 Quiz",
          dueAt: "2026-09-03T00:00:00.000Z",
          submittedAt: "2026-09-04T00:00:00.000Z",
          score: 8,
          maxScore: 10,
          homeworkCompleted: true,
          homeworkOnTime: true,
          schoolYear: expectedSchoolYear,
          quarter: "q1",
        },
        {
          id: "grade-q3",
          assignmentName: "Q3 Quiz",
          dueAt: "2027-03-03T00:00:00.000Z",
          submittedAt: "2027-03-04T00:00:00.000Z",
          score: 9,
          maxScore: 10,
          homeworkCompleted: true,
          homeworkOnTime: true,
          schoolYear: expectedSchoolYear,
          quarter: "q3",
        },
      ],
    }),
    "http://127.0.0.1/web-asset/admin/grades-tabulator.html?apiOrigin=http://127.0.0.1&period=quarter&schoolYear=current&quarter=q3",
    {
      beforeParse(window) {
        window.localStorage.setItem(
          ADMIN_UI_SETTINGS_KEY,
          JSON.stringify({
            schoolSetup: {
              schoolYear: expectedSchoolYear,
              startDate: "2026-08-10",
              endDate: "2027-05-28",
              quarters: [
                { quarter: "q1", startDate: "2026-08-10", endDate: "2026-10-31" },
                { quarter: "q2", startDate: "2026-11-01", endDate: "2027-01-31" },
                { quarter: "q3", startDate: "2027-02-01", endDate: "2027-03-31" },
                { quarter: "q4", startDate: "2027-04-01", endDate: "2027-05-28" },
              ],
            },
          }),
        )
      },
    },
  )

  await waitFor(() => {
    const statusText = String(dom.window.document.getElementById("statusLine")?.textContent || "")
    assert.match(statusText, /SIS load complete/i)
  }, 5000)

  const document = dom.window.document
  const schoolYearEl = document.getElementById("schoolYear")
  const quarterEl = document.getElementById("quarter")
  assert.ok(schoolYearEl instanceof dom.window.HTMLSelectElement)
  assert.ok(quarterEl instanceof dom.window.HTMLSelectElement)
  assert.equal(schoolYearEl.value, "2026-2027")
  assert.equal(quarterEl.value, "q3")
  assert.equal(selectHasCurrentOption(schoolYearEl), true)

  dom.window.close()
})

test("tabulator archive period keeps archive mode and excludes current school-year rows", async () => {
  const expectedSchoolYear = "2026-2027"
  const dom = await createTabulatorDom(
    makeTabulatorFetchHandler({
      authenticated: true,
      settingsSchoolYear: expectedSchoolYear,
      gradeRecords: [
        {
          id: "grade-current",
          assignmentName: "Current Year Quiz",
          dueAt: "2026-09-03T00:00:00.000Z",
          submittedAt: "2026-09-04T00:00:00.000Z",
          score: 9,
          maxScore: 10,
          homeworkCompleted: true,
          homeworkOnTime: true,
          schoolYear: expectedSchoolYear,
          quarter: "q1",
        },
        {
          id: "grade-archive",
          assignmentName: "Archive Year Quiz",
          dueAt: "2026-03-03T00:00:00.000Z",
          submittedAt: "2026-03-04T00:00:00.000Z",
          score: 8,
          maxScore: 10,
          homeworkCompleted: true,
          homeworkOnTime: true,
          schoolYear: "2025-2026",
          quarter: "q3",
        },
      ],
    }),
    "http://127.0.0.1/web-asset/admin/grades-tabulator.html?apiOrigin=http://127.0.0.1&period=archive&schoolYear=current",
  )

  await waitFor(() => {
    const statusText = String(dom.window.document.getElementById("statusLine")?.textContent || "")
    assert.match(statusText, /SIS load complete/i)
  }, 5000)

  const document = dom.window.document
  const schoolYearEl = document.getElementById("schoolYear")
  const rowCountEl = document.getElementById("metricRows")
  assert.ok(schoolYearEl instanceof dom.window.HTMLSelectElement)
  assert.equal(schoolYearEl.value, "2026-2027")
  assert.equal(String(rowCountEl?.textContent || ""), "1")
  assert.equal(
    document.querySelector('[data-period="archive"]')?.classList.contains("is-active"),
    true,
  )
  assert.notEqual(document.querySelector('[data-period="archive"]'), null)

  dom.window.close()
})

test("tabulator includes manual and auto-import rows in assignment matrix", async () => {
  const expectedSchoolYear = "2026-2027"
  const dom = await createTabulatorDom(
    makeTabulatorFetchHandler({
      authenticated: true,
      settingsSchoolYear: expectedSchoolYear,
      gradeRecords: [
        {
          id: "grade-assignment",
          assignmentName: "Class Homework 1",
          className: "A2 Flyers",
          dueAt: "2026-03-16T00:00:00.000Z",
          submittedAt: "2026-03-16T00:00:00.000Z",
          score: 9,
          maxScore: 10,
          homeworkCompleted: true,
          homeworkOnTime: true,
          schoolYear: expectedSchoolYear,
          quarter: "q1",
          source: "assignment",
        },
        {
          id: "grade-auto-import",
          assignmentName: "1.1.2 Proper Nouns",
          className: "1.1.2 Proper Nouns",
          dueAt: "2026-03-16T01:23:45.000Z",
          submittedAt: "2026-03-16T01:23:45.000Z",
          score: 100,
          maxScore: 100,
          homeworkCompleted: true,
          homeworkOnTime: true,
          schoolYear: expectedSchoolYear,
          quarter: "q1",
          comments: "Auto-imported exercise score (10/10 correct).",
          source: "auto-import",
        },
      ],
    }),
    "http://127.0.0.1/web-asset/admin/grades-tabulator.html?apiOrigin=http://127.0.0.1&period=sytd&schoolYear=2026-2027",
  )

  await waitFor(() => {
    const statusText = String(dom.window.document.getElementById("statusLine")?.textContent || "")
    assert.match(statusText, /SIS load complete/i)
  }, 5000)

  const document = dom.window.document
  const rowCountEl = document.getElementById("metricRows")
  assert.equal(String(rowCountEl?.textContent || ""), "2")

  dom.window.close()
})

test("tabulator merges standalone auto-import attempts into one exercise column", async () => {
  const expectedSchoolYear = "2026-2027"
  const dom = await createTabulatorDom(
    makeTabulatorFetchHandler({
      authenticated: true,
      settingsSchoolYear: expectedSchoolYear,
      gradeRecords: [
        {
          id: "grade-auto-import-1",
          assignmentName: "1.1.2 Proper Nouns",
          className: "1.1.2 Proper Nouns",
          dueAt: "2026-03-16T01:23:45.000Z",
          submittedAt: "2026-03-16T01:23:45.000Z",
          score: 30,
          maxScore: 100,
          homeworkCompleted: true,
          homeworkOnTime: true,
          schoolYear: expectedSchoolYear,
          quarter: "q1",
          comments: "Auto-imported exercise score (3/10 correct).",
          source: "auto-import",
        },
        {
          id: "grade-auto-import-2",
          assignmentName: "1.1.2 Proper Nouns",
          className: "1.1.2 Proper Nouns",
          dueAt: "2026-03-16T01:29:05.000Z",
          submittedAt: "2026-03-16T01:29:05.000Z",
          score: 80,
          maxScore: 100,
          homeworkCompleted: true,
          homeworkOnTime: true,
          schoolYear: expectedSchoolYear,
          quarter: "q1",
          comments: "Auto-imported exercise score (8/10 correct).",
          source: "auto-import",
        },
      ],
    }),
    "http://127.0.0.1/web-asset/admin/grades-tabulator.html?apiOrigin=http://127.0.0.1&period=sytd&schoolYear=2026-2027",
  )

  await waitFor(() => {
    const statusText = String(dom.window.document.getElementById("statusLine")?.textContent || "")
    assert.match(statusText, /SIS load complete/i)
  }, 5000)

  const document = dom.window.document
  const rowCountEl = document.getElementById("metricRows")
  const rangeHintText = String(document.getElementById("rangeHint")?.textContent || "")
  assert.equal(String(rowCountEl?.textContent || ""), "2")
  assert.match(rangeHintText, /Exercises 1/i)

  dom.window.close()
})

test("tabulator sytd query quarter=q3 preserves the explicit quarter", async () => {
  const expectedSchoolYear = "2026-2027"
  const dom = await createTabulatorDom(
    makeTabulatorFetchHandler({ authenticated: false }),
    "http://127.0.0.1/web-asset/admin/grades-tabulator.html?apiOrigin=http://127.0.0.1&period=sytd&schoolYear=current&quarter=q3",
    {
      beforeParse(window) {
        window.localStorage.setItem(
          ADMIN_UI_SETTINGS_KEY,
          JSON.stringify({
            schoolSetup: {
              schoolYear: expectedSchoolYear,
            },
          }),
        )
      },
    },
  )

  await waitFor(() => {
    const statusText = String(dom.window.document.getElementById("statusLine")?.textContent || "")
    assert.match(statusText, /Login required/i)
  })

  const document = dom.window.document
  const schoolYearEl = document.getElementById("schoolYear")
  const quarterEl = document.getElementById("quarter")
  assert.ok(schoolYearEl instanceof dom.window.HTMLSelectElement)
  assert.ok(quarterEl instanceof dom.window.HTMLSelectElement)
  assert.equal(schoolYearEl.value, "2026-2027")
  assert.equal(quarterEl.value, "q3")

  dom.window.close()
})

test("tabulator authenticated query quarter=q3 survives bootstrap when matching rows exist", async () => {
  const dom = await createTabulatorDom(
    makeTabulatorFetchHandler({
      authenticated: true,
      gradeRecords: [
        {
          id: "grade-q3",
          assignmentName: "Quiz Q3",
          dueAt: "2026-03-03T00:00:00.000Z",
          submittedAt: "2026-03-04T00:00:00.000Z",
          score: 9,
          maxScore: 10,
          homeworkCompleted: true,
          homeworkOnTime: true,
          schoolYear: "2026-2027",
          quarter: "q3",
        },
      ],
    }),
    "http://127.0.0.1/web-asset/admin/grades-tabulator.html?apiOrigin=http://127.0.0.1&currentSchoolYear=2026-2027&schoolYear=2026-2027&period=quarter&quarter=q3",
    {
      beforeParse(window) {
        window.localStorage.setItem(
          TABULATOR_UI_PREFS_KEY,
          JSON.stringify({
            filters: {
              period: "quarter",
              schoolYear: "2026-2027",
              quarter: "q1",
            },
          }),
        )
      },
    },
  )

  await waitFor(() => {
    const statusText = String(dom.window.document.getElementById("statusLine")?.textContent || "")
    assert.match(statusText, /SIS load complete/i)
  }, 5000)

  const document = dom.window.document
  const quarterEl = document.getElementById("quarter")
  const rowCountEl = document.getElementById("metricRows")
  assert.ok(quarterEl instanceof dom.window.HTMLSelectElement)
  assert.equal(quarterEl.value, "q3")
  assert.equal(String(rowCountEl?.textContent || ""), "1")
  assert.equal(
    document.querySelector('[data-period="quarter"]')?.classList.contains("is-active"),
    true,
  )

  dom.window.close()
})

test("tabulator authenticated bootstrap promotes server school setup year over stale local year", async () => {
  const expectedSchoolYear = "2026-2027"
  const dom = await createTabulatorDom(
    makeTabulatorFetchHandler({
      authenticated: true,
      settingsSchoolYear: expectedSchoolYear,
      gradeRecords: [
        {
          id: "grade-current",
          assignmentName: "Current Year Quiz",
          dueAt: "2026-08-12T00:00:00.000Z",
          submittedAt: "2026-08-13T00:00:00.000Z",
          score: 9,
          maxScore: 10,
          homeworkCompleted: true,
          homeworkOnTime: true,
          schoolYear: expectedSchoolYear,
          quarter: "q1",
        },
      ],
    }),
    "http://127.0.0.1/web-asset/admin/grades-tabulator.html?apiOrigin=http://127.0.0.1",
    {
      beforeParse(window) {
        window.localStorage.setItem(
          ADMIN_UI_SETTINGS_KEY,
          JSON.stringify({
            schoolSetup: {
              schoolYear: "2026-2027",
            },
          }),
        )
        window.localStorage.setItem(
          TABULATOR_UI_PREFS_KEY,
          JSON.stringify({
            filters: {
              period: "sytd",
              schoolYear: "all",
              quarter: "q1",
            },
          }),
        )
      },
    },
  )

  await waitFor(() => {
    const statusText = String(dom.window.document.getElementById("statusLine")?.textContent || "")
    assert.match(statusText, /SIS load complete/i)
  }, 5000)

  const document = dom.window.document
  const schoolYearEl = document.getElementById("schoolYear")
  const rowCountEl = document.getElementById("metricRows")
  assert.ok(schoolYearEl instanceof dom.window.HTMLSelectElement)
  assert.equal(schoolYearEl.value, "2026-2027")
  assert.equal(
    Array.from(schoolYearEl.options).some((entry) => String(entry.value) === "2026-2027"),
    true,
  )
  assert.equal(String(rowCountEl?.textContent || ""), "1")

  dom.window.close()
})
