import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import test from "node:test"
import { chromium } from "playwright"
import "../tools/assert-prisma-environment.mjs"
import { resolveChromiumExecutablePath } from "../tools/run-keepalive-nightly-smoke.mjs"
import { applyKeepaliveTestEnvironment, readKeepaliveTestEnvironment } from "../tools/keepalive-test-environment.mjs"
import { resolvePortalTestOrigin } from "./helpers/portal-test-origin.mjs"

const RUNTIME = readKeepaliveTestEnvironment()
const IS_DEV_RUNTIME = RUNTIME?.environment === "dev" && RUNTIME.databaseName === "sis_dev"
const DEV_ORIGIN = IS_DEV_RUNTIME ? resolvePortalTestOrigin({ environment: RUNTIME.values }) : ""

test("authenticated dev grade tabulator shows one accepted synthetic IELTS submission", { skip: !IS_DEV_RUNTIME }, async () => {
  applyKeepaliveTestEnvironment(RUNTIME, {
    SIS_ENV_FILE: ".env.dev",
    DOTENV_CONFIG_PATH: ".env.dev",
    NODE_ENV: "development",
  })

  const { getSharedPrismaClient } = await import("../src/infra/db/prisma-client.mjs")
  const prisma = await getSharedPrismaClient()
  const database = await prisma.$queryRaw`SELECT current_database() AS name`
  assert.equal(database[0]?.name, "sis_dev", "the authenticated tabulator fixture must stay in the dev database")

  const stamp = randomUUID()
  const compactStamp = stamp.replaceAll("-", "")
  const eaglesId = `KA-GRADE-TAB-${compactStamp}`
  const externalKey = `ka-grade-tab-${compactStamp}`
  const email = `ka-grade-tab-${compactStamp}@example.invalid`
  const assignmentName = `Authenticated tabulator IELTS ${compactStamp}`
  const sourceAttemptId = `ielts-grade-tab-${compactStamp}`
  const submittedAt = new Date()
  const startedAt = new Date(submittedAt.getTime() - 45000)
  const studentNumber = 900000000 + (Number.parseInt(compactStamp.slice(0, 8), 16) % 90000000)
  let studentRefId = ""
  let enrollmentPeriodId = ""
  let gradeRecordId = ""
  let browser = null

  try {
    const student = await prisma.student.create({
      data: { externalKey, studentNumber, eaglesId, email },
      select: { id: true },
    })
    studentRefId = student.id
    const profile = await prisma.studentProfile.create({
      data: {
        studentRefId,
        sourceFormId: externalKey,
        fullName: `Synthetic ${compactStamp}`,
        englishName: `Synthetic ${compactStamp}`,
        currentGrade: "A1 Movers",
        genderSelections: [],
        languagesAtHome: [],
        learningDisorders: [],
        covidShotHistory: [],
        feverMedicineAllowed: [],
      },
      select: { studentRefId: true },
    })
    assert.equal(profile.studentRefId, studentRefId)
    const enrollment = await prisma.studentEnrollmentPeriod.create({
      data: {
        studentRefId,
        schoolYear: "2026-2027",
        level: "A1 Movers",
        status: "active",
        startedAt: new Date("2026-08-01T00:00:00.000Z"),
      },
      select: { id: true },
    })
    enrollmentPeriodId = enrollment.id
    const record = await prisma.studentGradeRecord.create({
      data: {
        studentRefId,
        enrollmentPeriodId,
        className: "A1 Movers",
        level: "A1 Movers",
        schoolYear: "2026-2027",
        quarter: "q4",
        assignmentName,
        startedAt,
        submittedAt,
        score: 9,
        maxScore: 10,
        correctCount: 9,
        totalQuestions: 10,
        homeworkCompleted: true,
        homeworkOnTime: true,
        sourceSystem: "ielts",
        sourceAttemptId,
      },
      select: { id: true },
    })
    gradeRecordId = record.id

    const adminUser = String(RUNTIME.values.STUDENT_ADMIN_USER || "").trim()
    const adminPass = String(RUNTIME.values.STUDENT_ADMIN_PASS || "")
    assert.ok(adminUser && adminPass, "the dev-owned admin credentials are required for visible-form authentication")
    const executablePath = resolveChromiumExecutablePath(RUNTIME.values)
    assert.ok(executablePath, "an installed Chromium executable is required for the authenticated tabulator check")
    browser = await chromium.launch({ headless: true, executablePath })
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
    const page = await context.newPage()
    page.setDefaultTimeout(30000)
    page.setDefaultNavigationTimeout(30000)

    await page.goto(`${DEV_ORIGIN}/admin`, { waitUntil: "domcontentloaded" })
    await page.locator("#loginForm").waitFor({ state: "visible" })
    await page.locator("#loginUser").fill(adminUser)
    await page.locator("#loginPass").fill(adminPass)
    const loginResponse = page.waitForResponse((response) =>
      response.request().method() === "POST" && new URL(response.url()).pathname === "/api/admin/auth/login",
    )
    await page.locator("#loginForm button[type=submit], #loginBtn").first().click()
    assert.equal((await loginResponse).status(), 200, "visible dev admin login must succeed")
    await page.locator("#app").waitFor({ state: "visible" })

    const gradeTableUrl = `${DEV_ORIGIN}/admin?page=grades-tabulator`
    for (const viewport of [
      { width: 1440, height: 1000 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport)
      await page.goto(gradeTableUrl, { waitUntil: "domcontentloaded" })
      await page.locator("#statusLine").waitFor({ state: "visible" })
      try {
        await page.waitForFunction(
          () => /SIS load complete|Loaded \d+ grade rows into/i.test(document.getElementById("statusLine")?.textContent || ""),
          undefined,
          { timeout: 30000 },
        )
      } catch (error) {
        const status = await page.locator("#statusLine").textContent().catch(() => "unavailable")
        throw new Error(`Dev grade tabulator did not finish at ${viewport.width}x${viewport.height}: ${status}`, { cause: error })
      }

      const detail = await page.evaluate(async ({ studentId, attemptId }) => {
        const response = await fetch(`/api/admin/students/${encodeURIComponent(studentId)}`, { credentials: "same-origin" })
        const student = await response.json()
        const matching = (student.gradeRecords || []).filter((record) => record.sourceAttemptId === attemptId)
        return {
          status: response.status,
          count: matching.length,
          assignmentName: matching[0]?.assignmentName,
          score: matching[0]?.score,
          totalQuestions: matching[0]?.totalQuestions,
        }
      }, { studentId: studentRefId, attemptId: sourceAttemptId })
      assert.equal(detail.status, 200)
      assert.equal(detail.count, 1, "the authenticated detail API must return the accepted grade exactly once")
      assert.equal(detail.assignmentName, assignmentName)
      assert.equal(detail.score, 9)
      assert.equal(detail.totalQuestions, 10)

      await page.locator("#studentFilter").selectOption(studentRefId)
      await page.waitForFunction(() => String(document.getElementById("metricRows")?.textContent || "").trim() === "1")
      const rendered = await page.evaluate(({ identity, title }) => {
        const rows = Array.from(document.querySelectorAll("#gradeGrid .tabulator-row"))
        return {
          matchingRowCount: rows.filter((row) => row.innerText.includes(identity)).length,
          titleAccessibleMatches: Array.from(document.querySelectorAll("#gradeGrid .header-action-row"))
            .some((header) => String(header.getAttribute("data-header-label") || header.getAttribute("aria-label") || "").includes(title)),
          gridText: document.getElementById("gradeGrid")?.innerText || "",
          status: document.getElementById("statusLine")?.textContent || "",
          rowsMetric: document.getElementById("metricRows")?.textContent?.trim() || "",
        }
      }, { identity: eaglesId, title: assignmentName })
      assert.equal(rendered.rowsMetric, "1", "the grade table metric must show exactly one row")
      assert.equal(rendered.matchingRowCount, 1, "the rendered interactive table must contain exactly one matching student row")
      assert.equal(rendered.titleAccessibleMatches, true, "the exact exercise title must be available from the rendered column heading")
      assert.match(rendered.gridText, /9\s*\/\s*10/u)
      assert.match(rendered.status, /Loaded 1 grade rows into 1 students/u)
    }
  } finally {
    if (browser) await browser.close()
    if (gradeRecordId) {
      await prisma.studentGradeRecord.deleteMany({ where: { id: gradeRecordId, studentRefId, sourceAttemptId } })
    }
    if (enrollmentPeriodId) {
      await prisma.studentEnrollmentPeriod.deleteMany({ where: { id: enrollmentPeriodId, studentRefId } })
    }
    if (studentRefId) await prisma.studentProfile.deleteMany({ where: { studentRefId } })
    if (studentRefId) await prisma.student.deleteMany({ where: { id: studentRefId, externalKey } })
    const remaining = await Promise.all([
      studentRefId ? prisma.student.count({ where: { id: studentRefId } }) : 0,
      gradeRecordId ? prisma.studentGradeRecord.count({ where: { id: gradeRecordId } }) : 0,
      enrollmentPeriodId ? prisma.studentEnrollmentPeriod.count({ where: { id: enrollmentPeriodId } }) : 0,
    ])
    await prisma.$disconnect()
    assert.equal(remaining.reduce((sum, count) => sum + count, 0), 0, "exact synthetic grade fixture cleanup must complete")
  }
})
