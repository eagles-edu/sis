import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import fs from "node:fs"
import test from "node:test"
import { parse as parseDotenv } from "dotenv"
import { chromium } from "playwright"
import { resolveStudentPortalCredentials } from "./helpers/standard-portal-credentials.mjs"
import { listStudentNewsReportsForReview } from "../src/modules/admin/student-news-review.mjs"
import "../tools/assert-prisma-environment.mjs"
import { resolvePortalTestOrigin } from "./helpers/portal-test-origin.mjs"
import { applyKeepaliveTestEnvironment, readKeepaliveTestEnvironment } from "../tools/keepalive-test-environment.mjs"

const ENV_FILE = String(process.env.SIS_ENV_FILE || "").trim()
const ENV_VALUES = fs.existsSync(ENV_FILE) ? parseDotenv(fs.readFileSync(ENV_FILE)) : {}
const RUNTIME = readKeepaliveTestEnvironment()
const ORIGIN = resolvePortalTestOrigin({ overrideName: "STUDENT_NEWS_LIBRARY_ORIGIN" })
const EXECUTABLE_PATH = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || "/usr/bin/google-chrome-stable"
const IS_SUPPORTED_RUN = Boolean(RUNTIME)

function studentCredentials() {
  return resolveStudentPortalCredentials(ENV_VALUES, "brian001")
}

const STUDENT = studentCredentials()
const SKIP_REASON = !IS_SUPPORTED_RUN
  ? "Authenticated News/Library lifecycle proof requires the explicit dev or test environment"
  : !fs.existsSync(EXECUTABLE_PATH)
    ? `${EXECUTABLE_PATH} is required`
    : !STUDENT.user || !STUDENT.pass
      ? `the exact brian001 student credentials are required from ${ENV_FILE}`
      : false

const NEWS_WORDS = [
  { partOfSpeech: "noun", english: "air-strike", vietnamese: "cuộc không kích", syllabication: "air-strike", definition: "An attack from aircraft.", esl: { countability: "countable", physicalQuality: "concrete", grammaticalNumber: "singular", primaryClassification: "compound" } },
  { partOfSpeech: "noun", english: "computer", vietnamese: "máy tính", syllabication: "com-PUT-er", definition: "An electronic device for processing data.", esl: { countability: "countable", physicalQuality: "concrete", grammaticalNumber: "singular", primaryClassification: "common" } },
  { partOfSpeech: "noun", english: "check-in", vietnamese: "thủ tục nhận phòng", syllabication: "check-in", definition: "The act of registering on arrival.", esl: { countability: "countable", physicalQuality: "abstract", grammaticalNumber: "singular", primaryClassification: "compound" } },
  { partOfSpeech: "adjective", english: "life-size", vietnamese: "kích thước thật", syllabication: "life-size", definition: "Having the same size as the real subject.", esl: { grammarClassification: { grammarSubtype: "attributive" } } },
  { partOfSpeech: "adverb", english: "step-by-step", vietnamese: "từng bước", syllabication: "step-by-step", definition: "Progressing one stage at a time.", esl: { grammarClassification: { grammarSubtype: "manner" } } },
]

function libraryPayload(english, definition, syllabication = english) {
  return {
    english,
    partOfSpeech: "noun",
    vietnamese: "từ kiểm thử",
    syllabication,
    definition,
    countability: "countable",
    nounType: "common",
    nounNumber: "singular",
    physicalQuality: "concrete",
    grammaticalNumber: "singular",
    primaryClassification: "common",
  }
}

function newsFixtureArticleTitle(stamp) {
  return `Authenticated News Library lifecycle ${stamp}`
}

async function loginStudent(page) {
  const loginResponse = page.waitForResponse((response) => /\/api\/student\/auth\/login(?:\?|$)/u.test(response.url()), { timeout: 30000 })
  await page.goto(`${ORIGIN}/student?apiOrigin=${encodeURIComponent(ORIGIN)}`, { waitUntil: "domcontentloaded" })
  await page.locator("#loginEaglesId").fill(STUDENT.user)
  await page.locator("#loginPassword").fill(STUDENT.pass)
  await page.locator('#loginForm button[type="submit"]').click()
  assert.equal((await loginResponse).status(), 200, "visible student login succeeds")
  await page.locator("#appPanel").waitFor({ state: "visible", timeout: 30000 })
  const consentPanel = page.locator("#sisConsentPanel")
  await consentPanel.waitFor({ state: "visible", timeout: 5000 }).catch(() => {})
  if (await consentPanel.isVisible().catch(() => false)) {
    await consentPanel.locator('[data-sis-consent-action="acknowledge"]').click()
    await consentPanel.waitFor({ state: "hidden", timeout: 10000 })
  }
}

async function newsVocabularySyllabicationField(page, english) {
  const rowIndex = await page.locator("#newsVocabularyRows [data-news-vocabulary-row]").evaluateAll((rows, targetEnglish) => (
    rows.findIndex((row) => row.querySelector('[data-vocabulary-field="english"]')?.value === targetEnglish)
  ), english)
  assert.notEqual(rowIndex, -1, `the News form retains the ${english} vocabulary row`)
  return page.locator("#newsVocabularyRows [data-news-vocabulary-row]").nth(rowIndex).locator('[data-vocabulary-field="syllabication"]')
}

async function createLibraryLifecycleFixtures(prisma, studentRefId, stamp) {
  const now = Date.now()
  const definitions = {
    pending: "Pending owned contribution.",
    legacy: "Legacy owned contribution.",
    awaiting: "Awaiting legacy canonical contribution.",
    active: "Canonicalized contribution inside its fifteen-day edit window.",
    expired: "Canonicalized contribution beyond its fifteen-day edit window.",
  }
  const cases = [
    ["pending", "elephant window", "EL-e-phant WIN-dow", "pending_review", "approved", null],
    ["legacy", "teacher family", "TEACH-er FAM-i-ly", "legacy_pending_review", "legacy_pending_review", null],
    ["awaiting", "garden student", "GAR-den STU-dent", "awaiting_legacy_canonical", "legacy_pending_review", null],
    ["active", "beautiful orange", "BEAU-ti-ful OR-ange", "canonicalized", "approved", new Date(now + 14 * 86400000)],
    ["expired", "water happy", "WA-ter HAP-py", "canonicalized", "approved", new Date(now - 86400000)],
  ]
  const fixtures = []
  for (const [label, english, syllabication, status, reviewStatus, dueAt] of cases) {
    const entryId = `student-news-library-lifecycle-entry-${stamp}-${label}`
    const contributionId = `student-news-library-lifecycle-contribution-${stamp}-${label}`
    const payload = libraryPayload(english, definitions[label], syllabication)
    const entry = await prisma.libraryEntry.create({
      data: {
        id: entryId,
        normalizedKey: english.toLocaleLowerCase("en-US"),
        english,
        partOfSpeech: "noun",
        vietnamese: payload.vietnamese,
        syllabication: payload.syllabication,
        syllableCount: syllabication.split(/[\s-]+/u).filter(Boolean).length,
        definition: payload.definition,
        countability: "countable",
        nounType: "common",
        nounNumber: "singular",
        physicalQuality: "concrete",
        grammaticalNumber: "singular",
        primaryClassification: "common",
        reviewStatus,
        createdByName: "student-news-library-regression",
        lastEditedByName: "student-news-library-regression",
      },
      select: { id: true },
    })
    const contribution = await prisma.libraryContribution.create({
      data: {
        id: contributionId,
        entryId: entry.id,
        studentRefId,
        contributorName: STUDENT.user,
        sourceKind: "student_new_words",
        sourceId: `student-news-library-lifecycle-${stamp}-${label}`,
        payloadJson: payload,
        status,
        submittedAt: new Date(now - 3600000),
        dueAt,
        canonicalizedAt: dueAt ? new Date(now - 86400000) : null,
      },
      select: { id: true },
    })
    fixtures.push({ label, english, entryId: entry.id, contributionId: contribution.id, payload })
  }
  return fixtures
}

