import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import test from "node:test"
import { resolveStandardStudentCredentials } from "./helpers/standard-portal-credentials.mjs"
import { cleanupStaleNewsLibraryFixtures, STALE_NEWS_LIBRARY_FIXTURE_AGE_MS } from "../tools/cleanup-stale-news-library-fixtures.mjs"
import { applyKeepaliveTestEnvironment, readKeepaliveTestEnvironment } from "../tools/keepalive-test-environment.mjs"
import "../tools/assert-prisma-environment.mjs"

const RUNTIME = readKeepaliveTestEnvironment()
const NIGHTLY_TEST_ENABLED = RUNTIME?.environment === "test" && process.env.SIS_KEEPALIVE_NO_EXTERNAL_MESSAGES === "1"
const SKIP_REASON = !NIGHTLY_TEST_ENABLED
  ? "Stale News and Library cleanup integration requires the no-send sis-test nightly environment"
  : false

test("nightly News and Library orphan cleanup is test-only, age-bounded, and idempotent", { skip: SKIP_REASON }, async (t) => {
  applyKeepaliveTestEnvironment(RUNTIME)
  const credentials = resolveStandardStudentCredentials(RUNTIME.values)
  assert.equal(credentials.user, "mark001", "the cleanup fixture uses only the designated test student")
  const { getSharedPrismaClient } = await import("../src/infra/db/prisma-client.mjs")
  const prisma = await getSharedPrismaClient()
  const student = await prisma.student.findUnique({ where: { eaglesId: credentials.user }, select: { id: true } })
  assert.ok(student?.id, "the exact test student is linked to sis-test")

  const stamp = randomUUID()
  const now = Date.now()
  const staleCreatedAt = new Date(now - STALE_NEWS_LIBRARY_FIXTURE_AGE_MS - 60000)
  const freshCreatedAt = new Date(now - 60000)
  const fixture = {
    staleReportId: `news-library-report-${stamp}-stale`,
    freshReportId: `news-library-report-${stamp}-fresh`,
    unrelatedReportId: `news-library-report-${stamp}-unrelated`,
    staleRepeatCheckReportId: `news-check-repeat-${stamp}-stale`,
    staleReviewLifecycleReportId: `news-review-lifecycle-${stamp}-stale`,
    staleEntryId: `student-news-library-lifecycle-entry-${stamp}-stale`,
    freshEntryId: `student-news-library-lifecycle-entry-${stamp}-fresh`,
    unrelatedEntryId: `student-news-library-lifecycle-entry-${stamp}-unrelated`,
    staleContributionId: `student-news-library-lifecycle-contribution-${stamp}-stale`,
    freshContributionId: `student-news-library-lifecycle-contribution-${stamp}-fresh`,
    staleWordId: `nightly-cleanup-word-${stamp}-stale`,
    freshWordId: `nightly-cleanup-word-${stamp}-fresh`,
    orphanWordId: `nightly-cleanup-word-${stamp}-orphan`,
    staleHelpRequestId: `nightly-cleanup-help-${stamp}-stale`,
    freshHelpRequestId: `nightly-cleanup-help-${stamp}-fresh`,
    unrelatedHelpRequestId: `nightly-cleanup-help-${stamp}-unrelated`,
    staleOverrideKey: `nightlycleanupword${stamp.replaceAll("-", "")}`,
    freshOverrideKey: `freshcleanupword${stamp.replaceAll("-", "")}`,
    unrelatedOverrideKey: `unrelatedcleanupword${stamp.replaceAll("-", "")}`,
  }
  t.after(async () => {
    const entryIds = [fixture.staleEntryId, fixture.freshEntryId, fixture.unrelatedEntryId]
    const contributionIds = [fixture.staleContributionId, fixture.freshContributionId]
    await prisma.libraryContributionRevision.deleteMany({ where: { contributionId: { in: contributionIds } } })
    await prisma.libraryContribution.deleteMany({ where: { id: { in: contributionIds } } })
    await prisma.libraryEntryRevision.deleteMany({ where: { entryId: { in: entryIds } } })
    await prisma.libraryEntry.deleteMany({ where: { id: { in: entryIds } } })
    await prisma.studentNewWord.deleteMany({ where: { id: { in: [fixture.staleWordId, fixture.freshWordId, fixture.orphanWordId] } } })
    await prisma.studentNewsReport.deleteMany({ where: { id: { in: [fixture.staleReportId, fixture.freshReportId, fixture.unrelatedReportId, fixture.staleRepeatCheckReportId, fixture.staleReviewLifecycleReportId] } } })
    const helpRequestIds = [fixture.staleHelpRequestId, fixture.freshHelpRequestId, fixture.unrelatedHelpRequestId]
    await prisma.studentNewsVocabularyOverride.deleteMany({ where: { sourceRequestId: { in: helpRequestIds } } })
    await prisma.studentNewsVocabularyHelpRequest.deleteMany({ where: { id: { in: helpRequestIds } } })
    await prisma.$disconnect()
  })

  const createReport = async ({ id, articleTitle, createdAt, reportSequence }) => prisma.studentNewsReport.create({
    data: {
      id,
      studentRefId: student.id,
      reportDate: new Date(createdAt.getTime() - 30 * 60 * 1000),
      reportSequence,
      sourceLink: "https://example.com/news/authenticated-library-regression",
      articleTitle,
      byline: "nightly synthetic fixture",
      articleDateline: "Published January 1, 2026 at 9:00 AM ICT.",
      leadSynopsis: "A synthetic report used only to verify bounded nightly cleanup.",
      actionActor: "Synthetic test",
      actionAffected: "Synthetic records",
      actionWhere: "sis-test",
      actionWhat: "Checks repeatable orphan cleanup.",
      actionWhy: "The nightly test must recover after interrupted runs.",
      vocabularyJson: [],
      submissionState: "draft",
      reviewStatus: "submitted",
      createdAt,
    },
  })
  const createEntry = async (id, createdByName, createdAt) => prisma.libraryEntry.create({
    data: {
      id,
      normalizedKey: id.toLocaleLowerCase("en-US"),
      english: "nightly synthetic entry",
      partOfSpeech: "noun",
      vietnamese: "bản ghi kiểm thử",
      syllabication: "NIGHT-ly SYN-thet-ic EN-try",
      definition: "A synthetic entry for the nightly cleanup contract.",
      createdByName,
      lastEditedByName: createdByName,
      createdAt,
    },
  })

  await createReport({ id: fixture.staleReportId, articleTitle: `Authenticated News Library lifecycle ${stamp} stale`, createdAt: staleCreatedAt, reportSequence: 9000 })
  await createReport({ id: fixture.freshReportId, articleTitle: `Authenticated News Library lifecycle ${stamp} fresh`, createdAt: freshCreatedAt, reportSequence: 9001 })
  await createReport({ id: fixture.unrelatedReportId, articleTitle: `Unrelated report ${stamp}`, createdAt: staleCreatedAt, reportSequence: 9002 })
  await createReport({ id: fixture.staleRepeatCheckReportId, articleTitle: `Synthetic repeated Check ${stamp}`, createdAt: staleCreatedAt, reportSequence: 10000 })
  await createReport({ id: fixture.staleReviewLifecycleReportId, articleTitle: `Synthetic news review lifecycle ${stamp}`, createdAt: staleCreatedAt, reportSequence: 10001 })
  await prisma.studentNewsReport.update({
    where: { id: fixture.staleRepeatCheckReportId },
    data: { sourceLink: "https://news.example.invalid/articles/repeated-check-regression" },
  })
  await prisma.studentNewsReport.update({
    where: { id: fixture.staleReviewLifecycleReportId },
    data: { sourceLink: "https://news.example.invalid/articles/synthetic-review-lifecycle" },
  })
  await createEntry(fixture.staleEntryId, "student-news-library-regression", staleCreatedAt)
  await createEntry(fixture.freshEntryId, "student-news-library-regression", freshCreatedAt)
  await createEntry(fixture.unrelatedEntryId, "unrelated author", staleCreatedAt)

  const createHelpRequest = async (id, submissionKey, word, createdAt) => prisma.studentNewsVocabularyHelpRequest.create({
    data: {
      id,
      submissionKey,
      studentRefId: student.id,
      word,
      syllabication: "night-ly",
      checkMessage: "Synthetic nightly cleanup fixture.",
      status: "resolved",
      createdAt,
    },
  })
  await createHelpRequest(fixture.staleHelpRequestId, `student-news-check-repeat-nightly-${stamp}-stale`, fixture.staleOverrideKey, staleCreatedAt)
  await createHelpRequest(fixture.freshHelpRequestId, `student-news-check-repeat-nightly-${stamp}-fresh`, fixture.freshOverrideKey, freshCreatedAt)
  await createHelpRequest(fixture.unrelatedHelpRequestId, `unrelated-nightly-cleanup-${stamp}`, fixture.unrelatedOverrideKey, staleCreatedAt)
  await prisma.studentNewsVocabularyOverride.create({
    data: { englishKey: fixture.staleOverrideKey, english: fixture.staleOverrideKey, syllabication: "night-ly", approvedByUsername: "nightly cleanup test", sourceRequestId: fixture.staleHelpRequestId },
  })
  await prisma.studentNewsVocabularyOverride.create({
    data: { englishKey: fixture.freshOverrideKey, english: fixture.freshOverrideKey, syllabication: "night-ly", approvedByUsername: "nightly cleanup test", sourceRequestId: fixture.freshHelpRequestId },
  })
  await prisma.studentNewsVocabularyOverride.create({
    data: { englishKey: fixture.unrelatedOverrideKey, english: fixture.unrelatedOverrideKey, syllabication: "night-ly", approvedByUsername: "unrelated author", sourceRequestId: fixture.unrelatedHelpRequestId },
  })

  for (const [label, entryId, contributionId, submittedAt] of [
    ["stale", fixture.staleEntryId, fixture.staleContributionId, staleCreatedAt],
    ["fresh", fixture.freshEntryId, fixture.freshContributionId, freshCreatedAt],
  ]) {
    await prisma.libraryContribution.create({
      data: {
        id: contributionId,
        entryId,
        studentRefId: student.id,
        contributorName: credentials.user,
        sourceKind: "student_new_words",
        sourceId: `student-news-library-lifecycle-${stamp}-${label}`,
        payloadJson: { english: `nightly ${label}` },
        status: "pending_review",
        submittedAt,
      },
    })
  }

  const createWord = async (id, englishKey, createdAt, sourceReportId = null, definition = "synthetic nightly word") => prisma.studentNewWord.create({
    data: {
      id,
      studentRefId: student.id,
      englishKey,
      partOfSpeech: "noun",
      english: englishKey,
      vietnamese: "từ kiểm thử",
      syllabication: englishKey,
      definition,
      sourceReportId,
      createdAt,
    },
  })
  await createWord(fixture.staleWordId, `stalenewsword${stamp}`, staleCreatedAt, fixture.staleReportId)
  await createWord(fixture.freshWordId, `freshnewsword${stamp}`, freshCreatedAt, fixture.freshReportId)
  await createWord(fixture.orphanWordId, `regressionword-${stamp}`, staleCreatedAt, null, "A regression word saved through the Student Library form.")

  const first = await cleanupStaleNewsLibraryFixtures({ prisma, studentRefId: student.id, now })
  assert.ok(first.reports >= 3, "cleanup removes this run's stale News reports and any prior interrupted synthetic News reports")
  assert.deepEqual({ ...first, reports: 3 }, { reports: 3, newWords: 2, contributions: 1, entries: 1, helpRequests: 1, vocabularyOverrides: 1 })
  const second = await cleanupStaleNewsLibraryFixtures({ prisma, studentRefId: student.id, now })
  assert.deepEqual(second, { reports: 0, newWords: 0, contributions: 0, entries: 0, helpRequests: 0, vocabularyOverrides: 0 }, "repeating cleanup makes no further changes")

  assert.equal(await prisma.studentNewsReport.count({ where: { id: fixture.staleReportId } }), 0)
  assert.equal(await prisma.studentNewsReport.count({ where: { id: fixture.staleRepeatCheckReportId } }), 0)
  assert.equal(await prisma.studentNewsReport.count({ where: { id: fixture.staleReviewLifecycleReportId } }), 0)
  assert.equal(await prisma.studentNewWord.count({ where: { id: fixture.staleWordId } }), 0)
  assert.equal(await prisma.studentNewWord.count({ where: { id: fixture.orphanWordId } }), 0)
  assert.equal(await prisma.libraryContribution.count({ where: { id: fixture.staleContributionId } }), 0)
  assert.equal(await prisma.libraryEntry.count({ where: { id: fixture.staleEntryId } }), 0)
  assert.equal(await prisma.studentNewsReport.count({ where: { id: fixture.freshReportId } }), 1)
  assert.equal(await prisma.studentNewsReport.count({ where: { id: fixture.unrelatedReportId } }), 1)
  assert.equal(await prisma.studentNewWord.count({ where: { id: fixture.freshWordId } }), 1)
  assert.equal(await prisma.libraryContribution.count({ where: { id: fixture.freshContributionId } }), 1)
  assert.equal(await prisma.libraryEntry.count({ where: { id: fixture.freshEntryId } }), 1)
  assert.equal(await prisma.libraryEntry.count({ where: { id: fixture.unrelatedEntryId } }), 1)
  assert.equal(await prisma.studentNewsVocabularyHelpRequest.count({ where: { id: fixture.staleHelpRequestId } }), 0)
  assert.equal(await prisma.studentNewsVocabularyOverride.count({ where: { englishKey: fixture.staleOverrideKey } }), 0)
  assert.equal(await prisma.studentNewsVocabularyHelpRequest.count({ where: { id: fixture.freshHelpRequestId } }), 1)
  assert.equal(await prisma.studentNewsVocabularyOverride.count({ where: { englishKey: fixture.freshOverrideKey } }), 1)
  assert.equal(await prisma.studentNewsVocabularyHelpRequest.count({ where: { id: fixture.unrelatedHelpRequestId } }), 1)
  assert.equal(await prisma.studentNewsVocabularyOverride.count({ where: { englishKey: fixture.unrelatedOverrideKey } }), 1)
})
