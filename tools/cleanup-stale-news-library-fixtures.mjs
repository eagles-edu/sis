export const STALE_NEWS_LIBRARY_FIXTURE_AGE_MS = 12 * 60 * 60 * 1000

const LIFECYCLE_SOURCE_PREFIX = "student-news-library-lifecycle-"
const NEWS_WORD_SOURCE_PREFIX = "news-library-word-"
const REPORT_ID_PREFIX = "news-library-report-"
const REPORT_TITLE_PREFIX = "Authenticated News Library lifecycle "
const REPORT_SOURCE_LINK = "https://example.com/news/authenticated-library-regression"
const REPEAT_CHECK_REPORT_ID_PREFIX = "news-check-repeat-"
const REPEAT_CHECK_REPORT_TITLE_PREFIX = "Synthetic repeated Check "
const REPEAT_CHECK_REPORT_SOURCE_LINK = "https://news.example.invalid/articles/repeated-check-regression"
const REVIEW_LIFECYCLE_REPORT_ID_PREFIX = "news-review-lifecycle-"
const REVIEW_LIFECYCLE_REPORT_TITLE_PREFIX = "Synthetic news review lifecycle "
const REVIEW_LIFECYCLE_REPORT_SOURCE_LINK = "https://news.example.invalid/articles/synthetic-review-lifecycle"
const LIFECYCLE_ENTRY_PREFIX = "student-news-library-lifecycle-entry-"
const LIFECYCLE_ENTRY_CREATOR = "student-news-library-regression"
const NEWS_CHECK_HELP_SUBMISSION_PREFIX = "student-news-check-repeat-nightly-"
const SYNTHETIC_WORD_DEFINITIONS = Object.freeze([
  "An unchanged previously saved New Words entry with a legal internal single-letter stressed vowel.",
  "Synthetic word for failed-save contribution isolation.",
  "A regression word saved through the Student Library form.",
])

function count(result) {
  return Number(result?.count || 0)
}

export async function cleanupStaleNewsLibraryFixtures({ prisma, studentRefId, now = Date.now(), staleAgeMs = STALE_NEWS_LIBRARY_FIXTURE_AGE_MS } = {}) {
  if (!prisma || typeof prisma.$queryRawUnsafe !== "function") throw new TypeError("A Prisma client is required")
  if (!String(studentRefId || "").trim()) throw new TypeError("The test student ID is required")
  if (!Number.isFinite(now) || !Number.isFinite(staleAgeMs) || staleAgeMs <= 0) throw new TypeError("A finite clock and positive stale age are required")

  const databaseRows = await prisma.$queryRawUnsafe("SELECT current_database() AS name")
  if (String(databaseRows?.[0]?.name || "") !== "sis-test") throw new Error("News and Library fixture cleanup is restricted to sis-test")

  const cutoff = new Date(now - staleAgeMs)
  const staleFilter = { lt: cutoff }
  const reports = await prisma.studentNewsReport.findMany({
    where: {
      studentRefId,
      createdAt: staleFilter,
      OR: [
        {
          id: { startsWith: REPORT_ID_PREFIX },
          articleTitle: { startsWith: REPORT_TITLE_PREFIX },
          sourceLink: REPORT_SOURCE_LINK,
          reportSequence: 9000,
        },
        {
          id: { startsWith: REPEAT_CHECK_REPORT_ID_PREFIX },
          articleTitle: { startsWith: REPEAT_CHECK_REPORT_TITLE_PREFIX },
          sourceLink: REPEAT_CHECK_REPORT_SOURCE_LINK,
        },
        {
          id: { startsWith: REVIEW_LIFECYCLE_REPORT_ID_PREFIX },
          articleTitle: { startsWith: REVIEW_LIFECYCLE_REPORT_TITLE_PREFIX },
          sourceLink: REVIEW_LIFECYCLE_REPORT_SOURCE_LINK,
        },
      ],
    },
    select: { id: true },
  })
  const reportIds = reports.map((report) => report.id)

  const words = await prisma.studentNewWord.findMany({
    where: {
      studentRefId,
      archivedAt: null,
      createdAt: staleFilter,
      OR: [
        ...(reportIds.length ? [{ sourceReportId: { in: reportIds } }] : []),
        { definition: { in: [...SYNTHETIC_WORD_DEFINITIONS] } },
      ],
    },
    select: { id: true },
  })
  const wordIds = words.map((word) => word.id)

  const contributions = await prisma.libraryContribution.findMany({
    where: {
      studentRefId,
      sourceKind: "student_new_words",
      submittedAt: staleFilter,
      OR: [
        { sourceId: { startsWith: LIFECYCLE_SOURCE_PREFIX } },
        { sourceId: { startsWith: NEWS_WORD_SOURCE_PREFIX } },
        ...(wordIds.length ? [{ sourceId: { in: wordIds } }] : []),
      ],
    },
    select: { id: true },
  })
  const contributionIds = contributions.map((contribution) => contribution.id)

  const entries = await prisma.libraryEntry.findMany({
    where: {
      id: { startsWith: LIFECYCLE_ENTRY_PREFIX },
      createdByName: LIFECYCLE_ENTRY_CREATOR,
      createdAt: staleFilter,
    },
    select: { id: true },
  })
  const entryIds = entries.map((entry) => entry.id)

  const helpRequests = await prisma.studentNewsVocabularyHelpRequest.findMany({
    where: {
      studentRefId,
      submissionKey: { startsWith: NEWS_CHECK_HELP_SUBMISSION_PREFIX },
      createdAt: staleFilter,
    },
    select: { id: true },
  })
  const helpRequestIds = helpRequests.map((request) => request.id)

  const removed = { reports: 0, newWords: 0, contributions: 0, entries: 0, helpRequests: 0, vocabularyOverrides: 0 }
  if (contributionIds.length) {
    await prisma.libraryContributionRevision.deleteMany({ where: { contributionId: { in: contributionIds } } })
    removed.contributions = count(await prisma.libraryContribution.deleteMany({ where: { id: { in: contributionIds } } }))
  }
  if (wordIds.length) {
    removed.newWords = count(await prisma.studentNewWord.deleteMany({ where: { id: { in: wordIds }, studentRefId, archivedAt: null } }))
  }
  if (reportIds.length) {
    removed.reports = count(await prisma.studentNewsReport.deleteMany({ where: { id: { in: reportIds }, studentRefId } }))
  }
  if (entryIds.length) {
    await prisma.libraryEntryRevision.deleteMany({ where: { entryId: { in: entryIds } } })
    removed.entries = count(await prisma.libraryEntry.deleteMany({ where: { id: { in: entryIds }, createdByName: LIFECYCLE_ENTRY_CREATOR } }))
  }
  if (helpRequestIds.length) {
    removed.vocabularyOverrides = count(await prisma.studentNewsVocabularyOverride.deleteMany({ where: { sourceRequestId: { in: helpRequestIds } } }))
    removed.helpRequests = count(await prisma.studentNewsVocabularyHelpRequest.deleteMany({ where: { id: { in: helpRequestIds }, studentRefId } }))
  }
  return removed
}