async function clickWithPointerDiagnostics(locator, page) {
  try {
    await locator.click()
  } catch (error) {
    let diagnostics = []
    try {
      const point = await locator.evaluate((element) => {
        const rect = element.getBoundingClientRect()
        return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
      })
      diagnostics = await page.evaluate(({ x, y }) => document.elementsFromPoint(x, y).slice(0, 8).map((element) => {
        const style = getComputedStyle(element)
        return {
          tag: element.tagName.toLowerCase(),
          id: element.id || "",
          className: typeof element.className === "string" ? element.className : "",
          position: style.position,
          zIndex: style.zIndex,
          pointerEvents: style.pointerEvents,
          display: style.display,
          visibility: style.visibility,
          open: element instanceof HTMLDialogElement ? element.open : undefined,
          ariaModal: element.getAttribute("aria-modal") || "",
        }
      }), point)
    } catch {
      diagnostics = [{ diagnostic: "pointer stack unavailable after failed click" }]
    }
    throw new Error(`${error.message}\nLibrary edit pointer stack: ${JSON.stringify(diagnostics)}`, { cause: error })
  }
}

test("authenticated student News and New Words saves, Library visibility, week-set modal, and contribution lifecycle", { skip: SKIP_REASON }, async (t) => {
  applyKeepaliveTestEnvironment(RUNTIME)
  const { getSharedPrismaClient } = await import("../src/infra/db/prisma-client.mjs")
  const prisma = await getSharedPrismaClient()
  const stamp = randomUUID()
  const alphaStamp = stamp.replaceAll("-", "").replace(/[0-9]/gu, (digit) => String.fromCharCode(97 + Number(digit)))
  const legacyWordEnglish = `legacyconfederations${alphaStamp}`
  let reportId = ""
  let studentRefId = ""
  const newsContributionIds = []
  const newsLibraryRowIdsByWord = new Map()
  const lifecycleFixtures = []
  const newWordsFixtureIds = []
  let savedNewWordEnglish = ""
  let browser
  let context
  let page
  const consoleErrors = []
  const requestFailures = []
  let expectedForbiddenConsoleErrors = 0
  let expectedBadRequestConsoleErrors = 0
  let expectedUnavailableConsoleErrors = 0
  t.after(async () => {
    const cleanupErrors = []
    const attempt = async (operation) => {
      try {
        await operation()
      } catch (error) {
        cleanupErrors.push(error)
      }
    }
    if (page) await attempt(() => page.close())
    if (context) await attempt(() => context.close())
    if (browser) await attempt(() => browser.close())

    for (let cleanupPass = 0; cleanupPass < 2; cleanupPass += 1) {
      const lifecycleSourcePrefix = `student-news-library-lifecycle-${stamp}-`
      const newsSourceIds = NEWS_WORDS.map((word) => `news-library-word-${stamp}-${word.english}`)
      const lifecycleContributionIds = ["pending", "legacy", "awaiting", "active", "expired"]
        .map((label) => `student-news-library-lifecycle-contribution-${stamp}-${label}`)
      const syntheticContributions = await prisma.libraryContribution.findMany({
        where: {
          OR: [
            { id: { in: [...newsContributionIds, ...lifecycleContributionIds] } },
            { sourceId: { in: newsSourceIds } },
            { sourceId: { startsWith: lifecycleSourcePrefix } },
          ],
        },
        select: { id: true },
      }).catch((error) => {
        cleanupErrors.push(error)
        return []
      })
      const contributionIds = [...new Set([
        ...newsContributionIds,
        ...lifecycleFixtures.map((fixture) => fixture.contributionId),
        ...syntheticContributions.map((contribution) => contribution.id),
      ])]
      if (contributionIds.length) {
        await attempt(() => prisma.libraryContributionRevision.deleteMany({ where: { contributionId: { in: contributionIds } } }))
        await attempt(() => prisma.libraryContribution.deleteMany({ where: { id: { in: contributionIds } } }))
      }

      const lifecycleEntryIds = ["pending", "legacy", "awaiting", "active", "expired"]
        .map((label) => `student-news-library-lifecycle-entry-${stamp}-${label}`)
      const lifecycleEntries = await prisma.libraryEntry.findMany({
        where: { id: { in: lifecycleEntryIds } },
        select: { id: true },
      }).catch((error) => {
        cleanupErrors.push(error)
        return []
      })
      const entryIds = [...new Set([
        ...lifecycleFixtures.map((fixture) => fixture.entryId),
        ...lifecycleEntries.map((entry) => entry.id),
      ])]
      if (entryIds.length) {
        await attempt(() => prisma.libraryEntryRevision.deleteMany({ where: { entryId: { in: entryIds } } }))
        await attempt(() => prisma.libraryEntry.deleteMany({ where: { id: { in: entryIds } } }))
      }

      if (studentRefId) {
        const wordCleanupConditions = [{ englishKey: legacyWordEnglish }, { id: { in: newWordsFixtureIds } }]
        if (savedNewWordEnglish) wordCleanupConditions.push({ englishKey: savedNewWordEnglish })
        const reportIds = [...new Set([reportId].filter(Boolean))]
        if (reportIds.length) wordCleanupConditions.push({ sourceReportId: { in: reportIds } })
        await attempt(() => prisma.studentNewWord.deleteMany({
          where: { studentRefId, OR: wordCleanupConditions },
        }))
      }
      const reportIds = [...new Set([reportId].filter(Boolean))]
      if (reportIds.length) await attempt(() => prisma.studentNewsReport.deleteMany({ where: { id: { in: reportIds } } }))
    }
    await attempt(() => prisma.$disconnect())
    if (cleanupErrors.length) throw new AggregateError(cleanupErrors, "Synthetic Student News and Library cleanup failed")
  })
  const runWorkflow = async () => {
    const student = await prisma.student.findUnique({ where: { eaglesId: STUDENT.user }, select: { id: true } })
    assert.ok(student?.id, "configured student must be linked to a Student row")
    studentRefId = student.id
    const preexistingNewsWordKeys = new Set((await prisma.studentNewWord.findMany({
      where: { studentRefId, englishKey: { in: NEWS_WORDS.map((word) => word.english.toLocaleLowerCase("en-US")) } },
      select: { englishKey: true },
    })).map((word) => word.englishKey))
    const expectedSeedWords = NEWS_WORDS.filter((word) => !preexistingNewsWordKeys.has(word.english.toLocaleLowerCase("en-US")))
    const pastedWord = NEWS_WORDS.find((word) => word.english !== "computer")
    assert.ok(pastedWord, "the News fixture includes a word for the formatting round trip")
    const pastedWordEnglish = pastedWord.english
    const invalidLegacyWord = await prisma.studentNewWord.create({
      data: {
        studentRefId,
        englishKey: legacyWordEnglish,
        partOfSpeech: "noun",
        english: legacyWordEnglish,
        vietnamese: "các liên bang",
        syllabication: "leg-a-cy-con-fed-er-á-tions",
        definition: "An unchanged previously saved New Words entry with a legal internal single-letter stressed vowel.",
      },
      select: { id: true },
    })
    newWordsFixtureIds.push(invalidLegacyWord.id)
    const refreshOrderEnglish = "elephant window"
    const refreshOrderSyllabication = "EL-e-phant WIN-dow"
    const refreshOrderWord = await prisma.studentNewWord.create({
      data: {
        studentRefId,
        englishKey: refreshOrderEnglish,
        partOfSpeech: "noun",
        english: refreshOrderEnglish,
        vietnamese: "từ kiểm thử",
        syllabication: refreshOrderSyllabication,
        definition: "Synthetic word for failed-save contribution isolation.",
      },
      select: { id: true },
    })
    newWordsFixtureIds.push(refreshOrderWord.id)
    const refreshOrderContribution = await prisma.libraryContribution.create({
      data: {
        studentRefId,
        contributorName: STUDENT.user,
        sourceKind: "student_new_words",
        sourceId: refreshOrderWord.id,
        payloadJson: libraryPayload(refreshOrderEnglish, "Synthetic word for failed-save contribution isolation.", refreshOrderSyllabication),
        status: "pending_review",
      },
      select: { id: true },
    })
    newsContributionIds.push(refreshOrderContribution.id)
    lifecycleFixtures.push(...await createLibraryLifecycleFixtures(prisma, studentRefId, stamp))

    browser = await chromium.launch({ executablePath: EXECUTABLE_PATH, headless: true })
    context = await browser.newContext({ viewport: { width: 1440, height: 1100 } })
    page = await context.newPage()
    page.on("console", (message) => {
      if (message.type() !== "error") return
      if (expectedBadRequestConsoleErrors > 0 && /400 \(Bad Request\)/u.test(message.text())) {
        expectedBadRequestConsoleErrors -= 1
        return
      }
      if (expectedForbiddenConsoleErrors > 0 && /403 \(Forbidden\)/u.test(message.text())) {
        expectedForbiddenConsoleErrors -= 1
        return
      }
      if (expectedUnavailableConsoleErrors > 0 && /503 \(Service Unavailable\)/u.test(message.text())) {
        expectedUnavailableConsoleErrors -= 1
        return
      }
      consoleErrors.push(message.text())
    })
    page.on("requestfailed", (request) => {
      const failure = request.failure()?.errorText || "failed"
      const optionalWidgetAbort = new URL(request.url()).hostname === "conversations-widget.brevo.com" && failure === "net::ERR_ABORTED"
      if (!optionalWidgetAbort) requestFailures.push(`${request.method()} ${request.url()} ${failure}`)
    })
    await loginStudent(page)
    expectedBadRequestConsoleErrors += 1
    const rejectedDraftSave = await page.evaluate(async (wordId) => {
      const currentResponse = await fetch("/api/student/new-words", { credentials: "include" })
      const current = await currentResponse.json()
      if (!currentResponse.ok) throw new Error(`New Words load failed: HTTP ${currentResponse.status}`)
      const items = current.items.map((word) => word.id === wordId ? { ...word, syllabication: "not-valid" } : word)
      const response = await fetch("/api/student/new-words", { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items }) })
      return { status: response.status, body: await response.json() }
    }, refreshOrderWord.id)
    assert.equal(rejectedDraftSave.status, 400, "authoritative validation rejects the invalid New Words draft")
    const unchangedPendingContribution = await prisma.libraryContribution.findUnique({ where: { id: refreshOrderContribution.id }, select: { payloadJson: true } })
    assert.equal(unchangedPendingContribution?.payloadJson?.syllabication, refreshOrderSyllabication, "a rejected New Words save does not refresh its pending Library contribution")
    const validRetry = await page.evaluate(async (wordId) => {
      const currentResponse = await fetch("/api/student/new-words", { credentials: "include" })
      const current = await currentResponse.json()
      if (!currentResponse.ok) throw new Error(`New Words reload failed: HTTP ${currentResponse.status}`)
      const items = current.items.map((word) => word.id === wordId ? { ...word, vietnamese: "từ kiểm thử đã lưu" } : word)
      const response = await fetch("/api/student/new-words", { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items }) })
      return { status: response.status, body: await response.json() }
    }, refreshOrderWord.id)
    assert.equal(validRetry.status, 200, "a valid retry persists New Words after the rejected draft")
    const refreshedPendingContribution = await prisma.libraryContribution.findUnique({ where: { id: refreshOrderContribution.id }, select: { payloadJson: true } })
    assert.equal(refreshedPendingContribution?.payloadJson?.vietnamese, "từ kiểm thử đã lưu", "a valid save still refreshes its pending Library contribution")
    await page.goto(`${ORIGIN}/student/library.html?apiOrigin=${encodeURIComponent(ORIGIN)}`, { waitUntil: "domcontentloaded" })
    await page.locator("#studentLibraryAddOneBtn").click()
    assert.equal(await page.locator("[data-vocabulary-dictionary-builder], [data-dictionary-builder-open-sources], [data-dictionary-builder-source-leds], [data-vocabulary-origin-analysis], [data-vocabulary-transitivity-check]").count(), 0, "student New Words rows do not render admin-only Dictionary Builder, origin, or transitivity controls")
    const newWordsDefinition = page.locator('#studentLibraryNewWordsRows [data-vocabulary-field="definition"]')
    await newWordsDefinition.waitFor({ state: "visible", timeout: 10000 })
    const pastedDefinition = await page.evaluate(() => {
      const textarea = document.querySelector('#studentLibraryNewWordsRows [data-vocabulary-field="definition"]')
      textarea.addEventListener("paste", (event) => event.stopPropagation())
      textarea.focus()
      const paste = new ClipboardEvent("paste", { bubbles: true, cancelable: true })
      Object.defineProperty(paste, "clipboardData", {
        value: {
          getData(type) {
            if (type === "text/html") return "<p>A <strong>bold</strong> and <em>italic</em> definition.</p>"
            if (type === "text/plain") return "A bold and italic definition."
            return ""
          },
        },
      })
      textarea.dispatchEvent(paste)
      return { prevented: paste.defaultPrevented, value: textarea.value, rendered: window.SIS_VOCABULARY_ESL.definitionHtml(textarea.value) }
    })
    assert.equal(pastedDefinition.prevented, true, "the shared paste handler intercepts rich clipboard data before row handlers")
    assert.equal(pastedDefinition.value, "A **bold** and *italic* definition.")
    assert.match(pastedDefinition.rendered, /<strong>bold<\/strong> and <em>italic<\/em>/u)

    await page.goto(`${ORIGIN}/student?apiOrigin=${encodeURIComponent(ORIGIN)}`, { waitUntil: "domcontentloaded" })
    await page.locator("#appPanel").waitFor({ state: "visible", timeout: 30000 })
    await page.click("#openNewsPageBtn")
    await page.locator("#newsPageCard").waitFor({ state: "visible", timeout: 30000 })
    await page.locator("#newNewsFormBtn").click()
    const newFormConfirm = page.locator("#newNewsFormConfirmModal")
    if (await newFormConfirm.isVisible().catch(() => false)) {
      await page.locator("#newNewsFormIgnoreBtn").click()
      await newFormConfirm.waitFor({ state: "hidden", timeout: 10000 })
    }
    const newsFields = {
      sourceLink: "https://www.bbc.com/news/articles/authenticated-library-lifecycle",
      articleTitle: newsFixtureArticleTitle(stamp),
      byline: "bbc",
      articleDateline: "Published March 1, 2026 at 9:00 AM ICT (Indochina Time GMT+7).",
      leadSynopsis: "Officials said emergency teams evacuated hundreds of families after rising waters flooded multiple districts near the river.",
      actionActor: "Emergency teams",
      actionAffected: "Hundreds of families",
      actionWhere: "Riverside districts in Coast City",
      actionWhat: "Emergency teams evacuated residents after flood levels surged quickly.",
      actionWhy: "Floodwaters rose because heavy overnight rain and emergency dam releases increased river levels.",
      biasAssessment: "The report emphasizes official sources but also includes resident perspectives.",
    }
    for (const [fieldId, value] of Object.entries(newsFields)) await page.locator(`#${fieldId}`).fill(value)
    const vocabularyRows = page.locator("#newsVocabularyRows [data-news-vocabulary-row]")
    await page.waitForFunction(() => document.querySelectorAll("#newsVocabularyRows [data-news-vocabulary-row]").length === 5)
    for (const [index, word] of NEWS_WORDS.entries()) {
      const row = vocabularyRows.nth(index)
      await row.locator('[data-vocabulary-field="partOfSpeech"]').selectOption(word.partOfSpeech)
      await row.locator('[data-vocabulary-field="english"]').fill(word.english)
      await row.locator('[data-vocabulary-field="vietnamese"]').fill(word.vietnamese)
      await row.locator('[data-vocabulary-field="syllabication"]').fill(word.syllabication)
      await row.locator('[data-vocabulary-field="definition"]').fill(word.definition)
    }
    await page.locator('#newsVocabularyRows [data-vocabulary-field="english"]').nth(0).waitFor({ state: "visible", timeout: 30000 })
    assert.equal(await page.locator('#newsVocabularyRows [data-vocabulary-field="english"]').count(), 5, "the real News fixture has exactly five vocabulary editors")

    await page.evaluate((english) => {
      const row = [...document.querySelectorAll("#newsVocabularyRows [data-news-vocabulary-row]")].find((candidate) => candidate.querySelector('[data-vocabulary-field="english"]')?.value === english)
      const textarea = row?.querySelector('[data-vocabulary-field="definition"]')
      if (!textarea) throw new Error(`definition editor not found for ${english}`)
      textarea.focus()
      textarea.selectionStart = textarea.selectionEnd = textarea.value.length
      const paste = typeof ClipboardEvent === "function"
        ? new ClipboardEvent("paste", { bubbles: true, cancelable: true })
        : new Event("paste", { bubbles: true, cancelable: true })
      Object.defineProperty(paste, "clipboardData", {
        value: {
          getData(type) {
            if (type === "text/html") return "<p>A <strong>bold</strong> point.</p><ul><li>first<ul><li><em>nested</em></li></ul></li></ul>"
            if (type === "text/plain") return "A bold point.\n- first\n  nested"
            return ""
          },
        },
      })
      textarea.dispatchEvent(paste)
      if (!/\*\*bold\*\*/u.test(textarea.value)) throw new Error(`structured paste handler did not run: ${textarea.value}`)
    }, pastedWordEnglish)
    assert.equal(await page.locator("#articleTitle").inputValue(), newsFixtureArticleTitle(stamp), "the News editor is bound to this exact synthetic report before saving")
    const draftResponse = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/student/news-reports/draft", { timeout: 30000 })
    await page.click("#saveDraftBtn")
    const draftResult = await draftResponse
    assert.equal(draftResult.status(), 200, "News Save returns HTTP 200")
    const draftBody = await draftResult.json()
    assert.ok(draftBody.item?.id, "News Save returns the persisted report identity")
    assert.equal(draftBody.item.articleTitle, newsFixtureArticleTitle(stamp), "News Save preserves the exact synthetic report content")
    reportId = draftBody.item.id
    await page.waitForFunction(() => /Draft saved/i.test(document.getElementById("formStatus")?.textContent || ""))
    const savedDraft = await prisma.studentNewsReport.findUnique({ where: { id: reportId }, select: { vocabularyJson: true, submissionState: true } })
    assert.equal(savedDraft?.submissionState, draftBody.item.submissionState, "draft Save preserves the report's existing submission state")
    assert.equal(savedDraft?.vocabularyJson?.length, 5)
    assert.equal(savedDraft?.vocabularyJson?.find((entry) => entry.english === "computer")?.syllabication, "com-pút-er")
    assert.match(savedDraft?.vocabularyJson?.find((entry) => entry.english === pastedWordEnglish)?.definition || "", /\*\*bold\*\*[\s\S]*- first[\s\S]*\n[ ]{4}- \*nested\*/u)
    await page.reload({ waitUntil: "domcontentloaded" })
    await page.locator("#appPanel").waitFor({ state: "visible", timeout: 30000 })
    await page.locator("#openNewsPageBtn").click()
    await page.locator("#newsPageCard").waitFor({ state: "visible", timeout: 30000 })
    await page.waitForFunction((expected) => document.getElementById("articleTitle")?.value === expected, newsFixtureArticleTitle(stamp))
    assert.equal(await page.locator('#newsVocabularyRows [data-vocabulary-field="english"]').count(), 5, "the saved five-word News draft restores after reload")
    const adminReviewDrafts = await listStudentNewsReportsForReview({ status: "all", studentRefId })
    assert.equal(adminReviewDrafts.items.some((item) => item.id === reportId), false, "a persisted student draft stays out of the admin review list")
    const draftCalendarEvent = page.locator("#calendarGrid .fc-event-news-status").filter({ hasText: "DRAFT" }).first()
    if (await draftCalendarEvent.count()) {
      assert.match(await draftCalendarEvent.getAttribute("title") || "", /Draft saved; not submitted for review\./u)
    } else {
      const draftReportRecord = await prisma.studentNewsReport.findUnique({ where: { id: reportId }, select: { reportDate: true } })
      assert.ok(draftReportRecord?.reportDate)
      const reportDay = new Date(draftReportRecord.reportDate)
      reportDay.setHours(0, 0, 0, 0)
      const competingSameDayReports = await prisma.studentNewsReport.count({
        where: {
          studentRefId,
          id: { not: reportId },
          reportDate: { gte: reportDay, lt: new Date(reportDay.getTime() + 86400000) },
          submissionState: { not: "draft" },
        },
      })
      assert.ok(competingSameDayReports > 0, "a same-day non-draft report may own the calendar's single date status")
      assert.ok(await page.locator("#calendarGrid .fc-event-news-status").count(), "the calendar still renders the date-level report status")
    }

    const computerSyllabication = await newsVocabularySyllabicationField(page, "computer")
    await computerSyllabication.fill("com-PU-ter")
    const invalidDivisionResponse = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/student/news-reports/check", { timeout: 30000 })
    await page.click("#checkBtn")
    const invalidDivisionResult = await invalidDivisionResponse.catch(async (error) => {
      const state = await page.evaluate(() => ({
        formStatus: document.getElementById("formStatus")?.textContent || "",
        checkDisabled: document.getElementById("checkBtn")?.disabled ?? null,
        checkVisible: Boolean(document.getElementById("checkBtn")?.getClientRects().length),
        activeNewsRows: document.querySelectorAll("#newsVocabularyRows [data-news-vocabulary-row]").length,
      }))
      throw new Error(`${error.message}; Check state=${JSON.stringify(state)}`)
    })
    const invalidDivisionBody = await invalidDivisionResult.json()
    assert.equal(invalidDivisionResult.status(), 200, "an invalid authoritative division is saved with validation guidance")
    assert.equal(invalidDivisionBody.saved, true)
    assert.equal(invalidDivisionBody.mmrPassed, false)
    assert.match(invalidDivisionBody.mmrFailedFields.vocabulary.message, /written division|incorrect/u)
    assert.doesNotMatch(JSON.stringify(invalidDivisionBody.mmrFailedFields), /com-put-er|com-pút-er/iu, "server feedback does not reveal the authoritative correction")
    const savedInvalidDivision = await prisma.studentNewsReport.findUnique({ where: { id: reportId }, select: { vocabularyJson: true, submissionState: true } })
    assert.equal(savedInvalidDivision?.submissionState, "draft")
    assert.equal(savedInvalidDivision?.vocabularyJson?.find((entry) => entry.english === "computer")?.syllabication, "com-pú-ter", "the submitted division remains available for student correction")
    await page.waitForFunction(() => document.querySelector("#checkBtn")?.disabled === false, null, { timeout: 30000 })
    const invalidDivisionModal = page.locator("#newsComplianceModalCloseActionBtn")
    if (await invalidDivisionModal.isVisible().catch(() => false)) await invalidDivisionModal.click()
    await (await newsVocabularySyllabicationField(page, "computer")).fill("com-PUT-er")
    assert.equal(await (await newsVocabularySyllabicationField(page, "computer")).inputValue(), "com-PUT-er", "the corrected division remains in the computer row after the first Check rerenders News")

    const checkResponse = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/student/news-reports/check", { timeout: 30000 })
    await page.click("#checkBtn")
    const checkResult = await checkResponse.catch(async (error) => {
      const status = await page.locator("#formStatus").innerText().catch(() => "unavailable")
      const disabled = await page.locator("#checkBtn").isDisabled().catch(() => true)
      throw new Error(`${error.message}; News status: ${status}; Check disabled: ${disabled}`)
    })
    const checkBody = await checkResult.json()
    assert.equal(checkResult.status(), 200, "News Check returns HTTP 200")
    assert.equal(checkBody.mmrPassed, true, "five-word News Check passes after the exact vocabulary row is corrected")
    await page.waitForFunction(() => /CHECKS PASSED|Minimum requirements met|Saved\./iu.test(document.getElementById("formStatus")?.textContent || ""), null, { timeout: 30000 })
    await page.locator("#newsGrammarCheckWait").waitFor({ state: "hidden", timeout: 30000 })
    const complianceClose = page.locator("#newsComplianceModalCloseActionBtn")
    if (await complianceClose.isVisible().catch(() => false)) await complianceClose.click()
    await page.locator("#newsComplianceModal").waitFor({ state: "hidden", timeout: 30000 })
    const checkedReport = await prisma.studentNewsReport.findUnique({ where: { id: reportId }, select: { vocabularyJson: true, submissionState: true, mmrPassedAt: true, dateSatisfiedAt: true } })
    assert.equal(checkedReport?.submissionState, "ready")
    assert.ok(checkedReport?.mmrPassedAt)
    assert.ok(checkedReport?.dateSatisfiedAt)
    assert.equal(checkedReport?.vocabularyJson?.length, 5)
    await page.waitForFunction(() => [...document.querySelectorAll("#calendarGrid .fc-event-news-status")].some((event) => event.textContent.trim().toLowerCase() === "ready"), null, { timeout: 10000 })
    const readyCalendarEvent = page.locator("#calendarGrid .fc-event-news-status").filter({ hasText: /^Ready$/i }).first()
    assert.match(await readyCalendarEvent.getAttribute("title") || "", /Checks passed; not submitted for review\./u)
    const wordData = await page.evaluate(async () => {
      const response = await fetch("/api/student/new-words", { credentials: "include" })
      return { status: response.status, body: await response.json() }
    })
    assert.equal(wordData.status, 200, "authenticated New Words list returns HTTP 200")
    const words = (wordData.body.items || []).filter((word) => word.sourceReportId === reportId)
    assert.deepEqual(words.map((word) => word.english).sort(), expectedSeedWords.map((word) => word.english).sort(), "every new real word is seeded from the checked News report without duplicating an existing student word")
    const newsPastedDefinition = savedDraft.vocabularyJson.find((entry) => entry.english === pastedWordEnglish)?.definition
    const seededPastedWord = words.find((word) => word.english === pastedWordEnglish)
    assert.equal((wordData.body.items || []).filter((word) => word.english?.toLocaleLowerCase("en-US") === pastedWordEnglish.toLocaleLowerCase("en-US")).length, 1, "the News word appears exactly once in New Words whether it was newly seeded or already existed")
    if (seededPastedWord) assert.equal(seededPastedWord.definition, newsPastedDefinition, "News to New Words preserves the exact formatted definition text")
    for (const word of words.filter((entry) => entry.english !== "computer")) {
      const submitted = await page.evaluate(async (entry) => {
        const response = await fetch("/api/student/library/submissions", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sourceId: entry.id, entry }) })
        return { status: response.status, body: await response.json() }
      }, word)
      assert.equal(submitted.status, 201, `Library submission succeeds for ${word.english}`)
      assert.equal(submitted.body.ok, true)
      newsContributionIds.push(submitted.body.contribution.id)
      newsLibraryRowIdsByWord.set(word.english, submitted.body.contribution.entryId || submitted.body.contribution.id)
      if (word.english === pastedWordEnglish) {
        const savedContribution = await prisma.libraryContribution.findUnique({ where: { id: submitted.body.contribution.id }, select: { payloadJson: true } })
        assert.equal(savedContribution?.payloadJson?.definition, newsPastedDefinition, "New Words to Library preserves the exact formatted definition text")
      }
    }
    if (!newsLibraryRowIdsByWord.has(pastedWordEnglish)) {
      const reportWord = savedDraft.vocabularyJson.find((entry) => entry.english === pastedWordEnglish)
        ? { ...savedDraft.vocabularyJson.find((entry) => entry.english === pastedWordEnglish), id: `news-library-word-${stamp}-${pastedWordEnglish}` }
        : null
      assert.ok(reportWord?.id, "the saved News vocabulary row is available for the Library handoff")
      const submitted = await page.evaluate(async (entry) => {
        const response = await fetch("/api/student/library/submissions", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sourceId: entry.id, entry }) })
        return { status: response.status, body: await response.json() }
      }, reportWord)
      assert.equal(submitted.status, 201, `Library submission succeeds for the existing News word ${pastedWordEnglish}`)
      assert.equal(submitted.body.ok, true)
      newsContributionIds.push(submitted.body.contribution.id)
      newsLibraryRowIdsByWord.set(pastedWordEnglish, submitted.body.contribution.entryId || submitted.body.contribution.id)
      const savedContribution = await prisma.libraryContribution.findUnique({ where: { id: submitted.body.contribution.id }, select: { payloadJson: true } })
      assert.equal(savedContribution?.payloadJson?.definition, newsPastedDefinition, "the existing News word definition is preserved in its Library contribution")
    }

    const weekSetButtons = page.locator('#newsPageQueueBody button[data-open-news-week-set]')
    const weekSetCount = await weekSetButtons.count()
    let weekWords = []
    let foundCheckedReport = false
    for (let index = 0; index < weekSetCount; index += 1) {
      await weekSetButtons.nth(index).click()
      await page.locator("#newsWeekSetModal").waitFor({ state: "visible", timeout: 10000 })
      const viewerIndex = page.locator("#newsWeekSetModalIndex")
      const [, viewerTotalText] = (await viewerIndex.innerText()).split("/")
      const viewerTotal = Number.parseInt(viewerTotalText, 10)
      assert.ok(Number.isInteger(viewerTotal) && viewerTotal > 0, "the selected week set exposes its report count")
      for (let reportIndex = 0; reportIndex < viewerTotal; reportIndex += 1) {
        const currentArticleTitle = await page.locator("#newsViewerArticleTitle").inputValue()
        if (currentArticleTitle === newsFixtureArticleTitle(stamp)) {
          weekWords = await page.locator('#newsWeekSetModalVocabularyRows [data-vocabulary-field="english"]').evaluateAll((inputs) => inputs.map((input) => input.value).filter(Boolean))
          assert.equal(await page.locator("#newsViewerReviewStatusChip").innerText(), "-", "the synthetic ready report has no admin review status before Submit")
          foundCheckedReport = true
          break
        }
        if (reportIndex + 1 < viewerTotal) await page.locator("#newsWeekSetModalNextBtn").click()
      }
      if (foundCheckedReport) {
        break
      }
      await page.locator("#newsWeekSetModalCloseActionBtn").click()
      await page.locator("#newsWeekSetModal").waitFor({ state: "hidden", timeout: 10000 })
    }
    assert.ok(foundCheckedReport, "the checked synthetic report is visible in its week-set modal")
    assert.deepEqual(weekWords.sort(), NEWS_WORDS.map((word) => word.english).sort(), "week-set modal renders the same five News words")
    await page.locator("#newsWeekSetModalCloseActionBtn").click()

    await page.goto(`${ORIGIN}/student/library.html?apiOrigin=${encodeURIComponent(ORIGIN)}&myWords=true`, { waitUntil: "domcontentloaded" })
    await page.locator("#libraryStatus").waitFor({ state: "visible", timeout: 30000 })
    await page.locator("#studentLibraryAddOneBtn").click()
    const newWordRow = page.locator("#studentLibraryNewWordsRows [data-news-vocabulary-row]").last()
    savedNewWordEnglish = `regressionword-${alphaStamp}`
    await newWordRow.locator('[data-vocabulary-field="partOfSpeech"]').selectOption("noun")
    await newWordRow.locator('[data-vocabulary-field="english"]').fill(savedNewWordEnglish)
    await newWordRow.locator('[data-vocabulary-field="vietnamese"]').fill("từ kiểm thử")
    await newWordRow.locator('[data-vocabulary-field="syllabication"]').fill(savedNewWordEnglish)
    await newWordRow.locator('[data-vocabulary-field="definition"]').fill("A regression word saved through the Student Library form.")
    const newWordsSaveRequest = page.waitForRequest((request) => request.method() === "PUT" && new URL(request.url()).pathname === "/api/student/new-words", { timeout: 30000 })
    const newWordsSaveResponse = page.waitForResponse((response) => response.request().method() === "PUT" && new URL(response.url()).pathname === "/api/student/new-words", { timeout: 30000 })
    await page.locator("#studentLibrarySaveWordsBtn").click()
    const [newWordsSaveRequestResult, newWordsSaveResponseResult] = await Promise.all([newWordsSaveRequest, newWordsSaveResponse])
    assert.equal(newWordsSaveResponseResult.status(), 200, "Student Library Save Changes persists a new word even when an unchanged legacy row has an internal single-letter stressed vowel")
    const originalSavePayload = newWordsSaveRequestResult.postDataJSON()
    await page.waitForFunction(() => /word saved to New Words/i.test(document.getElementById("studentLibraryNewWordsStatus")?.textContent || ""), null, { timeout: 10000 })
    const savedNewWord = await prisma.studentNewWord.findFirst({ where: { studentRefId, englishKey: savedNewWordEnglish } })
    assert.ok(savedNewWord?.id, "the new word is persisted in the student New Words table")
    newWordsFixtureIds.push(savedNewWord.id)
    const repeatedSave = await page.evaluate(async (payload) => {
      const response = await fetch("/api/student/new-words", { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      return { status: response.status, body: await response.json() }
    }, originalSavePayload)
    assert.equal(repeatedSave.status, 200, "replaying the exact original Student Library request succeeds")
    assert.equal(repeatedSave.body.items.filter((word) => word.english === savedNewWordEnglish).length, 1, "the replay response contains the new word exactly once")
    assert.equal(repeatedSave.body.items.find((word) => word.english === savedNewWordEnglish)?.id, savedNewWord.id, "the original retry retains the saved New Words ID")
    const replayedNewWord = await prisma.studentNewWord.findUnique({ where: { id: savedNewWord.id }, select: { updatedAt: true } })
    assert.equal(replayedNewWord?.updatedAt.toISOString(), savedNewWord.updatedAt.toISOString(), "an exact request retry does not rewrite the saved New Words row")
    const persistedRegressionWords = await prisma.studentNewWord.findMany({
      where: { studentRefId, englishKey: { in: [savedNewWordEnglish, legacyWordEnglish] } },
      select: { id: true, englishKey: true, syllabication: true },
    })
    assert.equal(persistedRegressionWords.filter((word) => word.englishKey === savedNewWordEnglish).length, 1, "replaying the save does not duplicate the new word")
    const persistedLegacyWord = persistedRegressionWords.find((word) => word.englishKey === legacyWordEnglish)
    assert.equal(persistedLegacyWord?.id, invalidLegacyWord.id, "the unchanged legacy word remains in place across repeated saves")
    assert.equal(persistedLegacyWord?.syllabication, "leg-a-cy-con-fed-er-á-tions", "the unchanged legacy syllabication is preserved")
    await page.reload({ waitUntil: "domcontentloaded" })
    await page.locator("#libraryStatus").waitFor({ state: "visible", timeout: 10000 })
    const reloadedNewWords = await page.evaluate(async () => {
      const response = await fetch("/api/student/new-words", { credentials: "include" })
      return { status: response.status, body: await response.json() }
    })
    assert.equal(reloadedNewWords.status, 200, "the authenticated New Words list remains available after page reload")
    assert.equal(reloadedNewWords.body.items.filter((word) => word.english === savedNewWordEnglish).length, 1, "the saved word is still persisted exactly once after page reload")
    const savedDraftCard = page.locator(`[data-student-library-saved-word="${savedNewWord.id}"]`)
    await savedDraftCard.waitFor({ state: "visible", timeout: 10000 })
    await savedDraftCard.locator("summary").click()
    assert.match(await savedDraftCard.innerText(), /Review state: Saved draft/u, "the saved draft and its state are visible after reload")
    await savedDraftCard.locator(`[data-student-library-edit-word="${savedNewWord.id}"]`).click()
    const repeatedFormRow = page.locator(`#studentLibraryNewWordsRows [data-student-library-new-word-id="${savedNewWord.id}"]`)
    await repeatedFormRow.waitFor({ state: "visible", timeout: 10000 })
    assert.equal(await repeatedFormRow.locator('[data-vocabulary-field="english"]').inputValue(), savedNewWord.english, "Edit restores the saved English word into the form")
    assert.equal(await repeatedFormRow.locator('[data-vocabulary-field="definition"]').inputValue(), savedNewWord.definition, "Edit restores the saved definition into the form")
    const editedDefinition = `${savedNewWord.definition} Updated in the visible edit form.`
    await repeatedFormRow.locator('[data-vocabulary-field="definition"]').fill(editedDefinition)
    const repeatedFormResponse = page.waitForResponse((response) => response.request().method() === "PUT" && new URL(response.url()).pathname === "/api/student/new-words", { timeout: 30000 })
    await page.locator("#studentLibrarySaveWordsBtn").click()
    assert.equal((await repeatedFormResponse).status(), 200, "saving an edited saved Library word succeeds")
    await page.waitForFunction(() => /word saved to New Words/i.test(document.getElementById("studentLibraryNewWordsStatus")?.textContent || ""), null, { timeout: 10000 })
    const repeatedFormWord = await prisma.studentNewWord.findFirst({ where: { studentRefId, englishKey: savedNewWordEnglish } })
    assert.equal(repeatedFormWord?.id, savedNewWord.id, "repeating the visible form keeps the original New Words row")
    assert.equal(repeatedFormWord?.definition, editedDefinition, "editing a saved word persists the changed definition on the original row")
    assert.equal(await prisma.studentNewWord.count({ where: { studentRefId, englishKey: savedNewWordEnglish } }), 1, "repeating the visible form does not create a duplicate New Words row")
    await page.reload({ waitUntil: "domcontentloaded" })
    const editedDraftCard = page.locator(`[data-student-library-saved-word="${savedNewWord.id}"]`)
    await editedDraftCard.waitFor({ state: "visible", timeout: 10000 })
    await editedDraftCard.locator("summary").click()
    await editedDraftCard.locator(`[data-student-library-edit-word="${savedNewWord.id}"]`).click()
    const unchangedFormRow = page.locator(`#studentLibraryNewWordsRows [data-student-library-new-word-id="${savedNewWord.id}"]`)
    await unchangedFormRow.waitFor({ state: "visible", timeout: 10000 })
    const unchangedUpdatedAt = repeatedFormWord.updatedAt.toISOString()
    const unchangedSaveResponse = page.waitForResponse((response) => response.request().method() === "PUT" && new URL(response.url()).pathname === "/api/student/new-words", { timeout: 30000 })
    await page.locator("#studentLibrarySaveWordsBtn").click()
    assert.equal((await unchangedSaveResponse).status(), 200, "replaying the unchanged visible edit succeeds idempotently")
    const unchangedReplayWord = await prisma.studentNewWord.findUnique({ where: { id: savedNewWord.id }, select: { id: true, updatedAt: true } })
    assert.equal(unchangedReplayWord?.id, savedNewWord.id, "unchanged replay preserves the New Words row ID")
    assert.equal(unchangedReplayWord?.updatedAt.toISOString(), unchangedUpdatedAt, "unchanged replay does not rewrite the saved New Words row")
    const failedReloadFixtureCount = await prisma.studentNewWord.count({ where: { studentRefId, archivedAt: null } })
    await page.locator("#studentLibraryAddOneBtn").click()
    const failedReloadRow = page.locator("#studentLibraryNewWordsRows [data-news-vocabulary-row]").last()
    await failedReloadRow.locator('[data-vocabulary-field="partOfSpeech"]').selectOption("noun")
    await failedReloadRow.locator('[data-vocabulary-field="english"]').fill(`reloadfailureword-${alphaStamp}`)
    await failedReloadRow.locator('[data-vocabulary-field="vietnamese"]').fill("từ kiểm thử")
    await failedReloadRow.locator('[data-vocabulary-field="syllabication"]').fill(`reloadfailureword-${alphaStamp}`)
    await failedReloadRow.locator('[data-vocabulary-field="definition"]').fill("A new word that must not replace saved drafts when reload fails.")
    expectedUnavailableConsoleErrors += 1
    await page.route("**/api/student/new-words", async (route) => {
      if (route.request().method() === "GET") await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Synthetic New Words reload failure" }) })
      else await route.continue()
    })
    const failedReloadSaveResponse = page.waitForResponse((response) => response.request().method() === "PUT" && new URL(response.url()).pathname === "/api/student/new-words", { timeout: 3000 }).catch(() => null)
    await page.locator("#studentLibrarySaveWordsBtn").click()
    assert.equal(await failedReloadSaveResponse, null, "a failed draft reload prevents a destructive replacement save")
    assert.match(await page.locator("#studentLibraryNewWordsStatus").innerText(), /Synthetic New Words reload failure/u)
    assert.equal(await prisma.studentNewWord.count({ where: { studentRefId, archivedAt: null } }), failedReloadFixtureCount, "the failed reload preserves every saved New Words record")
    await page.unroute("**/api/student/new-words")
    await failedReloadRow.locator(".news-vocabulary-row-menu summary").click()
    await failedReloadRow.locator(".news-vocabulary-remove").click()
    const reviewSubmissionCandidates = [
      { english: "tomato", partOfSpeech: "noun", syllabication: "TO-ma-to", canonical: "tó-ma-to" },
      { english: "record", partOfSpeech: "noun", syllabication: "re-CORD", canonical: "ré-cord" },
      { english: "address", partOfSpeech: "noun", syllabication: "ad-DRESS", canonical: "ád-dress" },
      { english: "example", partOfSpeech: "noun", syllabication: "EX-am-ple", canonical: "éx-am-ple" },
      { english: "important", partOfSpeech: "adjective", syllabication: "IM-por-tant", canonical: "ím-por-tant" },
    ]
    const existingReviewWordKeys = new Set((await prisma.studentNewWord.findMany({
      where: { studentRefId, englishKey: { in: reviewSubmissionCandidates.map((entry) => entry.english) } },
      select: { englishKey: true },
    })).map((entry) => entry.englishKey))
    const reviewWord = reviewSubmissionCandidates.find((entry) => entry.partOfSpeech === "noun" && !existingReviewWordKeys.has(entry.english))
    assert.ok(reviewWord, "a known-word review fixture is available without editing an existing New Words row")
    await page.locator("#studentLibraryAddOneBtn").click()
    const reviewWordRow = page.locator("#studentLibraryNewWordsRows [data-news-vocabulary-row]").last()
    await reviewWordRow.locator('[data-vocabulary-field="partOfSpeech"]').selectOption(reviewWord.partOfSpeech)
    const renderedNounControls = await reviewWordRow.evaluate((row) => ({
      partOfSpeech: row.querySelector('[data-vocabulary-field="partOfSpeech"]')?.value || "",
      surfaceHidden: row.querySelector("[data-vocabulary-pos-parameters]")?.hidden ?? true,
      countabilityPresent: Boolean(row.querySelector('[data-vocabulary-esl-field="countability"]')),
    }))
    assert.equal(renderedNounControls.countabilityPresent, true, `selecting noun reveals shared classification controls: ${JSON.stringify(renderedNounControls)}`)
    await reviewWordRow.locator('[data-vocabulary-esl-field="countability"]').selectOption("countable")
    await reviewWordRow.locator('[data-vocabulary-esl-field="physicalQuality"]').selectOption("abstract")
    await reviewWordRow.locator('[data-vocabulary-esl-field="grammaticalNumber"]').selectOption("singular")
    await reviewWordRow.locator('[data-vocabulary-esl-field="primaryClassification"]').selectOption("common")
    await reviewWordRow.locator('[data-vocabulary-field="english"]').fill(reviewWord.english)
    await reviewWordRow.locator('[data-vocabulary-field="vietnamese"]').fill("từ kiểm thử")
    await reviewWordRow.locator('[data-vocabulary-field="syllabication"]').fill(reviewWord.syllabication)
    await reviewWordRow.locator('[data-vocabulary-field="definition"]').fill("Synthetic known-word stress mismatch submitted for human review.")
    const reviewSaveResponse = page.waitForResponse((response) => response.request().method() === "PUT" && new URL(response.url()).pathname === "/api/student/new-words", { timeout: 30000 })
    const reviewContributionResponse = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/student/library/submissions", { timeout: 30000 })
    await page.locator("#studentLibrarySubmitWordsBtn").click()
    assert.equal((await reviewSaveResponse).status(), 200, "Submit to Review saves a structurally valid known-word syllabication mismatch")
    const reviewContributionResult = await reviewContributionResponse
    assert.equal(reviewContributionResult.status(), 201, "Submit to Review creates the pending Library contribution")
    const reviewContributionBody = await reviewContributionResult.json()
    assert.equal(reviewContributionBody.ok, true)
    assert.equal(reviewContributionBody.contribution.status, "pending_review")
    newsContributionIds.push(reviewContributionBody.contribution.id)
    const savedReviewWord = await prisma.studentNewWord.findFirst({ where: { studentRefId, englishKey: reviewWord.english } })
    assert.ok(savedReviewWord?.id, "the review word is persisted in New Words")
    newWordsFixtureIds.push(savedReviewWord.id)
    assert.equal(savedReviewWord.syllabication, reviewWord.canonical, "the review path preserves the canonical accented stress while remaining editable")
    assert.equal(savedReviewWord.eslJson?.countability, "countable", "the New Words save persists noun countability")
    assert.equal(savedReviewWord.eslJson?.physicalQuality, "abstract", "the New Words save persists noun quality")
    assert.equal(savedReviewWord.eslJson?.grammaticalNumber, "singular", "the New Words save persists noun number")
    assert.equal(savedReviewWord.eslJson?.primaryClassification, "common", "the New Words save persists noun classification")
    const savedReviewCard = page.locator(`[data-student-library-saved-word="${savedReviewWord.id}"]`)
    await savedReviewCard.waitFor({ state: "visible", timeout: 10000 })
    await savedReviewCard.locator("summary").click()
    assert.match(await savedReviewCard.innerText(), /Review state: Waiting for Library review/u, "the saved word shows its current review state")
    const reviewRevisionCount = await prisma.libraryContributionRevision.count({ where: { contributionId: reviewContributionBody.contribution.id } })
    assert.equal(reviewRevisionCount, 1, "one visible Submit for Review creates one contribution revision")
    await savedReviewCard.locator(`[data-student-library-edit-word="${savedReviewWord.id}"]`).click()
    const repeatedReviewSaveResponse = page.waitForResponse((response) => response.request().method() === "PUT" && new URL(response.url()).pathname === "/api/student/new-words", { timeout: 30000 })
    const repeatedReviewContributionResponse = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/student/library/submissions", { timeout: 30000 })
    await page.locator("#studentLibrarySubmitWordsBtn").click()
    assert.equal((await repeatedReviewSaveResponse).status(), 200, "replaying the visible review action saves the same New Words row")
    const repeatedReviewContributionResult = await repeatedReviewContributionResponse
    assert.equal(repeatedReviewContributionResult.status(), 201, "replaying the visible review action reuses the review contribution")
    const repeatedReviewContributionBody = await repeatedReviewContributionResult.json()
    assert.equal(repeatedReviewContributionBody.contribution.id, reviewContributionBody.contribution.id, "visible review replay preserves the original contribution identity")
    await page.waitForFunction(() => /word submitted to Library for review/i.test(document.getElementById("studentLibraryNewWordsStatus")?.textContent || ""), null, { timeout: 10000 })
    assert.equal(await prisma.libraryContributionRevision.count({ where: { contributionId: reviewContributionBody.contribution.id } }), reviewRevisionCount, "replaying the visible review action creates no duplicate revision")
    const reviewReplay = await page.evaluate(async ({ sourceId, entry }) => {
      const response = await fetch("/api/student/library/submissions", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sourceId, entry, reviewSubmission: true }) })
      return { status: response.status, body: await response.json() }
    }, { sourceId: savedReviewWord.id, entry: { ...reviewWord, id: savedReviewWord.id, vietnamese: "từ kiểm thử", definition: "Synthetic known-word stress mismatch submitted for human review.", syllabication: savedReviewWord.syllabication, esl: savedReviewWord.eslJson } })
    assert.equal(reviewReplay.status, 201, "replaying Submit to Review is idempotent")
    assert.equal(reviewReplay.body.contribution.id, reviewContributionBody.contribution.id, "the same student source retains its single review contribution")
    assert.equal(await prisma.libraryContributionRevision.count({ where: { contributionId: reviewContributionBody.contribution.id } }), reviewRevisionCount, "replaying unchanged review content creates no revision")
    await page.reload({ waitUntil: "domcontentloaded" })
    await page.locator("#libraryStatus").waitFor({ state: "visible", timeout: 10000 })
    const persistedReviewWord = await page.evaluate(async (english) => {
      const response = await fetch("/api/student/new-words", { credentials: "include" })
      const body = await response.json()
      return { status: response.status, items: body.items || [], english }
    }, reviewWord.english)
    assert.equal(persistedReviewWord.status, 200, "the submitted review word remains available after page reload")
    assert.equal(persistedReviewWord.items.filter((word) => word.english === reviewWord.english).length, 1, "the reviewed New Words row survives reload exactly once")
    assert.equal(persistedReviewWord.items.find((word) => word.english === reviewWord.english)?.reviewStatus, "pending_review", "the review state is returned after page reload")
    const reloadedReviewCard = page.locator(`[data-student-library-saved-word="${savedReviewWord.id}"]`)
    await reloadedReviewCard.waitFor({ state: "visible", timeout: 10000 })
    await reloadedReviewCard.locator("summary").click()
    assert.match(await reloadedReviewCard.innerText(), /Review state: Waiting for Library review/u, "the rendered review state remains visible after reload")
    for (const word of words.filter((entry) => entry.english !== "computer")) {
      await page.locator("#librarySearch").fill(word.english)
      await page.locator('#libraryFilters button[type="submit"]').click()
      const matchingLibraryRow = newsLibraryRowIdsByWord.get(word.english)
      await page.locator(`[data-entry-id="${matchingLibraryRow}"]`).waitFor({ state: "visible", timeout: 30000 })
      assert.equal(await page.locator(`[data-entry-id="${matchingLibraryRow}"]`).innerText(), "Edit", `Student Library exposes Edit for ${word.english}`)
    }
    const pastedLibraryRowId = newsLibraryRowIdsByWord.get(pastedWordEnglish)
    assert.ok(pastedLibraryRowId, "the pasted News word is submitted for Library review")
    await page.locator("#libraryMyWords").check()
    await page.locator("#librarySearch").fill(pastedWordEnglish)
    await page.locator('#libraryFilters button[type="submit"]').click()
    const pastedContributionButton = page.locator(`[data-entry-id="${pastedLibraryRowId}"]`)
    await pastedContributionButton.waitFor({ state: "visible", timeout: 30000 })
    await clickWithPointerDiagnostics(pastedContributionButton, page)
    const newsEditDialog = page.locator("dialog.library-edit-dialog")
    await newsEditDialog.waitFor({ state: "visible", timeout: 10000 })
    const libraryDefinition = await newsEditDialog.locator('[data-vocabulary-field="definition"]').inputValue()
    assert.equal(libraryDefinition, newsPastedDefinition, "Library reload returns the exact News definition text")
    const formattedDefinitionViews = await page.evaluate(([newsDefinition, libraryValue]) => [
      window.SIS_VOCABULARY_ESL.definitionHtml(newsDefinition),
      window.SIS_VOCABULARY_ESL.definitionHtml(libraryValue),
    ], [newsPastedDefinition, libraryDefinition])
    assert.equal(formattedDefinitionViews[1], formattedDefinitionViews[0], "News and Library render the same definition HTML")
    assert.match(formattedDefinitionViews[0], /<ul>[\s\S]*<ul>[\s\S]*nested[\s\S]*<\/ul>[\s\S]*<\/ul>/u, "nested list formatting survives both paths")
    await newsEditDialog.locator("[data-library-edit-cancel]").click()

    for (const fixture of lifecycleFixtures) {
      await page.locator("#librarySearch").fill(fixture.english)
      await page.locator('#libraryFilters button[type="submit"]').click()
      const entryButton = page.locator(`[data-entry-id="${fixture.entryId}"]`)
      if (fixture.label === "expired") {
        await page.locator("#libraryStatus").waitFor({ state: "visible", timeout: 30000 })
        await page.waitForFunction(() => !/Loading/u.test(document.getElementById("libraryStatus")?.textContent || ""), null, { timeout: 30000 })
        assert.equal(await entryButton.count(), 0, "expired contribution has no Edit control")
        expectedForbiddenConsoleErrors += 1
        const rejected = await page.evaluate(async ({ entryId, payload }) => {
          const response = await fetch(`/api/student/library/entries/${encodeURIComponent(entryId)}/edit`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
          return { status: response.status, body: await response.json() }
        }, { entryId: fixture.entryId, payload: fixture.payload })
        assert.equal(rejected.status, 403, "expired canonicalized contribution is blocked server-side")
        continue
      }
      await entryButton.waitFor({ state: "visible", timeout: 30000 })
      assert.equal(await entryButton.innerText(), "Edit", `${fixture.label} owned contribution remains editable`)
      await entryButton.click()
      const dialog = page.locator("dialog.library-edit-dialog")
      await dialog.waitFor({ state: "visible", timeout: 10000 })
      assert.equal(await dialog.locator('[data-vocabulary-field="english"]').inputValue(), fixture.english)
      assert.equal(await dialog.locator('[data-vocabulary-field="definition"]').inputValue(), fixture.payload.definition)
      await dialog.locator('[data-vocabulary-field="vietnamese"]').fill(`${fixture.label} edited`)
      const responseWait = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === `/api/student/library/entries/${fixture.entryId}/edit`, { timeout: 30000 })
      await dialog.locator("[data-library-edit-submit]").click()
      assert.equal((await responseWait).status(), 201, `${fixture.label} Edit -> Submit returns HTTP 201`)
      await dialog.waitFor({ state: "detached", timeout: 10000 })
      const refreshed = await prisma.libraryContribution.findUnique({ where: { id: fixture.contributionId }, select: { payloadJson: true } })
      assert.equal(refreshed?.payloadJson?.vietnamese, `${fixture.label} edited`)
    }
    assert.equal(expectedBadRequestConsoleErrors, 0, "the expected invalid-save response is the only ignored bad-request console message")
    assert.equal(expectedUnavailableConsoleErrors, 0, "the only ignored unavailable response is the synthetic New Words reload failure")
    assert.deepEqual(consoleErrors, [], `browser console errors: ${consoleErrors.join(" | ")}`)
    assert.deepEqual(requestFailures, [], `browser request failures: ${requestFailures.join(" | ")}`)
    await page.screenshot({ path: "/tmp/student-news-library-lifecycle.png", fullPage: true })
  }
  await runWorkflow()
})
