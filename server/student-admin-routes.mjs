// server/student-admin-routes.mjs

import crypto from "node:crypto"
import { spawn } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import * as XLSX from "xlsx"
import { exportReferenceCatalog, importReferenceCatalog, listReferenceCatalog, previewReferenceCatalogImport, REFERENCE_CATALOGS } from "../src/modules/admin/library-reference-catalogs.mjs"
import {
  deleteIncomingExerciseResultById,
  getIncomingExerciseResultById,
  INCOMING_EXERCISE_RESULT_STATUS_ARCHIVED,
  INCOMING_EXERCISE_RESULT_STATUS_QUEUED,
  INCOMING_EXERCISE_RESULT_STATUS_TEMPORARY,
  listIncomingExerciseResults,
  resolveIncomingExerciseResultToStudent,
  setIncomingExerciseResultStatus,
} from "../src/modules/exercises/exercise-store.mjs"
import {
  isStudentAdminStoreEnabled,
  listStudentNewsCalendar,
  saveStudentNewsDraftCheck,
  saveStudentNewsDraft,
  saveStudentNewsReport,
} from "./student-admin-store.mjs"
import {
  listStudentNewWords,
  saveStudentNewWords,
} from "../src/modules/admin/student-new-words.mjs"
import {
  applyMerriamWebsterLibraryEntry,
  applyLdoceLibraryEntry,
  applyBritannicaLibraryEntry,
  applyDictionaryBuilderSnapshot,
  applyMerriamWebsterDictionaryLibraryEntry,
  autoFillLibraryEntryVerbTransitivity,
  assignLibraryWork,
  checkLibraryEntryVerbTransitivity,
  createLibraryLegacyPreflight,
  cutoverLegacyLibrary,
  getLibraryEntry,
  getStudentLibraryAssignments,
  listLibraryEntries,
  listLibraryReviewQueue,
  listLibraryStudents,
  listLibraryAssignmentEngagement,
  sendLibraryAssignmentEmail,
  trackLibraryAssignment,
  previewMerriamWebsterLibraryEntry,
  previewMerriamWebsterDictionaryEntryWithApiFallback,
  applyOxfordLibraryEntry,
  refreshStudentLibraryContributions,
  reviewLibraryContribution,
  submitLibraryContribution,
  updateLibraryEntry,
} from "../src/modules/admin/library-corpus.mjs"
import { createStudentMailSsoTicket } from "../src/modules/admin/student-mail-provisioning.mjs"
import { getDictionaryBuilderScoringMatrix, previewDictionaryBuilder, readDictionaryBuilderSnapshot, retryDictionaryBuilderSnapshot, updateDictionaryBuilderScoringSettings } from "../src/modules/admin/dictionary-builder.mjs"
import { assignmentProgress } from "../src/modules/admin/assignment-progress.mjs"
import { previewLdoceLibraryEntry, sanitizeLdocePreview } from "../src/modules/admin/ldoce-provider.mjs"
import { previewOxfordLibraryEntry, sanitizeOxfordPreview } from "../src/modules/admin/oxford-provider.mjs"
import { previewBritannicaLibraryEntry, sanitizeBritannicaPreview } from "../src/modules/admin/britannica-provider.mjs"
import { sanitizeMerriamWebsterPreview } from "../src/modules/admin/merriam-webster-provider.mjs"
import { getLibraryMediaAsset } from "../src/modules/admin/library-media.mjs"
import { fetchEtymonlinePreview } from "../src/modules/admin/library-origin.mjs"
import { analyzeLibraryOrigin } from "../src/modules/admin/library-origin-analysis.mjs"
import {
  deleteStudent,
  importStudentsFromRows,
  saveStudent,
} from "../src/modules/admin/student-write-import.mjs"
import {
  ASYNC_SIDE_EFFECT_JOB_TYPE_ANNOUNCEMENT_EMAIL,
  enqueueAsyncSideEffectJob,
  listAnnouncementDeliveryFailures,
} from "../src/modules/async/side-effect-jobs.mjs"
import { processBrevoWebhookEvent } from "../src/modules/email/brevo-delivery.mjs"
import { processGoogleFormsGradeSubmission } from "../src/modules/integrations/google-forms-grades.mjs"
import { getBrevoStatistics } from "../src/modules/email/brevo.mjs"
import {
  getEmailBatchQueueRuntimeStatus,
  getEmailBatchQueueStatus,
  deleteQueuedAnnouncement,
  listQueuedAnnouncements,
  nowIso,
  nextWeekendBatchDispatchAt,
  parseIsoDateTime,
  normalizeDeliveryMode,
  normalizeQueueType,
  shiftFromFixedTimeZone,
  shiftToFixedTimeZone,
  createQueueId,
  NOTIFICATION_QUEUE_STATUS_HOLD,
  NOTIFICATION_QUEUE_STATUS_QUEUED,
  NOTIFICATION_QUEUE_STATUS_SENT,
  NOTIFICATION_QUEUE_TYPE_ANNOUNCEMENT,
  NOTIFICATION_QUEUE_TYPE_PARENT_REPORT,
  queueAnnouncementEmail,
  sendAllQueuedAnnouncements,
  unqueueQueuedAnnouncement,
  updateQueuedAnnouncement,
} from "../src/modules/admin/notification-queue.mjs"
import {
  getNextStudentNumber,
  getStudentById,
  listStudents,
} from "../src/modules/admin/student-roster.mjs"
import {
  backfillEnrollmentPeriodLinks,
  changeStudentEnrollment,
  ENROLLMENT_LEVEL_FILTER_UNENROLLED_ONLY,
  getStudentEnrollmentDetail,
  listEnrollmentRoster,
  STUDENT_UNENROLLMENT_REASONS,
} from "../src/modules/admin/enrollment-periods.mjs"
import {
  getStudentAdminFilterCacheStatus,
  closeStudentAdminFilterCache,
  listExerciseTitles,
  listLevelAndSchoolFilters,
} from "../src/modules/admin/student-admin-queries.mjs"
import {
  buildMoodleRosterCorrectionExport,
  buildMoodleRosterExport,
} from "../src/modules/admin/moodle-roster-export.mjs"
import {
  createParentProfileInvitation,
  resendParentProfileInvitation,
  recoverParentProfileInvitation,
  consumeParentProfileInvitation,
  redeemParentProfileInvitation,
  listParentProfileInvitations,
  markParentProfileInvitationCompleted,
  ensureParentPortalAccount,
  resolveParentPortalAccountIdentity,
} from "../src/modules/admin/parent-profile-invitations.mjs"
import { assertPortalPasswordPolicy, hashScryptPassword } from "../src/modules/admin/users.mjs"
import {
  readSchoolSetupSnapshot,
} from "../src/modules/admin/school-setup-store.mjs"
import {
  getAdminDashboardSummary,
} from "../src/modules/admin/dashboard-summary.mjs"
import {
  listPerformanceEngagementData,
} from "../src/modules/admin/performance-engagement.mjs"
import { engagementRetentionCutoff, isEngagementVisible } from "../src/modules/admin/engagement-retention.mjs"
import {
  acknowledgeParentClassReportReview,
  approveParentClassReport,
  decodeLegacyParentReportCommentBundle,
  deleteParentClassReport,
  generateParentClassReportFromGrades,
  mapParentClassReport,
  markParentClassReportAwaitingApproval,
  normalizeParentReportWorkflowState,
  PARENT_REPORT_WORKFLOW_STATE_AWAITING_APPROVAL,
  PARENT_REPORT_WORKFLOW_STATE_DRAFT,
  PARENT_REPORT_WORKFLOW_STATE_INCOMING,
  PARENT_REPORT_WORKFLOW_STATE_NOTIFICATION_QUEUED,
  PARENT_REPORT_WORKFLOW_STATE_NOTIFICATION_SENT,
  PARENT_REPORT_WORKFLOW_STATE_PUBLISHED,
  PARENT_REPORT_WORKFLOW_STATE_SUBMITTED,
  saveParentClassReport,
  startParentClassReportAdminReview,
  submitParentClassReportForAdminReview,
} from "../src/modules/admin/parent-reports.mjs"
import { recordParentClassReportEvent } from "../src/modules/admin/parent-report-events.mjs"
import {
  deleteAssignmentTemplateById,
  importAssignmentTemplates,
  getAssignmentTemplateById,
  listAssignmentTemplates,
  saveAssignmentTemplate,
  buildAssignmentTemplateBundle,
  validateAssignmentTemplateBundle,
} from "../src/modules/admin/assignment-templates.mjs"
import { dispatchAssignmentCreated } from "../src/modules/admin/assignment-reminder-dispatcher.mjs"
import {
  listStudentNewsReportsForReview,
  reviewStudentNewsReportsBulk,
  reviewStudentNewsReport,
} from "../src/modules/admin/student-news-review.mjs"
import {
  buildStudentNewsAutoApprovalSelect,
  evaluateStudentNewsAutoApprovalState,
  getStudentNewsAutoApprovalConfigSync,
  reconcileStudentNewsAutoApprovals,
} from "../src/modules/admin/student-news-auto-approval.mjs"
import {
  createAdminUser,
  deleteAdminUserById,
  findAdminUserForLogin,
  hasAdminUsersConfigured,
  listAdminUsers,
  updateAdminUserById,
} from "../src/modules/admin/users.mjs"
import {
  createStudentPointsAdjustment,
  getSchoolPointsYtdSummary,
  listStudentPointsLedger,
  listStudentPointsSnapshots,
  setStudentPointsTotal,
} from "../src/modules/admin/points.mjs"
import {
  getSisConfigSnapshotSync,
  getSisConfigMirrorHealthSnapshot,
  getWeeklyMinimumReportsSync,
  ensureSisConfigLoaded,
  saveSisConfigSnapshot,
} from "../src/modules/admin/sis-config-store.mjs"
import {
  courseWeekCalendarForSchoolYear,
  generateCourseWeekCalendar,
  normalizeCourseWeekCalendar,
} from "../src/modules/admin/course-week-calendar.mjs"
import {
  deleteAttendanceRecord,
  deleteGradeRecord,
  findFamilyByEmergencyPhone,
  saveAttendanceRecord,
  saveGradeRecord,
} from "../src/modules/admin/student-records.mjs"
import {
  buildReportCardFilename,
  buildStudentReportCardPayload,
  generateStudentReportCardPdf,
} from "./student-report-card-pdf.mjs"
import { createStudentAdminSessionStore } from "../src/modules/admin/session-store.mjs"
import { closeSharedPrismaClient, getSharedPrismaClient } from "../src/infra/db/prisma-client.mjs"
import {
  approveStudentNewsVocabularyOverride,
  getStudentNewsVocabularyOverride,
  listOpenStudentNewsVocabularyHelpRequests,
  resolveStudentNewsVocabularyHelpRequest,
  submitStudentNewsVocabularyHelpRequest,
} from "../src/modules/admin/student-news-vocabulary-help.mjs"
import {
  closePortalPreferenceCache,
  getPortalPreferences,
  savePortalPreferences,
} from "../src/modules/portal/portal-preference-store.mjs"
import {
  listAnalyticsOptOutAlerts,
  recordAnalyticsOptOutAlert,
} from "../src/modules/portal/portal-privacy-alerts.mjs"
import { readPortalAsset, savePortalAsset } from "../src/modules/portal/portal-asset-store.mjs"
import {
  markStudentWriteRequestAuthenticated,
  recordStudentNewsCheckAuthRejection,
} from "../src/infra/observability/student-write-metrics.mjs"
import { disableMoodleStudent, isMoodleProvisioningEnabled, queueStudentProvisioning } from "../src/modules/admin/moodle-provisioning.mjs"

const ADMIN_PAGE_PATH = normalizePathPrefix(process.env.STUDENT_ADMIN_PAGE_PATH, "/admin")
const ADMIN_POINTS_PAGE_PATH = normalizePathPrefix(
  process.env.STUDENT_POINTS_PAGE_PATH,
  "/admin/points-management"
)
const ADMIN_ENROLLMENT_PAGE_PATH = normalizePathPrefix(
  process.env.STUDENT_ENROLLMENT_PAGE_PATH,
  "/admin/enrollment"
)
const PARENT_PORTAL_PAGE_PATH = normalizePathPrefix(process.env.STUDENT_PARENT_PORTAL_PAGE_PATH, "/parent")
const STUDENT_PORTAL_PAGE_PATH = normalizePathPrefix(process.env.STUDENT_STUDENT_PORTAL_PAGE_PATH, "/student")
const PARENT_SETTINGS_PAGE_PATH = `${PARENT_PORTAL_PAGE_PATH}/settings`
const STUDENT_SETTINGS_PAGE_PATH = `${STUDENT_PORTAL_PAGE_PATH}/settings`
const STUDENT_LIBRARY_PAGE_PATH = `${STUDENT_PORTAL_PAGE_PATH}/library.html`
const ADMIN_LIBRARY_PAGE_PATH = `${ADMIN_PAGE_PATH}/library`
const ADMIN_LIBRARY_MANAGE_PAGE_PATH = `${ADMIN_LIBRARY_PAGE_PATH}/manage`
const ADMIN_LIBRARY_ENGAGEMENT_PAGE_PATH = `${ADMIN_LIBRARY_PAGE_PATH}/engagement`
const ADMIN_LIBRARY_REFERENCES_PAGE_PATH = `${ADMIN_LIBRARY_PAGE_PATH}/references`
const ADMIN_LIBRARY_DEFINITIONS_PAGE_PATH = `${ADMIN_LIBRARY_PAGE_PATH}/definitions`
const LEGACY_ADMIN_PAGE_PATH = "/admin/students"
const LEGACY_PARENT_PORTAL_PAGE_PATH = "/parent/portal"
const LEGACY_STUDENT_PORTAL_PAGE_PATH = "/student/portal"
const ADMIN_PAGE_DEFAULT_SLUG = "overview"
const ADMIN_PAGE_SECTIONS = [
  "overview",
  "queue-hub",
  "enrollment",
  "student-admin",
  "profile",
  "profile-engagement",
  "attendance",
  "attendance-admin",
  "assignments",
  "assignments-data",
  "parent-tracking",
  "performance-data",
  "performance-engagement",
  "assignment-engagement",
  "grades",
  "grades-data",
  "grades-tabulator",
  "news-reports",
  "reports",
  "family",
  "users",
  "school-setup",
  "permissions",
  "settings",
]
const ADMIN_PAGE_SECTION_SET = new Set(ADMIN_PAGE_SECTIONS)
const ADMIN_PERMISSION_ROLES = ["admin", "teacher", "student", "parent"]
const ADMIN_API_PREFIX = normalizePathPrefix(process.env.STUDENT_ADMIN_API_PREFIX, "/api/admin")
const ADMIN_AUTH_PREFIX = `${ADMIN_API_PREFIX}/auth`
const ADMIN_USERS_PREFIX = `${ADMIN_API_PREFIX}/users`
const ADMIN_STUDENTS_PREFIX = `${ADMIN_API_PREFIX}/students`
const ADMIN_ENROLLMENT_PREFIX = `${ADMIN_API_PREFIX}/enrollment`
const ADMIN_NEXT_STUDENT_NUMBER_PATH = `${ADMIN_STUDENTS_PREFIX}/next-student-number`
const ADMIN_PERMISSIONS_PATH = `${ADMIN_API_PREFIX}/permissions`
const ADMIN_UI_SETTINGS_PATH = `${ADMIN_API_PREFIX}/settings/ui`
const ADMIN_PREFERENCES_PATH = `${ADMIN_API_PREFIX}/preferences`
const ADMIN_ASSETS_PATH = `${ADMIN_API_PREFIX}/assets`
const ADMIN_ASSET_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_ASSETS_PATH)}/([^/]+)$`)
const ADMIN_ASSET_RAW_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_ASSETS_PATH)}/raw/([^/]+)$`)
const ADMIN_DASHBOARD_PATH = `${ADMIN_API_PREFIX}/dashboard`
const ADMIN_QUEUE_HUB_PATH = `${ADMIN_API_PREFIX}/queue-hub`
const ADMIN_NEWS_VOCABULARY_HELP_PATH = `${ADMIN_API_PREFIX}/news-vocabulary-help`
const ADMIN_NEWS_VOCABULARY_HELP_RESOLVE_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_NEWS_VOCABULARY_HELP_PATH)}/([^/]+)/resolve$`)
const ADMIN_NEWS_VOCABULARY_HELP_OVERRIDE_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_NEWS_VOCABULARY_HELP_PATH)}/([^/]+)/approve-override$`)
const ADMIN_NEWS_REPORTS_PATH = `${ADMIN_API_PREFIX}/news-reports`
const ADMIN_NEWS_REPORTS_BULK_PATH = `${ADMIN_NEWS_REPORTS_PATH}/bulk`
const ADMIN_EXERCISE_TITLES_PATH = `${ADMIN_API_PREFIX}/exercise-titles`
const ADMIN_EXPORT_XLSX_PATH = `${ADMIN_API_PREFIX}/exports/xlsx`
const ADMIN_NOTIFY_EMAIL_PATH = `${ADMIN_API_PREFIX}/notifications/email`
const ADMIN_NOTIFY_BATCH_STATUS_PATH = `${ADMIN_API_PREFIX}/notifications/batch-status`
const ADMIN_ASSIGNMENT_REMINDER_ENGAGEMENT_PATH = `${ADMIN_API_PREFIX}/assignment-reminder-engagement`
const ADMIN_INCOMING_EXERCISE_RESULTS_PATH = `${ADMIN_API_PREFIX}/exercise-results/incoming`
const ADMIN_PROFILE_SUBMISSIONS_PATH = `${ADMIN_API_PREFIX}/profile-submissions`
const ADMIN_RUNTIME_HEALTH_PATH = `${ADMIN_API_PREFIX}/runtime/health`
const ADMIN_REDIS_PING_PATH = `${ADMIN_API_PREFIX}/runtime/redis-ping`
const ADMIN_BREVO_STATISTICS_PATH = `${ADMIN_API_PREFIX}/runtime/brevo-statistics`
const ADMIN_SIS_CONFIG_REPAIR_PATH = `${ADMIN_API_PREFIX}/runtime/sis-config-repair`
const ADMIN_SERVICE_CONTROL_PATH = `${ADMIN_API_PREFIX}/runtime/service-control`
const ADMIN_POINTS_SUMMARY_PATH = `${ADMIN_API_PREFIX}/points/summary`
const ADMIN_POINTS_STUDENTS_PATH = `${ADMIN_API_PREFIX}/points/students`
const ADMIN_POINTS_LEDGER_PATH = `${ADMIN_API_PREFIX}/points/ledger`
const ADMIN_POINTS_ADJUSTMENTS_PATH = `${ADMIN_API_PREFIX}/points/adjustments`
const ADMIN_ASSIGNMENT_TEMPLATES_PATH = `${ADMIN_API_PREFIX}/assignment-templates`
const ADMIN_ASSIGNMENT_TEMPLATES_IMPORT_PATH = `${ADMIN_ASSIGNMENT_TEMPLATES_PATH}/import`
const ADMIN_ASSIGNMENT_ANNOUNCEMENT_PREVIEW_CREATE_PATH =
  `${ADMIN_API_PREFIX}/assignment-announcements/volatile`
const PARENT_API_PREFIX = normalizePathPrefix(process.env.STUDENT_PARENT_API_PREFIX, "/api/parent")
const PARENT_AUTH_PREFIX = `${PARENT_API_PREFIX}/auth`
const PARENT_CHILDREN_PATH = `${PARENT_API_PREFIX}/children`
const PARENT_DASHBOARD_PATH = `${PARENT_API_PREFIX}/dashboard`
const PARENT_PREFERENCES_PATH = `${PARENT_API_PREFIX}/preferences`
const PARENT_REPORT_PAGE_PREFIX = `${PARENT_PORTAL_PAGE_PATH}/reports`
const STUDENT_API_PREFIX = normalizePathPrefix(process.env.STUDENT_STUDENT_API_PREFIX, "/api/student")
const STUDENT_AUTH_PREFIX = `${STUDENT_API_PREFIX}/auth`
const STUDENT_DASHBOARD_PATH = `${STUDENT_API_PREFIX}/dashboard`
const STUDENT_PREFERENCES_PATH = `${STUDENT_API_PREFIX}/preferences`
const STUDENT_NEWS_REPORTS_PATH = `${STUDENT_API_PREFIX}/news-reports`
const STUDENT_NEWS_REPORTS_CHECK_PATH = `${STUDENT_API_PREFIX}/news-reports/check`
const STUDENT_NEWS_VOCABULARY_HELP_PATH = `${STUDENT_NEWS_REPORTS_PATH}/vocabulary-help`
const STUDENT_NEWS_CHECK_UNAUTHORIZED_MESSAGE =
  "News Check requires an active student session. Sign in again, then retry Check."
const STUDENT_NEWS_CALENDAR_PATH = `${STUDENT_API_PREFIX}/news-reports/calendar`
const STUDENT_NEW_WORDS_PATH = `${STUDENT_API_PREFIX}/new-words`
const STUDENT_LIBRARY_API_PATH = `${STUDENT_API_PREFIX}/library`
const STUDENT_LIBRARY_MW_PREVIEW_PATH = `${STUDENT_LIBRARY_API_PATH}/mw-preview`
const STUDENT_LIBRARY_ASSIGNMENTS_PATH = `${STUDENT_LIBRARY_API_PATH}/assignments`
const STUDENT_LIBRARY_SUBMISSIONS_PATH = `${STUDENT_LIBRARY_API_PATH}/submissions`
const ADMIN_LIBRARY_API_PATH = `${ADMIN_API_PREFIX}/library`
const ADMIN_LIBRARY_ETYMONLINE_PATH = `${ADMIN_LIBRARY_API_PATH}/etymonline`
const ADMIN_LIBRARY_ENTRIES_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/entries/([^/]+)$`)
const ADMIN_LIBRARY_CONTRIBUTIONS_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/contributions/([^/]+)/review$`)
const ADMIN_LIBRARY_MW_PREVIEW_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/entries/([^/]+)/mw-preview$`)
const ADMIN_LIBRARY_MW_APPLY_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/entries/([^/]+)/mw-apply$`)
const ADMIN_LIBRARY_LDOCE_PREVIEW_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/entries/([^/]+)/ldoce-preview$`)
const ADMIN_LIBRARY_LDOCE_APPLY_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/entries/([^/]+)/ldoce-apply$`)
const ADMIN_LIBRARY_OXFORD_PREVIEW_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/entries/([^/]+)/oxford-preview$`)
const ADMIN_LIBRARY_OXFORD_APPLY_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/entries/([^/]+)/oxford-apply$`)
const ADMIN_LIBRARY_BRITANNICA_PREVIEW_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/entries/([^/]+)/britannica-preview$`)
const ADMIN_LIBRARY_BRITANNICA_APPLY_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/entries/([^/]+)/britannica-apply$`)
const ADMIN_LIBRARY_MERRIAM_WEBSTER_PREVIEW_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/entries/([^/]+)/merriam-webster-preview$`)
const ADMIN_LIBRARY_MERRIAM_WEBSTER_APPLY_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/entries/([^/]+)/merriam-webster-apply$`)
const ADMIN_LIBRARY_DICTIONARY_BUILDER_PREVIEW_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/entries/([^/]+)/dictionary-builder/preview$`)
const ADMIN_LIBRARY_DICTIONARY_BUILDER_SNAPSHOT_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/entries/([^/]+)/dictionary-builder/previews/([^/]+)$`)
const ADMIN_LIBRARY_DICTIONARY_BUILDER_RETRY_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/entries/([^/]+)/dictionary-builder/previews/([^/]+)/retry$`)
const ADMIN_LIBRARY_DICTIONARY_BUILDER_APPLY_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/entries/([^/]+)/dictionary-builder/previews/([^/]+)/apply$`)
const ADMIN_LIBRARY_MEDIA_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/media/([^/]+)$`)
const ADMIN_LIBRARY_ORIGIN_ANALYSIS_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/entries/([^/]+)/origin-analysis$`)
const ADMIN_LIBRARY_REFERENCE_CATALOG_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/reference-catalogs/([^/]+)$`)
const ADMIN_LIBRARY_REFERENCE_CATALOG_PREVIEW_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/reference-catalogs/([^/]+)/preview$`)
const ADMIN_LIBRARY_REFERENCE_CATALOG_IMPORT_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/reference-catalogs/([^/]+)/import$`)
const ADMIN_LIBRARY_REFERENCE_CATALOG_EXPORT_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/reference-catalogs/([^/]+)/export$`)
const ADMIN_LIBRARY_DEFINITIONS_MATRIX_PATH = `${ADMIN_LIBRARY_API_PATH}/definitions/matrix`
const ADMIN_LIBRARY_DEFINITIONS_EXPORT_PATH = `${ADMIN_LIBRARY_API_PATH}/definitions/matrix.xlsx`
const ADMIN_LIBRARY_DEFINITIONS_SETTINGS_PATH = `${ADMIN_LIBRARY_API_PATH}/definitions/settings`
const LIBRARY_ASSIGNMENT_CLICK_PATH_RE = /^\/api\/library-assignments\/track\/click\/([^/]+)$/u
const LIBRARY_ASSIGNMENT_OPEN_PATH_RE = /^\/api\/library-assignments\/track\/open\/([^/]+)$/u
const STUDENT_REPORT_PAGE_PREFIX = `${STUDENT_PORTAL_PAGE_PATH}/reports`
const GENERIC_REPORT_ACCESS_PAGE_PREFIX = "/reports/access"
const REPORT_EVENT_EMAIL_OPEN_PATH = "/api/report-events/email-open.gif"
const BREVO_WEBHOOK_PATH = normalizePathPrefix(
  process.env.BREVO_WEBHOOK_PATH,
  "/api/webhooks/brevo/transactional",
)
const GOOGLE_FORMS_GRADES_PATH = "/api/integrations/google-forms/grades"
const ASSIGNMENT_REMINDER_CLICK_PATH_RE = /^\/api\/assignment-reminders\/track\/click\/([^/]+)$/
const ASSIGNMENT_REMINDER_OPEN_PATH_RE = /^\/api\/assignment-reminders\/track\/open\/([^/]+)$/
const ASSIGNMENT_ANNOUNCEMENT_PREVIEW_PATH = normalizePathPrefix(
  process.env.STUDENT_ADMIN_ASSIGNMENT_ANNOUNCEMENT_PREVIEW_PATH,
  "/assignment-announcements/volatile"
)
const ADMIN_USER_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_USERS_PREFIX)}/([^/]+)$`)
const ADMIN_REPORT_CARD_PATH_RE = new RegExp(
  `^${escapeRegex(ADMIN_STUDENTS_PREFIX)}/([^/]+)/report-card\\.pdf$`
)
const ADMIN_REPORT_CARD_SNAPSHOT_PATH_RE = new RegExp(
  `^${escapeRegex(ADMIN_STUDENTS_PREFIX)}/([^/]+)/report-card\\.json$`
)
const ADMIN_STUDENT_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_STUDENTS_PREFIX)}/([^/]+)$`)
const ADMIN_ATTENDANCE_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_STUDENTS_PREFIX)}/([^/]+)/attendance$`)
const ADMIN_ATTENDANCE_DELETE_PATH_RE = new RegExp(
  `^${escapeRegex(ADMIN_STUDENTS_PREFIX)}/([^/]+)/attendance/([^/]+)$`
)
const ADMIN_GRADES_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_STUDENTS_PREFIX)}/([^/]+)/grades$`)
const ADMIN_GRADE_DELETE_PATH_RE = new RegExp(
  `^${escapeRegex(ADMIN_STUDENTS_PREFIX)}/([^/]+)/grades/([^/]+)$`
)
const ADMIN_REPORTS_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_STUDENTS_PREFIX)}/([^/]+)/reports$`)
const ADMIN_REPORTS_GENERATE_PATH_RE = new RegExp(
  `^${escapeRegex(ADMIN_STUDENTS_PREFIX)}/([^/]+)/reports/generate$`
)
const ADMIN_REPORTS_DELETE_PATH_RE = new RegExp(
  `^${escapeRegex(ADMIN_STUDENTS_PREFIX)}/([^/]+)/reports/([^/]+)$`
)
const ADMIN_REPORTS_WORKFLOW_PATH_RE = new RegExp(
  `^${escapeRegex(ADMIN_STUDENTS_PREFIX)}/([^/]+)/reports/([^/]+)/workflow$`
)
const PARENT_REPORT_ACK_PATH_RE = new RegExp(`^${escapeRegex(PARENT_API_PREFIX)}/reports/([^/]+)/acknowledge$`)
const STUDENT_REPORT_ACK_PATH_RE = new RegExp(`^${escapeRegex(STUDENT_API_PREFIX)}/reports/([^/]+)/acknowledge$`)
const GENERIC_REPORT_ACCESS_PAGE_PATH_RE = new RegExp(
  `^${escapeRegex(GENERIC_REPORT_ACCESS_PAGE_PREFIX)}/([^/]+)$`
)
const GENERIC_REPORT_ACCESS_PDF_PATH_RE = new RegExp(
  `^${escapeRegex(GENERIC_REPORT_ACCESS_PAGE_PREFIX)}/([^/]+)\\.pdf$`
)
const ADMIN_PROFILE_SUBMISSION_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_PROFILE_SUBMISSIONS_PATH)}/([^/]+)$`)
const ADMIN_NEWS_REPORT_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_NEWS_REPORTS_PATH)}/([^/]+)$`)
const ADMIN_ASSIGNMENT_TEMPLATE_PATH_RE = new RegExp(
  `^${escapeRegex(ADMIN_ASSIGNMENT_TEMPLATES_PATH)}/([^/]+)$`
)
const ADMIN_HTML_PATH = path.resolve(process.cwd(), "web-asset/admin/student-admin.html")
const ADMIN_HUB_HTML_PATH = path.resolve(process.cwd(), "web-asset/admin/portal-hub.html")
const ROOT_LLMS_PATH = path.resolve(process.cwd(), "web-asset/llms.txt")
const ADMIN_LLMS_PATH = path.resolve(process.cwd(), "web-asset/admin/llms.txt")
const ADMIN_POINTS_HTML_PATH = path.resolve(process.cwd(), "web-asset/admin/student-points.html")
const ADMIN_ENROLLMENT_HTML_PATH = path.resolve(process.cwd(), "web-asset/admin/student-enrollment.html")
const ADMIN_GRADES_TABULATOR_HTML_PATH = path.resolve(process.cwd(), "web-asset/admin/grades-tabulator.html")
const REPORT_CARD_PREVIEW_HTML_PATH = path.resolve(process.cwd(), "web-asset/admin/report-card.html")
const PARENT_PORTAL_HTML_PATH = path.resolve(process.cwd(), "web-asset/parent/parent-portal.html")
const PARENT_LLMS_PATH = path.resolve(process.cwd(), "web-asset/parent/llms.txt")
const STUDENT_PORTAL_HTML_PATH = path.resolve(process.cwd(), "web-asset/student/student-portal.html")
const STUDENT_LIBRARY_HTML_PATH = path.resolve(process.cwd(), "web-asset/student/library.html")
const ADMIN_LIBRARY_HTML_PATH = path.resolve(process.cwd(), "web-asset/admin/library-admin.html")
const ADMIN_LIBRARY_DEFINITIONS_HTML_PATH = path.resolve(process.cwd(), "web-asset/admin/library-definitions.html")
const STUDENT_LLMS_PATH = path.resolve(process.cwd(), "web-asset/student/llms.txt")
const PORTAL_SETTINGS_HTML_PATH = path.resolve(process.cwd(), "web-asset/shared/portal-settings.html")
const ADMIN_IMPORT_TEMPLATE_PATH = path.resolve(process.cwd(), "schemas/student-import-template.xlsx")
const ADMIN_UI_SETTINGS_FILE_PATH = path.resolve(
  process.cwd(),
  normalizeText(process.env.STUDENT_ADMIN_UI_SETTINGS_FILE) || "runtime-data/admin-ui-settings.json"
)
const MAINTENANCE_REPORT_DIR = path.resolve(
  process.cwd(),
  normalizeText(process.env.SIS_MAINTENANCE_REPORT_DIR) || "runtime-data/maintenance-reports"
)
const MAINTENANCE_DB_HEALTH_STATUS_PATH = path.resolve(
  process.cwd(),
  normalizeText(process.env.SIS_DB_HEALTH_STATUS_FILE) || "runtime-data/maintenance/db-health-status.json"
)
const DB_BACKUP_LATEST_FILE_PATH = path.resolve(
  process.cwd(),
  normalizeText(process.env.DB_BACKUP_LATEST_FILE) || "/home/eagles/dockerz/backups/postgres/latest.json"
)
const PORTAL_NO_CACHE_HEADERS = Object.freeze({
  "Cache-Control": "no-cache, no-store, must-revalidate",
  Pragma: "no-cache",
  Expires: "0",
})
const TRANSPARENT_GIF_BUFFER = Buffer.from("R0lGODlhAQABAPAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64")
const ADMIN_PAGE_SECTION_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_PAGE_PATH)}/([a-z0-9-]+)$`)
const ASSIGNMENT_ANNOUNCEMENT_PREVIEW_PATH_RE = new RegExp(
  `^${escapeRegex(ASSIGNMENT_ANNOUNCEMENT_PREVIEW_PATH)}/([a-f0-9]{24})$`
)
const ADMIN_POINTS_STUDENT_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_POINTS_STUDENTS_PATH)}/([^/]+)/points$`)
const ADMIN_REPORT_CARD_PREVIEW_PATH = normalizePathPrefix(
  process.env.STUDENT_ADMIN_REPORT_CARD_PREVIEW_PATH,
  "/admin/report-card-preview"
)
const PARENT_CHILD_PROFILE_PATH_RE = new RegExp(`^${escapeRegex(PARENT_CHILDREN_PATH)}/([^/]+)/profile$`)
const PARENT_CHILD_MAIL_LAUNCH_PATH_RE = new RegExp(`^${escapeRegex(PARENT_CHILDREN_PATH)}/([^/]+)/mail/launch$`)
const PARENT_CHILD_PROFILE_DRAFT_PATH_RE = new RegExp(`^${escapeRegex(PARENT_CHILDREN_PATH)}/([^/]+)/profile-draft$`)
const PARENT_CHILD_PROFILE_SUBMIT_PATH_RE = new RegExp(`^${escapeRegex(PARENT_CHILDREN_PATH)}/([^/]+)/profile-submit$`)
const PARENT_PROFILE_INVITATION_PATH_RE = new RegExp(`^${escapeRegex(PARENT_PORTAL_PAGE_PATH)}/profile-invitations/([^/]+)$`)
const PARENT_PROFILE_INVITATION_OPEN_PATH_RE = new RegExp(`^${escapeRegex(PARENT_API_PREFIX)}/profile-invitations/([^/]+)/open\\.gif$`)
const ADMIN_PARENT_PROFILE_INVITATION_PATH = `${ADMIN_API_PREFIX}/parent-profile-invitations`
const ADMIN_PARENT_PROFILE_INVITATION_RESEND_PATH_RE = new RegExp(`^${escapeRegex(ADMIN_API_PREFIX)}/parent-profile-invitations/([^/]+)/resend$`)
const PARENT_SET_PASSWORD_PATH = `${PARENT_AUTH_PREFIX}/set-password`
const PARENT_ACTIVATION_EXCHANGE_PATH = `${PARENT_AUTH_PREFIX}/activation/exchange`
const PARENT_ACTIVATION_RECOVERY_PATH = `${PARENT_AUTH_PREFIX}/activation/recover`
const PARENT_CHILD_NEWS_CALENDAR_PATH_RE = new RegExp(
  `^${escapeRegex(PARENT_CHILDREN_PATH)}/([^/]+)/news-reports/calendar$`
)
const PARENT_REPORT_PAGE_PATH_RE = new RegExp(`^${escapeRegex(PARENT_REPORT_PAGE_PREFIX)}/([^/]+)$`)
const STUDENT_REPORT_PAGE_PATH_RE = new RegExp(`^${escapeRegex(STUDENT_REPORT_PAGE_PREFIX)}/([^/]+)$`)

function configuredConsentVersion() {
  const runtime = getSisConfigSnapshotSync().runtime || {}
  return Math.max(1, Number.parseInt(String(runtime.consentVersion || process.env.CONSENT_VERSION || "2"), 10) || 2)
}

const SIS_RUNTIME_CONFIG = getSisConfigSnapshotSync().runtime || {}
const SESSION_TTL_SECONDS = Math.max(
  60,
  Number.parseInt(String(SIS_RUNTIME_CONFIG.adminSessionTtlSeconds || process.env.STUDENT_ADMIN_SESSION_TTL_SECONDS || "28800"), 10) || 28800
)
const SESSION_COOKIE_NAME = normalizeText(process.env.STUDENT_ADMIN_SESSION_COOKIE_NAME) || "student_admin_sid"
const SESSION_COOKIE_PATH = normalizeText(process.env.STUDENT_ADMIN_SESSION_COOKIE_PATH) || "/"
const SESSION_COOKIE_SAME_SITE =
  normalizeText(process.env.STUDENT_ADMIN_SESSION_COOKIE_SAMESITE) || "Strict"
const SESSION_COOKIE_SECURE = resolveBoolean(
  process.env.STUDENT_ADMIN_SESSION_COOKIE_SECURE,
  normalizeText(process.env.NODE_ENV).toLowerCase() !== "test"
)
const PARENT_SESSION_TTL_SECONDS = Math.max(
  60,
  Number.parseInt(String(SIS_RUNTIME_CONFIG.parentSessionTtlSeconds || process.env.STUDENT_PARENT_SESSION_TTL_SECONDS || "28800"), 10) || 28800
)
const PARENT_SESSION_COOKIE_NAME = normalizeText(process.env.STUDENT_PARENT_SESSION_COOKIE_NAME) || "parent_portal_sid"
const PARENT_SESSION_COOKIE_PATH = normalizeText(process.env.STUDENT_PARENT_SESSION_COOKIE_PATH) || "/"
const PARENT_SESSION_COOKIE_SAME_SITE =
  normalizeText(process.env.STUDENT_PARENT_SESSION_COOKIE_SAMESITE)
  || normalizeText(process.env.STUDENT_ADMIN_SESSION_COOKIE_SAMESITE)
  || "Strict"
const PARENT_SESSION_COOKIE_SECURE = resolveBoolean(
  process.env.STUDENT_PARENT_SESSION_COOKIE_SECURE,
  resolveBoolean(process.env.STUDENT_ADMIN_SESSION_COOKIE_SECURE, normalizeText(process.env.NODE_ENV).toLowerCase() !== "test")
)
const STUDENT_SESSION_TTL_SECONDS = Math.max(
  60,
  Number.parseInt(String(SIS_RUNTIME_CONFIG.studentSessionTtlSeconds || process.env.STUDENT_STUDENT_SESSION_TTL_SECONDS || "86400"), 10) || 86400
)
const STUDENT_SESSION_COOKIE_NAME = normalizeText(process.env.STUDENT_STUDENT_SESSION_COOKIE_NAME) || "student_portal_sid"
const STUDENT_SESSION_COOKIE_PATH = normalizeText(process.env.STUDENT_STUDENT_SESSION_COOKIE_PATH) || "/"
const STUDENT_SESSION_COOKIE_SAME_SITE =
  normalizeText(process.env.STUDENT_STUDENT_SESSION_COOKIE_SAMESITE)
  || normalizeText(process.env.STUDENT_ADMIN_SESSION_COOKIE_SAMESITE)
  || "Strict"
const STUDENT_SESSION_COOKIE_SECURE = resolveBoolean(
  process.env.STUDENT_STUDENT_SESSION_COOKIE_SECURE,
  resolveBoolean(
    process.env.STUDENT_ADMIN_SESSION_COOKIE_SECURE,
    normalizeText(process.env.NODE_ENV).toLowerCase() === "production"
  )
)
const SERVICE_CONTROL_ENABLED = resolveBoolean(process.env.STUDENT_ADMIN_SERVICE_CONTROL_ENABLED, true)
const EXERCISE_MAILER_SERVICE_NAME =
  normalizeText(process.env.EXERCISE_MAILER_SYSTEMD_SERVICE) || "exercise-mailer.service"
const SERVICE_CONTROL_STATUS_TIMEOUT_MS = 5000
const SERVICE_CONTROL_RESTART_TIMEOUT_MS = 12000
const SELF_HEAL_SYNC_PATHS = [
  "server",
  "src",
  "web-asset/admin",
  "web-asset/shared",
  "web-asset/parent",
  "web-asset/student",
  "web-asset/images",
]
const SELF_HEAL_SOURCE_ROOT = normalizeText(process.env.SIS_RUNTIME_SELF_HEAL_SOURCE_ROOT)
const SELF_HEAL_RUNTIME_ROOT = path.resolve(
  normalizeText(process.env.SIS_RUNTIME_SELF_HEAL_RUNTIME_ROOT) || process.cwd()
)
const SELF_HEAL_ALLOW_DEV_LIVE_ROOT = resolveBoolean(
  process.env.SIS_ALLOW_DEV_SELF_HEAL_LIVE_ROOT,
  false
)
const ASSIGNMENT_ANNOUNCEMENT_PREVIEW_TTL_MINUTES = Math.max(
  1,
  Number.parseInt(String(process.env.STUDENT_ADMIN_ASSIGNMENT_ANNOUNCEMENT_PREVIEW_TTL_MINUTES || "480"), 10) || 480
)
const ASSIGNMENT_ANNOUNCEMENT_PREVIEW_TTL_MS = ASSIGNMENT_ANNOUNCEMENT_PREVIEW_TTL_MINUTES * 60 * 1000
const ASSIGNMENT_ANNOUNCEMENT_PREVIEW_STORE = new Map()
/**
 * @typedef {{
 *   role: "admin" | "teacher" | "student" | "parent",
 *   canRead: boolean,
 *   canWrite: boolean,
 *   canManageUsers: boolean,
 *   canManagePermissions: boolean,
 *   startPage: string,
 *   allowedPages: Array<string>,
 * }} RolePermission
 *
 * @typedef {{
 *   admin: RolePermission,
 *   teacher: RolePermission,
 *   student: RolePermission,
 *   parent: RolePermission,
 * }} RolePermissionsMap
 *
 * @typedef {(() => unknown | Promise<unknown>) | null} RuntimeHealthProvider
 *
 * @typedef {{ createTransport: Function }} NodemailerModule
 */
/** @type {RolePermissionsMap | null} */
let ROLE_PERMISSIONS = null
const SESSION_STORE = createStudentAdminSessionStore({
  driver: normalizeText(SIS_RUNTIME_CONFIG.sessionDriver) || "auto",
  redisUrl: normalizeText(SIS_RUNTIME_CONFIG.redisUrl),
  ttlSeconds: SESSION_TTL_SECONDS,
  redisConnectTimeoutMs: SIS_RUNTIME_CONFIG.redisConnectTimeoutMs,
  connectOnCreate: true,
})
const PARENT_SESSION_STORE = createStudentAdminSessionStore({
  driver: normalizeText(SIS_RUNTIME_CONFIG.sessionDriver) || "auto",
  redisUrl: normalizeText(SIS_RUNTIME_CONFIG.redisUrl),
  ttlSeconds: PARENT_SESSION_TTL_SECONDS,
  redisConnectTimeoutMs: SIS_RUNTIME_CONFIG.redisConnectTimeoutMs,
  connectOnCreate: true,
})
const STUDENT_SESSION_STORE = createStudentAdminSessionStore({
  driver: normalizeText(SIS_RUNTIME_CONFIG.sessionDriver) || "auto",
  redisUrl: normalizeText(SIS_RUNTIME_CONFIG.redisUrl),
  ttlSeconds: STUDENT_SESSION_TTL_SECONDS,
  redisConnectTimeoutMs: SIS_RUNTIME_CONFIG.redisConnectTimeoutMs,
  connectOnCreate: true,
})
const PARENT_PROFILE_QUEUE_STATUS_DRAFT = "draft"
const PARENT_PROFILE_QUEUE_STATUS_SUBMITTED = "submitted"
const PARENT_PROFILE_QUEUE_STATUS_APPROVED = "approved"
const PARENT_PROFILE_QUEUE_STATUS_REJECTED = "rejected"
const PARENT_PROFILE_QUEUE_ALLOWED_STATUSES = new Set([
  PARENT_PROFILE_QUEUE_STATUS_DRAFT,
  PARENT_PROFILE_QUEUE_STATUS_SUBMITTED,
  PARENT_PROFILE_QUEUE_STATUS_APPROVED,
  PARENT_PROFILE_QUEUE_STATUS_REJECTED,
])
const STUDENT_NEWS_SOURCE_DEFAULT_DOMAINS = Object.freeze({
  cnn: "cnn.com",
  bbc: "bbc.com",
})
const STUDENT_NEWS_SOURCE_MAX_CUSTOM = 8
const STUDENT_NEWS_VALIDATION_THRESHOLDS = Object.freeze({
  articleTitle: 0.7,
  byline: 0.7,
  articleDateline: 0.7,
  leadSynopsis: 0.5,
})
const STUDENT_NEWS_DEFAULT_VOCABULARY_MINIMUM = 5
const NEWS_AWAITING_RE_REVIEW_MARKER = "[[SIS-AWAITING-RE-REVIEW]]"

function resolveNewsStatusColor(status) {
  const normalized = normalizeLower(status)
  if (
    normalized === "green"
    || normalized === "amber"
    || normalized === "red"
    || normalized === "purple"
    || normalized === "blue"
    || normalized === "teal"
    || normalized === "turquoise"
  ) {
    return normalized === "turquoise" ? "teal" : normalized
  }
  if (normalized === "approved") return "green"
  if (normalized === "waiting") return "purple"
  if (normalized === "checked") return "teal"
  if (normalized === "revise" || normalized === "revision-requested") return "purple"
  if (normalized === "submitted") return "amber"
  if (normalized === "open") return "blue"
  if (normalized === "none-submitted" || normalized === "none submitted") return "red"
  return "amber"
}

function toNonNegativeInt(value) {
  return Math.max(0, Number.parseInt(String(value || 0), 10) || 0)
}

function resolveNewsSetUnapprovedCount({
  submittedCount = 0,
  revisionRequestedCount = 0,
} = {}) {
  const submitted = toNonNegativeInt(submittedCount)
  const revisionRequested = toNonNegativeInt(revisionRequestedCount)
  return Math.max(0, submitted + revisionRequested)
}

function resolveNewsSetStatus({
  reportCount = 0,
  approvedCount = 0,
  submittedCount = 0,
  revisionRequestedCount = 0,
  awaitingReReviewCount = 0,
} = {}) {
  const requiredReports = getWeeklyMinimumReportsSync()
  const totalReports = toNonNegativeInt(reportCount)
  const approved = toNonNegativeInt(approvedCount)
  const submitted = toNonNegativeInt(submittedCount)
  const revisionRequested = toNonNegativeInt(revisionRequestedCount)
  const awaitingReReview = Math.min(submitted, toNonNegativeInt(awaitingReReviewCount))
  const uncheckedInitial = Math.max(0, submitted - awaitingReReview)
  if (totalReports >= requiredReports && approved >= requiredReports) return "approved"
  if (awaitingReReview > 0 && revisionRequested === 0 && uncheckedInitial === 0) return "waiting"
  if (submitted === 0 && revisionRequested === 0) return "checked"
  if (revisionRequested > 0) return "revise"
  if (submitted > 0) return "submitted"
  return "none-submitted"
}

function resolveAdminNewsSetStatus(set = {}) {
  const normalized = normalizeLower(set?.setStatus || resolveNewsSetStatus(set))
  if (normalized === "approved") return "approved"
  if (normalized === "checked") return "checked"
  return "waiting"
}

function resolveNewsSetAction({
  reportCount = 0,
  approvedCount = 0,
  submittedCount = 0,
  revisionRequestedCount = 0,
} = {}) {
  const requiredReports = getWeeklyMinimumReportsSync()
  const totalReports = toNonNegativeInt(reportCount)
  const approved = toNonNegativeInt(approvedCount)
  const unapproved = resolveNewsSetUnapprovedCount({ submittedCount, revisionRequestedCount })
  if (totalReports >= requiredReports && approved >= requiredReports) return "completed"
  if (unapproved === 0) return "incomplete"
  return `pending-${unapproved}`
}

function resolveNewsSetActionColor(action = "") {
  const normalized = normalizeLower(action)
  if (normalized === "completed") return "green"
  if (normalized === "incomplete") return "amber"
  if (normalized.startsWith("pending-")) return "teal"
  return "amber"
}

function resolveNewsAwaitingReReviewFlag(report = {}) {
  const normalizedStatus = normalizeNewsReviewStatus(report?.reviewStatus)
  if (normalizedStatus !== "submitted") return false
  if (report?.awaitingReReview === true) return true
  return normalizeText(report?.reviewNote).includes(NEWS_AWAITING_RE_REVIEW_MARKER)
}

function normalizeNewsReviewStatus(value) {
  const token = normalizeLower(value)
  if (token === "approved") return "approved"
  if (token === "revision-requested" || token === "revision" || token === "request-revision") return "revision-requested"
  return "submitted"
}

function normalizeNewsSourceDomain(value) {
  const token = normalizeLower(value)
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/[#?].*$/, "")
    .replace(/^www\./, "")
    .trim()
  if (!token) return ""
  if (!token.includes(".")) return ""
  if (!/^[a-z0-9.-]+$/.test(token)) return ""
  return token
}

function resolveStudentNewsValidationConfigFromSettings() {
  const persisted = readPersistedUiSettings()
  const uiSettings = persisted?.uiSettings && typeof persisted.uiSettings === "object"
    ? persisted.uiSettings
    : {}
  const rawValidation = uiSettings?.newsReportValidation && typeof uiSettings.newsReportValidation === "object"
    ? uiSettings.newsReportValidation
    : {}
  const defaultSources = rawValidation?.defaultSources && typeof rawValidation.defaultSources === "object"
    ? rawValidation.defaultSources
    : {}
  const allowedDomains = []
  if (defaultSources.cnn !== false) allowedDomains.push(STUDENT_NEWS_SOURCE_DEFAULT_DOMAINS.cnn)
  if (defaultSources.bbc !== false) allowedDomains.push(STUDENT_NEWS_SOURCE_DEFAULT_DOMAINS.bbc)
  const customSources = Array.isArray(rawValidation?.customSources) ? rawValidation.customSources : []
  customSources.slice(0, STUDENT_NEWS_SOURCE_MAX_CUSTOM).forEach((entry) => {
    if (!entry || typeof entry !== "object") return
    if (entry.enabled !== true) return
    const domain = normalizeNewsSourceDomain(entry.domain)
    if (!domain) return
    allowedDomains.push(domain)
  })
  const uniqueDomains = Array.from(new Set(allowedDomains.map((entry) => normalizeNewsSourceDomain(entry)).filter(Boolean)))
  const envValidationDisabled = ["1", "true", "yes", "on"].includes(
    normalizeLower(process.env.STUDENT_NEWS_VALIDATION_DISABLED)
  )
  const settingsValidationDisabled = rawValidation?.enabled === false
  const vocabularyMinimumWords = Number.isFinite(Number(rawValidation?.vocabularyMinimumWords))
    ? Math.max(1, Math.min(100, Math.trunc(Number(rawValidation.vocabularyMinimumWords))))
    : STUDENT_NEWS_DEFAULT_VOCABULARY_MINIMUM
  const grammarEngine = rawValidation?.grammarEngine && typeof rawValidation.grammarEngine === "object"
    ? rawValidation.grammarEngine
    : {}
  const grammarEndpoint = normalizeText(
    process.env.STUDENT_NEWS_GRAMMAR_ENDPOINT
    || grammarEngine.endpoint
    || "http://127.0.0.1:8093/v2/check",
  )
  return {
    enabled: !(envValidationDisabled || settingsValidationDisabled),
    vocabularyMinimumWords,
    allowedDomains: uniqueDomains.length
      ? uniqueDomains
      : [
          STUDENT_NEWS_SOURCE_DEFAULT_DOMAINS.cnn,
          STUDENT_NEWS_SOURCE_DEFAULT_DOMAINS.bbc,
        ],
    thresholds: { ...STUDENT_NEWS_VALIDATION_THRESHOLDS },
    grammarEngine: {
      enabled: !(envValidationDisabled || settingsValidationDisabled) && grammarEngine.enabled !== false,
      endpoint: grammarEndpoint,
      language: normalizeText(grammarEngine.language) || "en-US",
      timeoutMs: Number.isFinite(Number(grammarEngine.timeoutMs))
        ? Math.max(1000, Math.min(30000, Math.trunc(Number(grammarEngine.timeoutMs))))
        : 12000,
    },
  }
}
const PARENT_PROFILE_IMMUTABLE_FIELDS = new Set(["eaglesId", "studentNumber"])
const PARENT_PROFILE_ARRAY_FIELDS = new Set([
  "genderSelections",
  "languagesAtHome",
  "learningDisorders",
  "covidShotHistory",
  "feverMedicineAllowed",
  "signatureAgreed",
])
const PARENT_PROFILE_INTEGER_FIELDS = new Set([
  "exercisePoints",
  "birthOrder",
  "siblingBrothers",
  "siblingSisters",
])
const PARENT_PROFILE_BOOLEAN_FIELDS = new Set([
  "requiredValidationOk",
])
const PARENT_PROFILE_EDITABLE_FIELDS = new Set([
  "sourceFormId",
  "sourceUrl",
  "fullName",
  "englishName",
  "memberSince",
  "exercisePoints",
  "parentsId",
  "familyId",
  "photoUrl",
  "genderSelections",
  "studentPhone",
  "studentEmail",
  "hobbies",
  "dobText",
  "birthOrder",
  "siblingBrothers",
  "siblingSisters",
  "ethnicity",
  "languagesAtHome",
  "otherLanguage",
  "schoolName",
  "currentGrade",
  "currentSchoolGrade",
  "motherName",
  "motherEmail",
  "maIsHomeworkProctor",
  "motherPhone",
  "motherEmergencyContact",
  "motherMessenger",
  "fatherName",
  "fatherEmail",
  "baIsHomeworkProctor",
  "fatherPhone",
  "fatherEmergencyContact",
  "fatherMessenger",
  "streetAddress",
  "newAddress",
  "wardDistrict",
  "city",
  "postCode",
  "hasGlasses",
  "hadEyeExam",
  "lastEyeExamDateText",
  "prescriptionMedicine",
  "prescriptionDetails",
  "learningDisorders",
  "learningDisorderDetails",
  "drugAllergies",
  "foodEnvironmentalAllergies",
  "vaccinesChildhoodUpToDate",
  "hadCovidPositive",
  "covidNegativeDateText",
  "covidShotAlready",
  "covidVaccinesUpToDate",
  "covidShotHistory",
  "mostRecentCovidShotDate",
  "feverMedicineAllowed",
  "whiteOilAllowed",
  "signatureFullName",
  "signatureEmail",
  "signatureAgreed",
  "extraComments",
  "requiredValidationOk",
  "rawFormPayload",
  "normalizedFormPayload",
])
const QUEUE_HUB_PANEL_IDS = [
  "queued-performance-reports",
  "announcement-delivery-failures",
  "unmatched-exercise-submissions",
  "current-assignments-pending",
  "overdue-homework",
  "attendance-risk",
  "student-news-vocabulary-help",
  "news-report-review",
  "pending-profile-submissions",
]
const PARENT_PORTAL_MEMORY = {
  accounts: new Map(),
  links: [],
  submissions: [],
  fieldLocks: [],
}
let PARENT_PORTAL_DB_DISABLED = false
let PARENT_PORTAL_DB_WARNED = false
let STUDENT_PORTAL_DB_DISABLED = false
let STUDENT_PORTAL_DB_WARNED = false

function allowVolatileUnitTestStorage() {
  return normalizeLower(process.env.NODE_ENV) === "test"
}

function parentPortalPersistenceUnavailable() {
  const error = new Error("Parent profile persistence is unavailable")
  error.statusCode = 503
  return error
}
/** @type {RuntimeHealthProvider} */
let runtimeHealthProvider = null

function normalizeText(value) {
  if (value === undefined || value === null) return ""
  const text = String(value)
  const withoutBom = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  return withoutBom.trim()
}

function normalizeLower(value) {
  return normalizeText(value).toLowerCase()
}

const BREVO_ENGAGEMENT_TIMELINE_FIELDS = Object.freeze([
  "queuedAt", "sentAt", "deliveredAt", "proxyLoadedAt", "firstOpenedAt", "uniqueOpenedAt",
  "openedAt", "clickedAt", "deferredAt", "errorAt", "invalidAt", "blockedAt",
  "softBouncedAt", "hardBouncedAt", "bouncedAt", "complainedAt", "unsubscribedAt",
])

function mergeBrevoEngagementDelivery(existing, candidate) {
  if (!existing) return candidate
  const merged = { ...existing }
  for (const field of BREVO_ENGAGEMENT_TIMELINE_FIELDS) {
    const left = existing[field]
    const right = candidate?.[field]
    if (!left && right) merged[field] = right
    else if (left && right && new Date(right).valueOf() < new Date(left).valueOf()) merged[field] = right
  }
  for (const field of ["providerMessageId", "batchId", "queueType", "subject", "status", "metadataJson"]) {
    if (!normalizeText(merged[field]) && candidate?.[field] !== undefined && candidate?.[field] !== null) merged[field] = candidate[field]
  }
  return merged
}

function normalizeUpper(value) {
  return normalizeText(value).toUpperCase()
}

function normalizeInteger(value) {
  const text = normalizeText(value)
  if (!text) return null
  const parsed = Number.parseInt(text, 10)
  return Number.isFinite(parsed) ? parsed : null
}

function normalizePositiveInteger(value) {
  const parsed = normalizeInteger(value)
  if (!Number.isFinite(parsed) || parsed < 1) return null
  return parsed
}

function normalizeAliasToken(value) {
  const raw = normalizeLower(value)
  if (!raw) return ""
  let safe = raw
  try {
    safe = safe.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  } catch (error) {
    void error
  }
  return safe.replace(/[^a-z0-9]+/g, "")
}

function normalizeGenderSelectionValue(value) {
  const token = normalizeAliasToken(value)
  if (!token) return ""
  if (token === "m" || token === "male" || token === "nam" || token === "boy" || token === "man") return "male"
  if (token === "f" || token === "female" || token === "nu" || token === "girl" || token === "woman") return "female"
  if (token === "nonbinary" || token === "nonbin" || token === "nb") return "non-binary"
  return normalizeLower(value)
}

function normalizePathPrefix(value, fallback) {
  let normalized = normalizeText(value || fallback)
  if (!normalized) normalized = fallback
  if (!normalized.startsWith("/")) normalized = `/${normalized}`
  if (normalized.length > 1) normalized = normalized.replace(/\/+$/, "")
  return normalized
}

function resolveCanonicalPagePathname(pathname) {
  const rawPathname = normalizeText(pathname)
  if (!rawPathname || rawPathname === "/") return ""

  let canonicalPathname = rawPathname
  if (canonicalPathname === LEGACY_ADMIN_PAGE_PATH || canonicalPathname.startsWith(`${LEGACY_ADMIN_PAGE_PATH}/`)) {
    canonicalPathname = `${ADMIN_PAGE_PATH}${canonicalPathname.slice(LEGACY_ADMIN_PAGE_PATH.length)}`
  } else if (
    canonicalPathname === LEGACY_PARENT_PORTAL_PAGE_PATH ||
    canonicalPathname.startsWith(`${LEGACY_PARENT_PORTAL_PAGE_PATH}/`)
  ) {
    canonicalPathname = `${PARENT_PORTAL_PAGE_PATH}${canonicalPathname.slice(LEGACY_PARENT_PORTAL_PAGE_PATH.length)}`
  } else if (
    canonicalPathname === LEGACY_STUDENT_PORTAL_PAGE_PATH ||
    canonicalPathname.startsWith(`${LEGACY_STUDENT_PORTAL_PAGE_PATH}/`)
  ) {
    canonicalPathname = `${STUDENT_PORTAL_PAGE_PATH}${canonicalPathname.slice(LEGACY_STUDENT_PORTAL_PAGE_PATH.length)}`
  }

  if (canonicalPathname.length > 1) canonicalPathname = canonicalPathname.replace(/\/+$/, "")
  return canonicalPathname === rawPathname ? "" : canonicalPathname
}

function buildCanonicalRedirectLocation(pathname, url) {
  const canonicalPathname = resolveCanonicalPagePathname(pathname)
  if (!canonicalPathname) return ""

  const query = new URLSearchParams(url.searchParams)
  const suffix = query.toString()
  return `${canonicalPathname}${suffix ? `?${suffix}` : ""}`
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function escapeHtml(value) {
  return normalizeText(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function isPathWithinPrefix(pathname, prefix) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

function resolveBoolean(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback
  if (typeof value === "boolean") return value
  if (typeof value === "number") return value !== 0
  const normalized = normalizeLower(value)
  if (!normalized) return fallback
  if (["true", "1", "yes", "on"].includes(normalized)) return true
  if (["false", "0", "no", "off"].includes(normalized)) return false
  return fallback
}

function safeIsoDate(value) {
  const date = new Date(value)
  if (!Number.isFinite(date.valueOf())) return ""
  return date.toISOString()
}

function safeDateFromPath(pathname) {
  try {
    const stat = fs.statSync(pathname)
    return safeIsoDate(stat?.mtime)
  } catch {
    return ""
  }
}

function readJsonFileSafe(filePath) {
  const resolvedPath = normalizeText(filePath)
  if (!resolvedPath || !fs.existsSync(resolvedPath)) return null
  try {
    const raw = fs.readFileSync(resolvedPath, "utf8")
    const trimmed = normalizeText(raw)
    if (!trimmed) return null
    const parsed = JSON.parse(trimmed)
    return parsed && typeof parsed === "object" ? parsed : null
  } catch {
    return null
  }
}

function listIncomingVacuumReports() {
  if (!fs.existsSync(MAINTENANCE_REPORT_DIR)) return []
  try {
    return fs.readdirSync(MAINTENANCE_REPORT_DIR)
      .filter((entry) => /^incoming-vacuum-[0-9]{8}-[0-9]{6}Z\.json$/u.test(entry))
      .sort((left, right) => right.localeCompare(left))
      .slice(0, 20)
  } catch {
    return []
  }
}

function readMaintenanceRuntimeStatus() {
  const latestReportFile = listIncomingVacuumReports()[0] || ""
  const latestReportPath = latestReportFile ? path.join(MAINTENANCE_REPORT_DIR, latestReportFile) : ""
  const latestReport = latestReportPath ? readJsonFileSafe(latestReportPath) : null
  const latestHealth = readJsonFileSafe(MAINTENANCE_DB_HEALTH_STATUS_PATH)
  const latestBackup = readJsonFileSafe(DB_BACKUP_LATEST_FILE_PATH)
  const backupPath = normalizeText(latestBackup?.backupPath || latestBackup?.backupFile || latestBackup?.filePath)
  const backupTimestamp =
    safeIsoDate(latestBackup?.createdAt || latestBackup?.created_at || latestBackup?.completedAt || latestBackup?.finishedAt)
    || safeDateFromPath(backupPath)
  const manualReviewCount = Number.isFinite(Number(latestReport?.manualReviewCount))
    ? Number(latestReport.manualReviewCount)
    : Array.isArray(latestReport?.manualReview)
      ? latestReport.manualReview.length
      : 0
  const lastIncomingVacuumAt =
    safeIsoDate(latestReport?.runStartedAt || latestReport?.createdAt || latestReport?.checkedAt || latestReport?.timestamp)
    || safeDateFromPath(latestReportPath)
  return {
    reportDir: MAINTENANCE_REPORT_DIR,
    dbHealthPath: MAINTENANCE_DB_HEALTH_STATUS_PATH,
    backupLatestPath: DB_BACKUP_LATEST_FILE_PATH,
    lastIncomingVacuumAt,
    lastBackupAt: backupTimestamp,
    dbHealthStatus: normalizeLower(latestHealth?.status) || "unknown",
    manualReviewCount: Math.max(0, Number.parseInt(String(manualReviewCount), 10) || 0),
    lastDbHealthCheckAt: safeIsoDate(latestHealth?.checkedAt || latestHealth?.runStartedAt),
  }
}

function normalizeSessionRedisRuntimeStatus(store) {
  if (!store || typeof store.getRuntimeStatus !== "function") {
    return {
      redisConnected: false,
      redisReady: false,
      lastRedisError: "",
      lastReconnectAt: "",
      reconnectAttempts: 0,
    }
  }
  const status = store.getRuntimeStatus() || {}
  return {
    redisConnected: status.redisConnected === true,
    redisReady: status.redisReady === true,
    lastRedisError: normalizeText(status.lastRedisError),
    lastReconnectAt: safeIsoDate(status.lastReconnectAt),
    reconnectAttempts: Math.max(0, Number.parseInt(String(status.reconnectAttempts), 10) || 0),
  }
}

function isKnownRole(value) {
  return ADMIN_PERMISSION_ROLES.includes(normalizeLower(value))
}

function normalizeRoleName(value) {
  const role = normalizeLower(value)
  if (isKnownRole(role)) return role
  return "teacher"
}

function uniquePageList(values = [], fallback = []) {
  const normalized = Array.isArray(values)
    ? values
        .map((entry) => normalizeLower(entry))
        .filter((entry) => ADMIN_PAGE_SECTION_SET.has(entry))
    : []
  const selected = normalized.length ? normalized : fallback
  return Array.from(new Set(selected))
}

function createDefaultRolePermissions() {
  return {
    admin: {
      role: "admin",
      canRead: true,
      canWrite: true,
      canManageUsers: true,
      canManagePermissions: true,
      startPage: "overview",
      allowedPages: [...ADMIN_PAGE_SECTIONS],
    },
    teacher: {
      role: "teacher",
      canRead: true,
      canWrite: true,
      canManageUsers: false,
      canManagePermissions: false,
      startPage: "overview",
      allowedPages: ["overview", "profile", "attendance", "assignments", "parent-tracking", "news-reports", "performance-engagement", "grades", "reports", "family"],
    },
    student: {
      role: "student",
      canRead: true,
      canWrite: false,
      canManageUsers: false,
      canManagePermissions: false,
      startPage: "overview",
      allowedPages: ["overview", "profile", "reports"],
    },
    parent: {
      role: "parent",
      canRead: true,
      canWrite: false,
      canManageUsers: false,
      canManagePermissions: false,
      startPage: "family",
      allowedPages: ["overview", "family", "reports"],
    },
  }
}

const DEFAULT_ROLE_PERMISSIONS = createDefaultRolePermissions()

function normalizeRolePermission(role, source = {}, fallback = DEFAULT_ROLE_PERMISSIONS[role]) {
  const defaultPolicy = fallback || DEFAULT_ROLE_PERMISSIONS.teacher
  const allowedPages = uniquePageList(source.allowedPages, defaultPolicy.allowedPages)
  let startPage = normalizeLower(source.startPage)
  if (!startPage || !allowedPages.includes(startPage)) {
    startPage = allowedPages[0] || defaultPolicy.startPage || ADMIN_PAGE_DEFAULT_SLUG
  }

  return {
    role,
    canRead: resolveBoolean(source.canRead, defaultPolicy.canRead),
    canWrite: resolveBoolean(source.canWrite, defaultPolicy.canWrite),
    canManageUsers: resolveBoolean(source.canManageUsers, defaultPolicy.canManageUsers),
    canManagePermissions: resolveBoolean(source.canManagePermissions, defaultPolicy.canManagePermissions),
    startPage,
    allowedPages,
  }
}

function normalizeRolePermissionsPayload(payload = {}) {
  const source = payload && typeof payload === "object" ? payload : {}
  const normalized = {}

  ADMIN_PERMISSION_ROLES.forEach((role) => {
    normalized[role] = normalizeRolePermission(role, source[role], DEFAULT_ROLE_PERMISSIONS[role])
  })

  if (!normalized.admin.canManageUsers) normalized.admin.canManageUsers = true
  if (!normalized.admin.canManagePermissions) normalized.admin.canManagePermissions = true
  if (!normalized.admin.canRead) normalized.admin.canRead = true
  if (!normalized.admin.canWrite) normalized.admin.canWrite = true
  normalized.admin.allowedPages = uniquePageList(normalized.admin.allowedPages, DEFAULT_ROLE_PERMISSIONS.admin.allowedPages)
  DEFAULT_ROLE_PERMISSIONS.admin.allowedPages.forEach((pageSlug) => {
    if (!normalized.admin.allowedPages.includes(pageSlug)) normalized.admin.allowedPages.push(pageSlug)
  })
  if (!normalized.admin.allowedPages.includes(normalized.admin.startPage)) {
    normalized.admin.startPage = normalized.admin.allowedPages[0] || ADMIN_PAGE_DEFAULT_SLUG
  }
  if (!normalized.teacher.canRead) normalized.teacher.canRead = true
  return normalized
}

function loadRolePermissionsFromEnv() {
  const configured = normalizeText(process.env.STUDENT_ADMIN_ROLE_POLICIES_JSON)
  if (!configured) {
    return normalizeRolePermissionsPayload(DEFAULT_ROLE_PERMISSIONS)
  }

  try {
    const parsed = JSON.parse(configured)
    return normalizeRolePermissionsPayload(parsed)
  } catch (error) {
    console.warn(`STUDENT_ADMIN_ROLE_POLICIES_JSON parse failed: ${error.message}`)
    return normalizeRolePermissionsPayload(DEFAULT_ROLE_PERMISSIONS)
  }
}

function getRolePermissionsSnapshot() {
  if (!ROLE_PERMISSIONS) ROLE_PERMISSIONS = loadRolePermissionsFromEnv()
  return JSON.parse(JSON.stringify(ROLE_PERMISSIONS))
}

function getRolePolicy(role) {
  if (!ROLE_PERMISSIONS) ROLE_PERMISSIONS = loadRolePermissionsFromEnv()
  const normalizedRole = normalizeRoleName(role)
  return ROLE_PERMISSIONS[normalizedRole] || ROLE_PERMISSIONS.teacher || DEFAULT_ROLE_PERMISSIONS.teacher
}

function canManageUsers(sessionOrPolicy) {
  const policy =
    sessionOrPolicy && typeof sessionOrPolicy === "object" && Object.prototype.hasOwnProperty.call(sessionOrPolicy, "role")
      ? getRolePolicy(sessionOrPolicy.role)
      : sessionOrPolicy
  return resolveBoolean(policy?.canManageUsers, false)
}

function analyticsPreferenceValue(preferences) {
  const consent = preferences && typeof preferences === "object" && !Array.isArray(preferences)
    ? preferences["sis-consent-preferences"]
    : null
  return consent && typeof consent === "object" && !Array.isArray(consent) && consent.analytics === "denied"
    ? "denied"
    : consent && typeof consent === "object" && !Array.isArray(consent) && consent.analytics === "granted"
      ? "granted"
      : ""
}

async function savePortalPreferencesWithPrivacyAlert(principalType, principalId, payload, options = {}) {
  const previous = await getPortalPreferences(principalType, principalId)
  const result = await savePortalPreferences(principalType, principalId, payload, options)
  const alertPrincipalId = normalizeText(options.alertPrincipalId)
  if (
    options.privacyPreferenceSource === "settings" &&
    alertPrincipalId &&
    analyticsPreferenceValue(previous.preferences) !== "denied" &&
    analyticsPreferenceValue(result.preferences) === "denied"
  ) {
    await recordAnalyticsOptOutAlert({ principalType, principalId: alertPrincipalId })
  }
  return result
}

function canManagePermissions(sessionOrPolicy) {
  const policy =
    sessionOrPolicy && typeof sessionOrPolicy === "object" && Object.prototype.hasOwnProperty.call(sessionOrPolicy, "role")
      ? getRolePolicy(sessionOrPolicy.role)
      : sessionOrPolicy
  return resolveBoolean(policy?.canManagePermissions, false)
}

function canManageSettings(sessionOrPolicy) {
  const policy =
    sessionOrPolicy && typeof sessionOrPolicy === "object" && Object.prototype.hasOwnProperty.call(sessionOrPolicy, "role")
      ? getRolePolicy(sessionOrPolicy.role)
      : sessionOrPolicy
  return canManageUsers(policy) || canManagePermissions(policy)
}

function getOriginList() {
  return (process.env.EXERCISE_MAILER_ORIGIN || process.env.EXERCISE_MAILER_ORIGINS || "*")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
}

function isLoopbackOrigin(origin) {
  const text = normalizeText(origin)
  if (!text) return false
  try {
    const parsed = new URL(text)
    const protocol = normalizeLower(parsed.protocol)
    if (protocol !== "http:" && protocol !== "https:") return false
    const hostname = normalizeLower(parsed.hostname)
    return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "::1"
  } catch (error) {
    void error
    return false
  }
}

function allowCors(request, response) {
  const reqOrigin = normalizeText(request.headers.origin)
  const origins = getOriginList()
  let allowOrigin = "null"

  if (origins.includes("*")) allowOrigin = reqOrigin || "*"
  else if (reqOrigin && (origins.includes(reqOrigin) || isLoopbackOrigin(reqOrigin))) allowOrigin = reqOrigin

  response.setHeader("Vary", "Origin")
  response.setHeader("Access-Control-Allow-Origin", allowOrigin)
  response.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
  response.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With")
  if (allowOrigin !== "*") {
    response.setHeader("Access-Control-Allow-Credentials", "true")
  }
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json",
  })
  response.end(`${JSON.stringify(payload, (key, value) => key === "moodlePasswordEncrypted" ? undefined : value)}\n`)
}

function sendHtml(response, statusCode, html, headers = {}) {
  response.writeHead(statusCode, {
    "Content-Type": "text/html; charset=utf-8",
    ...headers,
  })
  response.end(html)
}

function sendText(response, statusCode, text, headers = {}) {
  const body = `${text}\n`
  response.writeHead(statusCode, {
    "Content-Length": String(Buffer.byteLength(body)),
    "Content-Type": "text/plain; charset=utf-8",
    ...headers,
  })
  response.end(body)
}

function sendRedirect(response, statusCode, location) {
  // Do not let a redirect replace a pending Set-Cookie (notably the parent
  // invitation session that must survive the redirect to password setup).
  response.statusCode = statusCode
  response.setHeader("Location", location)
  response.end()
}

function sendPortalNotFoundModal(response, homePath = "") {
  const safeHomePath = normalizeText(homePath) || "/"
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex,nofollow">
  <title>404 - Report link not found</title>
  <link rel="stylesheet" href="/web-asset/shared/portal-theme.min.css">
  <style>
    html, body {
      min-height: 100%;
      margin: 0;
    }
    body {
      align-items: center;
      background: var(--portal-page-bg);
      color: var(--portal-text);
      display: grid;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      justify-items: center;
      min-height: 100vh;
      padding: 20px;
    }
    .portal-modal {
      display: block;
      position: static;
    }
    .portal-modal-dialog {
      max-width: min(640px, calc(100vw - 24px));
      width: 100%;
    }
    .portal-modal-body {
      display: grid;
      gap: 12px;
    }
    .portal-modal-actions {
      justify-content: flex-end;
    }
  </style>
</head>
<body class="portal-not-found-page">
  <section class="portal-modal" aria-labelledby="portalNotFoundTitle">
    <div class="portal-modal-dialog" role="dialog" aria-modal="true">
      <div class="portal-modal-head">
        <h2 id="portalNotFoundTitle">404</h2>
      </div>
      <div class="portal-modal-body">
        <p>Report link not found.</p>
        <p>The report URL is missing a valid immutable report ID.</p>
      </div>
      <div class="portal-modal-actions">
        <a class="portal-button portal-button-primary" href="${escapeHtml(safeHomePath)}">Return home</a>
      </div>
    </div>
  </section>
</body>
</html>`
  sendHtml(response, 404, html, PORTAL_NO_CACHE_HEADERS)
}

function parseReportViewerRouteSegment(segment = "") {
  const normalized = normalizeText(segment)
  if (!normalized) return null
  const lastHyphenIndex = normalized.lastIndexOf("-")
  if (lastHyphenIndex <= 0 || lastHyphenIndex >= normalized.length - 1) return null
  const slug = normalized.slice(0, lastHyphenIndex).trim()
  const reportId = normalized.slice(lastHyphenIndex + 1).trim()
  if (!slug || !reportId) return null
  return {
    slug,
    reportId,
  }
}

function isReportAccessMismatchError(error) {
  const statusCode = Number(error?.statusCode || error?.status || 0)
  if (statusCode !== 403) return false
  const message = normalizeLower(error?.message || "")
  return (
    message.includes("performance report is not linked to this parent account")
    || message.includes("performance report is not linked to this student account")
  )
}

function setHtmlAttribute(html, name, value) {
  const attributeName = normalizeText(name)
  const attributeValue = escapeHtml(value)
  if (!attributeName) return html
  const attributePattern = new RegExp(`\\s${escapeRegex(attributeName)}="[^"]*"`, "i")
  const openingTagPattern = /<html\b([^>]*)>/i
  if (attributePattern.test(html)) {
    return html.replace(attributePattern, ` ${attributeName}="${attributeValue}"`)
  }
  return html.replace(openingTagPattern, `<html$1 ${attributeName}="${attributeValue}">`)
}

function setBodyClass(html, className) {
  const normalizedClassName = normalizeText(className)
  const bodyClassPattern = /\sclass="[^"]*"/i
  const openingTagPattern = /<body\b([^>]*)>/i
  if (!normalizedClassName) return html
  if (bodyClassPattern.test(html)) {
    return html.replace(bodyClassPattern, ` class="${escapeHtml(normalizedClassName)}"`)
  }
  return html.replace(openingTagPattern, `<body$1 class="${escapeHtml(normalizedClassName)}">`)
}

function setInitialActivePageSection(html, pageSlug) {
  const normalizedSlug = normalizeLower(pageSlug)
  if (!ADMIN_PAGE_SECTION_SET.has(normalizedSlug)) return html
  html = html.replace(/<[^>]+>/g, (openingTag) => {
    if (!/\bdata-page="[^\"]*"/i.test(openingTag)) return openingTag
    const classMatch = openingTag.match(/\bclass="([^"]*)"/i)
    if (!classMatch || !/\bpage-section\b/i.test(classMatch[1])) return openingTag
    const classNames = classMatch[1]
      .split(/\s+/u)
      .filter((className) => className && className !== "active")
      .join(" ")
    return openingTag.replace(classMatch[0], `class="${classNames}"`)
  })
  const sectionPattern = new RegExp(
    `(<[^>]+data-page="${escapeRegex(normalizedSlug)}"[^>]*class=")([^"]*)(")`,
    "i",
  )
  const hasSectionPattern = sectionPattern.test(html)
  const alternateSectionPattern = new RegExp(
    `(<[^>]+class=")([^"]*)("[^>]*data-page="${escapeRegex(normalizedSlug)}"[^>]*>)`,
    "i",
  )
  if (!hasSectionPattern && alternateSectionPattern.test(html)) {
    return html.replace(alternateSectionPattern, (_match, prefix, classNames, suffix) => {
      const tokens = new Set(normalizeText(classNames).split(/\s+/u).filter(Boolean))
      tokens.delete("hidden")
      tokens.add("active")
      return `${prefix}${Array.from(tokens).join(" ")}${suffix}`
    })
  }
  if (!hasSectionPattern) return html
  return html.replace(sectionPattern, (_match, prefix, classNames, suffix) => {
    const tokens = new Set(normalizeText(classNames).split(/\s+/u).filter(Boolean))
    tokens.add("active")
    return `${prefix}${Array.from(tokens).join(" ")}${suffix}`
  })
}

function setInitialAdminAuthState(html, authenticated) {
  const toggleById = (source, id, hidden) => source.replace(
    new RegExp(`(<[^>]+\\bid="${escapeRegex(id)}"[^>]*>)`, "i"),
    (_match, openingTag) => {
      const classMatch = openingTag.match(/\bclass="([^"]*)"/i)
      const tokens = new Set(normalizeText(classMatch?.[1]).split(/\s+/u).filter(Boolean))
      if (hidden) tokens.add("hidden")
      else tokens.delete("hidden")
      const classValue = Array.from(tokens).join(" ")
      if (classMatch) return openingTag.replace(classMatch[0], `class="${classValue}"`)
      return openingTag.replace(/>$/, ` class="${classValue}">`)
    },
  )

  let nextHtml = toggleById(html, "authBootPanel", true)
  nextHtml = toggleById(nextHtml, "authPanel", authenticated)
  return toggleById(nextHtml, "app", !authenticated)
}

function setInitialAdminLayoutState(html, pageSlug) {
  const normalizedSlug = normalizeLower(pageSlug)
  if (!ADMIN_PAGE_SECTION_SET.has(normalizedSlug)) return html
  const showStudentList = normalizedSlug === "student-admin"
  const hideTopSearch = new Set([
    "overview", "queue-hub", "attendance", "attendance-admin", "assignments",
    "assignments-data", "grades", "grades-data", "parent-tracking", "performance-data",
    "performance-engagement", "assignment-engagement", "profile-engagement", "news-reports", "school-setup", "settings",
  ]).has(normalizedSlug)
  let nextHtml = html.replace(
    /(<[^>]+\bclass=")([^"]*\bgrid-main\b[^"]*)("[^>]*>)/i,
    (_match, prefix, classNames, suffix) => {
      const tokens = new Set(normalizeText(classNames).split(/\s+/u).filter(Boolean))
      if (showStudentList) tokens.delete("overview-full")
      else tokens.add("overview-full")
      return `${prefix}${Array.from(tokens).join(" ")}${suffix}`
    },
  )
  const toggleById = (source, id, hidden) => source.replace(
    new RegExp(`(<[^>]+\\bid="${escapeRegex(id)}"[^>]*>)`, "i"),
    (_match, openingTag) => {
      const classMatch = openingTag.match(/\bclass="([^"]*)"/i)
      const tokens = new Set(normalizeText(classMatch?.[1]).split(/\s+/u).filter(Boolean))
      if (hidden) tokens.add("hidden")
      else tokens.delete("hidden")
      const classValue = Array.from(tokens).join(" ")
      if (classMatch) return openingTag.replace(classMatch[0], `class="${classValue}"`)
      return openingTag.replace(/>$/, ` class="${classValue}">`)
    },
  )
  nextHtml = toggleById(nextHtml, "studentListPanel", !showStudentList)
  nextHtml = toggleById(nextHtml, "topControlsPanel", hideTopSearch)
  return nextHtml
}

function buildAdminInitialAuthState(session = null) {
  if (!session || !normalizeText(session.username)) {
    return { authenticated: false }
  }
  const role = normalizeRoleName(session.role)
  return {
    authenticated: true,
    user: {
      username: session.username,
      role,
    },
    rolePolicy: getRolePolicy(role),
  }
}

async function peekAdminSession(request) {
  const sessionId = readSessionIdFromRequest(request)
  if (!sessionId) return null
  try {
    return await SESSION_STORE.getSession(sessionId)
  } catch (error) {
    void error
    return null
  }
}

function buildParentInitialAuthState(session = null) {
  if (!session || !normalizeText(session.username)) {
    return { authenticated: false }
  }
  return {
    authenticated: true,
    user: {
      parentsId: normalizeText(session.parentsId || session.username),
      role: "parent",
      mustChangePassword: Boolean(session.mustChangePassword),
    },
  }
}

async function peekParentSession(request) {
  const sessionId = readParentSessionIdFromRequest(request)
  if (!sessionId) return null
  try {
    return await PARENT_SESSION_STORE.getSession(sessionId)
  } catch (error) {
    void error
    return null
  }
}

function buildStudentInitialAuthState(session = null) {
  if (!session || !normalizeText(session.username)) {
    return { authenticated: false }
  }
  return {
    authenticated: true,
    user: {
      eaglesId: normalizeText(session.eaglesId || session.username),
      role: "student",
    },
  }
}

async function peekStudentSession(request) {
  const sessionId = readStudentSessionIdFromRequest(request)
  if (!sessionId) return null
  try {
    return await STUDENT_SESSION_STORE.getSession(sessionId)
  } catch (error) {
    void error
    return null
  }
}

function injectAdminRuntimeConfig(html, pageSlug, origin, initialAuthState = { authenticated: false }) {
  const normalizedAuthState =
    initialAuthState && typeof initialAuthState === "object" ? initialAuthState : { authenticated: false }
  const authStateName = normalizedAuthState.authenticated ? "authenticated" : "unauthenticated"
  const runtimeConfig = `<script>window.__SIS_RUNTIME_ENV=${JSON.stringify(process.env.NODE_ENV || "development")};window.__SIS_ADMIN_API_ORIGIN=${JSON.stringify(origin || "")};window.__SIS_ADMIN_API_PREFIX=${JSON.stringify(ADMIN_API_PREFIX)};window.__SIS_ADMIN_PAGE_PATH=${JSON.stringify(ADMIN_PAGE_PATH)};window.__SIS_ADMIN_PAGE_SLUG=${JSON.stringify(pageSlug || ADMIN_PAGE_DEFAULT_SLUG)};window.__SIS_ADMIN_PAGE_SECTIONS=${JSON.stringify(ADMIN_PAGE_SECTIONS)};window.__SIS_ADMIN_PERMISSION_ROLES=${JSON.stringify(ADMIN_PERMISSION_ROLES)};window.__SIS_ADMIN_PERMISSIONS_PATH=${JSON.stringify(ADMIN_PERMISSIONS_PATH)};window.__SIS_ADMIN_UI_SETTINGS_PATH=${JSON.stringify(ADMIN_UI_SETTINGS_PATH)};window.__SIS_ADMIN_PREFERENCES_PATH=${JSON.stringify(ADMIN_PREFERENCES_PATH)};window.__SIS_ADMIN_ASSETS_PATH=${JSON.stringify(ADMIN_ASSETS_PATH)};window.__SIS_ADMIN_DASHBOARD_PATH=${JSON.stringify(ADMIN_DASHBOARD_PATH)};window.__SIS_ADMIN_QUEUE_HUB_PATH=${JSON.stringify(ADMIN_QUEUE_HUB_PATH)};window.__SIS_ADMIN_NEWS_REPORTS_PATH=${JSON.stringify(ADMIN_NEWS_REPORTS_PATH)};window.__SIS_ADMIN_EXERCISE_TITLES_PATH=${JSON.stringify(ADMIN_EXERCISE_TITLES_PATH)};window.__SIS_ADMIN_NOTIFY_EMAIL_PATH=${JSON.stringify(ADMIN_NOTIFY_EMAIL_PATH)};window.__SIS_ADMIN_NOTIFY_BATCH_STATUS_PATH=${JSON.stringify(ADMIN_NOTIFY_BATCH_STATUS_PATH)};window.__SIS_ADMIN_INCOMING_EXERCISE_RESULTS_PATH=${JSON.stringify(ADMIN_INCOMING_EXERCISE_RESULTS_PATH)};window.__SIS_ADMIN_PROFILE_SUBMISSIONS_PATH=${JSON.stringify(ADMIN_PROFILE_SUBMISSIONS_PATH)};window.__SIS_ADMIN_RUNTIME_HEALTH_PATH=${JSON.stringify(ADMIN_RUNTIME_HEALTH_PATH)};window.__SIS_ADMIN_REDIS_PING_PATH=${JSON.stringify(ADMIN_REDIS_PING_PATH)};window.__SIS_ADMIN_BREVO_STATISTICS_PATH=${JSON.stringify(ADMIN_BREVO_STATISTICS_PATH)};window.__SIS_ADMIN_SIS_CONFIG_REPAIR_PATH=${JSON.stringify(ADMIN_SIS_CONFIG_REPAIR_PATH)};window.__SIS_ADMIN_SERVICE_CONTROL_PATH=${JSON.stringify(ADMIN_SERVICE_CONTROL_PATH)};window.__SIS_ADMIN_ASSIGNMENT_ANNOUNCEMENT_PREVIEW_CREATE_PATH=${JSON.stringify(ADMIN_ASSIGNMENT_ANNOUNCEMENT_PREVIEW_CREATE_PATH)};window.__SIS_ADMIN_ASSIGNMENT_ANNOUNCEMENT_PREVIEW_PATH=${JSON.stringify(ASSIGNMENT_ANNOUNCEMENT_PREVIEW_PATH)};window.__SIS_ADMIN_ASSIGNMENT_ANNOUNCEMENT_PREVIEW_TTL_MINUTES=${JSON.stringify(ASSIGNMENT_ANNOUNCEMENT_PREVIEW_TTL_MINUTES)};window.__SIS_ADMIN_INITIAL_AUTH__=${JSON.stringify(normalizedAuthState)};</script>`
  const htmlWithAuthState = setHtmlAttribute(html, "data-admin-auth-state", authStateName)
  const bodyClassName =
    normalizedAuthState.authenticated ?
      "admin-portal-page page"
    : "admin-portal-page admin-auth-booting page"
  const htmlWithBodyClass = setBodyClass(htmlWithAuthState, bodyClassName)
  const htmlWithInitialAuth = setInitialAdminAuthState(htmlWithBodyClass, normalizedAuthState.authenticated)
  const htmlWithInitialSection = normalizedAuthState.authenticated ?
    setInitialAdminLayoutState(setInitialActivePageSection(htmlWithInitialAuth, pageSlug), pageSlug)
    : htmlWithInitialAuth
  if (html.includes("</head>")) {
    return htmlWithInitialSection.replace("</head>", `  ${runtimeConfig}\n</head>`)
  }
  return `${runtimeConfig}\n${htmlWithInitialSection}`
}

function injectParentRuntimeConfig(html, origin, initialAuthState = { authenticated: false }) {
  const normalizedAuthState =
    initialAuthState && typeof initialAuthState === "object" ? initialAuthState : { authenticated: false }
  const authStateName = normalizedAuthState.authenticated ? "authenticated" : "unauthenticated"
  const runtimeConfig = `<script>window.__SIS_RUNTIME_ENV=${JSON.stringify(process.env.NODE_ENV || "development")};window.__SIS_CONSENT_VERSION=${JSON.stringify(configuredConsentVersion())};window.__SIS_GA4_MEASUREMENT_ID=${JSON.stringify(normalizeText(process.env.GA4_MEASUREMENT_ID))};window.__SIS_PARENT_API_ORIGIN=${JSON.stringify(origin || "")};window.__SIS_PARENT_API_PREFIX=${JSON.stringify(PARENT_API_PREFIX)};window.__SIS_PARENT_AUTH_PREFIX=${JSON.stringify(PARENT_AUTH_PREFIX)};window.__SIS_PARENT_PREFERENCES_PATH=${JSON.stringify(PARENT_PREFERENCES_PATH)};window.__SIS_PARENT_CHILDREN_PATH=${JSON.stringify(PARENT_CHILDREN_PATH)};window.__SIS_PARENT_DASHBOARD_PATH=${JSON.stringify(PARENT_DASHBOARD_PATH)};window.__SIS_PARENT_REPORT_PAGE_PREFIX=${JSON.stringify(PARENT_REPORT_PAGE_PREFIX)};window.__SIS_PARENT_INITIAL_AUTH__=${JSON.stringify(normalizedAuthState)};</script>`
  const htmlWithAuthState = setHtmlAttribute(html, "data-parent-auth-state", authStateName)
  if (html.includes("</head>")) {
    return htmlWithAuthState.replace("</head>", `  ${runtimeConfig}\n</head>`)
  }
  return `${runtimeConfig}\n${htmlWithAuthState}`
}

function injectAdminPointsRuntimeConfig(html, origin) {
  const runtimeConfig = `<script>window.__SIS_RUNTIME_ENV=${JSON.stringify(process.env.NODE_ENV || "development")};window.__SIS_ADMIN_API_ORIGIN=${JSON.stringify(origin || "")};window.__SIS_ADMIN_API_PREFIX=${JSON.stringify(ADMIN_API_PREFIX)};window.__SIS_ADMIN_AUTH_PREFIX=${JSON.stringify(ADMIN_AUTH_PREFIX)};window.__SIS_ADMIN_PREFERENCES_PATH=${JSON.stringify(ADMIN_PREFERENCES_PATH)};window.__SIS_ADMIN_POINTS_SUMMARY_PATH=${JSON.stringify(ADMIN_POINTS_SUMMARY_PATH)};window.__SIS_ADMIN_POINTS_STUDENTS_PATH=${JSON.stringify(ADMIN_POINTS_STUDENTS_PATH)};window.__SIS_ADMIN_POINTS_LEDGER_PATH=${JSON.stringify(ADMIN_POINTS_LEDGER_PATH)};window.__SIS_ADMIN_POINTS_ADJUSTMENTS_PATH=${JSON.stringify(ADMIN_POINTS_ADJUSTMENTS_PATH)};</script>`
  if (html.includes("</head>")) {
    return html.replace("</head>", `  ${runtimeConfig}\n</head>`)
  }
  return `${runtimeConfig}\n${html}`
}

function injectEnrollmentRuntimeConfig(html, origin, initialAuthState = { authenticated: false }) {
  const normalizedAuthState =
    initialAuthState && typeof initialAuthState === "object" ? initialAuthState : { authenticated: false }
  const authStateName = normalizedAuthState.authenticated ? "authenticated" : "unauthenticated"
  const runtimeConfig = `<script>window.__SIS_RUNTIME_ENV=${JSON.stringify(process.env.NODE_ENV || "development")};window.__SIS_ADMIN_API_ORIGIN=${JSON.stringify(origin || "")};window.__SIS_ADMIN_API_PREFIX=${JSON.stringify(ADMIN_API_PREFIX)};window.__SIS_ADMIN_AUTH_PREFIX=${JSON.stringify(ADMIN_AUTH_PREFIX)};window.__SIS_ADMIN_UI_SETTINGS_PATH=${JSON.stringify(ADMIN_UI_SETTINGS_PATH)};window.__SIS_ADMIN_PAGE_PATH=${JSON.stringify(ADMIN_PAGE_PATH)};window.__SIS_ADMIN_ENROLLMENT_PAGE_PATH=${JSON.stringify(ADMIN_ENROLLMENT_PAGE_PATH)};window.__SIS_ADMIN_ENROLLMENT_STUDENTS_PATH=${JSON.stringify(`${ADMIN_ENROLLMENT_PREFIX}/students`)};window.__SIS_ADMIN_ENROLLMENT_REASONS=${JSON.stringify(STUDENT_UNENROLLMENT_REASONS)};window.__SIS_ADMIN_ENROLLMENT_UNENROLLED_ONLY=${JSON.stringify(ENROLLMENT_LEVEL_FILTER_UNENROLLED_ONLY)};window.__SIS_ADMIN_INITIAL_AUTH__=${JSON.stringify(normalizedAuthState)};</script>`
  const htmlWithAuthState = setHtmlAttribute(html, "data-admin-auth-state", authStateName)
  if (html.includes("</head>")) {
    return htmlWithAuthState.replace("</head>", `  ${runtimeConfig}\n</head>`)
  }
  return `${runtimeConfig}\n${htmlWithAuthState}`
}

function injectGradesTabulatorRuntimeConfig(html, origin, initialAuthState = { authenticated: false }) {
  const normalizedAuthState =
    initialAuthState && typeof initialAuthState === "object" ? initialAuthState : { authenticated: false }
  const authStateName = normalizedAuthState.authenticated ? "authenticated" : "unauthenticated"
  const runtimeConfig = `<script>window.__SIS_RUNTIME_ENV=${JSON.stringify(process.env.NODE_ENV || "development")};window.__SIS_ADMIN_API_ORIGIN=${JSON.stringify(origin || "")};window.__SIS_ADMIN_API_PREFIX=${JSON.stringify(ADMIN_API_PREFIX)};window.__SIS_ADMIN_AUTH_PREFIX=${JSON.stringify(ADMIN_AUTH_PREFIX)};window.__SIS_ADMIN_PAGE_PATH=${JSON.stringify(ADMIN_PAGE_PATH)};window.__SIS_ADMIN_INITIAL_AUTH__=${JSON.stringify(normalizedAuthState)};</script>`
  const htmlWithAuthState = setHtmlAttribute(html, "data-admin-auth-state", authStateName)
  if (html.includes("</head>")) {
    return htmlWithAuthState.replace("</head>", `  ${runtimeConfig}\n</head>`)
  }
  return `${runtimeConfig}\n${htmlWithAuthState}`
}

function injectStudentPortalRuntimeConfig(html, origin, initialAuthState = { authenticated: false }) {
  const normalizedAuthState =
    initialAuthState && typeof initialAuthState === "object" ? initialAuthState : { authenticated: false }
  const authStateName = normalizedAuthState.authenticated ? "authenticated" : "unauthenticated"
  const runtimeConfig = `<script>window.__SIS_RUNTIME_ENV=${JSON.stringify(process.env.NODE_ENV || "development")};window.__SIS_CONSENT_VERSION=${JSON.stringify(configuredConsentVersion())};window.__SIS_GA4_MEASUREMENT_ID=${JSON.stringify(normalizeText(process.env.GA4_MEASUREMENT_ID))};window.__SIS_STUDENT_API_ORIGIN=${JSON.stringify(origin || "")};window.__SIS_STUDENT_API_PREFIX=${JSON.stringify(STUDENT_API_PREFIX)};window.__SIS_STUDENT_AUTH_PREFIX=${JSON.stringify(STUDENT_AUTH_PREFIX)};window.__SIS_STUDENT_PREFERENCES_PATH=${JSON.stringify(STUDENT_PREFERENCES_PATH)};window.__SIS_STUDENT_DASHBOARD_PATH=${JSON.stringify(STUDENT_DASHBOARD_PATH)};window.__SIS_STUDENT_NEWS_REPORTS_PATH=${JSON.stringify(STUDENT_NEWS_REPORTS_PATH)};window.__SIS_STUDENT_NEWS_REPORTS_CHECK_PATH=${JSON.stringify(STUDENT_NEWS_REPORTS_CHECK_PATH)};window.__SIS_STUDENT_NEWS_CALENDAR_PATH=${JSON.stringify(STUDENT_NEWS_CALENDAR_PATH)};window.__SIS_STUDENT_NEW_WORDS_PATH=${JSON.stringify(STUDENT_NEW_WORDS_PATH)};window.__SIS_STUDENT_REPORT_PAGE_PREFIX=${JSON.stringify(STUDENT_REPORT_PAGE_PREFIX)};window.__SIS_STUDENT_INITIAL_AUTH__=${JSON.stringify(normalizedAuthState)};</script>`
  const htmlWithAuthState = setHtmlAttribute(html, "data-student-auth-state", authStateName)
  if (html.includes("</head>")) {
    return htmlWithAuthState.replace("</head>", `  ${runtimeConfig}\n</head>`)
  }
  return `${runtimeConfig}\n${htmlWithAuthState}`
}

function injectPortalSettingsRuntimeConfig(html, locale, homePath, options = {}) {
  const runtimeConfig = `<script>window.__SIS_CONSENT_VERSION=${JSON.stringify(configuredConsentVersion())};window.__SIS_SETTINGS_LOCALE=${JSON.stringify(locale === "vi" ? "vi" : "en")};window.__SIS_SETTINGS_HOME_PATH=${JSON.stringify(homePath || "/")};window.__SIS_SETTINGS_PREFERENCES_PATH=${JSON.stringify(options.preferencesPath || "")};window.__SIS_SETTINGS_INITIAL_AUTH__=${JSON.stringify(options.initialAuthState || { authenticated: false })};</script>`
  if (html.includes("</head>")) {
    return html.replace("</head>", `  ${runtimeConfig}\n</head>`)
  }
  return `${runtimeConfig}\n${html}`
}

function injectPortalHubRuntimeConfig(html) {
  const runtimeConfig = `<script>window.__SIS_RUNTIME_ENV=${JSON.stringify(process.env.NODE_ENV || "development")};window.__SIS_ADMIN_PAGE_PATH=${JSON.stringify(ADMIN_PAGE_PATH)};window.__SIS_PARENT_PORTAL_PAGE_PATH=${JSON.stringify(PARENT_PORTAL_PAGE_PATH)};window.__SIS_STUDENT_PORTAL_PAGE_PATH=${JSON.stringify(STUDENT_PORTAL_PAGE_PATH)};</script>`
  if (html.includes("</head>")) {
    return html.replace("</head>", `  ${runtimeConfig}\n</head>`)
  }
  return `${runtimeConfig}\n${html}`
}

function injectReportCardPreviewRuntimeConfig(html, reportPayload = {}, origin = "", initialAuthState = { authenticated: false }) {
  const normalizedAuthState =
    initialAuthState && typeof initialAuthState === "object" ? initialAuthState : { authenticated: false }
  const authStateName = normalizedAuthState.authenticated ? "authenticated" : "unauthenticated"
  const runtimeConfig = `<script>window.__SIS_RUNTIME_ENV=${JSON.stringify(process.env.NODE_ENV || "development")};window.__SIS_ADMIN_API_ORIGIN=${JSON.stringify(origin || "")};window.__SIS_REPORT_CARD_DATA=${JSON.stringify(reportPayload || {})};</script>`
  const htmlWithAuthState = setHtmlAttribute(html, "data-report-card-preview-state", authStateName)
  if (html.includes("</head>")) {
    return htmlWithAuthState.replace("</head>", `  ${runtimeConfig}\n</head>`)
  }
  return `${runtimeConfig}\n${htmlWithAuthState}`
}

function injectPortalReportCardRuntimeConfig(html, reportPayload = {}, options = {}) {
  const runtimeConfig =
    `<script>window.__SIS_RUNTIME_ENV=${JSON.stringify(process.env.NODE_ENV || "development")};`
    + `window.__SIS_REPORT_CARD_DATA=${JSON.stringify(reportPayload || {})};`
    + `window.__SIS_REPORT_CARD_PORTAL_MODE=${JSON.stringify(true)};`
    + `window.__SIS_REPORT_CARD_VIEWER_ROLE=${JSON.stringify(normalizeText(options?.viewerRole))};`
    + `window.__SIS_REPORT_CARD_HOME_PATH=${JSON.stringify(normalizeText(options?.homePath))};`
    + `</script>`
  if (html.includes("</head>")) {
    return html.replace("</head>", `  ${runtimeConfig}\n</head>`)
  }
  return `${runtimeConfig}\n${html}`
}

function buildReportCardPreviewSamplePayload() {
  return buildStudentReportCardPayload(
    {
      eaglesId: "PREVIEW-001",
      studentNumber: 1001,
      profile: {
        fullName: "Preview Student",
        englishName: "Preview Student",
        currentGrade: "A2 Flyers",
      },
      attendanceRecords: [
        { attendanceDate: "2026-06-01", status: "present" },
        { attendanceDate: "2026-06-08", status: "late" },
        { attendanceDate: "2026-06-15", status: "absent" },
      ],
      gradeRecords: [
        {
          assignmentName: "Weekend Reading Packet",
          className: "A2 Flyers",
          dueAt: "2026-06-10T00:00:00.000Z",
          submittedAt: "2026-06-09T00:00:00.000Z",
          score: 8,
          maxScore: 10,
          homeworkCompleted: true,
          homeworkOnTime: true,
          behaviorScore: 4,
          participationScore: 5,
          inClassScore: 4,
          comments: "Completed on time.",
          assignmentBundleJson: {
            items: [
              { title: "Exercise 1" },
              { title: "Exercise 2" },
            ],
          },
        },
        {
          assignmentName: "Vocab Review",
          className: "A2 Flyers",
          dueAt: "2026-06-18T00:00:00.000Z",
          score: 0,
          maxScore: 10,
          homeworkCompleted: false,
          homeworkOnTime: false,
          behaviorScore: 3,
          participationScore: 4,
          inClassScore: 3,
          comments: "Pending submission.",
          assignmentBundleJson: {
            items: [
              { title: "Exercise A" },
              { title: "Exercise B" },
              { title: "Exercise C" },
            ],
          },
        },
      ],
      parentReports: [
        {
          id: "preview-report-1",
          generatedAt: "2026-06-11T00:00:00.000Z",
          approvedAt: "2026-06-11T00:00:00.000Z",
          approvedByUsername: "teacher.preview",
          homeworkCompletionRate: 50,
          homeworkOnTimeRate: 50,
          behaviorScore: 4,
          participationScore: 4.5,
          inClassScore: 3.5,
          comments: "Preview fixture report.",
          className: "A2 Flyers",
          schoolYear: "2025-2026",
          quarter: "Q2",
        },
      ],
    },
    {
      className: "A2 Flyers",
      schoolYear: "2025-2026",
      quarter: "Q2",
    }
  )
}

function resolveAdminPageSlug(pathname) {
  if (pathname === ADMIN_PAGE_PATH) return ADMIN_PAGE_DEFAULT_SLUG
  const match = pathname.match(ADMIN_PAGE_SECTION_PATH_RE)
  if (!match) return ""
  const slug = normalizeLower(match[1])
  if (!ADMIN_PAGE_SECTION_SET.has(slug)) return ""
  return slug
}

function resolveAdminPageSlugFromQuery(searchParams) {
  if (!(searchParams instanceof URLSearchParams)) return ""
  const querySlug = normalizeLower(searchParams.get("page") || searchParams.get("pageSlug"))
  if (!querySlug) return ""
  if (!ADMIN_PAGE_SECTION_SET.has(querySlug)) return ""
  return querySlug
}

export function getStudentAdminRuntimeStatus() {
  const sessionRedis = normalizeSessionRedisRuntimeStatus(SESSION_STORE)
  const parentSessionRedis = normalizeSessionRedisRuntimeStatus(PARENT_SESSION_STORE)
  const studentSessionRedis = normalizeSessionRedisRuntimeStatus(STUDENT_SESSION_STORE)
  const maintenance = readMaintenanceRuntimeStatus()
  return {
    pagePath: ADMIN_PAGE_PATH,
    apiPrefix: ADMIN_API_PREFIX,
    permissionsPath: ADMIN_PERMISSIONS_PATH,
    uiSettingsPath: ADMIN_UI_SETTINGS_PATH,
    dashboardPath: ADMIN_DASHBOARD_PATH,
    queueHubPath: ADMIN_QUEUE_HUB_PATH,
    newsReportsPath: ADMIN_NEWS_REPORTS_PATH,
    exerciseTitlesPath: ADMIN_EXERCISE_TITLES_PATH,
    exportXlsxPath: ADMIN_EXPORT_XLSX_PATH,
    notifyEmailPath: ADMIN_NOTIFY_EMAIL_PATH,
    notifyBatchStatusPath: ADMIN_NOTIFY_BATCH_STATUS_PATH,
    incomingExerciseResultsPath: ADMIN_INCOMING_EXERCISE_RESULTS_PATH,
    profileSubmissionsPath: ADMIN_PROFILE_SUBMISSIONS_PATH,
    brevoWebhookPath: BREVO_WEBHOOK_PATH,
    runtimeHealthPath: ADMIN_RUNTIME_HEALTH_PATH,
    redisPingPath: ADMIN_REDIS_PING_PATH,
    brevoStatisticsPath: ADMIN_BREVO_STATISTICS_PATH,
    serviceControlPath: ADMIN_SERVICE_CONTROL_PATH,
    assignmentAnnouncementPreviewCreatePath: ADMIN_ASSIGNMENT_ANNOUNCEMENT_PREVIEW_CREATE_PATH,
    assignmentAnnouncementPreviewPath: ASSIGNMENT_ANNOUNCEMENT_PREVIEW_PATH,
    assignmentAnnouncementPreviewTtlMinutes: ASSIGNMENT_ANNOUNCEMENT_PREVIEW_TTL_MINUTES,
    pointsPagePath: ADMIN_POINTS_PAGE_PATH,
    enrollmentPagePath: ADMIN_ENROLLMENT_PAGE_PATH,
    enrollmentStudentsPath: `${ADMIN_ENROLLMENT_PREFIX}/students`,
    pointsSummaryPath: ADMIN_POINTS_SUMMARY_PATH,
    pointsStudentsPath: ADMIN_POINTS_STUDENTS_PATH,
    pointsLedgerPath: ADMIN_POINTS_LEDGER_PATH,
    pointsAdjustmentsPath: ADMIN_POINTS_ADJUSTMENTS_PATH,
    parentPortalPagePath: PARENT_PORTAL_PAGE_PATH,
    parentSettingsPagePath: PARENT_SETTINGS_PAGE_PATH,
    parentApiPrefix: PARENT_API_PREFIX,
    parentDashboardPath: PARENT_DASHBOARD_PATH,
    parentChildrenPath: PARENT_CHILDREN_PATH,
    parentAuthPrefix: PARENT_AUTH_PREFIX,
    studentPortalPagePath: STUDENT_PORTAL_PAGE_PATH,
    studentSettingsPagePath: STUDENT_SETTINGS_PAGE_PATH,
    studentApiPrefix: STUDENT_API_PREFIX,
    studentAuthPrefix: STUDENT_AUTH_PREFIX,
    studentDashboardPath: STUDENT_DASHBOARD_PATH,
    studentNewsReportsPath: STUDENT_NEWS_REPORTS_PATH,
    studentNewsReportsCheckPath: STUDENT_NEWS_REPORTS_CHECK_PATH,
    studentNewsCalendarPath: STUDENT_NEWS_CALENDAR_PATH,
    notifyBatchQueue: getEmailBatchQueueRuntimeStatus(),
    pageDefaultSlug: ADMIN_PAGE_DEFAULT_SLUG,
    pageSections: [...ADMIN_PAGE_SECTIONS],
    permissionRoles: [...ADMIN_PERMISSION_ROLES],
    rolePermissions: getRolePermissionsSnapshot(),
    sessionDriver: SESSION_STORE.driver,
    redis: {
      configured: Boolean(normalizeText(SIS_RUNTIME_CONFIG.redisUrl)),
      source: "environment",
      connected: sessionRedis.redisConnected && parentSessionRedis.redisConnected && studentSessionRedis.redisConnected,
      ready: sessionRedis.redisReady && parentSessionRedis.redisReady && studentSessionRedis.redisReady,
      lastError: sessionRedis.lastRedisError || parentSessionRedis.lastRedisError || studentSessionRedis.lastRedisError,
      reconnectAttempts: Math.max(
        sessionRedis.reconnectAttempts,
        parentSessionRedis.reconnectAttempts,
        studentSessionRedis.reconnectAttempts,
      ),
    },
    sessionRedis,
    sessionStores: {
      admin: { driver: SESSION_STORE.driver, redis: sessionRedis },
      parent: { driver: PARENT_SESSION_STORE.driver, redis: parentSessionRedis },
      student: { driver: STUDENT_SESSION_STORE.driver, redis: studentSessionRedis },
    },
    sessionTtlSeconds: SESSION_TTL_SECONDS,
    sessionCookieName: SESSION_COOKIE_NAME,
    filterCache: getStudentAdminFilterCacheStatus(),
    maintenance,
  }
}

export function setStudentAdminRuntimeHealthProvider(provider) {
  runtimeHealthProvider = typeof provider === "function" ? provider : null
}

/**
 * Release runtime-backed admin resources used by the mailer/server test harness.
 *
 * @returns {Promise<void>}
 */
export async function closeStudentAdminRuntimeResources() {
  runtimeHealthProvider = null
  await Promise.allSettled([
    SESSION_STORE.close(),
    PARENT_SESSION_STORE.close(),
    STUDENT_SESSION_STORE.close(),
    closeStudentAdminFilterCache(),
    closeSharedPrismaClient(),
    closePortalPreferenceCache(),
  ])
}

async function resolveAdminRuntimeHealthPayload() {
  if (typeof runtimeHealthProvider === "function") {
    const payload = await Promise.resolve(runtimeHealthProvider())
    if (payload && typeof payload === "object") return payload
  }

  const runtimeStatus = getStudentAdminRuntimeStatus()
  return {
    status: "ok",
    startedAt: "",
    uptimeSeconds: 0,
    lastVerifyOk: null,
    lastVerifyAt: "",
    lastStoreOk: null,
    lastStoreAt: "",
    lastIntakeStoreOk: null,
    lastIntakeStoreAt: "",
    lastSendOk: null,
    lastSendAt: "",
    lastError: "",
    node: process.version,
    studentAdminRuntime: runtimeStatus,
    maintenance: runtimeStatus.maintenance || null,
    sisConfigMirrorHealth: await getSisConfigMirrorHealthSnapshot({ repair: true }),
    runtimeSelfHeal: {
      enabled: false,
      lastResult: "unavailable",
      syncCount: 0,
      lastError: "runtime health provider unavailable",
    },
  }
}

async function resolveAdminRedisPingPayload() {
  const startedAt = Date.now()
  const stores = [
    ["admin", SESSION_STORE],
    ["parent", PARENT_SESSION_STORE],
    ["student", STUDENT_SESSION_STORE],
  ]
  const results = await Promise.all(stores.map(async ([name, store]) => ({
    name,
    ...(await store.ping()),
  })))
  return {
    ok: results.length > 0 && results.every((result) => result.ok),
    checkedAt: new Date().toISOString(),
    latencyMs: Date.now() - startedAt,
    stores: results,
  }
}

function sendPdf(response, filename, payloadBuffer) {
  response.writeHead(200, {
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Content-Length": String(payloadBuffer.length),
    "Cache-Control": "no-store",
  })
  response.end(payloadBuffer)
}

function sendXlsx(response, filename, payloadBuffer) {
  response.writeHead(200, {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Content-Length": String(payloadBuffer.length),
    "Cache-Control": "no-store",
  })
  response.end(payloadBuffer)
}

function sendCsv(response, filename, payloadBuffer) {
  response.writeHead(200, {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Content-Length": String(payloadBuffer.length),
    "Cache-Control": "no-store",
  })
  response.end(payloadBuffer)
}

function sanitizeDownloadFilename(value, fallback = "export.xlsx") {
  const text = normalizeText(value)
  const normalized = text
    .replace(/[/\\?%*:|"<>]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
  if (!normalized) return fallback
  if (normalized.toLowerCase().endsWith(".xlsx")) return normalized
  return `${normalized}.xlsx`
}

function normalizeWorksheetName(value, fallback = "Export") {
  const text = normalizeText(value)
    .replace(/[:\\/?*\[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  const picked = text || fallback
  return picked.slice(0, 31) || fallback
}

function normalizeExportCellValue(value) {
  if (value === undefined || value === null) return ""
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value
  try {
    return JSON.stringify(value)
  } catch (error) {
    void error
    return String(value)
  }
}

function buildXlsxFromPayload(payload = {}) {
  const columnsRaw = Array.isArray(payload?.columns) ? payload.columns : []
  const rowsRaw = Array.isArray(payload?.rows) ? payload.rows : []
  if (!columnsRaw.length) {
    const error = new Error("columns are required for XLSX export")
    error.statusCode = 400
    throw error
  }
  if (!rowsRaw.length) {
    const error = new Error("rows are required for XLSX export")
    error.statusCode = 400
    throw error
  }
  if (columnsRaw.length > 80 || rowsRaw.length > 20000) {
    const error = new Error("XLSX export exceeds allowed size")
    error.statusCode = 400
    throw error
  }

  const columns = columnsRaw.map((column) => {
    const key = normalizeText(column?.key)
    const label = normalizeText(column?.label) || key
    if (!key) {
      const error = new Error("Each XLSX export column requires a key")
      error.statusCode = 400
      throw error
    }
    return {
      key,
      label: label.slice(0, 120),
    }
  })

  const worksheetRows = rowsRaw.map((row) => {
    const source = row && typeof row === "object" ? row : {}
    const normalizedRow = {}
    columns.forEach((column) => {
      normalizedRow[column.label] = normalizeExportCellValue(source[column.key])
    })
    return normalizedRow
  })

  const workbook = XLSX.utils.book_new()
  const worksheet = XLSX.utils.json_to_sheet(worksheetRows, {
    header: columns.map((column) => column.label),
  })
  XLSX.utils.book_append_sheet(workbook, worksheet, normalizeWorksheetName(payload?.sheetName, "Export"))
  const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "buffer" })
  return {
    filename: sanitizeDownloadFilename(payload?.filename, "export.xlsx"),
    buffer,
  }
}

function sendReferenceCatalogFile(response, catalogKey, rows, requestedFormat = "xlsx") {
  const format = ["xlsx", "ods", "csv"].includes(normalizeLower(requestedFormat)) ? normalizeLower(requestedFormat) : "xlsx"
  const catalog = REFERENCE_CATALOGS[catalogKey] || { columns: Object.keys(rows[0] || {}) }
  const columns = [...new Set(["term", "partOfSpeech", "subtype", ...catalog.columns, "editorialStatus"])].filter((column) => !column.toLowerCase().startsWith("source") && (rows.some((row) => Object.prototype.hasOwnProperty.call(row, column)) || catalog.columns.includes(column)))
  const labels = columns.map((column) => column.replace(/([A-Z])/gu, " $1").replace(/_/gu, " ").replace(/^./u, (character) => character.toUpperCase()))
  const worksheet = XLSX.utils.json_to_sheet(rows.map((row) => Object.fromEntries(columns.map((column) => [column, row[column] ?? ""]))), { header: columns })
  XLSX.utils.sheet_add_aoa(worksheet, [labels], { origin: "A1" })
  worksheet["!cols"] = labels.map((header, index) => ({ wch: Math.min(42, Math.max(header.length + 2, ...rows.slice(0, 200).map((row) => String(row[columns[index]] ?? "").length + 2))) }))
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, normalizeWorksheetName(catalog.label || catalogKey, "Reference"))
  const buffer = XLSX.write(workbook, { bookType: format, type: "buffer" })
  const contentType = format === "csv" ? "text/csv; charset=utf-8" : format === "ods" ? "application/vnd.oasis.opendocument.spreadsheet" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  response.writeHead(200, { "Content-Type": contentType, "Content-Disposition": `attachment; filename="${catalogKey}.${format}"`, "Cache-Control": "no-store", "Content-Length": String(buffer.length) })
  response.end(buffer)
}


function parseDelimitedRows(text, delimiter) {
  const rows = []
  let row = []
  let value = ""
  let inQuotes = false

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    const next = text[i + 1]

    if (char === '"') {
      if (inQuotes && next === '"') {
        value += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
      continue
    }

    if (!inQuotes && char === delimiter) {
      row.push(value)
      value = ""
      continue
    }

    if (!inQuotes && (char === "\n" || char === "\r")) {
      if (char === "\r" && next === "\n") i += 1
      row.push(value)
      value = ""
      if (row.some((cell) => normalizeText(cell))) rows.push(row)
      row = []
      continue
    }

    value += char
  }

  if (value || row.length) {
    row.push(value)
    if (row.some((cell) => normalizeText(cell))) rows.push(row)
  }

  return rows
}

function decodeUtf8BufferStrict(buffer, contextLabel = "Payload") {
  try {
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(buffer)
    return decoded.charCodeAt(0) === 0xfeff ? decoded.slice(1) : decoded
  } catch (error) {
    void error
    const decodeError = new Error(`${contextLabel} must be UTF-8 encoded`)
    decodeError.statusCode = 400
    throw decodeError
  }
}

function matrixToRows(matrix) {
  if (!Array.isArray(matrix) || matrix.length < 1) return []
  const headers = matrix[0].map((cell) => normalizeText(cell))
  const rows = []
  for (let i = 1; i < matrix.length; i += 1) {
    const line = matrix[i]
    if (!Array.isArray(line)) continue
    const row = {}
    headers.forEach((header, index) => {
      row[header || `col_${index + 1}`] = normalizeText(line[index] || "")
    })
    rows.push(row)
  }
  return rows
}

function normalizeRowObjectKeys(row = {}) {
  if (!row || typeof row !== "object" || Array.isArray(row)) return {}
  const normalized = {}
  Object.entries(row).forEach(([key, value]) => {
    const normalizedKey = normalizeText(key)
    if (!normalizedKey) return
    normalized[normalizedKey] = value
  })
  return normalized
}

function detectSpreadsheetFormat(fileName, explicitFormat) {
  const format = normalizeLower(explicitFormat)
  if (["xlsx", "xls", "ods", "csv", "tsv"].includes(format)) return format
  const lowerName = normalizeLower(fileName)
  if (lowerName.endsWith(".xlsx")) return "xlsx"
  if (lowerName.endsWith(".xls")) return "xls"
  if (lowerName.endsWith(".ods")) return "ods"
  if (lowerName.endsWith(".tsv")) return "tsv"
  return "csv"
}

const STUDENT_IMPORT_ROW_SIGNAL_KEYS = [
  "studentNumber",
  "eaglesId",
  "fullNameStudent",
  "fullName",
  "englishName",
  "password",
  "parentsId",
  "familyId",
  "classLevel",
  "studentPhone",
  "studentEmail",
]

function hasOwnPropertySafe(target, key) {
  return Object.prototype.hasOwnProperty.call(target || {}, key)
}

function isLikelyStudentImportRow(row = {}) {
  const signalKeysPresent = STUDENT_IMPORT_ROW_SIGNAL_KEYS.some((key) => hasOwnPropertySafe(row, key))
  if (signalKeysPresent) {
    return STUDENT_IMPORT_ROW_SIGNAL_KEYS.some((key) => normalizeText(row?.[key]))
  }
  return Object.values(row || {}).some((value) => normalizeText(value))
}

function normalizeWorkbookRows(rows = []) {
  if (!Array.isArray(rows)) return []
  return rows
    .map((row) => (row && typeof row === "object" ? row : {}))
    .filter((row) => isLikelyStudentImportRow(row))
}

function countRowsWithFieldValue(rows = [], fieldName = "") {
  const key = normalizeText(fieldName)
  if (!key || !Array.isArray(rows)) return 0
  return rows.reduce((count, row) => {
    const value = normalizeText(row?.[key])
    return value ? count + 1 : count
  }, 0)
}

function countRowsWithIdentityPair(rows = []) {
  if (!Array.isArray(rows)) return 0
  return rows.reduce((count, row) => {
    const studentNumber = normalizeText(row?.studentNumber)
    const eaglesId = normalizeText(row?.eaglesId)
    return studentNumber && eaglesId ? count + 1 : count
  }, 0)
}

function resolvePreferredWorkbookSheetName(workbook, preferredSheetName = "") {
  const sheetNames = Array.isArray(workbook?.SheetNames) ? workbook.SheetNames : []
  if (!sheetNames.length) return ""

  const preferred = normalizeText(preferredSheetName)
  if (!preferred) return ""

  const exactMatch = sheetNames.find((entry) => normalizeText(entry) === preferred)
  if (exactMatch) return exactMatch

  const loweredPreferred = normalizeLower(preferred)
  return (
    sheetNames.find((entry) => normalizeLower(entry) === loweredPreferred)
    || ""
  )
}

function chooseWorkbookDataSheet(workbook, preferredSheetName = "") {
  const sheetNames = Array.isArray(workbook?.SheetNames) ? workbook.SheetNames : []
  if (!sheetNames.length) return { sheetName: "", rows: [] }

  const preferred = resolvePreferredWorkbookSheetName(workbook, preferredSheetName)
  if (preferred) {
    const sheet = workbook.Sheets[preferred]
    const rows = normalizeWorkbookRows(XLSX.utils.sheet_to_json(sheet, { defval: "", raw: false }))
    return { sheetName: preferred, rows }
  }

  const candidates = sheetNames
    .map((sheetName, index) => {
      const sheet = workbook.Sheets[sheetName]
      const rows = normalizeWorkbookRows(XLSX.utils.sheet_to_json(sheet, { defval: "", raw: false }))
      const rowCount = Array.isArray(rows) ? rows.length : 0
      const identityPairCount = countRowsWithIdentityPair(rows)
      const studentNumberCount = countRowsWithFieldValue(rows, "studentNumber")
      const eaglesIdCount = countRowsWithFieldValue(rows, "eaglesId")

      // Prioritize sheets that look most like import data rather than templates/examples.
      const score = identityPairCount * 1000 + studentNumberCount * 20 + eaglesIdCount * 5 + rowCount
      return {
        index,
        sheetName,
        rows,
        rowCount,
        score,
        identityPairCount,
        studentNumberCount,
        eaglesIdCount,
      }
    })
    .filter((entry) => entry.rowCount > 0)

  if (!candidates.length) return { sheetName: sheetNames[0], rows: [] }

  candidates.sort((left, right) => {
    if (right.score !== left.score) return right.score - left.score
    if (right.identityPairCount !== left.identityPairCount) return right.identityPairCount - left.identityPairCount
    if (right.studentNumberCount !== left.studentNumberCount) return right.studentNumberCount - left.studentNumberCount
    if (right.eaglesIdCount !== left.eaglesIdCount) return right.eaglesIdCount - left.eaglesIdCount
    if (right.rowCount !== left.rowCount) return right.rowCount - left.rowCount
    return left.index - right.index
  })

  const best = candidates[0]
  return { sheetName: best.sheetName, rows: best.rows }
}

export function parseSpreadsheetRowsFromUploadPayload(payload = {}) {
  if (Array.isArray(payload.rows)) {
    const rows = normalizeWorkbookRows(payload.rows.map((row) => normalizeRowObjectKeys(row)))
    if (!rows.length) {
      const error = new Error("Spreadsheet has no data rows")
      error.statusCode = 400
      throw error
    }
    return rows
  }

  const fileName = normalizeText(payload.fileName)
  const format = detectSpreadsheetFormat(fileName, payload.format)
  const base64Data = normalizeText(payload.fileDataBase64)
  if (!base64Data) {
    const error = new Error("Import payload must include rows or fileDataBase64")
    error.statusCode = 400
    throw error
  }

  const fileBuffer = Buffer.from(base64Data, "base64")
  if (!fileBuffer.length) {
    const error = new Error("Uploaded spreadsheet is empty")
    error.statusCode = 400
    throw error
  }

  if (format === "xlsx" || format === "xls" || format === "ods") {
    const workbook = XLSX.read(fileBuffer, { type: "buffer" })
    const firstSheetName = Array.isArray(workbook.SheetNames) ? workbook.SheetNames[0] : ""
    if (!firstSheetName) {
      const error = new Error("Spreadsheet has no sheets")
      error.statusCode = 400
      throw error
    }

    const selected = chooseWorkbookDataSheet(workbook, payload.sheetName)
    const rows = Array.isArray(selected.rows) ? selected.rows : []
    if (!Array.isArray(rows) || !rows.length) {
      const error = new Error("Spreadsheet has no data rows")
      error.statusCode = 400
      throw error
    }
    return rows
  }

  const text = decodeUtf8BufferStrict(fileBuffer, "Uploaded CSV/TSV data")
  const delimiter = format === "tsv" ? "\t" : ","
  const matrix = parseDelimitedRows(text, delimiter)
  const rows = matrixToRows(matrix)
  if (!rows.length) {
    const error = new Error("Spreadsheet has no data rows")
    error.statusCode = 400
    throw error
  }
  return rows
}

function verifyScryptPassword(password, hashValue) {
  const hashText = normalizeText(hashValue)
  const parts = hashText.split("$")
  if (parts.length !== 3 || parts[0] !== "scrypt") return false

  const saltHex = parts[1]
  const digestHex = parts[2]

  if (!saltHex || !digestHex) return false

  const expected = Buffer.from(digestHex, "hex")
  const derived = crypto.scryptSync(password, Buffer.from(saltHex, "hex"), expected.length)

  if (expected.length !== derived.length) return false
  return crypto.timingSafeEqual(expected, derived)
}

function timingSafeEqualText(leftValue, rightValue) {
  const left = Buffer.from(normalizeText(leftValue))
  const right = Buffer.from(normalizeText(rightValue))
  if (left.length !== right.length) return false
  return crypto.timingSafeEqual(left, right)
}

function verifyPassword(plainText, hashValue, candidate) {
  if (normalizeText(hashValue)) return verifyScryptPassword(candidate, hashValue)
  if (!normalizeText(plainText)) return false
  return timingSafeEqualText(candidate, plainText)
}

function parseAccountUsernameList(value) {
  return normalizeText(value)
    .split(/[\s,;]+/g)
    .map((entry) => normalizeText(entry))
    .filter(Boolean)
}

function parseConfiguredAccountsJson(value, { defaultRole = "teacher", envName = "accounts" } = {}) {
  const jsonText = normalizeText(value)
  if (!jsonText) return []

  try {
    const parsed = JSON.parse(jsonText)
    if (!Array.isArray(parsed)) return []
    const accounts = []
    parsed.forEach((entry) => {
      const username = normalizeText(entry?.username)
      const role = normalizeLower(entry?.role) || defaultRole
      const password = normalizeText(entry?.password)
      const passwordHash = normalizeText(entry?.passwordHash)
      if (!username || (!password && !passwordHash)) return
      accounts.push({
        username,
        role: normalizeRoleName(role),
        password,
        passwordHash,
      })
    })
    return accounts
  } catch (error) {
    console.warn(`${envName} parse failed: ${error.message}`)
    return []
  }
}

function buildConfiguredAccounts() {
  const accounts = []

  const adminUser = normalizeText(process.env.STUDENT_ADMIN_USER) || "admin"
  const adminPass = normalizeText(process.env.STUDENT_ADMIN_PASS)
  const adminHash = normalizeText(process.env.STUDENT_ADMIN_PASSWORD_HASH)
  if (adminUser && (adminPass || adminHash)) {
    accounts.push({
      username: adminUser,
      role: "admin",
      password: adminPass,
      passwordHash: adminHash,
    })
  }

  const teacherAccounts = parseConfiguredAccountsJson(process.env.STUDENT_TEACHER_ACCOUNTS_JSON, {
    defaultRole: "teacher",
    envName: "STUDENT_TEACHER_ACCOUNTS_JSON",
  })
  if (teacherAccounts.length > 0) {
    accounts.push(...teacherAccounts)
  }

  const teacherPass = normalizeText(process.env.STUDENT_TEACHER_PASS)
  const teacherHash = normalizeText(process.env.STUDENT_TEACHER_PASSWORD_HASH)
  const teacherCredentialsProvided = Boolean(teacherPass || teacherHash)
  if (teacherCredentialsProvided) {
    const teacherUsernames = new Set()
    parseAccountUsernameList(process.env.STUDENT_TEACHER_USER).forEach((entry) => teacherUsernames.add(entry))
    parseAccountUsernameList(process.env.STUDENT_TEACHER_USERS).forEach((entry) => teacherUsernames.add(entry))
    if (teacherUsernames.size === 0) teacherUsernames.add("teacher")
    teacherUsernames.forEach((username) => {
      accounts.push({
        username,
        role: "teacher",
        password: teacherPass,
        passwordHash: teacherHash,
      })
    })
  }

  const studentUser = normalizeText(process.env.STUDENT_STUDENT_USER)
  const studentPass = normalizeText(process.env.STUDENT_STUDENT_PASS)
  const studentHash = normalizeText(process.env.STUDENT_STUDENT_PASSWORD_HASH)
  if (studentUser && (studentPass || studentHash)) {
    accounts.push({
      username: studentUser,
      role: "student",
      password: studentPass,
      passwordHash: studentHash,
    })
  }

  const parentUser = normalizeText(process.env.STUDENT_PARENT_USER)
  const parentPass = normalizeText(process.env.STUDENT_PARENT_PASS)
  const parentHash = normalizeText(process.env.STUDENT_PARENT_PASSWORD_HASH)
  if (parentUser && (parentPass || parentHash)) {
    accounts.push({
      username: parentUser,
      role: "parent",
      password: parentPass,
      passwordHash: parentHash,
    })
  }

  const jsonAccounts = parseConfiguredAccountsJson(process.env.STUDENT_ADMIN_ACCOUNTS_JSON, {
    defaultRole: "teacher",
    envName: "STUDENT_ADMIN_ACCOUNTS_JSON",
  })
  if (jsonAccounts.length > 0) {
    accounts.push(...jsonAccounts)
  }

  return accounts
}

async function verifyCredentials(username, password) {
  const requestedUser = normalizeText(username)
  const inputPassword = normalizeText(password)

  if (isStudentAdminStoreEnabled()) {
    const dbUser = await findAdminUserForLogin(requestedUser)
    if (dbUser) {
      if (!verifyPassword("", dbUser.passwordHash, inputPassword)) return null
      return {
        username: dbUser.username,
        role: normalizeRoleName(dbUser.role),
      }
    }
  }

  const accounts = buildConfiguredAccounts()

  for (let i = 0; i < accounts.length; i += 1) {
    const account = accounts[i]
    if (!timingSafeEqualText(requestedUser, account.username)) continue
    if (!verifyPassword(account.password, account.passwordHash, inputPassword)) return null
    return {
      username: account.username,
      role: normalizeRoleName(account.role),
    }
  }

  return null
}

function parseCookies(cookieHeader) {
  const cookieMap = {}
  const raw = normalizeText(cookieHeader)
  if (!raw) return cookieMap

  raw.split(";").forEach((segment) => {
    const [nameRaw, ...rest] = segment.split("=")
    const name = normalizeText(nameRaw)
    if (!name) return
    const valueRaw = rest.join("=")
    try {
      cookieMap[name] = decodeURIComponent(valueRaw || "")
    } catch (error) {
      void error
      cookieMap[name] = valueRaw || ""
    }
  })

  return cookieMap
}

function normalizeSameSite(value) {
  const normalized = normalizeLower(value)
  if (normalized === "lax") return "Lax"
  if (normalized === "none") return "None"
  return "Strict"
}

function makeSessionCookieValue(sessionId, maxAgeSeconds) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionId)}`,
    `Path=${SESSION_COOKIE_PATH}`,
    "HttpOnly",
    `SameSite=${normalizeSameSite(SESSION_COOKIE_SAME_SITE)}`,
  ]

  if (SESSION_COOKIE_SECURE) parts.push("Secure")
  if (Number.isInteger(maxAgeSeconds)) {
    parts.push(`Max-Age=${Math.max(0, maxAgeSeconds)}`)
    parts.push(`Expires=${new Date(Date.now() + Math.max(0, maxAgeSeconds) * 1000).toUTCString()}`)
  }

  return parts.join("; ")
}

function clearSessionCookie(response) {
  response.setHeader("Set-Cookie", makeSessionCookieValue("", 0))
}

function readSessionIdFromRequest(request) {
  const cookies = parseCookies(request.headers.cookie)
  return normalizeText(cookies[SESSION_COOKIE_NAME] || "")
}

async function requireAuthenticatedSession(request, response) {
  const sessionId = readSessionIdFromRequest(request)
  if (!sessionId) {
    const error = new Error("Unauthorized")
    error.statusCode = 401
    throw error
  }

  const session = await SESSION_STORE.touchSession(sessionId)
  if (!session) {
    clearSessionCookie(response)
    const error = new Error("Unauthorized")
    error.statusCode = 401
    throw error
  }

  response.setHeader("Set-Cookie", makeSessionCookieValue(sessionId, SESSION_TTL_SECONDS))
  return session
}

function makeParentSessionCookieValue(sessionId, maxAgeSeconds, { sameSite = PARENT_SESSION_COOKIE_SAME_SITE } = {}) {
  const parts = [
    `${PARENT_SESSION_COOKIE_NAME}=${encodeURIComponent(sessionId)}`,
    `Path=${PARENT_SESSION_COOKIE_PATH}`,
    "HttpOnly",
    `SameSite=${normalizeSameSite(sameSite)}`,
  ]

  if (PARENT_SESSION_COOKIE_SECURE) parts.push("Secure")
  if (Number.isInteger(maxAgeSeconds)) {
    parts.push(`Max-Age=${Math.max(0, maxAgeSeconds)}`)
    parts.push(`Expires=${new Date(Date.now() + Math.max(0, maxAgeSeconds) * 1000).toUTCString()}`)
  }

  return parts.join("; ")
}

function clearParentSessionCookie(response) {
  response.setHeader("Set-Cookie", makeParentSessionCookieValue("", 0))
}

function readParentSessionIdFromRequest(request) {
  const cookies = parseCookies(request.headers.cookie)
  return normalizeText(cookies[PARENT_SESSION_COOKIE_NAME] || "")
}

async function requireAuthenticatedParentSession(request, response) {
  const sessionId = readParentSessionIdFromRequest(request)
  if (!sessionId) {
    const error = new Error("Unauthorized")
    error.statusCode = 401
    throw error
  }

  const session = await PARENT_SESSION_STORE.touchSession(sessionId)
  if (!session) {
    clearParentSessionCookie(response)
    const error = new Error("Unauthorized")
    error.statusCode = 401
    throw error
  }

  response.setHeader("Set-Cookie", makeParentSessionCookieValue(sessionId, PARENT_SESSION_TTL_SECONDS))
  return session
}

function makeStudentSessionCookieValue(sessionId, maxAgeSeconds) {
  const parts = [
    `${STUDENT_SESSION_COOKIE_NAME}=${encodeURIComponent(sessionId)}`,
    `Path=${STUDENT_SESSION_COOKIE_PATH}`,
    "HttpOnly",
    `SameSite=${normalizeSameSite(STUDENT_SESSION_COOKIE_SAME_SITE)}`,
  ]

  if (STUDENT_SESSION_COOKIE_SECURE) parts.push("Secure")
  if (Number.isInteger(maxAgeSeconds)) {
    parts.push(`Max-Age=${Math.max(0, maxAgeSeconds)}`)
    parts.push(`Expires=${new Date(Date.now() + Math.max(0, maxAgeSeconds) * 1000).toUTCString()}`)
  }

  return parts.join("; ")
}

function clearStudentSessionCookie(response) {
  response.setHeader("Set-Cookie", makeStudentSessionCookieValue("", 0))
}

function readStudentSessionIdFromRequest(request) {
  const cookies = parseCookies(request.headers.cookie)
  return normalizeText(cookies[STUDENT_SESSION_COOKIE_NAME] || "")
}

async function requireAuthenticatedStudentSession(request, response, options = {}) {
  const unauthorizedMessage =
    normalizeText(options?.unauthorizedMessage) || "Unauthorized"
  const sessionId = readStudentSessionIdFromRequest(request)
  if (!sessionId) {
    if (options?.recordNewsCheckAuthRejection === true) {
      recordStudentNewsCheckAuthRejection("missing_cookie")
    }
    const error = new Error(unauthorizedMessage)
    error.statusCode = 401
    throw error
  }

  const session = await STUDENT_SESSION_STORE.touchSession(sessionId)
  if (!session) {
    if (options?.recordNewsCheckAuthRejection === true) {
      recordStudentNewsCheckAuthRejection("session_not_found")
    }
    if (options?.preserveCookieOnSessionMiss !== true) {
      clearStudentSessionCookie(response)
    }
    const error = new Error(unauthorizedMessage)
    error.statusCode = 401
    throw error
  }

  response.setHeader("Set-Cookie", makeStudentSessionCookieValue(sessionId, STUDENT_SESSION_TTL_SECONDS))
  return session
}

function isTeacherAdminOnlyRoute(method, pathname) {
  if (method === "GET" && pathname === `${ADMIN_API_PREFIX}/runtime/service-control`) return true
  if (method === "POST" && pathname === ADMIN_EXPORT_XLSX_PATH) return true
  if (method === "POST" && pathname === `${ADMIN_API_PREFIX}/notifications/email`) return true
  if (method === "POST" && pathname === `${ADMIN_API_PREFIX}/exercise-results/incoming`) return true
  if (
    method === "POST" &&
    (pathname === `${ADMIN_LIBRARY_API_PATH}/contributions` || ADMIN_LIBRARY_CONTRIBUTIONS_PATH_RE.test(pathname))
  ) return true
  if (method === "POST" && pathname === `${ADMIN_API_PREFIX}/runtime/sis-config-repair`) return true
  if (method === "POST" && pathname === `${ADMIN_API_PREFIX}/assignment-announcements/volatile`) return true
  if (method === "POST" && pathname.startsWith(`${ADMIN_API_PREFIX}/news-reports`)) return true
  if (pathname.startsWith(`${ADMIN_API_PREFIX}/assignment-templates`) && method !== "GET") return true
  if (
    method === "POST" &&
    (ADMIN_REPORTS_PATH_RE.test(pathname) || ADMIN_REPORTS_GENERATE_PATH_RE.test(pathname) || ADMIN_REPORTS_WORKFLOW_PATH_RE.test(pathname))
  ) return true
  if (method === "DELETE" && ADMIN_REPORTS_DELETE_PATH_RE.test(pathname)) return true
  return false
}

function enforceRoleAccess(session, method, pathname) {
  const policy = getRolePolicy(session?.role)
  if (!policy.canRead) {
    const error = new Error("Forbidden")
    error.statusCode = 403
    throw error
  }
  const role = normalizeRoleName(session?.role)
  if (role === "teacher" && isTeacherAdminOnlyRoute(method, pathname || "")) {
    const error = new Error("Forbidden")
    error.statusCode = 403
    throw error
  }
  if (method !== "GET" && !policy.canWrite) {
    const error = new Error("Forbidden")
    error.statusCode = 403
    throw error
  }
  return policy
}

function assertCanManageUsers(policy) {
  if (canManageUsers(policy)) return
  const error = new Error("Forbidden")
  error.statusCode = 403
  throw error
}

function assertCanManagePermissions(policy) {
  if (canManagePermissions(policy)) return
  const error = new Error("Forbidden")
  error.statusCode = 403
  throw error
}

function assertCanManageSettings(policy) {
  if (canManageSettings(policy)) return
  const error = new Error("Forbidden")
  error.statusCode = 403
  throw error
}

function parseBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let totalBytes = 0
    request.on("data", (chunk) => {
      const chunkBuffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), "utf8")
      totalBytes += chunkBuffer.length
      if (totalBytes > 8e6) {
        const error = new Error("Payload too large")
        error.statusCode = 413
        request.destroy()
        reject(error)
        return
      }
      chunks.push(chunkBuffer)
    })
    request.on("end", () => {
      if (!chunks.length) {
        resolve({})
        return
      }
      let raw
      try {
        raw = decodeUtf8BufferStrict(Buffer.concat(chunks), "Request payload")
      } catch (error) {
        reject(error)
        return
      }
      if (!raw) {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(raw))
      } catch (error) {
        const parseError = new Error("Invalid JSON payload")
        parseError.statusCode = 400
        reject(parseError)
      }
    })
    request.on("error", reject)
  })
}

function assertBrevoWebhookAuthorized(request) {
  const configuredSecret = normalizeText(process.env.BREVO_WEBHOOK_SECRET)
  if (!configuredSecret) {
    const error = new Error("BREVO_WEBHOOK_SECRET is not configured")
    error.statusCode = 503
    throw error
  }
  const authorization = normalizeText(request.headers.authorization || "")
  const suppliedSecret = normalizeText(
    request.headers["x-brevo-webhook-secret"]
      || (authorization.match(/^Bearer\s+(.+)$/iu)?.[1] || ""),
  )
  const configuredBuffer = Buffer.from(configuredSecret, "utf8")
  const suppliedBuffer = Buffer.from(suppliedSecret, "utf8")
  if (
    !suppliedSecret
    || configuredBuffer.length !== suppliedBuffer.length
    || !crypto.timingSafeEqual(configuredBuffer, suppliedBuffer)
  ) {
    const error = new Error("Unauthorized Brevo webhook")
    error.statusCode = 401
    throw error
  }
}

function normalizeUiSettingsPayload(payload = {}) {
  const source = payload && typeof payload === "object" ? payload : {}
  const candidate = Object.prototype.hasOwnProperty.call(source, "uiSettings") ? source.uiSettings : source
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return {}
  try {
    const normalized = JSON.parse(JSON.stringify(candidate))
    const schoolSetup = normalized?.schoolSetup
    if (schoolSetup && typeof schoolSetup === "object" && !Array.isArray(schoolSetup)) {
      normalized.schoolSetup = normalizeSchoolSetupSnapshot(schoolSetup)
    }
    return normalized
  } catch (error) {
    void error
    return {}
  }
}

function uiSettingsMetaFromPayload(payload = {}) {
  const source = payload && typeof payload === "object" ? payload : {}
  const candidate = Object.prototype.hasOwnProperty.call(source, "uiSettings") ? source.uiSettings : source
  const schoolSetup = candidate && typeof candidate === "object" && !Array.isArray(candidate) ?
    candidate.schoolSetup :
    null
  const quarters = Array.isArray(schoolSetup?.quarters) ? schoolSetup.quarters : []
  const validation = validateSchoolSetupSnapshot(schoolSetup)
  return {
    schoolSetupStoredQuarterCount: quarters.length,
    schoolSetupStoredQuartersPresent: quarters.length > 0,
    schoolSetupStoredQuartersMissing: quarters.length < 4,
    schoolSetupState: validation.schoolSetupState,
    schoolSetupHasIssues: validation.schoolSetupState !== "ok",
  }
}

function readPersistedUiSettings() {
  const snapshot = getSisConfigSnapshotSync()
  const configSchoolSetup = snapshot?.uiSettings?.schoolSetup && typeof snapshot.uiSettings.schoolSetup === "object" ?
    snapshot.uiSettings.schoolSetup :
    null
  return {
    uiSettings: snapshot?.uiSettings
      ? {
          ...snapshot.uiSettings,
          schoolSetup: configSchoolSetup || snapshot.uiSettings.schoolSetup || null,
        }
      : null,
    sisConfig: {
      runtime: snapshot?.runtime || {},
      newsReports: snapshot?.newsReports || {},
    },
    updatedAt: normalizeText(snapshot?.updatedAt),
    updatedBy: normalizeText(snapshot?.updatedBy),
    filePath: snapshot?.filePath || ADMIN_UI_SETTINGS_FILE_PATH,
    sisConfigFilePath: snapshot?.filePath || "",
    meta: uiSettingsMetaFromPayload({ uiSettings: snapshot?.uiSettings || {} }),
  }
}

function attachCourseWeekCalendarToSchoolSetup(uiSettings = {}) {
  const source = uiSettings && typeof uiSettings === "object" ? uiSettings : {}
  const schoolSetup = source?.schoolSetup && typeof source.schoolSetup === "object" ? source.schoolSetup : null
  if (!schoolSetup) return source
  const quarters = Array.isArray(schoolSetup.quarters) ? schoolSetup.quarters : []
  const q1 = quarters.find((entry) => normalizeLower(entry?.quarter) === "q1")
  const existingCalendars = Array.isArray(schoolSetup.courseWeekCalendars)
    ? schoolSetup.courseWeekCalendars.map((entry) => normalizeCourseWeekCalendar(entry)).filter(Boolean)
    : []
  const existing = courseWeekCalendarForSchoolYear(existingCalendars, schoolSetup.schoolYear)
  if (existing && existing.q1StartDate === normalizeText(q1?.startDate).slice(0, 10) && existing.q1EndDate === normalizeText(q1?.endDate).slice(0, 10)) {
    return {
      ...source,
      schoolSetup: {
        ...schoolSetup,
        courseWeekCalendars: existingCalendars,
      },
    }
  }
  const generated = generateCourseWeekCalendar({
    schoolYear: schoolSetup.schoolYear,
    q1StartDate: q1?.startDate,
    q1EndDate: q1?.endDate,
  })
  if (!generated) {
    const error = new Error("Q1 start date must be a valid Saturday before course weeks can be generated.")
    error.statusCode = 422
    throw error
  }
  const calendars = [
    ...existingCalendars.filter((entry) => entry.schoolYear !== generated.schoolYear),
    generated,
  ].slice(-8)
  return {
    ...source,
    schoolSetup: {
      ...schoolSetup,
      courseWeekCalendars: calendars,
    },
  }
}

async function writePersistedUiSettings(payload = {}, updatedByUsername = "") {
  const candidate = payload && typeof payload === "object" ? payload : {}
  const normalizedUiSettings = normalizeUiSettingsPayload(candidate?.uiSettings || candidate)
  if (Object.prototype.hasOwnProperty.call(normalizedUiSettings, "schoolSetup")) {
    const schoolSetupState = normalizeText(normalizedUiSettings?.schoolSetup?.schoolSetupState)
    if (schoolSetupState && schoolSetupState !== "ok") {
      const error = new Error("School setup must include four explicit quarters before saving.")
      error.statusCode = 422
      throw error
    }
  }
  const uiSettings = attachCourseWeekCalendarToSchoolSetup(normalizedUiSettings)
  const runtimeSource =
    candidate?.sisConfig?.runtime && typeof candidate.sisConfig.runtime === "object" ?
      candidate.sisConfig.runtime :
      candidate?.runtime && typeof candidate.runtime === "object" ? candidate.runtime : {}
  const newsReportsSource =
    candidate?.sisConfig?.newsReports && typeof candidate.sisConfig.newsReports === "object" ?
      candidate.sisConfig.newsReports :
      candidate?.newsReports && typeof candidate.newsReports === "object" ? candidate.newsReports : {}
  const sisConfig = {
    runtime: runtimeSource,
    newsReports: newsReportsSource,
    uiSettings,
  }
  const persisted = await saveSisConfigSnapshot({
    ...sisConfig,
    uiSettings,
  }, updatedByUsername)

  return {
    uiSettings: persisted.uiSettings,
    sisConfig: {
      runtime: persisted.runtime,
      newsReports: persisted.newsReports,
    },
    updatedAt: persisted.updatedAt,
    updatedBy: persisted.updatedBy || "",
    filePath: persisted.filePath || ADMIN_UI_SETTINGS_FILE_PATH,
    sisConfigFilePath: persisted.filePath || "",
    meta: uiSettingsMetaFromPayload({ uiSettings: persisted.uiSettings }),
  }
}

function truncateCommandOutput(value, maxLength = 500) {
  const text = normalizeText(value)
  if (!text) return ""
  if (text.length <= maxLength) return text
  return `${text.slice(0, maxLength)}...`
}

function firstOutputLine(...parts) {
  for (let i = 0; i < parts.length; i += 1) {
    const text = normalizeText(parts[i])
    if (!text) continue
    const firstLine = text.split(/\r?\n/, 1)[0]
    if (firstLine) return firstLine
  }
  return ""
}

function runCommand(command, args = [], timeoutMs = 5000) {
  return new Promise((resolve) => {
    let settled = false
    let timedOut = false
    let stdout = ""
    let stderr = ""
    const child = spawn(command, args, {
      stdio: ["ignore", "pipe", "pipe"],
    })

    const finalize = (result) => {
      if (settled) return
      settled = true
      resolve(result)
    }

    const timer = setTimeout(() => {
      timedOut = true
      child.kill("SIGKILL")
    }, Math.max(1000, timeoutMs))

    child.stdout?.on("data", (chunk) => {
      stdout += String(chunk || "")
      if (stdout.length > 4000) stdout = stdout.slice(0, 4000)
    })

    child.stderr?.on("data", (chunk) => {
      stderr += String(chunk || "")
      if (stderr.length > 4000) stderr = stderr.slice(0, 4000)
    })

    child.on("error", (error) => {
      clearTimeout(timer)
      finalize({
        ok: false,
        exitCode: null,
        signal: "",
        timedOut: false,
        stdout: truncateCommandOutput(stdout),
        stderr: truncateCommandOutput(error?.message || stderr),
        errorCode: normalizeText(error?.code),
      })
    })

    child.on("close", (code, signal) => {
      clearTimeout(timer)
      finalize({
        ok: code === 0 && !timedOut,
        exitCode: Number.isInteger(code) ? code : null,
        signal: normalizeText(signal),
        timedOut,
        stdout: truncateCommandOutput(stdout),
        stderr: truncateCommandOutput(stderr),
        errorCode: "",
      })
    })
  })
}

function resolveRuntimeSelfHealConfig() {
  const sourceRoot = normalizeText(SELF_HEAL_SOURCE_ROOT)
  const runtimeRoot = SELF_HEAL_RUNTIME_ROOT
  if (!sourceRoot) {
    return {
      enabled: false,
      reason: "missing-source-root",
      sourceRoot,
      runtimeRoot,
      syncPaths: [...SELF_HEAL_SYNC_PATHS],
    }
  }

  const resolvedSourceRoot = path.resolve(sourceRoot)
  const nodeEnv = normalizeText(process.env.NODE_ENV).toLowerCase()
  if (nodeEnv === "development" && !SELF_HEAL_ALLOW_DEV_LIVE_ROOT) {
    const liveRoot = path.resolve("/home/admin.eagles.edu.vn/sis")
    const sourceInLiveRoot = isPathWithinRoot(resolvedSourceRoot, liveRoot)
    const runtimeInLiveRoot = isPathWithinRoot(runtimeRoot, liveRoot)
    if (sourceInLiveRoot || runtimeInLiveRoot) {
      return {
        enabled: false,
        reason: "blocked-live-root-in-dev",
        sourceRoot: resolvedSourceRoot,
        runtimeRoot,
        syncPaths: [...SELF_HEAL_SYNC_PATHS],
      }
    }
  }

  return {
    enabled: true,
    reason: "",
    sourceRoot: resolvedSourceRoot,
    runtimeRoot,
    syncPaths: [...SELF_HEAL_SYNC_PATHS],
  }
}

async function syncRuntimeSelfHealPaths() {
  const config = resolveRuntimeSelfHealConfig()
  if (!config.enabled) {
    return {
      ok: false,
      action: "sync-and-restart",
      enabled: false,
      sourceRoot: config.sourceRoot,
      runtimeRoot: config.runtimeRoot,
      syncedPaths: [],
      alreadyLatest: false,
      detail:
        config.reason === "missing-source-root" ?
          "Self-heal source root is not configured." :
          "Self-heal is blocked in this environment.",
    }
  }

  if (config.sourceRoot === config.runtimeRoot) {
    return {
      ok: true,
      action: "sync-and-restart",
      enabled: true,
      sourceRoot: config.sourceRoot,
      runtimeRoot: config.runtimeRoot,
      syncedPaths: [],
      alreadyLatest: true,
      detail: "Runtime source and runtime roots match; already latest.",
    }
  }

  const syncedPaths = []
  const alreadyLatestPaths = []
  for (let i = 0; i < config.syncPaths.length; i += 1) {
    const relativePath = config.syncPaths[i]
    const sourcePath = path.resolve(config.sourceRoot, relativePath)
    const runtimePath = path.resolve(config.runtimeRoot, relativePath)

    if (!fs.existsSync(sourcePath)) {
      return {
        ok: false,
        action: "sync-and-restart",
        enabled: true,
        sourceRoot: config.sourceRoot,
        runtimeRoot: config.runtimeRoot,
        syncedPaths,
        alreadyLatest: false,
        detail: `Missing source path: ${relativePath}`,
      }
    }

    fs.mkdirSync(runtimePath, { recursive: true })
    const diffResult = await runCommand(
      "rsync",
      ["-nrc", "--delete", "--itemize-changes", `${sourcePath}/`, `${runtimePath}/`],
      8000
    )
    if (!diffResult.ok && diffResult.errorCode !== "ENOENT") {
      return {
        ok: false,
        action: "sync-and-restart",
        enabled: true,
        sourceRoot: config.sourceRoot,
        runtimeRoot: config.runtimeRoot,
        syncedPaths,
        alreadyLatest: false,
        detail: diffResult.stderr || diffResult.stdout || `Unable to diff ${relativePath}`,
      }
    }

    const diffText = firstOutputLine(diffResult.stdout, diffResult.stderr)
    if (!diffText) {
      alreadyLatestPaths.push(relativePath)
      continue
    }

    const syncResult = await runCommand(
      "rsync",
      ["-a", "--delete", `${sourcePath}/`, `${runtimePath}/`],
      12000
    )
    if (!syncResult.ok) {
      return {
        ok: false,
        action: "sync-and-restart",
        enabled: true,
        sourceRoot: config.sourceRoot,
        runtimeRoot: config.runtimeRoot,
        syncedPaths,
        alreadyLatest: false,
        detail: syncResult.stderr || syncResult.stdout || `Unable to sync ${relativePath}`,
      }
    }

    syncedPaths.push(relativePath)
  }

  const alreadyLatest = syncedPaths.length === 0
  return {
    ok: true,
    action: "sync-and-restart",
    enabled: true,
    sourceRoot: config.sourceRoot,
    runtimeRoot: config.runtimeRoot,
    syncedPaths,
    alreadyLatest,
    alreadyLatestPaths,
    detail: alreadyLatest ?
      "Runtime already matched the latest source tree." :
      `Synced ${syncedPaths.length} runtime path(s) from source.`,
  }
}

function normalizeHttpUrl(value) {
  const text = normalizeText(value)
  if (!text) return ""
  try {
    const parsed = new URL(text)
    const protocol = normalizeLower(parsed.protocol)
    if (protocol !== "http:" && protocol !== "https:") return ""
    return parsed.toString()
  } catch (error) {
    void error
    return ""
  }
}

function isPathWithinRoot(candidatePath, rootPath) {
  const candidate = path.resolve(candidatePath)
  const root = path.resolve(rootPath)
  const relative = path.relative(root, candidate)
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative))
}

function normalizeAssignmentAnnouncementPreviewItems(value) {
  const source = Array.isArray(value) ? value : []
  const normalized = source
    .map((entry) => {
      const item = entry && typeof entry === "object" ? entry : {}
      return {
        title: normalizeText(item.title || item.exerciseTitle || item.name || item.label),
        url: normalizeHttpUrl(item.url || item.link || item.href || item.exerciseUrl),
      }
    })
    .filter((entry) => entry.title || entry.url)

  return Array.from(
    new Map(
      normalized.map((entry) => {
        const key = `${normalizeLower(entry.title)}|${normalizeLower(entry.url)}`
        return [key, entry]
      })
    ).values()
  )
}

function normalizeAssignmentAnnouncementPreviewPayload(payload = {}) {
  const source = payload && typeof payload === "object" ? payload : {}
  return {
    assignmentTitle: normalizeText(source.assignmentTitle || source.exerciseTitle) || "Cập nhật bài tập",
    level: normalizeText(source.level),
    assignedAt: normalizeText(source.assignedAt || source.dateAssigned),
    dueAt: normalizeText(source.dueAt || source.dueDate),
    message: normalizeText(source.message),
    items: normalizeAssignmentAnnouncementPreviewItems(source.items),
  }
}

function cleanupAssignmentAnnouncementPreviews(nowMs = Date.now()) {
  ASSIGNMENT_ANNOUNCEMENT_PREVIEW_STORE.forEach((entry, token) => {
    if (!entry || !Number.isFinite(entry.expiresAtMs) || entry.expiresAtMs <= nowMs) {
      ASSIGNMENT_ANNOUNCEMENT_PREVIEW_STORE.delete(token)
    }
  })
}

function createAssignmentAnnouncementPreview(payload = {}) {
  cleanupAssignmentAnnouncementPreviews()
  const nowMs = Date.now()
  const normalized = normalizeAssignmentAnnouncementPreviewPayload(payload)
  const token = crypto.randomBytes(12).toString("hex")
  const entry = {
    token,
    createdAt: new Date(nowMs).toISOString(),
    expiresAtMs: nowMs + ASSIGNMENT_ANNOUNCEMENT_PREVIEW_TTL_MS,
    ttlMinutes: ASSIGNMENT_ANNOUNCEMENT_PREVIEW_TTL_MINUTES,
    ...normalized,
  }
  ASSIGNMENT_ANNOUNCEMENT_PREVIEW_STORE.set(token, entry)
  return entry
}

function readAssignmentAnnouncementPreview(token) {
  cleanupAssignmentAnnouncementPreviews()
  const key = normalizeLower(token)
  if (!/^[a-f0-9]{24}$/.test(key)) return null
  const entry = ASSIGNMENT_ANNOUNCEMENT_PREVIEW_STORE.get(key)
  if (!entry) return null
  if (!Number.isFinite(entry.expiresAtMs) || entry.expiresAtMs <= Date.now()) {
    ASSIGNMENT_ANNOUNCEMENT_PREVIEW_STORE.delete(key)
    return null
  }
  return entry
}

function resolveRequestOrigin(request) {
  const forwardedProtoRaw = normalizeText(request.headers["x-forwarded-proto"])
  const forwardedHostRaw = normalizeText(request.headers["x-forwarded-host"])
  const forwardedProto = normalizeLower(forwardedProtoRaw.split(",")[0])
  const forwardedHost = normalizeText(forwardedHostRaw.split(",")[0])
  const secureBySocket = Boolean(request.socket && request.socket.encrypted)
  const protocol = forwardedProto === "https" || secureBySocket ? "https" : "http"
  const host = forwardedHost || normalizeText(request.headers.host) || "localhost"
  return `${protocol}://${host}`
}

function resolveClientIpAddress(request) {
  const forwardedForRaw = normalizeText(request.headers["x-forwarded-for"])
  const forwardedFor = normalizeText(forwardedForRaw.split(",")[0])
  const socketAddress = normalizeText(request.socket?.remoteAddress)
  return forwardedFor || socketAddress
}

export function buildFamilyOptionPayload({
  profileRows = [],
  generatedFamilies = [],
  activeParentAccounts = [],
} = {}) {
  const familyIds = new Set([
    ...generatedFamilies.map((row) => normalizeText(row?.familyId)),
    ...profileRows.map((row) => normalizeText(row?.familyId)),
  ].filter(Boolean))
  const firstChildByFamily = new Map()
  profileRows.forEach((row) => {
    const familyId = normalizeText(row?.familyId)
    const eaglesId = normalizeText(row?.student?.eaglesId || row?.eaglesId)
    if (!familyId || !eaglesId) return
    const createdAt = row?.student?.createdAt instanceof Date
      ? row.student.createdAt.getTime()
      : Date.parse(row?.student?.createdAt || row?.createdAt || "")
    const candidate = {
      eaglesId,
      parentsId: normalizeText(row?.parentsId),
      motherEmail: normalizeLower(row?.motherEmail),
      createdAt: Number.isFinite(createdAt) ? createdAt : Number.MAX_SAFE_INTEGER,
    }
    const current = firstChildByFamily.get(familyId)
    if (!current || candidate.createdAt < current.createdAt ||
      (candidate.createdAt === current.createdAt && candidate.eaglesId.localeCompare(current.eaglesId, undefined, { numeric: true }) < 0)) {
      firstChildByFamily.set(familyId, candidate)
    }
  })
  const accountEmailOwners = new Map()
  const linkedAccountsByFamily = new Map()
  activeParentAccounts.forEach((account) => {
    const parentEmail = normalizeLower(account?.email)
    const parentId = normalizeText(account?.parentsId)
    if (!parentEmail || !parentId) return
    const ownerKeys = accountEmailOwners.get(parentEmail) || new Set()
    ;(account?.links || []).forEach((link) => {
      const familyId = normalizeText(link?.student?.profile?.familyId)
      if (!familyId) return
      ownerKeys.add(`${familyId}\u0000${parentId}`)
      const familyAccounts = linkedAccountsByFamily.get(familyId) || new Map()
      familyAccounts.set(parentId, account)
      linkedAccountsByFamily.set(familyId, familyAccounts)
    })
    accountEmailOwners.set(parentEmail, ownerKeys)
  })

  const sortedFamilyIds = [...familyIds].sort((left, right) =>
    left.localeCompare(right, undefined, { numeric: true }))
  const familyOptions = sortedFamilyIds.map((familyId) => {
    const firstChild = firstChildByFamily.get(familyId)
    const linkedAccounts = linkedAccountsByFamily.get(familyId) || new Map()
    const parentId = firstChild?.parentsId || (linkedAccounts.size === 1 ? [...linkedAccounts.keys()][0] : "Unassigned")
    const linkedAccount = linkedAccounts.get(parentId)
    const profileEmail = firstChild?.motherEmail || ""
    const emailOwners = accountEmailOwners.get(profileEmail)
    const profileEmailMatchesFamily = !emailOwners || emailOwners.has(`${familyId}\u0000${parentId}`)
    const parentEmail = linkedAccount?.email
      ? normalizeLower(linkedAccount.email)
      : (profileEmailMatchesFamily ? profileEmail : "")
    return {
      familyId,
      parentId: parentId || "Unassigned",
      parentEmail,
      label: `${familyId} | ${firstChild?.eaglesId || "Unassigned"}`,
    }
  })
  return { familyIds: sortedFamilyIds, familyOptions }
}

function buildAssignmentAnnouncementPreviewUrl(request, token) {
  return `${resolveRequestOrigin(request)}${ASSIGNMENT_ANNOUNCEMENT_PREVIEW_PATH}/${encodeURIComponent(token)}`
}

function previewDisplayDate(value) {
  const text = normalizeText(value)
  if (!text) return "-"
  const parsed = new Date(text)
  if (Number.isNaN(parsed.valueOf())) return text
  return parsed.toISOString().replace("T", " ").replace(".000Z", "Z")
}

function sendAssignmentAnnouncementPreviewExpired(response) {
  sendHtml(
    response,
    410,
    "<!doctype html><html><head><meta charset=\"utf-8\"><title>Preview expired</title></head><body><h1>Preview expired</h1><p>This volatile assignment preview is no longer available.</p></body></html>"
  )
}

function sendAssignmentAnnouncementPreview(response, entry) {
  const items = Array.isArray(entry.items) ? entry.items : []
  const itemsHtml = items.length
    ? items
        .map((item) => {
          const title = escapeHtml(item.title || "Exercise")
          const href = normalizeHttpUrl(item.url)
          if (href) {
            return `<li><strong>${title}</strong><br><a class=\"live-link\" href=\"${escapeHtml(href)}\" target=\"_blank\" rel=\"noopener noreferrer\">${escapeHtml(href)}</a></li>`
          }
          return `<li><strong>${title}</strong></li>`
        })
        .join("")
    : "<li>No exercise links available.</li>"
  const messageHtml = escapeHtml(entry.message)
  const expiresAtIso = new Date(Number(entry.expiresAtMs) || Date.now()).toISOString()

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Assignment announcement preview</title>
  <style>
    body { var(--font-base, system-ui, -apple-system, sans-serif); margin: 24px; color: #1f2a3a; line-height: 1.45; }
    .card { border: 1px solid #cad4e3; border-radius: 10px; padding: 16px; max-width: 900px; }
    h1 { margin: 0 0 8px; }
    .meta { color: #5f6d87; font-size: 13px; margin-bottom: 12px; }
    #ttlNotice { font-weight: 700; color: #124685; margin: 8px 0 12px; }
    #ttlNotice.expired { color: #b3262d; }
    ol { padding-left: 18px; }
    .message { white-space: pre-wrap; border-top: 1px dashed #cad4e3; margin-top: 14px; padding-top: 12px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${escapeHtml(entry.assignmentTitle)}</h1>
    <div class="meta">Level: ${escapeHtml(entry.level || "-")} | Assigned: ${escapeHtml(previewDisplayDate(entry.assignedAt))} | Due: ${escapeHtml(previewDisplayDate(entry.dueAt))}</div>
    <div class="meta">Created: ${escapeHtml(previewDisplayDate(entry.createdAt))} | Expires: ${escapeHtml(previewDisplayDate(expiresAtIso))}</div>
    <div id="ttlNotice">Expires in ${escapeHtml(String(entry.ttlMinutes || ASSIGNMENT_ANNOUNCEMENT_PREVIEW_TTL_MINUTES))} minute(s).</div>
    <h2>Assignment items</h2>
    <ol>${itemsHtml}</ol>
    ${messageHtml ? `<h2>Announcement</h2><div class="message">${messageHtml}</div>` : ""}
  </div>
  <script>
    (() => {
      const expiresAtMs = ${Number(entry.expiresAtMs) || 0}
      const ttlNotice = document.getElementById("ttlNotice")
      const links = Array.from(document.querySelectorAll(".live-link"))
      const update = () => {
        if (!ttlNotice) return
        const remainingMs = expiresAtMs - Date.now()
        if (remainingMs <= 0) {
          ttlNotice.textContent = "This volatile preview has expired."
          ttlNotice.className = "expired"
          links.forEach((link) => {
            link.removeAttribute("href")
            link.textContent = "expired"
          })
          return
        }
        const mins = Math.max(1, Math.ceil(remainingMs / 60000))
        ttlNotice.textContent = "Expires in " + mins + " minute(s)."
      }
      update()
      window.setInterval(update, 30000)
    })()
  </script>
</body>
</html>`

  sendHtml(response, 200, html)
}

async function getExerciseMailerServiceControlStatus() {
  if (!SERVICE_CONTROL_ENABLED) {
    return {
      ok: false,
      enabled: false,
      available: false,
      service: EXERCISE_MAILER_SERVICE_NAME,
      status: "disabled",
      detail: "Service control disabled by env.",
      checkedAt: new Date().toISOString(),
    }
  }

  const statusResult = await runCommand(
    "systemctl",
    ["is-active", EXERCISE_MAILER_SERVICE_NAME],
    SERVICE_CONTROL_STATUS_TIMEOUT_MS
  )
  const checkedAt = new Date().toISOString()
  let serviceStatus = normalizeLower(firstOutputLine(statusResult.stdout, statusResult.stderr))
  let detail = firstOutputLine(statusResult.stdout, statusResult.stderr)

  if (statusResult.errorCode === "ENOENT") {
    serviceStatus = "unsupported"
    detail = "systemctl is unavailable on this runtime."
  } else if (statusResult.timedOut) {
    serviceStatus = "unknown"
    detail = "systemctl status check timed out."
  } else if (!serviceStatus) {
    serviceStatus = statusResult.ok ? "active" : "unknown"
  }

  if (!detail) {
    detail = statusResult.ok
      ? `service=${EXERCISE_MAILER_SERVICE_NAME} is active`
      : `service=${EXERCISE_MAILER_SERVICE_NAME} status unavailable`
  }

  const normalizedStatus =
    serviceStatus === "active" ||
    serviceStatus === "inactive" ||
    serviceStatus === "failed" ||
    serviceStatus === "activating" ||
    serviceStatus === "deactivating" ||
    serviceStatus === "unknown" ||
    serviceStatus === "unsupported"
      ? serviceStatus
      : "unknown"

  return {
    ok: statusResult.ok,
    enabled: true,
    available: normalizedStatus !== "unsupported",
    service: EXERCISE_MAILER_SERVICE_NAME,
    status: normalizedStatus,
    detail,
    checkedAt,
    command: {
      exitCode: statusResult.exitCode,
      timedOut: statusResult.timedOut,
      stdout: statusResult.stdout,
      stderr: statusResult.stderr,
      errorCode: statusResult.errorCode,
    },
  }
}

async function restartExerciseMailerServiceControl() {
  if (!SERVICE_CONTROL_ENABLED) {
    const status = await getExerciseMailerServiceControlStatus()
    return {
      ok: false,
      action: "restart",
      ...status,
      detail: "Service control disabled by env.",
    }
  }

  const restartResult = await runCommand(
    "sudo",
    ["-n", "systemctl", "restart", EXERCISE_MAILER_SERVICE_NAME],
    SERVICE_CONTROL_RESTART_TIMEOUT_MS
  )

  const status = await getExerciseMailerServiceControlStatus()
  const restartLine = firstOutputLine(restartResult.stderr, restartResult.stdout)
  const restartOk = restartResult.ok && status.status === "active"

  const detail = restartOk
    ? `Restarted ${EXERCISE_MAILER_SERVICE_NAME}; status=${status.status}.`
    : restartLine ||
      status.detail ||
      `Failed to restart ${EXERCISE_MAILER_SERVICE_NAME}.`

  return {
    ok: restartOk,
    action: "restart",
    ...status,
    detail,
    restart: {
      exitCode: restartResult.exitCode,
      timedOut: restartResult.timedOut,
      stdout: restartResult.stdout,
      stderr: restartResult.stderr,
      errorCode: restartResult.errorCode,
    },
  }
}

async function syncAndRestartExerciseMailerServiceControl() {
  const syncResult = await syncRuntimeSelfHealPaths()
  if (!syncResult.ok) {
    return syncResult
  }

  if (!SERVICE_CONTROL_ENABLED) {
    const status = await getExerciseMailerServiceControlStatus()
    return {
      ok: false,
      action: "sync-and-restart",
      ...status,
      selfHeal: syncResult,
      detail: "Service control disabled by env.",
    }
  }

  const restartResult = await runCommand(
    "sudo",
    ["-n", "systemctl", "restart", EXERCISE_MAILER_SERVICE_NAME],
    SERVICE_CONTROL_RESTART_TIMEOUT_MS
  )

  const status = await getExerciseMailerServiceControlStatus()
  const restartLine = firstOutputLine(restartResult.stderr, restartResult.stdout)
  const restartOk = restartResult.ok && status.status === "active"
  const detail = restartOk
    ? syncResult.alreadyLatest ?
      `Runtime already latest; restarted ${EXERCISE_MAILER_SERVICE_NAME}; status=${status.status}.`
      : `Synced latest runtime files and restarted ${EXERCISE_MAILER_SERVICE_NAME}; status=${status.status}.`
    : restartLine ||
      status.detail ||
      `Failed to restart ${EXERCISE_MAILER_SERVICE_NAME}.`

  return {
    ok: restartOk,
    action: "sync-and-restart",
    ...status,
    selfHeal: syncResult,
    detail,
    restart: {
      exitCode: restartResult.exitCode,
      timedOut: restartResult.timedOut,
      stdout: restartResult.stdout,
      stderr: restartResult.stderr,
      errorCode: restartResult.errorCode,
    },
  }
}

function withError(response, request, error) {
  let statusCode = Number.isInteger(error?.statusCode) ? error.statusCode : 500
  let message = normalizeText(error?.message) || "Request failed"
  const code = normalizeText(error?.code).toUpperCase()
  const errorText = normalizeLower(error?.message || error)
  const schemaDriftDetected =
    code === "P2022"
    || errorText.includes("column `(not available)` does not exist in the current database")
    || (
      errorText.includes("column")
      && errorText.includes("does not exist")
      && (
        errorText.includes("incomingexerciseresult")
        || errorText.includes("submittedeaglesid")
        || errorText.includes("studentnewsreport")
        || errorText.includes("reviewstatus")
        || errorText.includes("validationissuesjson")
      )
    )
  if (schemaDriftDetected) {
    statusCode = 503
    message = "Database schema mismatch detected. Run Prisma migration and regenerate Prisma client for this runtime."
  }
  const payload =
    error && typeof error.payload === "object" && !Array.isArray(error.payload)
      ? error.payload
      : null
  const responseBody = payload ? { error: message, ...payload } : { error: message }
  allowCors(request, response)
  sendJson(response, statusCode, responseBody)
}

async function handleLogin(request, response) {
  const payload = await parseBody(request)
  const username = normalizeText(payload.username)
  const password = normalizeText(payload.password)

  const principal = await verifyCredentials(username, password)
  if (!principal) {
    const error = new Error("Invalid username or password")
    error.statusCode = 401
    throw error
  }

  const session = await SESSION_STORE.createSession(principal)
  if (!session?.id) {
    const error = new Error("Unable to establish admin session")
    error.statusCode = 500
    throw error
  }

  response.setHeader("Set-Cookie", makeSessionCookieValue(session.id, SESSION_TTL_SECONDS))
  const rolePolicy = getRolePolicy(session.role)
  sendJson(response, 200, {
    authenticated: true,
    user: {
      username: session.username,
      role: session.role,
    },
    rolePolicy,
    expiresAt: session.expiresAt,
    sessionTtlSeconds: SESSION_TTL_SECONDS,
    sessionDriver: SESSION_STORE.driver,
  })
}

async function handleMe(request, response) {
  const session = await requireAuthenticatedSession(request, response)
  const rolePolicy = getRolePolicy(session.role)
  sendJson(response, 200, {
    authenticated: true,
    user: {
      username: session.username,
      role: session.role,
    },
    rolePolicy,
    expiresAt: session.expiresAt,
    sessionTtlSeconds: SESSION_TTL_SECONDS,
    sessionDriver: SESSION_STORE.driver,
  })
}

async function handleAuthBootstrap(request, response) {
  const sessionId = readSessionIdFromRequest(request)
  if (!sessionId) {
    sendJson(response, 200, { authenticated: false, ok: true, reason: "no-session" })
    return
  }
  const session = await SESSION_STORE.touchSession(sessionId)
  if (!session) {
    clearSessionCookie(response)
    sendJson(response, 200, { authenticated: false, ok: true, reason: "expired-session" })
    return
  }
  response.setHeader("Set-Cookie", makeSessionCookieValue(sessionId, SESSION_TTL_SECONDS))
  const rolePolicy = getRolePolicy(session.role)
  sendJson(response, 200, {
    authenticated: true,
    user: {
      username: session.username,
      role: session.role,
    },
    rolePolicy,
    expiresAt: session.expiresAt,
    sessionTtlSeconds: SESSION_TTL_SECONDS,
    sessionDriver: SESSION_STORE.driver,
  })
}

async function handleLogout(request, response) {
  const sessionId = readSessionIdFromRequest(request)
  if (sessionId) {
    await SESSION_STORE.deleteSession(sessionId)
  }
  clearSessionCookie(response)
  sendJson(response, 200, { authenticated: false, ok: true })
}

async function handlePermissionsGet(response, session) {
  const role = normalizeRoleName(session?.role)
  sendJson(response, 200, {
    role,
    rolePolicy: getRolePolicy(role),
    roles: getRolePermissionsSnapshot(),
    pageSections: [...ADMIN_PAGE_SECTIONS],
    editable: canManagePermissions(session),
  })
}

async function handlePermissionsPut(request, response, policy) {
  assertCanManagePermissions(policy)
  const payload = await parseBody(request)
  const nextPermissions = normalizeRolePermissionsPayload(payload?.roles || payload)
  ROLE_PERMISSIONS = nextPermissions
  sendJson(response, 200, {
    ok: true,
    roles: getRolePermissionsSnapshot(),
  })
}

async function assertCredentialsConfigured() {
  const accounts = buildConfiguredAccounts()
  if (accounts.length > 0) return

  if (isStudentAdminStoreEnabled()) {
    const hasUsers = await hasAdminUsersConfigured()
    if (hasUsers) return
  }

  {
    const error = new Error("Student admin credentials are not configured")
    error.statusCode = 503
    throw error
  }
}

function assertStoreEnabled() {
  if (isStudentAdminStoreEnabled()) return
  const error = new Error("Student admin store is disabled")
  error.statusCode = 503
  throw error
}

function isEmailLike(value) {
  const text = normalizeLower(value)
  if (!text) return false
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)
}

function normalizeRecipientList(value) {
  if (!Array.isArray(value)) return []
  return Array.from(
    new Set(
      value
        .map((entry) => normalizeLower(entry))
        .filter((entry) => isEmailLike(entry))
    )
  )
}

/** @type {Promise<NodemailerModule> | NodemailerModule | null} */
let nodemailerModule = null

/**
 * @returns {Promise<NodemailerModule>}
 */
async function getNodemailer() {
  if (nodemailerModule) return nodemailerModule
  try {
    const mod = await import("nodemailer")
    nodemailerModule = mod?.default || mod
    return nodemailerModule
  } catch (error) {
    const wrapped = new Error("nodemailer is not available in runtime")
    wrapped.statusCode = 503
    throw wrapped
  }
}

function smtpConfigFromEnv() {
  const host = normalizeText(process.env.SMTP_HOST || "smtp.gmail.com")
  const port = Number.parseInt(String(process.env.SMTP_PORT || "465"), 10) || 465
  const secure = resolveBoolean(process.env.SMTP_SECURE, port === 465)
  const user = normalizeText(process.env.SMTP_USER)
  const pass = normalizeText(process.env.SMTP_PASS)
  const authMode = resolveSmtpAuthMode(process.env.SMTP_AUTH_MODE || process.env.SMTP_AUTH)
  const useAuth = authMode ? authMode === "auth" : Boolean(user || pass)
  const from = normalizeText(process.env.SMTP_FROM || user)
  if (!host || !from) {
    const error = new Error("SMTP is not configured for assignment announcements")
    error.statusCode = 503
    throw error
  }
  if (useAuth && (!user || !pass)) {
    const error = new Error("SMTP auth requires SMTP_USER and SMTP_PASS")
    error.statusCode = 503
    throw error
  }
  return { host, port, secure, user, pass, from, useAuth, authMode: authMode || (useAuth ? "auth" : "none") }
}

function resolveSmtpAuthMode(value) {
  const mode = normalizeLower(value)
  if (!mode) return ""
  if (
    mode === "none" ||
    mode === "off" ||
    mode === "disabled" ||
    mode === "false" ||
    mode === "no" ||
    mode === "relay"
  ) {
    return "none"
  }
  if (
    mode === "auth" ||
    mode === "on" ||
    mode === "enabled" ||
    mode === "true" ||
    mode === "yes" ||
    mode === "login"
  ) {
    return "auth"
  }
  return ""
}

{
const WEEKEND_BATCH_WINDOWS = Object.freeze([
  { day: 6, hour: 12, minute: 0, label: "Sat 12:00" },
  { day: 6, hour: 15, minute: 30, label: "Sat 15:30" },
  { day: 6, hour: 18, minute: 0, label: "Sat 18:00" },
  { day: 6, hour: 20, minute: 15, label: "Sat 20:15" },
  { day: 0, hour: 12, minute: 0, label: "Sun 12:00" },
  { day: 0, hour: 15, minute: 30, label: "Sun 15:30" },
  { day: 0, hour: 18, minute: 0, label: "Sun 18:00" },
  { day: 0, hour: 20, minute: 15, label: "Sun 20:15" },
])
const NOTIFICATION_QUEUE_TYPE_PARENT_REPORT = "parent-report"
const NOTIFICATION_QUEUE_TYPE_ANNOUNCEMENT = "announcement"
const NOTIFICATION_QUEUE_STATUS_QUEUED = "queued"
const NOTIFICATION_QUEUE_STATUS_HOLD = "hold"
const NOTIFICATION_QUEUE_STATUS_SENT = "sent"
const EMAIL_QUEUE_BACKEND_MODE = (() => {
  const mode = normalizeLower(process.env.STUDENT_ADMIN_NOTIFY_QUEUE_BACKEND || "auto")
  if (mode === "database" || mode === "db" || mode === "postgres" || mode === "postgresql") return "database"
  if (mode === "memory" || mode === "in-memory") return "memory"
  return normalizeText(process.env.DATABASE_URL) ? "database" : "memory"
})()
const EMAIL_BATCH_QUEUE_LIMIT = Math.max(
  10,
  Number.parseInt(String(process.env.STUDENT_ADMIN_NOTIFY_BATCH_QUEUE_LIMIT || "4000"), 10) || 4000
)
const EMAIL_BATCH_QUEUE = []
let EMAIL_BATCH_LAST_RUN_AT = ""
let EMAIL_BATCH_LAST_RESULT = "idle"
let EMAIL_BATCH_LAST_ERROR = ""
let EMAIL_BATCH_LAST_KNOWN_SIZE = 0
let EMAIL_QUEUE_DB_DISABLED = EMAIL_QUEUE_BACKEND_MODE !== "database"
let EMAIL_QUEUE_DB_WARNED = false

function nowIso() {
  return new Date().toISOString()
}

function createQueueId(prefix = "notify") {
  const head = normalizeLower(prefix).replace(/[^a-z0-9]/g, "") || "notify"
  return `${head}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`
}

function normalizeQueueType(value) {
  const queueType = normalizeLower(value)
  if (queueType === NOTIFICATION_QUEUE_TYPE_PARENT_REPORT) return NOTIFICATION_QUEUE_TYPE_PARENT_REPORT
  return NOTIFICATION_QUEUE_TYPE_ANNOUNCEMENT
}

function normalizeQueueStatus(value) {
  const status = normalizeLower(value)
  if (status === NOTIFICATION_QUEUE_STATUS_HOLD) return NOTIFICATION_QUEUE_STATUS_HOLD
  if (status === NOTIFICATION_QUEUE_STATUS_SENT) return NOTIFICATION_QUEUE_STATUS_SENT
  return NOTIFICATION_QUEUE_STATUS_QUEUED
}

function weekendBatchScheduleLabel() {
  return WEEKEND_BATCH_WINDOWS.map((entry) => entry.label).join(", ")
}

const FIXED_TIME_ZONE_OFFSET_MINUTES = 7 * 60
const FIXED_TIME_ZONE_OFFSET_MS = FIXED_TIME_ZONE_OFFSET_MINUTES * 60 * 1000
}
function buildEaglesRefId(studentRefId = "") {
  const normalized = normalizeText(studentRefId)
  if (!normalized) return ""
  const digest = crypto.createHash("sha1").update(normalized).digest("hex")
  return `erf-${digest.slice(0, 16)}`
}

function normalizeQueueHubPanelOrder(input = []) {
  const source = Array.isArray(input) ? input : []
  const selected = source
    .map((entry) => normalizeText(entry))
    .filter((entry) => QUEUE_HUB_PANEL_IDS.includes(entry))
  const merged = [...new Set(selected)]
  const vocabularyHelpPanelId = "student-news-vocabulary-help"
  if (!merged.includes(vocabularyHelpPanelId)) {
    const newsIndex = merged.indexOf("news-report-review")
    if (newsIndex >= 0) merged.splice(newsIndex, 0, vocabularyHelpPanelId)
    else merged.push(vocabularyHelpPanelId)
  }
  QUEUE_HUB_PANEL_IDS.forEach((id) => {
    if (!merged.includes(id)) merged.push(id)
  })
  return merged
}

function isParentPortalTableMissingError(error) {
  const code = normalizeUpper(error?.code)
  if (code === "P2021") return true
  const message = normalizeLower(error?.message || error)
  return (
    message.includes("parentportalaccount")
    || message.includes("parentportalstudentlink")
    || message.includes("parentprofilesubmissionqueue")
    || message.includes("parentprofilefieldlock")
  )
}

function isStudentPortalTableMissingError(error) {
  const code = normalizeUpper(error?.code)
  if (code === "P2021") return true
  const message = normalizeLower(error?.message || error)
  return message.includes("studentportalaccount")
}

function markParentPortalDbFallback(error) {
  PARENT_PORTAL_DB_DISABLED = true
  if (!PARENT_PORTAL_DB_WARNED) {
    PARENT_PORTAL_DB_WARNED = true
    console.warn(`parent portal persistence falling back to memory: ${normalizeText(error?.message || error)}`)
  }
}

async function getParentPortalPrismaClient() {
  if (PARENT_PORTAL_DB_DISABLED || !isStudentAdminStoreEnabled()) return null
  try {
    const prisma = await getSharedPrismaClient()
    if (
      !prisma
      || !prisma.parentPortalAccount
      || !prisma.parentPortalStudentLink
      || !prisma.parentProfileSubmissionQueue
      || !prisma.parentProfileFieldLock
    ) {
      markParentPortalDbFallback(new Error("Prisma parent portal models unavailable"))
      return null
    }
    return prisma
  } catch (error) {
    markParentPortalDbFallback(error)
    return null
  }
}

async function runParentPortalDbOperation(handler, fallbackHandler) {
  const prisma = await getParentPortalPrismaClient()
  if (!prisma) {
    if (allowVolatileUnitTestStorage()) return fallbackHandler()
    throw parentPortalPersistenceUnavailable()
  }
  try {
    return await handler(prisma)
  } catch (error) {
    if (isParentPortalTableMissingError(error)) {
      if (allowVolatileUnitTestStorage()) {
        markParentPortalDbFallback(error)
        return fallbackHandler()
      }
      throw parentPortalPersistenceUnavailable()
    }
    throw error
  }
}

function markStudentPortalDbFallback(error) {
  STUDENT_PORTAL_DB_DISABLED = true
  if (!STUDENT_PORTAL_DB_WARNED) {
    STUDENT_PORTAL_DB_WARNED = true
    console.warn(`student portal persistence falling back to env: ${normalizeText(error?.message || error)}`)
  }
}

async function getStudentPortalPrismaClient() {
  if (STUDENT_PORTAL_DB_DISABLED || !isStudentAdminStoreEnabled()) return null
  try {
    const prisma = await getSharedPrismaClient()
    if (!prisma || !prisma.studentPortalAccount) {
      markStudentPortalDbFallback(new Error("Prisma student portal models unavailable"))
      return null
    }
    return prisma
  } catch (error) {
    markStudentPortalDbFallback(error)
    return null
  }
}

async function runStudentPortalDbOperation(handler, fallbackHandler) {
  const prisma = await getStudentPortalPrismaClient()
  if (!prisma) return fallbackHandler()
  try {
    return await handler(prisma)
  } catch (error) {
    if (isStudentPortalTableMissingError(error)) {
      markStudentPortalDbFallback(error)
      return fallbackHandler()
    }
    throw error
  }
}

function parseParentPortalAccountsJson(value) {
  const raw = normalizeText(value)
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .map((entry) => ({
        parentsId: normalizeText(entry?.parentsId || entry?.username),
        email: normalizeLower(entry?.email),
        password: normalizeText(entry?.password),
        passwordHash: normalizeText(entry?.passwordHash),
        status: normalizeLower(entry?.status) || "active",
      }))
      .filter((entry) => entry.parentsId && (entry.password || entry.passwordHash))
  } catch (error) {
    console.warn(`STUDENT_PARENT_PORTAL_ACCOUNTS_JSON parse failed: ${error.message}`)
    return []
  }
}

function configuredParentPortalAccounts() {
  const accounts = parseParentPortalAccountsJson(process.env.STUDENT_PARENT_PORTAL_ACCOUNTS_JSON)
  const fallbackParentsId = normalizeText(process.env.STUDENT_PARENT_USER)
  const fallbackPassword = normalizeText(process.env.STUDENT_PARENT_PASS)
  const fallbackPasswordHash = normalizeText(process.env.STUDENT_PARENT_PASSWORD_HASH)
  if (fallbackParentsId && (fallbackPassword || fallbackPasswordHash)) {
    accounts.push({
      parentsId: fallbackParentsId,
      email: normalizeLower(process.env.STUDENT_PARENT_EMAIL),
      password: fallbackPassword,
      passwordHash: fallbackPasswordHash,
      status: "active",
    })
  }
  return accounts
}

async function establishInvitationParentSession(response, student = {}) {
  const prisma = await getSharedPrismaClient()
  const { account } = await ensureParentPortalAccount(prisma, student)
  await prisma.parentPortalStudentLink.upsert({
    where: { parentAccountId_studentRefId: { parentAccountId: account.id, studentRefId: student.id } },
    update: {},
    create: { parentAccountId: account.id, studentRefId: student.id },
  })
  const session = await PARENT_SESSION_STORE.createSession({
    username: account.parentsId,
    role: "parent",
    parentsId: account.parentsId,
    email: account.email,
    accountId: account.id,
    mustChangePassword: Boolean(account.mustChangePassword),
  })
  // Brevo/Gmail opens the invite through a cross-site tracking redirect. Lax
  // permits this one top-level GET redirect to carry the setup session; normal
  // parent-session issuance remains governed by the configured Strict policy.
  response.setHeader("Set-Cookie", makeParentSessionCookieValue(session.id, PARENT_SESSION_TTL_SECONDS, { sameSite: "Lax" }))
  return account
}

async function establishParentActivationSession(response, invitation = {}) {
  const prisma = await getSharedPrismaClient()
  let account = invitation.parentAccount
  if (!account) {
    const resolved = await ensureParentPortalAccount(prisma, invitation.student || {})
    account = resolved.account
  }
  const session = await PARENT_SESSION_STORE.createSession({
    username: account.parentsId,
    role: "parent",
    parentsId: account.parentsId,
    email: account.email,
    accountId: account.id,
    mustChangePassword: Boolean(account.mustChangePassword),
  })
  response.setHeader("Set-Cookie", makeParentSessionCookieValue(session.id, PARENT_SESSION_TTL_SECONDS))
  return account
}

function parentActivationSourceKey(request) {
  const forwarded = normalizeText(request.headers["x-forwarded-for"]).split(",")[0]
  return forwarded || normalizeText(request.socket?.remoteAddress) || "unknown"
}

async function verifyParentPortalCredentials(parentsId, password) {
  const requestedParentsId = normalizeText(parentsId)
  const requestedEmail = normalizeLower(parentsId)
  const inputPassword = normalizeText(password)
  if (!requestedParentsId || !inputPassword) return null

  if (isStudentAdminStoreEnabled()) {
    const dbResult = await runParentPortalDbOperation(
      async (prisma) => {
        const account = await prisma.parentPortalAccount.findFirst({
          where: {
            OR: [
              { parentsId: requestedParentsId },
              ...(requestedEmail ? [{ email: requestedEmail }] : []),
            ],
          },
        })
        if (!account) return null
        if (normalizeLower(account.status) !== "active") return null
        if (!verifyPassword("", account.passwordHash, inputPassword)) return null
        return {
          accountId: account.id,
          parentsId: account.parentsId,
          email: normalizeLower(account.email),
          mustChangePassword: Boolean(account.mustChangePassword),
          source: "database",
        }
      },
      async () => null
    )
    if (dbResult) return dbResult
  }

  const accounts = configuredParentPortalAccounts()
  for (let i = 0; i < accounts.length; i += 1) {
    const account = accounts[i]
    if (
      !timingSafeEqualText(requestedParentsId, account.parentsId)
      && (!account.email || !timingSafeEqualText(requestedEmail, account.email))
    ) continue
    if (normalizeLower(account.status) !== "active") return null
    if (!verifyPassword(account.password, account.passwordHash, inputPassword)) return null
    return {
      accountId: `env:${account.parentsId}`,
      parentsId: account.parentsId,
      email: account.email,
      source: "env",
    }
  }
  return null
}

function parseStudentPortalAccountsJson(value) {
  const raw = normalizeText(value)
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .map((entry) => ({
        eaglesId: normalizeText(entry?.eaglesId || entry?.username),
        password: normalizeText(entry?.password),
        passwordHash: normalizeText(entry?.passwordHash),
        studentRefId: normalizeText(entry?.studentRefId),
        status: normalizeLower(entry?.status) || "active",
      }))
      .filter((entry) => entry.eaglesId && (entry.password || entry.passwordHash))
  } catch (error) {
    console.warn(`STUDENT_STUDENT_PORTAL_ACCOUNTS_JSON parse failed: ${error.message}`)
    return []
  }
}

function configuredStudentPortalAccounts() {
  const accounts = parseStudentPortalAccountsJson(process.env.STUDENT_STUDENT_PORTAL_ACCOUNTS_JSON)
  const fallbackEaglesId = normalizeText(process.env.STUDENT_STUDENT_USER)
  const fallbackPassword = normalizeText(process.env.STUDENT_STUDENT_PASS)
  const fallbackPasswordHash = normalizeText(process.env.STUDENT_STUDENT_PASSWORD_HASH)
  const fallbackStudentRefId = normalizeText(process.env.STUDENT_STUDENT_REF_ID)
  if (fallbackEaglesId && (fallbackPassword || fallbackPasswordHash)) {
    accounts.push({
      eaglesId: fallbackEaglesId,
      password: fallbackPassword,
      passwordHash: fallbackPasswordHash,
      studentRefId: fallbackStudentRefId,
      status: "active",
    })
  }
  return accounts
}

async function verifyStudentPortalCredentials(eaglesId, password) {
  const requestedEaglesId = normalizeText(eaglesId)
  const inputPassword = normalizeText(password)
  if (!requestedEaglesId || !inputPassword) return null

  if (isStudentAdminStoreEnabled()) {
    const dbResult = await runStudentPortalDbOperation(
      async (prisma) => {
        const account = await prisma.studentPortalAccount.findUnique({
          where: { eaglesId: requestedEaglesId },
        })
        if (!account) return null
        if (normalizeLower(account.status) !== "active") return null
        if (!verifyPassword("", account.passwordHash, inputPassword)) return null

        let mappedStudent = null
        if (!normalizeText(account.studentRefId)) {
          mappedStudent = await findStudentByEaglesIdForParent(requestedEaglesId)
        }
        const studentRefId = normalizeText(account.studentRefId || mappedStudent?.studentRefId)
        if (!studentRefId) return null
        return {
          eaglesId: requestedEaglesId,
          studentRefId,
          accountId: account.id,
          source: "database",
        }
      },
      async () => null
    )
    if (dbResult) return dbResult
  }

  const accounts = configuredStudentPortalAccounts()
  for (let i = 0; i < accounts.length; i += 1) {
    const account = accounts[i]
    if (!timingSafeEqualText(requestedEaglesId, account.eaglesId)) continue
    if (normalizeLower(account.status) !== "active") return null
    if (!verifyPassword(account.password, account.passwordHash, inputPassword)) return null

    let mappedStudent = null
    if (!normalizeText(account.studentRefId) && isStudentAdminStoreEnabled()) {
      mappedStudent = await findStudentByEaglesIdForParent(requestedEaglesId)
    }
    const studentRefId = normalizeText(account.studentRefId || mappedStudent?.studentRefId)
    if (!studentRefId && isStudentAdminStoreEnabled()) return null
    return {
      eaglesId: requestedEaglesId,
      studentRefId,
      accountId: `env:${account.eaglesId}`,
      source: "env",
    }
  }
  return null
}

async function resolveStudentPortalSessionStudentRefId(session = {}) {
  const sessionStudentRefId = normalizeText(session?.studentRefId)
  const eaglesId = normalizeText(session?.eaglesId || session?.username)
  if (!eaglesId) return sessionStudentRefId

  // In DB-backed mode, trust canonical eaglesId -> student mapping over stale env/session ids.
  if (isStudentAdminStoreEnabled()) {
    const mappedStudent = await findStudentByEaglesIdForParent(eaglesId)
    const mappedStudentRefId = normalizeText(mappedStudent?.studentRefId)
    if (mappedStudentRefId) return mappedStudentRefId
    return ""
  }

  const account = configuredStudentPortalAccounts().find(
    (entry) => normalizeLower(entry?.eaglesId) === normalizeLower(eaglesId)
  )
  const configuredStudentRefId = normalizeText(account?.studentRefId)
  if (configuredStudentRefId) return configuredStudentRefId
  return sessionStudentRefId
}

function mapStudentToParentChildSummary(student = {}) {
  const profile = student?.profile && typeof student.profile === "object" ? student.profile : {}
  const studentRefId = normalizeText(student?.id)
  return {
    eaglesId: normalizeText(student?.eaglesId),
    eaglesRefId: buildEaglesRefId(studentRefId),
    studentRefId,
    studentNumber: Number.parseInt(String(student?.studentNumber || ""), 10) || null,
    fullName: normalizeText(profile?.fullName || profile?.englishName),
    englishName: normalizeText(profile?.englishName),
    currentGrade: normalizeText(profile?.currentGrade),
    parentsId: normalizeText(profile?.parentsId),
    mailbox: student?.studentMailLink
      ? { email: normalizeText(student.studentMailLink.mailboxEmail), status: normalizeText(student.studentMailLink.status) }
      : { email: `${normalizeText(student?.eaglesId).toLowerCase()}@eagles.vn`, status: "pending" },
    profile,
  }
}

async function listParentLinkedStudents({ parentsId = "", parentAccountId = "" } = {}) {
  const normalizedParentsId = normalizeText(parentsId)
  if (!normalizedParentsId) return []

  return runParentPortalDbOperation(
    async (prisma) => {
      const linkedRows = parentAccountId
        ? await prisma.parentPortalStudentLink.findMany({
            where: { parentAccountId: normalizeText(parentAccountId) },
            select: {
              student: {
                select: {
                  id: true,
                  eaglesId: true,
                  studentNumber: true,
                  studentMailLink: { select: { mailboxEmail: true, status: true } },
                  profile: true,
                },
              },
            },
          })
        : []
      const linkedStudents = linkedRows
        .map((row) => row?.student)
        .filter(Boolean)

      const account = parentAccountId
        ? await prisma.parentPortalAccount.findUnique({
            where: { id: normalizeText(parentAccountId) },
            select: { email: true },
          })
        : null
      const parentEmail = normalizeLower(account?.email)

      const rows = await prisma.studentProfile.findMany({
        where: {
          OR: [
            { parentsId: { equals: normalizedParentsId, mode: "insensitive" } },
            ...(parentEmail
              ? [
                  { motherEmail: { equals: parentEmail, mode: "insensitive" } },
                  { fatherEmail: { equals: parentEmail, mode: "insensitive" } },
                ]
              : []),
          ],
        },
        select: {
          studentRefId: true,
          fullName: true,
          englishName: true,
          currentGrade: true,
          parentsId: true,
          student: {
            select: {
              id: true,
              eaglesId: true,
              studentNumber: true,
              studentMailLink: { select: { mailboxEmail: true, status: true } },
              profile: true,
            },
          },
        },
      })

      const profileMatchedStudents = rows
        .map((row) => row?.student)
        .filter(Boolean)
      const uniqueStudents = new Map()
      ;[...linkedStudents, ...profileMatchedStudents].forEach((student) => {
        const studentId = normalizeText(student?.id || student?.eaglesId)
        if (studentId && !uniqueStudents.has(studentId)) uniqueStudents.set(studentId, student)
      })
      const mapped = Array.from(uniqueStudents.values()).map((student) => mapStudentToParentChildSummary(student))
      return mapped.sort((left, right) => normalizeText(left.fullName).localeCompare(normalizeText(right.fullName)))
    },
    async () => []
  )
}

function normalizeParentProfilePatch(rawPatch) {
  const source = rawPatch && typeof rawPatch === "object" && !Array.isArray(rawPatch) ? rawPatch : {}
  const normalizedPatch = {}

  Object.entries(source).forEach(([key, rawValue]) => {
    const fieldKey = normalizeText(key)
    if (!fieldKey || !PARENT_PROFILE_EDITABLE_FIELDS.has(fieldKey)) return
    if (PARENT_PROFILE_IMMUTABLE_FIELDS.has(fieldKey)) return

    const isWrapped = rawValue && typeof rawValue === "object" && !Array.isArray(rawValue) && Object.prototype.hasOwnProperty.call(rawValue, "touched")
    const touched = isWrapped ? resolveBoolean(rawValue.touched, false) : true
    if (!touched) return

    const candidateValue = isWrapped ? rawValue.value : rawValue
    if (PARENT_PROFILE_ARRAY_FIELDS.has(fieldKey)) {
      const arr = Array.isArray(candidateValue)
        ? candidateValue.map((entry) => normalizeText(entry)).filter(Boolean)
        : normalizeText(candidateValue)
            .split(",")
            .map((entry) => normalizeText(entry))
            .filter(Boolean)
      if (fieldKey === "genderSelections") {
        const normalizedGenderValues = arr
          .map((entry) => normalizeGenderSelectionValue(entry))
          .filter(Boolean)
        normalizedPatch[fieldKey] = normalizedGenderValues.length ? [normalizedGenderValues[0]] : []
        return
      }
      normalizedPatch[fieldKey] = arr
      return
    }
    if (PARENT_PROFILE_INTEGER_FIELDS.has(fieldKey)) {
      normalizedPatch[fieldKey] = normalizePositiveInteger(candidateValue)
      return
    }
    if (PARENT_PROFILE_BOOLEAN_FIELDS.has(fieldKey)) {
      normalizedPatch[fieldKey] = resolveBoolean(candidateValue, false)
      return
    }
    if (fieldKey === "rawFormPayload" || fieldKey === "normalizedFormPayload") {
      normalizedPatch[fieldKey] = candidateValue && typeof candidateValue === "object" ? candidateValue : {}
      return
    }
    normalizedPatch[fieldKey] = normalizeText(candidateValue)
  })

  return normalizedPatch
}

function buildProfileDiffSnapshot(currentProfile = {}, patch = {}) {
  const profile = currentProfile && typeof currentProfile === "object" ? currentProfile : {}
  const changedFields = []
  Object.entries(patch).forEach(([key, value]) => {
    const previous = profile?.[key]
    const left = JSON.stringify(previous ?? null)
    const right = JSON.stringify(value ?? null)
    if (left === right) return
    changedFields.push({
      fieldKey: key,
      from: previous ?? null,
      to: value ?? null,
    })
  })
  return {
    changedCount: changedFields.length,
    changedFields,
  }
}

async function listParentProfileFieldLocks(studentRefId) {
  const id = normalizeText(studentRefId)
  if (!id) return []
  return runParentPortalDbOperation(
    async (prisma) => {
      const rows = await prisma.parentProfileFieldLock.findMany({
        where: {
          studentRefId: id,
          locked: true,
        },
      })
      return rows.map((row) => normalizeText(row.fieldKey)).filter(Boolean)
    },
    async () =>
      PARENT_PORTAL_MEMORY.fieldLocks
        .filter((row) => normalizeText(row.studentRefId) === id && resolveBoolean(row.locked, false))
        .map((row) => normalizeText(row.fieldKey))
  )
}

function mapParentProfileSubmissionRecord(record = {}) {
  return {
    id: normalizeText(record.id),
    parentAccountId: normalizeText(record.parentAccountId),
    studentRefId: normalizeText(record.studentRefId),
    status: PARENT_PROFILE_QUEUE_ALLOWED_STATUSES.has(normalizeText(record.status))
      ? normalizeText(record.status)
      : PARENT_PROFILE_QUEUE_STATUS_DRAFT,
    draftPayloadJson: record.draftPayloadJson && typeof record.draftPayloadJson === "object" ? record.draftPayloadJson : {},
    adminEditedPayloadJson:
      record.adminEditedPayloadJson && typeof record.adminEditedPayloadJson === "object" ? record.adminEditedPayloadJson : null,
    diffPayloadJson: record.diffPayloadJson && typeof record.diffPayloadJson === "object" ? record.diffPayloadJson : {},
    failurePoint: normalizeText(record.failurePoint),
    rejectionReason: normalizeText(record.rejectionReason),
    comment: normalizeText(record.comment),
    submittedAt: normalizeText(record.submittedAt),
    reviewedAt: normalizeText(record.reviewedAt),
    reviewedByUsername: normalizeText(record.reviewedByUsername),
    createdAt: normalizeText(record.createdAt),
    updatedAt: normalizeText(record.updatedAt),
  }
}

async function loadParentProfileDraftPayload({ parentAccountId = "", studentRefId = "" } = {}) {
  const normalizedParentAccountId = normalizeText(parentAccountId)
  const normalizedStudentRefId = normalizeText(studentRefId)
  if (!normalizedParentAccountId || !normalizedStudentRefId) return {}

  return runParentPortalDbOperation(
    async (prisma) => {
      const latestDraft = await prisma.parentProfileSubmissionQueue.findFirst({
        where: {
          parentAccountId: normalizedParentAccountId,
          studentRefId: normalizedStudentRefId,
          status: PARENT_PROFILE_QUEUE_STATUS_DRAFT,
        },
        orderBy: { updatedAt: "desc" },
        select: { draftPayloadJson: true },
      })
      const payload = latestDraft?.draftPayloadJson
      return payload && typeof payload === "object" && !Array.isArray(payload) ? payload : {}
    },
    async () => {
      const latestDraft = PARENT_PORTAL_MEMORY.submissions
        .filter((row) =>
          normalizeText(row.parentAccountId) === normalizedParentAccountId
          && normalizeText(row.studentRefId) === normalizedStudentRefId
          && normalizeText(row.status) === PARENT_PROFILE_QUEUE_STATUS_DRAFT
        )
        .sort((left, right) => Date.parse(normalizeText(right.updatedAt)) - Date.parse(normalizeText(left.updatedAt)))[0]
      const payload = latestDraft?.draftPayloadJson
      return payload && typeof payload === "object" && !Array.isArray(payload) ? payload : {}
    }
  )
}

async function withParentProfileSubmissionWriteLock(prisma, parentAccountId, studentRefId, handler) {
  if (typeof prisma?.$transaction !== "function") {
    throw Object.assign(new Error("Parent profile submission transaction is unavailable"), { statusCode: 503 })
  }
  return prisma.$transaction(async (transactionClient) => {
    if (typeof transactionClient?.$executeRaw !== "function") {
      throw Object.assign(new Error("Parent profile submission concurrency lock is unavailable"), { statusCode: 503 })
    }
    const lockKey = `parent-profile:${normalizeText(parentAccountId)}:${normalizeText(studentRefId)}`
    await transactionClient.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`
    return handler(transactionClient)
  })
}

async function saveParentProfileDraftSubmission({
  parentAccountId = "",
  studentRefId = "",
  draftPayloadJson = {},
  diffPayloadJson = {},
  currentProfile = {},
  comment = "",
}) {
  const normalizedParentAccountId = normalizeText(parentAccountId)
  const normalizedStudentRefId = normalizeText(studentRefId)
  const normalizedComment = normalizeText(comment)

  return runParentPortalDbOperation(
    async (prisma) => withParentProfileSubmissionWriteLock(
      prisma,
      normalizedParentAccountId,
      normalizedStudentRefId,
      async (transactionClient) => {
      const latestDraft = await transactionClient.parentProfileSubmissionQueue.findFirst({
        where: {
          parentAccountId: normalizedParentAccountId,
          studentRefId: normalizedStudentRefId,
          status: PARENT_PROFILE_QUEUE_STATUS_DRAFT,
        },
        orderBy: { updatedAt: "desc" },
      })
      const now = new Date()
      if (latestDraft) {
        const mergedDraft = { ...(latestDraft.draftPayloadJson || {}), ...draftPayloadJson }
        const updated = await transactionClient.parentProfileSubmissionQueue.update({
          where: { id: latestDraft.id },
          data: {
            draftPayloadJson: mergedDraft,
            diffPayloadJson: buildProfileDiffSnapshot(currentProfile, mergedDraft),
            comment: normalizedComment || latestDraft.comment || null,
            failurePoint: null,
            rejectionReason: null,
          },
        })
        return mapParentProfileSubmissionRecord({
          ...updated,
          submittedAt: updated.submittedAt?.toISOString?.() || "",
          reviewedAt: updated.reviewedAt?.toISOString?.() || "",
          createdAt: updated.createdAt?.toISOString?.() || now.toISOString(),
          updatedAt: updated.updatedAt?.toISOString?.() || now.toISOString(),
        })
      }
      const created = await transactionClient.parentProfileSubmissionQueue.create({
        data: {
          parentAccountId: normalizedParentAccountId,
          studentRefId: normalizedStudentRefId,
          status: PARENT_PROFILE_QUEUE_STATUS_DRAFT,
          draftPayloadJson,
          diffPayloadJson,
          comment: normalizedComment || null,
        },
      })
      return mapParentProfileSubmissionRecord({
        ...created,
        submittedAt: "",
        reviewedAt: "",
        createdAt: created.createdAt?.toISOString?.() || now.toISOString(),
        updatedAt: created.updatedAt?.toISOString?.() || now.toISOString(),
      })
      }
    ),
    async () => {
      const nowIsoText = nowIso()
      const existingIndex = PARENT_PORTAL_MEMORY.submissions.findIndex(
        (row) =>
          normalizeText(row.parentAccountId) === normalizedParentAccountId
          && normalizeText(row.studentRefId) === normalizedStudentRefId
          && normalizeText(row.status) === PARENT_PROFILE_QUEUE_STATUS_DRAFT
      )
      if (existingIndex >= 0) {
        const existing = PARENT_PORTAL_MEMORY.submissions[existingIndex]
        const mergedDraft = { ...(existing.draftPayloadJson || {}), ...draftPayloadJson }
        const updated = {
          ...existing,
          draftPayloadJson: mergedDraft,
          diffPayloadJson: buildProfileDiffSnapshot(currentProfile, mergedDraft),
          comment: normalizedComment || existing.comment || "",
          failurePoint: "",
          rejectionReason: "",
          updatedAt: nowIsoText,
        }
        PARENT_PORTAL_MEMORY.submissions[existingIndex] = updated
        return mapParentProfileSubmissionRecord(updated)
      }
      const created = {
        id: createQueueId("ppq"),
        parentAccountId: normalizedParentAccountId,
        studentRefId: normalizedStudentRefId,
        status: PARENT_PROFILE_QUEUE_STATUS_DRAFT,
        draftPayloadJson,
        adminEditedPayloadJson: null,
        diffPayloadJson,
        failurePoint: "",
        rejectionReason: "",
        comment: normalizedComment,
        submittedAt: "",
        reviewedAt: "",
        reviewedByUsername: "",
        createdAt: nowIsoText,
        updatedAt: nowIsoText,
      }
      PARENT_PORTAL_MEMORY.submissions.push(created)
      return mapParentProfileSubmissionRecord(created)
    }
  )
}

async function setParentProfileSubmissionSubmitted({ parentAccountId = "", studentRefId = "", comment = "" }) {
  const normalizedParentAccountId = normalizeText(parentAccountId)
  const normalizedStudentRefId = normalizeText(studentRefId)
  const normalizedComment = normalizeText(comment)

  return runParentPortalDbOperation(
    async (prisma) => withParentProfileSubmissionWriteLock(
      prisma,
      normalizedParentAccountId,
      normalizedStudentRefId,
      async (transactionClient) => {
      const latestDraft = await transactionClient.parentProfileSubmissionQueue.findFirst({
        where: {
          parentAccountId: normalizedParentAccountId,
          studentRefId: normalizedStudentRefId,
          status: PARENT_PROFILE_QUEUE_STATUS_DRAFT,
        },
        orderBy: { updatedAt: "desc" },
      })
      if (!latestDraft) return null
      const draft = latestDraft.draftPayloadJson && typeof latestDraft.draftPayloadJson === "object"
        ? latestDraft.draftPayloadJson
        : {}
      const signatureFullName = normalizeText(draft.signatureFullName)
      const signatureEmail = normalizeLower(draft.signatureEmail)
      const signatureAgreed = Array.isArray(draft.signatureAgreed)
        ? draft.signatureAgreed.some((value) => normalizeLower(value) === "yes")
        : resolveBoolean(draft.signatureAgreed, false)
      if (!signatureFullName || !signatureEmail || !signatureAgreed) {
        const error = new Error("The form must be signed, explicitly agreed to, and saved before it can be completed")
        error.statusCode = 400
        throw error
      }
      const submittedAt = new Date()
      const updated = await transactionClient.parentProfileSubmissionQueue.update({
        where: { id: latestDraft.id },
        data: {
          status: PARENT_PROFILE_QUEUE_STATUS_SUBMITTED,
          submittedAt,
          comment: normalizedComment || latestDraft.comment || null,
          failurePoint: null,
          rejectionReason: null,
        },
      })
      return mapParentProfileSubmissionRecord({
        ...updated,
        submittedAt: updated.submittedAt?.toISOString?.() || "",
        reviewedAt: updated.reviewedAt?.toISOString?.() || "",
        createdAt: updated.createdAt?.toISOString?.() || "",
        updatedAt: updated.updatedAt?.toISOString?.() || "",
      })
      }
    ),
    async () => {
      const index = PARENT_PORTAL_MEMORY.submissions.findIndex(
        (row) =>
          normalizeText(row.parentAccountId) === normalizedParentAccountId
          && normalizeText(row.studentRefId) === normalizedStudentRefId
          && normalizeText(row.status) === PARENT_PROFILE_QUEUE_STATUS_DRAFT
      )
      if (index < 0) return null
      const draft = PARENT_PORTAL_MEMORY.submissions[index]?.draftPayloadJson
        && typeof PARENT_PORTAL_MEMORY.submissions[index].draftPayloadJson === "object"
        ? PARENT_PORTAL_MEMORY.submissions[index].draftPayloadJson
        : {}
      const signatureFullName = normalizeText(draft.signatureFullName)
      const signatureEmail = normalizeLower(draft.signatureEmail)
      const signatureAgreed = Array.isArray(draft.signatureAgreed)
        ? draft.signatureAgreed.some((value) => normalizeLower(value) === "yes")
        : resolveBoolean(draft.signatureAgreed, false)
      if (!signatureFullName || !signatureEmail || !signatureAgreed) {
        const error = new Error("The form must be signed, explicitly agreed to, and saved before it can be completed")
        error.statusCode = 400
        throw error
      }
      const nowIsoText = nowIso()
      const updated = {
        ...PARENT_PORTAL_MEMORY.submissions[index],
        status: PARENT_PROFILE_QUEUE_STATUS_SUBMITTED,
        submittedAt: nowIsoText,
        comment: normalizedComment || normalizeText(PARENT_PORTAL_MEMORY.submissions[index].comment),
        failurePoint: "",
        rejectionReason: "",
        updatedAt: nowIsoText,
      }
      PARENT_PORTAL_MEMORY.submissions[index] = updated
      return mapParentProfileSubmissionRecord(updated)
    }
  )
}

async function listParentProfileSubmissions({
  statuses = [],
  parentAccountId = "",
  take = 50,
} = {}) {
  const normalizedStatuses = Array.from(
    new Set((Array.isArray(statuses) ? statuses : []).map((entry) => normalizeText(entry)).filter(Boolean))
  ).filter((entry) => PARENT_PROFILE_QUEUE_ALLOWED_STATUSES.has(entry))
  const limit = Math.max(1, Math.min(Number.parseInt(String(take || 50), 10) || 50, 500))
  const normalizedParentAccountId = normalizeText(parentAccountId)

  return runParentPortalDbOperation(
    async (prisma) => {
      const where = {}
      if (normalizedStatuses.length) where.status = { in: normalizedStatuses }
      if (normalizedParentAccountId) where.parentAccountId = normalizedParentAccountId
      const rows = await prisma.parentProfileSubmissionQueue.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: limit,
      })
      return rows.map((row) =>
        mapParentProfileSubmissionRecord({
          ...row,
          submittedAt: row.submittedAt?.toISOString?.() || "",
          reviewedAt: row.reviewedAt?.toISOString?.() || "",
          createdAt: row.createdAt?.toISOString?.() || "",
          updatedAt: row.updatedAt?.toISOString?.() || "",
        })
      )
    },
    async () => {
      const rows = PARENT_PORTAL_MEMORY.submissions
        .filter((row) => {
          const status = normalizeText(row.status)
          if (normalizedStatuses.length && !normalizedStatuses.includes(status)) return false
          if (normalizedParentAccountId && normalizeText(row.parentAccountId) !== normalizedParentAccountId) return false
          return true
        })
        .sort((left, right) => normalizeText(right.createdAt).localeCompare(normalizeText(left.createdAt)))
        .slice(0, limit)
      return rows.map((row) => mapParentProfileSubmissionRecord(row))
    }
  )
}

async function getParentProfileSubmissionById(submissionId) {
  const id = normalizeText(submissionId)
  if (!id) return null
  return runParentPortalDbOperation(
    async (prisma) => {
      const row = await prisma.parentProfileSubmissionQueue.findUnique({ where: { id } })
      if (!row) return null
      return mapParentProfileSubmissionRecord({
        ...row,
        submittedAt: row.submittedAt?.toISOString?.() || "",
        reviewedAt: row.reviewedAt?.toISOString?.() || "",
        createdAt: row.createdAt?.toISOString?.() || "",
        updatedAt: row.updatedAt?.toISOString?.() || "",
      })
    },
    async () => {
      const row = PARENT_PORTAL_MEMORY.submissions.find((entry) => normalizeText(entry.id) === id)
      return row ? mapParentProfileSubmissionRecord(row) : null
    }
  )
}

async function updateParentProfileSubmissionById(submissionId, patch = {}) {
  const id = normalizeText(submissionId)
  if (!id) return null
  const normalizedPatch = patch && typeof patch === "object" ? patch : {}
  return runParentPortalDbOperation(
    async (prisma) => {
      const data = {}
      if (Object.prototype.hasOwnProperty.call(normalizedPatch, "status")) data.status = normalizeText(normalizedPatch.status)
      if (Object.prototype.hasOwnProperty.call(normalizedPatch, "draftPayloadJson")) {
        data.draftPayloadJson = normalizedPatch.draftPayloadJson
      }
      if (Object.prototype.hasOwnProperty.call(normalizedPatch, "adminEditedPayloadJson")) {
        data.adminEditedPayloadJson = normalizedPatch.adminEditedPayloadJson
      }
      if (Object.prototype.hasOwnProperty.call(normalizedPatch, "diffPayloadJson")) data.diffPayloadJson = normalizedPatch.diffPayloadJson
      if (Object.prototype.hasOwnProperty.call(normalizedPatch, "failurePoint")) data.failurePoint = normalizeText(normalizedPatch.failurePoint) || null
      if (Object.prototype.hasOwnProperty.call(normalizedPatch, "rejectionReason")) data.rejectionReason = normalizeText(normalizedPatch.rejectionReason) || null
      if (Object.prototype.hasOwnProperty.call(normalizedPatch, "reviewedByUsername")) data.reviewedByUsername = normalizeText(normalizedPatch.reviewedByUsername) || null
      if (Object.prototype.hasOwnProperty.call(normalizedPatch, "reviewedAt")) data.reviewedAt = parseIsoDateTime(normalizedPatch.reviewedAt) || null
      if (Object.prototype.hasOwnProperty.call(normalizedPatch, "submittedAt")) data.submittedAt = parseIsoDateTime(normalizedPatch.submittedAt) || null
      if (Object.prototype.hasOwnProperty.call(normalizedPatch, "comment")) data.comment = normalizeText(normalizedPatch.comment) || null

      const updated = await prisma.parentProfileSubmissionQueue.update({
        where: { id },
        data,
      })
      return mapParentProfileSubmissionRecord({
        ...updated,
        submittedAt: updated.submittedAt?.toISOString?.() || "",
        reviewedAt: updated.reviewedAt?.toISOString?.() || "",
        createdAt: updated.createdAt?.toISOString?.() || "",
        updatedAt: updated.updatedAt?.toISOString?.() || "",
      })
    },
    async () => {
      const index = PARENT_PORTAL_MEMORY.submissions.findIndex((entry) => normalizeText(entry.id) === id)
      if (index < 0) return null
      const updated = {
        ...PARENT_PORTAL_MEMORY.submissions[index],
        ...normalizedPatch,
        updatedAt: nowIso(),
      }
      PARENT_PORTAL_MEMORY.submissions[index] = updated
      return mapParentProfileSubmissionRecord(updated)
    }
  )
}

async function findStudentByEaglesIdForParent(eaglesId) {
  const requested = normalizeText(eaglesId)
  if (!requested) return null
  try {
    const prisma = await getSharedPrismaClient()
    if (!prisma || !prisma.student) return null
    const student = await prisma.student.findUnique({
      where: { eaglesId: requested },
      select: {
        id: true,
        eaglesId: true,
        studentNumber: true,
        profile: true,
      },
    })
    if (!student) return null
    return mapStudentToParentChildSummary(student)
  } catch (error) {
    if (isParentPortalTableMissingError(error)) return null
    throw error
  }
}

export function buildChildDashboardSnapshot({
  child = {},
  attendanceRows = [],
  gradeRows = [],
  reportRows = [],
  assignmentTemplates = [],
  schoolSetup = null,
  now = new Date(),
} = {}) {
  const resolvedSchoolSetup = normalizeSchoolSetupSnapshot(
    schoolSetup || readPersistedUiSettings()?.uiSettings?.schoolSetup
  )
  const details = buildChildDashboardDetails({
    child,
    attendanceRows,
    gradeRows,
    reportRows,
    assignmentTemplates,
    schoolSetup: resolvedSchoolSetup,
    now,
  })
  const attendance = {
    total: attendanceRows.length,
    present: attendanceRows.filter((row) => {
      const status = normalizeLower(row?.status)
      return status === "present" || status === "late"
    }).length,
    absent: attendanceRows.filter((row) => normalizeLower(row?.status) === "absent").length,
    late: attendanceRows.filter((row) => normalizeLower(row?.status) === "late").length,
    excused: attendanceRows.filter((row) => normalizeLower(row?.status) === "excused").length,
  }
  const assignments = {
    total: gradeRows.length,
    completed: gradeRows.filter((row) => row?.homeworkCompleted === true || Boolean(row?.submittedAt)).length,
    overdue: gradeRows.filter((row) => {
      if (row?.homeworkCompleted === true || row?.submittedAt) return false
      const dueAt = parseIsoDateTime(row?.dueAt)
      if (!dueAt) return false
      return dueAt < now
    }).length,
    pending: gradeRows.filter((row) => row?.homeworkCompleted !== true && !row?.submittedAt).length,
  }
  const currentSchoolYear = resolvedSchoolSetup.schoolSetupState === "ok"
    ? normalizeText(resolvedSchoolSetup.schoolYear)
    : ""
  const currentYearGradeRows = currentSchoolYear
    ? gradeRows.filter((row) => normalizeText(row?.schoolYear) === currentSchoolYear)
    : []
  const averageScore = (() => {
    const values = currentYearGradeRows
      .map((row) => {
        const score = Number.parseFloat(String(row?.score))
        const maxScore = Number.parseFloat(String(row?.maxScore))
        if (!Number.isFinite(score) || !Number.isFinite(maxScore) || maxScore <= 0) return null
        return (score / maxScore) * 100
      })
      .filter((entry) => Number.isFinite(entry))
    if (!values.length) return null
    const total = values.reduce((sum, entry) => sum + entry, 0)
    return Number((total / values.length).toFixed(2))
  })()
  const performance = {
    averageScorePercent: averageScore,
    reportCount: reportRows.length,
    latestReportAt: reportRows.length ? normalizeText(reportRows[0]?.generatedAt) : "",
  }
  return {
    eaglesId: normalizeText(child?.eaglesId),
    eaglesRefId: normalizeText(child?.eaglesRefId),
    studentNumber: Number.parseInt(String(child?.studentNumber || ""), 10) || null,
    fullName: normalizeText(child?.fullName),
    englishName: normalizeText(child?.englishName),
    currentGrade: normalizeText(child?.currentGrade),
    attendance,
    assignments,
    grades: {
      total: gradeRows.length,
      averageScorePercent: averageScore,
    },
    performance,
    schoolSetup: resolvedSchoolSetup,
    schoolSetupState: normalizeText(resolvedSchoolSetup?.schoolSetupState) || "maintenance",
    details,
  }
}

function startOfPortalWeek(value) {
  const date = parseIsoDateTime(value)
  if (!date) return null
  const shifted = shiftToFixedTimeZone(new Date(date.getTime()))
  shifted.setUTCHours(0, 0, 0, 0)
  shifted.setUTCDate(shifted.getUTCDate() - shifted.getUTCDay())
  return shiftFromFixedTimeZone(shifted)
}

function addPortalDays(value, days = 0) {
  const date = value instanceof Date ? new Date(value.getTime()) : null
  if (!date) return null
  const shifted = shiftToFixedTimeZone(date)
  shifted.setUTCDate(shifted.getUTCDate() + days)
  return shiftFromFixedTimeZone(shifted)
}

function toPortalDateKey(value) {
  const date = value instanceof Date ? value : parseIsoDateTime(value)
  if (!date) return ""
  const shifted = shiftToFixedTimeZone(date)
  const year = String(shifted.getUTCFullYear())
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0")
  const day = String(shifted.getUTCDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function compareIsoDateText(left = "", right = "") {
  return normalizeText(left).slice(0, 10).localeCompare(normalizeText(right).slice(0, 10))
}

function parseIsoDateLocal(value = "") {
  const dateKey = normalizeText(value).slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null
  return parseIsoDateTime(`${dateKey}T00:00:00+07:00`)
}

function schoolSetupQuarterForIsoDate(value = "", setup = null) {
  const isoDate = toPortalDateKey(value)
  if (!isoDate) return null
  const quarters = Array.isArray(setup?.quarters) ? setup.quarters : []
  for (let index = 0; index < quarters.length; index += 1) {
    const entry = quarters[index]
    const startDate = normalizeText(entry?.startDate).slice(0, 10)
    const endDate = normalizeText(entry?.endDate).slice(0, 10)
    if (!startDate || !endDate) continue
    if (startDate <= isoDate && isoDate <= endDate) return entry
  }
  return null
}

function resolveQuarterInfo(value = "", schoolSetup = null) {
  const configured = schoolSetupQuarterForIsoDate(value, schoolSetup)
  if (!configured) return null
  const key = normalizeText(configured.quarter) || normalizeText(configured.key) || ""
  const quarterLabel = key ? key.toUpperCase() : ""
  const displayLabel = quarterLabel ?
    `${quarterLabel} ${normalizeText(configured.startDate).slice(0, 10)}-${normalizeText(configured.endDate).slice(0, 10)}`
    : `${normalizeText(configured.startDate).slice(0, 10)}-${normalizeText(configured.endDate).slice(0, 10)}`
  return {
    key: `${normalizeText(schoolSetup?.schoolYear) || normalizeText(schoolSetup?.startDate).slice(0, 10) || "school"}|${key || normalizeText(configured.startDate).slice(0, 10)}`,
    schoolYearLabel: normalizeText(schoolSetup?.schoolYear) || "",
    quarterLabel: quarterLabel || key.toUpperCase() || "Q",
    displayLabel,
    sequence: Number.parseInt((key || "q0").replace(/\D/g, ""), 10) || 0,
    quarter: Number.parseInt((key || "").replace(/\D/g, ""), 10) || 0,
    startDate: normalizeText(configured.startDate).slice(0, 10),
    endDate: normalizeText(configured.endDate).slice(0, 10),
  }
}

function isoDateOffset(value = "", days = 0) {
  const source = parseIsoDateLocal(value)
  if (!source) return ""
  const shifted = shiftToFixedTimeZone(source)
  shifted.setUTCDate(shifted.getUTCDate() + (Number.isFinite(days) ? Math.trunc(days) : 0))
  return toPortalDateKey(shiftFromFixedTimeZone(shifted))
}

function splitSchoolYearIntoQuarters(startDate = "", endDate = "") {
  const startIso = normalizeText(startDate).slice(0, 10)
  const endIso = normalizeText(endDate).slice(0, 10)
  if (!parseIsoDateLocal(startIso) || !parseIsoDateLocal(endIso) || compareIsoDateText(startIso, endIso) > 0) {
    return []
  }

  const ranges = []
  let cursor = startIso
  let remainingDays = Math.max(0, Math.round((parseIsoDateLocal(endIso).getTime() - parseIsoDateLocal(startIso).getTime()) / (24 * 60 * 60 * 1000))) + 1

  for (let index = 0; index < 4; index += 1) {
    const quartersLeft = 4 - index
    const quarterKey = `q${index + 1}`
    const start = cursor
    if (!parseIsoDateLocal(start)) break

    let end
    if (index === 3) {
      end = endIso
    } else {
      const minimumDaysAfter = quartersLeft - 1
      const maxLength = Math.max(1, remainingDays - minimumDaysAfter)
      const suggestedLength = Math.max(1, Math.floor(remainingDays / quartersLeft))
      const pickedLength = Math.min(maxLength, suggestedLength)
      const latestAllowed = isoDateOffset(endIso, -minimumDaysAfter)
      end = isoDateOffset(start, pickedLength - 1)
      if (parseIsoDateLocal(latestAllowed) && compareIsoDateText(end, latestAllowed) > 0) {
        end = latestAllowed
      }
    }

    const validEnd = parseIsoDateLocal(end) && compareIsoDateText(end, start) >= 0 ? end : start
    ranges.push({ quarter: quarterKey, startDate: start, endDate: validEnd })
    cursor = isoDateOffset(end, 1)
    if (!parseIsoDateLocal(cursor) || compareIsoDateText(cursor, endIso) > 0) cursor = endIso
    remainingDays = Math.max(0, Math.round((parseIsoDateLocal(endIso).getTime() - parseIsoDateLocal(cursor).getTime()) / (24 * 60 * 60 * 1000))) + 1
  }

  return ranges
}

function normalizeSchoolSetupQuarterEntry(entry = {}) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null
  const quarter = normalizeText(entry?.quarter || entry?.key).toLowerCase()
  const startDate = normalizeText(entry?.startDate).slice(0, 10)
  const endDate = normalizeText(entry?.endDate).slice(0, 10)
  if (!/^q[1-4]$/i.test(quarter)) return null
  if (!parseIsoDateLocal(startDate) || !parseIsoDateLocal(endDate) || compareIsoDateText(startDate, endDate) > 0) {
    return null
  }
  return {
    quarter,
    startDate,
    endDate,
  }
}

function inferSchoolYearFromQuarters(quarters = []) {
  const firstQuarter = Array.isArray(quarters) ? quarters[0] : null
  const lastQuarter = Array.isArray(quarters) ? quarters[quarters.length - 1] : null
  const startYear = parseIsoDateLocal(firstQuarter?.startDate)?.getUTCFullYear?.()
  const endYear = parseIsoDateLocal(lastQuarter?.endDate)?.getUTCFullYear?.()
  if (!Number.isFinite(startYear) || !Number.isFinite(endYear)) return ""
  return `${startYear}-${endYear}`
}

function defaultSchoolLetterGradeRanges() {
  return [
    { letter: "A", minPercent: 92, maxPercent: 100 },
    { letter: "B", minPercent: 84, maxPercent: 91.99 },
    { letter: "C", minPercent: 76, maxPercent: 83.99 },
    { letter: "D", minPercent: 60, maxPercent: 75.99 },
    { letter: "F", minPercent: 0, maxPercent: 59.99 },
  ]
}

function normalizeSchoolPercentValue(value) {
  const parsed = Number.parseFloat(String(value))
  if (!Number.isFinite(parsed)) return null
  if (parsed < 0) return 0
  if (parsed > 100) return 100
  return parsed
}

function normalizeSchoolLetterGradeRanges(values = []) {
  const source = Array.isArray(values) ? values : []
  const mapped = source
    .map((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null
      const letter = normalizeText(entry?.letter).toUpperCase()
      const minPercent = normalizeSchoolPercentValue(entry?.minPercent)
      const maxPercent = normalizeSchoolPercentValue(entry?.maxPercent)
      if (!letter) return null
      if (!Number.isFinite(minPercent) || !Number.isFinite(maxPercent)) return null
      return {
        letter,
        minPercent: Math.min(minPercent, maxPercent),
        maxPercent: Math.max(minPercent, maxPercent),
      }
    })
    .filter((entry) => entry && typeof entry === "object")
    .sort((left, right) => right.minPercent - left.minPercent)
  if (!mapped.length) return defaultSchoolLetterGradeRanges()
  return mapped
}

function validateSchoolSetupSnapshot(source = {}) {
  const normalizedSource = source && typeof source === "object" ? source : {}
  const startDate = normalizeText(normalizedSource?.startDate).slice(0, 10)
  const endDate = normalizeText(normalizedSource?.endDate).slice(0, 10)
  const schoolYear = normalizeText(normalizedSource?.schoolYear)
  const quarters = (Array.isArray(normalizedSource?.quarters) ? normalizedSource.quarters : [])
    .map((entry) => normalizeSchoolSetupQuarterEntry(entry))
    .filter(Boolean)
    .sort((left, right) => compareIsoDateText(left.startDate, right.startDate) || compareIsoDateText(left.endDate, right.endDate))
  const letterGradeRanges = normalizeSchoolLetterGradeRanges(normalizedSource?.letterGradeRanges)
  const validStart = parseIsoDateLocal(startDate)
  const validEnd = parseIsoDateLocal(endDate)
  const hasValidRange = Boolean(validStart && validEnd && compareIsoDateText(startDate, endDate) <= 0)
  const derivedSchoolYear = hasValidRange ? `${validStart.getUTCFullYear()}-${validEnd.getUTCFullYear()}` : ""
  const hasValidSchoolYear = Boolean(/^(\d{4})-(\d{4})$/.test(schoolYear) && schoolYear === derivedSchoolYear)
  const hasSequentialQuarters = quarters.length === 4 && quarters.every((quarter, index) => {
    const expectedQuarter = `q${index + 1}`
    if (!quarter || normalizeText(quarter.quarter).toLowerCase() !== expectedQuarter) return false
    if (!parseIsoDateLocal(quarter.startDate) || !parseIsoDateLocal(quarter.endDate)) return false
    if (compareIsoDateText(quarter.startDate, quarter.endDate) > 0) return false
    if (index === 0) {
      if (quarter.startDate !== startDate) return false
    } else {
      const previousQuarter = quarters[index - 1]
      if (isoDateOffset(previousQuarter.endDate, 1) !== quarter.startDate) return false
    }
    if (index === quarters.length - 1 && quarter.endDate !== endDate) return false
    return true
  })
  const schoolSetupState = hasValidRange && hasValidSchoolYear && hasSequentialQuarters ? "ok" : "maintenance"
  return {
    startDate,
    endDate,
    schoolYear,
    quarters,
    letterGradeRanges,
    schoolSetupState,
  }
}

function normalizeSchoolSetupSnapshot(source = {}) {
  const normalized = validateSchoolSetupSnapshot(source)
  return {
    ...normalized,
    courseWeekCalendars: (Array.isArray(source?.courseWeekCalendars) ? source.courseWeekCalendars : [])
      .map((entry) => normalizeCourseWeekCalendar(entry))
      .filter(Boolean)
      .slice(-8),
  }
}

function toIsoOrEmpty(value) {
  return value?.toISOString?.() || ""
}

function toFiniteNumberOrNull(value, digits = 2) {
  const parsed = Number.parseFloat(String(value))
  if (!Number.isFinite(parsed)) return null
  return Number(parsed.toFixed(digits))
}

function toGradeScorePercent(row = {}) {
  const score = Number.parseFloat(String(row?.score))
  const maxScore = Number.parseFloat(String(row?.maxScore))
  if (!Number.isFinite(score) || !Number.isFinite(maxScore) || maxScore <= 0) return null
  return Number(((score / maxScore) * 100).toFixed(2))
}

function resolveGradeRecordStatus(row = {}, now = new Date()) {
  if (row?.homeworkCompleted === true || row?.submittedAt) return "completed"
  const dueAt = parseIsoDateTime(row?.dueAt)
  if (dueAt && dueAt < now) return "overdue"
  return "pending"
}

function extractFirstHttpUrl(value = "") {
  const match = normalizeText(value).match(/https?:\/\/[^\s<>"')]+/i)
  return match ? match[0] : ""
}

function weekdayLabelFromDateKey(value = "") {
  const dateKey = normalizeText(value).slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return ""
  const date = parseIsoDateTime(`${dateKey}T00:00:00+07:00`)
  if (!date) return ""
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date)
}

function formatPortalDate(value = "") {
  const date = parseIsoDateTime(value) || (value instanceof Date ? value : null)
  if (!date) return "Date unavailable"
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date)
}

function buildLegacyReportOutstandingAssignments(reportRow = {}, gradeRows = []) {
  const classDateKey = toPortalDateKey(reportRow?.generatedAt || reportRow?.generatedDate)
  const asOfDate = parseIsoDateTime(`${classDateKey || toPortalDateKey(new Date())}T23:59:59+07:00`) || new Date()
  return (Array.isArray(gradeRows) ? gradeRows : [])
    .filter((row) => {
      if (row?.homeworkCompleted === true || row?.submittedAt) return false
      const dueAt = parseIsoDateTime(row?.dueAt)
      if (!dueAt || dueAt > asOfDate) return false
      return true
    })
    .slice()
    .sort((left, right) => {
      const leftDue = parseIsoDateTime(left?.dueAt)?.getTime?.() || Number.MAX_SAFE_INTEGER
      const rightDue = parseIsoDateTime(right?.dueAt)?.getTime?.() || Number.MAX_SAFE_INTEGER
      if (leftDue !== rightDue) return leftDue - rightDue
      return normalizeText(left?.assignmentName).localeCompare(normalizeText(right?.assignmentName))
    })
    .map((row) => {
      const assignmentName = normalizeText(row?.assignmentName) || "Homework item"
      const dueAt = toPortalDateKey(row?.dueAt)
      const link =
        normalizeText(
          row?.assignmentAnnouncementUrl ||
          row?.announcementUrl ||
          row?.assignmentLink ||
          row?.exerciseUrl ||
          row?.url ||
          row?.link ||
          row?.href
        ) || extractFirstHttpUrl(row?.comments)
      return {
        assignmentName,
        dueAt,
        className: normalizeText(row?.className || reportRow?.className),
        quarter: normalizeText(row?.quarter || reportRow?.quarter),
        deepLink: link,
      }
    })
}

function buildLegacyReportMetaPayload(reportRow = {}, decoded = {}, gradeRows = []) {
  const classDate = toPortalDateKey(reportRow?.generatedAt || reportRow?.generatedDate)
  const classDay = weekdayLabelFromDateKey(classDate)
  const outstandingAssignments = buildLegacyReportOutstandingAssignments(reportRow, gradeRows)
  const firstOutstanding = outstandingAssignments[0] || null
  const homeworkAnnouncement = firstOutstanding
    ? `${firstOutstanding.assignmentName}${firstOutstanding.dueAt ? ` | due ${firstOutstanding.dueAt}` : ""}${firstOutstanding.deepLink ? ` | ${firstOutstanding.deepLink}` : ""}`
    : "No overdue homework items for selected class date."
  const pastDueHomeworkCount = outstandingAssignments.length
  return {
    classDate: classDate || null,
    classDay: classDay || null,
    teacherName: normalizeText(reportRow?.approvedByUsername) || null,
    lessonSummary: normalizeText(decoded?.comment) || null,
    visionStatus: "no-issues",
    homeworkAnnouncement,
    currentHomeworkStatus: pastDueHomeworkCount > 0 ? "Cần theo dõi" : "Không có",
    currentHomeworkHeader: firstOutstanding ? firstOutstanding.assignmentName : "Bài tập hiện tại",
    currentHomeworkSummary:
      pastDueHomeworkCount > 0 ? homeworkAnnouncement : "Không có bài tập hiện tại.",
    pastDueHomeworkCount: String(pastDueHomeworkCount),
    pastDueHomeworkSummary:
      pastDueHomeworkCount > 0
        ? `${pastDueHomeworkCount} bài tập quá hạn cần xử lý ngay.`
        : "Không có bài tập quá hạn.",
    recipients: [],
    outstandingAssignments,
  }
}

async function backfillLegacyParentReportMetadataRows({
  prisma = null,
  reportRows = [],
  gradeRows = [],
} = {}) {
  const sourceReports = Array.isArray(reportRows) ? reportRows : []
  if (!sourceReports.length || !prisma?.parentClassReport?.update) return sourceReports

  const groupedGrades = new Map()
  ;(Array.isArray(gradeRows) ? gradeRows : []).forEach((row) => {
    const key = [
      normalizeText(row?.studentRefId),
      normalizeText(row?.className),
      normalizeText(row?.schoolYear),
      normalizeLower(row?.quarter),
    ].join("|")
    if (!groupedGrades.has(key)) groupedGrades.set(key, [])
    groupedGrades.get(key).push(row)
  })

  const patchedRows = sourceReports.map((row) => ({ ...row }))
  const updates = []

  patchedRows.forEach((row) => {
    const decoded = decodeLegacyParentReportCommentBundle(row?.comments)
    const hasStoredRubric = row?.rubricPayload && typeof row.rubricPayload === "object"
    const hasStoredMeta = row?.metaPayload && typeof row.metaPayload === "object"
    const legacyComment = normalizeText(decoded?.comment || row?.comments)
    if (hasStoredRubric && hasStoredMeta && legacyComment === normalizeText(row?.comments))
      return
    const gradeKey = [
      normalizeText(row?.studentRefId),
      normalizeText(row?.className),
      normalizeText(row?.schoolYear),
      normalizeLower(row?.quarter),
    ].join("|")
    const relatedGrades = groupedGrades.get(gradeKey) || []
    const legacyMetaPayload =
      hasStoredMeta ? row.metaPayload : buildLegacyReportMetaPayload(row, decoded, relatedGrades)
    const nextRubricPayload =
      hasStoredRubric ? row.rubricPayload : decoded?.rubricPayload
    row.comments = legacyComment
    row.rubricPayload = nextRubricPayload
    row.metaPayload = legacyMetaPayload
    const reportId = normalizeText(row?.id)
    if (!reportId) return
    updates.push(
      prisma.parentClassReport.update({
        where: { id: reportId },
        data: {
          comments: legacyComment || null,
          rubricPayload: nextRubricPayload || null,
          metaPayload: legacyMetaPayload || null,
        },
      })
    )
  })

  if (updates.length) {
    await Promise.allSettled(updates)
  }
  return patchedRows
}

async function backfillLegacyParentReportMetadataForStudentRefs(prisma = null, studentRefIds = []) {
  const ids = (Array.isArray(studentRefIds) ? studentRefIds : []).map((entry) => normalizeText(entry)).filter(Boolean)
  if (!ids.length || !prisma) return
  const [gradeRows, reportRows] = await Promise.all([
    prisma.studentGradeRecord.findMany({
      where: { studentRefId: { in: ids } },
      orderBy: { dueAt: "desc" },
    }),
    prisma.parentClassReport.findMany({
      where: { studentRefId: { in: ids } },
      orderBy: { generatedAt: "desc" },
    }),
  ])
  await backfillLegacyParentReportMetadataRows({
    prisma,
    gradeRows,
    reportRows,
  })
}

async function getStudentByIdWithReportBackfill(studentRefId = "", { enrollmentPeriodId = "" } = {}) {
  const studentId = normalizeText(studentRefId)
  if (!studentId) return getStudentById(studentRefId, { enrollmentPeriodId })
  try {
    const prisma = await getSharedPrismaClient()
    await backfillLegacyParentReportMetadataForStudentRefs(prisma, [studentId])
    await backfillEnrollmentPeriodLinks({
      prisma,
      updatedByUsername: "system",
    })
  } catch (error) {
    void error
  }
  return getStudentById(studentRefId, { enrollmentPeriodId })
}

function serializeAttendanceRows(rows = []) {
  return (Array.isArray(rows) ? rows : [])
    .map((row, index) => ({
      id: normalizeText(row?.id) || `attendance-${index}-${toPortalDateKey(row?.attendanceDate)}`,
      className: normalizeText(row?.className),
      level: normalizeText(row?.level),
      schoolYear: normalizeText(row?.schoolYear),
      quarter: normalizeText(row?.quarter),
      attendanceDate: toPortalDateKey(row?.attendanceDate),
      weekNumber: Number.isInteger(Number(row?.weekNumber)) ? Number(row.weekNumber) : null,
      status: normalizeLower(row?.status) || "present",
      comments: normalizeText(row?.comments),
    }))
    .filter((row) => row.attendanceDate)
}

function serializeGradeRows(rows = [], now = new Date()) {
  return (Array.isArray(rows) ? rows : [])
    .map((row, index) => {
      const dueAt = parseIsoDateTime(row?.dueAt)
      const submittedAt = parseIsoDateTime(row?.submittedAt)
      return {
        id: normalizeText(row?.id) || `grade-${index}-${toPortalDateKey(dueAt || submittedAt)}`,
        className: normalizeText(row?.className),
        level: normalizeText(row?.level),
        schoolYear: normalizeText(row?.schoolYear),
        quarter: normalizeText(row?.quarter),
        assignmentName: normalizeText(row?.assignmentName),
        dueAt: toIsoOrEmpty(dueAt),
        dueDate: toPortalDateKey(dueAt),
        weekNumber: Number.isInteger(Number(row?.weekNumber)) ? Number(row.weekNumber) : null,
        submittedAt: toIsoOrEmpty(submittedAt),
        submittedDate: toPortalDateKey(submittedAt),
        score: toFiniteNumberOrNull(row?.score),
        maxScore: toFiniteNumberOrNull(row?.maxScore),
        scorePercent: toGradeScorePercent(row),
        homeworkCompleted: row?.homeworkCompleted === true,
        homeworkOnTime: row?.homeworkOnTime === true,
        behaviorScore: toFiniteNumberOrNull(row?.behaviorScore, 0),
        participationScore: toFiniteNumberOrNull(row?.participationScore, 0),
        inClassScore: toFiniteNumberOrNull(row?.inClassScore, 0),
        comments: normalizeText(row?.comments),
        sourceSystem: normalizeText(row?.sourceSystem),
        sourceAttemptId: normalizeText(row?.sourceAttemptId),
        sourceOriginLabel: normalizeText(row?.sourceOriginLabel),
        sourceOriginHost: normalizeText(row?.sourceOriginHost),
        assignmentBundleJson:
          row?.assignmentBundleJson && typeof row.assignmentBundleJson === "object" ?
            row.assignmentBundleJson
            : null,
        status: resolveGradeRecordStatus(row, now),
      }
    })
    .filter((row) => row.assignmentName)
}

export function serializeReportRows(rows = []) {
  return (Array.isArray(rows) ? rows : [])
    .map((row, index) => {
      const normalizedRow = mapParentClassReport(row) || row
      const generatedAt =
        normalizedRow?.generatedAt instanceof Date && Number.isFinite(normalizedRow.generatedAt.valueOf())
          ? normalizedRow.generatedAt
          : parseIsoDateTime(normalizedRow?.generatedAt)
      const approvedAt =
        normalizedRow?.approvedAt instanceof Date && Number.isFinite(normalizedRow.approvedAt.valueOf())
          ? normalizedRow.approvedAt
          : parseIsoDateTime(normalizedRow?.approvedAt)
      const metaPayload =
        normalizedRow?.metaPayload && typeof normalizedRow.metaPayload === "object"
          ? normalizedRow.metaPayload
          : null
      const normalizeSnapshotAssignments = (entries) =>
        (Array.isArray(entries) ? entries : [])
          .map((entry) => {
            if (!entry || typeof entry !== "object") return null
            return {
              assignmentName: normalizeText(entry.assignmentName),
              dueAt: normalizeText(entry.dueAt),
              submittedAt: normalizeText(entry.submittedAt),
              className: normalizeText(entry.className),
              quarter: normalizeText(entry.quarter),
              deepLink: normalizeText(entry.deepLink),
            }
          })
          .filter((entry) => Boolean(entry?.assignmentName || entry?.dueAt || entry?.submittedAt))
      return {
        id: normalizeText(normalizedRow?.id) || `report-${index}-${toPortalDateKey(generatedAt)}`,
        studentRefId: normalizeText(normalizedRow?.studentRefId),
        eaglesId: normalizeText(normalizedRow?.eaglesId),
        fullName: normalizeText(normalizedRow?.fullName),
        englishName: normalizeText(normalizedRow?.englishName),
        studentNumber: Number.parseInt(String(normalizedRow?.studentNumber || ""), 10) || null,
        className: normalizeText(normalizedRow?.className),
        level: normalizeText(normalizedRow?.level),
        schoolYear: normalizeText(normalizedRow?.schoolYear),
        quarter: normalizeText(normalizedRow?.quarter),
        workflowState: normalizeParentReportWorkflowState(normalizedRow?.workflowState),
        generatedAt: toIsoOrEmpty(generatedAt),
        generatedDate: toPortalDateKey(generatedAt),
        approvedAt: toIsoOrEmpty(approvedAt),
        publishedAt: normalizeText(normalizedRow?.publishedAt),
        notificationQueuedAt: normalizeText(normalizedRow?.notificationQueuedAt),
        notificationSentAt: normalizeText(normalizedRow?.notificationSentAt),
        homeworkCompletionRate: toFiniteNumberOrNull(normalizedRow?.homeworkCompletionRate),
        homeworkOnTimeRate: toFiniteNumberOrNull(normalizedRow?.homeworkOnTimeRate),
        behaviorScore: toFiniteNumberOrNull(normalizedRow?.behaviorScore),
        participationScore: toFiniteNumberOrNull(normalizedRow?.participationScore),
        inClassScore: toFiniteNumberOrNull(normalizedRow?.inClassScore),
        participationPointsAward: Number.parseInt(String(normalizedRow?.participationPointsAward || ""), 10) || 0,
        approvedByUsername: normalizeText(normalizedRow?.approvedByUsername),
        comments: normalizeText(normalizedRow?.comments),
        rubricPayload:
          normalizedRow?.rubricPayload && typeof normalizedRow.rubricPayload === "object"
            ? normalizedRow.rubricPayload
            : null,
        metaPayload,
        classDate: normalizeText(metaPayload?.classDate),
        classDay: normalizeText(metaPayload?.classDay),
        teacherName: normalizeText(metaPayload?.teacherName),
        lessonSummary: normalizeText(metaPayload?.lessonSummary),
        visionStatus: normalizeText(metaPayload?.visionStatus),
        homeworkAnnouncement: normalizeText(metaPayload?.homeworkAnnouncement),
        currentHomeworkStatus: normalizeText(metaPayload?.currentHomeworkStatus),
        currentHomeworkHeader: normalizeText(metaPayload?.currentHomeworkHeader),
        currentHomeworkSummary: normalizeText(metaPayload?.currentHomeworkSummary),
        pastDueHomeworkCount: normalizeText(metaPayload?.pastDueHomeworkCount),
        pastDueHomeworkSummary: normalizeText(metaPayload?.pastDueHomeworkSummary),
        parentReviewedAt: normalizeText(metaPayload?.parentReviewedAt),
        parentReviewedByUsername: normalizeText(metaPayload?.parentReviewedByUsername || metaPayload?.parentReviewedBy),
        studentReviewedAt: normalizeText(metaPayload?.studentReviewedAt),
        studentReviewedByUsername: normalizeText(metaPayload?.studentReviewedByUsername || metaPayload?.studentReviewedBy),
        recipients: Array.isArray(metaPayload?.recipients)
          ? metaPayload.recipients.map((entry) => normalizeText(entry)).filter(Boolean)
          : [],
        currentHomeworkAssignments: normalizeSnapshotAssignments(metaPayload?.currentHomeworkAssignments),
        pastDueHomeworkAssignments: normalizeSnapshotAssignments(metaPayload?.pastDueHomeworkAssignments),
        outstandingAssignments: (Array.isArray(metaPayload?.outstandingAssignments)
          ? metaPayload.outstandingAssignments
          : []
        )
          .map((entry) => {
            if (!entry || typeof entry !== "object") return null
            return {
              assignmentName: normalizeText(entry.assignmentName),
              dueAt: normalizeText(entry.dueAt),
              className: normalizeText(entry.className),
              quarter: normalizeText(entry.quarter),
              deepLink: normalizeText(entry.deepLink),
            }
          })
          .filter((entry) => Boolean(entry?.assignmentName || entry?.dueAt)),
      }
    })
    .filter((row) => row.generatedDate)
}

function isPortalVisibleReportWorkflowState(value = "") {
  const normalized = normalizeParentReportWorkflowState(
    typeof value === "object" && value ? value?.workflowState : value
  )
  const approvedAt =
    typeof value === "object" && value ? normalizeText(value?.approvedAt) : ""
  if (approvedAt) return true
  return (
    normalized === PARENT_REPORT_WORKFLOW_STATE_PUBLISHED
    || normalized === PARENT_REPORT_WORKFLOW_STATE_NOTIFICATION_QUEUED
    || normalized === PARENT_REPORT_WORKFLOW_STATE_NOTIFICATION_SENT
  )
}

async function getParentClassReportRecordById(reportId = "") {
  const id = normalizeText(reportId)
  if (!id) return null
  const prisma = await getSharedPrismaClient()
  if (!prisma?.parentClassReport?.findUnique) {
    const error = new Error("Parent report store unavailable")
    error.statusCode = 503
    throw error
  }
  return prisma.parentClassReport.findUnique({ where: { id } })
}

async function findFallbackPortalReportRecordById(reportId = "", options = {}) {
  const id = normalizeText(reportId)
  if (!id) return null
  const viewerRole = normalizeLower(options?.viewerRole) === "student" ? "student" : "parent"

  if (viewerRole === "student") {
    const studentRefId = normalizeText(options?.studentRefId)
    if (!studentRefId) return null
    const student = await getStudentByIdWithReportBackfill(studentRefId).catch(() => null)
    if (!student) return null
    const matched = Array.isArray(student?.parentReports)
      ? student.parentReports.find((entry) => normalizeText(entry?.id) === id)
      : null
    return matched ? mapParentClassReport(matched) : null
  }

  const linkedChildren = await listParentLinkedStudents({
    parentsId: normalizeText(options?.parentsId),
    parentAccountId: normalizeText(options?.parentAccountId),
  }).catch(() => [])
  for (let i = 0; i < linkedChildren.length; i += 1) {
    const studentRefId = normalizeText(linkedChildren[i]?.studentRefId)
    if (!studentRefId) continue
    const student = await getStudentByIdWithReportBackfill(studentRefId).catch(() => null)
    if (!student) continue
    const matched = Array.isArray(student?.parentReports)
      ? student.parentReports.find((entry) => normalizeText(entry?.id) === id)
      : null
    if (matched) return mapParentClassReport(matched)
  }
  return null
}

async function findAnyPortalReportRecordById(reportId = "") {
  const id = normalizeText(reportId)
  if (!id) return null
  const students = await listStudents({
    take: 1000,
    includeUnenrolled: true,
  }).catch(() => [])
  for (let i = 0; i < students.length; i += 1) {
    const studentRefId = normalizeText(students[i]?.id || students[i]?.studentRefId)
    if (!studentRefId) continue
    const student = await getStudentByIdWithReportBackfill(studentRefId).catch(() => null)
    if (!student) continue
    const matched = Array.isArray(student?.parentReports)
      ? student.parentReports.find((entry) => normalizeText(entry?.id) === id)
      : null
    if (matched) return mapParentClassReport(matched)
  }
  return null
}

async function markParentClassReportReviewedByViewer(
  reportId = "",
  {
    viewerRole = "",
    reviewedBy = "",
    recipientEmail = "",
    artifactVersion = "",
    userAgent = "",
    ipAddress = "",
    source = "",
    button = "",
  } = {}
) {
  const id = normalizeText(reportId)
  if (!id) {
    const error = new Error("reportId is required")
    error.statusCode = 400
    throw error
  }
  const existing = await getParentClassReportRecordById(id)
  if (!existing) {
    const error = new Error("Performance report not found")
    error.statusCode = 404
    throw error
  }
  await recordParentClassReportEvent({
    reportId: id,
    artifactVersion:
      Number.parseInt(String(artifactVersion || existing?.finalArtifactVersion || 0), 10) || 0,
    eventType: "report_link_clicked",
    actorType: normalizeLower(viewerRole) === "student" ? "student" : "parent",
    actorId: normalizeText(reviewedBy),
    recipientEmail: normalizeLower(recipientEmail),
    channel: "portal",
    userAgent: normalizeText(userAgent),
    ip: normalizeText(ipAddress),
    metadata: {
      workflowState: normalizeText(existing?.workflowState),
      source: normalizeText(source),
      button: normalizeText(button),
    },
  }).catch(() => null)
  return existing
}

async function getAuthorizedReportRecordForViewer(reportId = "", options = {}) {
  let report = mapParentClassReport(await getParentClassReportRecordById(reportId).catch(() => null))
  if (!report) {
    report = await findAnyPortalReportRecordById(reportId)
  }
  if (!report) {
    report = await findFallbackPortalReportRecordById(reportId, options)
  }
  if (!report) {
    const error = new Error("Performance report not found")
    error.statusCode = 404
    throw error
  }

  const viewerRole = normalizeLower(options?.viewerRole) === "student" ? "student" : "parent"
  const reportStudentRefId = normalizeText(report?.studentRefId)
  if (!reportStudentRefId) {
    const error = new Error("Performance report is not linked to a student record")
    error.statusCode = 404
    throw error
  }
  if (!isPortalVisibleReportWorkflowState(report)) {
    const error = new Error("Performance report is not published")
    error.statusCode = 404
    throw error
  }

  if (viewerRole === "parent") {
    const linkedChildren = await listParentLinkedStudents({
      parentsId: normalizeText(options?.parentsId),
      parentAccountId: normalizeText(options?.parentAccountId),
    })
    const allowed = linkedChildren.some(
      (child) => normalizeText(child?.studentRefId) === reportStudentRefId
    )
    if (!allowed) {
      const error = new Error("Performance report is not linked to this parent account")
      error.statusCode = 403
      throw error
    }
  } else if (normalizeText(options?.studentRefId) !== reportStudentRefId) {
    const error = new Error("Performance report is not linked to this student account")
    error.statusCode = 403
    throw error
  }

  return report
}

async function buildAuthorizedReportCardPayloadForViewer(reportId = "", options = {}) {
  const report = await getAuthorizedReportRecordForViewer(reportId, options)
  const viewerRole = normalizeLower(options?.viewerRole) === "student" ? "student" : "parent"
  const reportStudentRefId = normalizeText(report?.studentRefId)

  const reviewedReport = mapParentClassReport(
    await markParentClassReportReviewedByViewer(report.id, {
      viewerRole,
      reviewedBy: normalizeText(options?.reviewedBy),
      recipientEmail: normalizeText(options?.recipientEmail),
      artifactVersion: normalizeText(options?.artifactVersion),
      userAgent: normalizeText(options?.userAgent),
      ipAddress: normalizeText(options?.ipAddress),
    })
  )
  const artifactPayload =
    reviewedReport?.finalArtifactPayload && typeof reviewedReport.finalArtifactPayload === "object"
      ? reviewedReport.finalArtifactPayload
      : null
  const student = await getStudentByIdWithReportBackfill(reportStudentRefId)
  if (!student) {
    const error = new Error("Student record not found for report")
    error.statusCode = 404
    throw error
  }

  const studentWithScopedReport = {
    ...student,
    parentReports: [reviewedReport],
  }

  const livePayload = buildStudentReportCardPayload(studentWithScopedReport, {
    className: normalizeText(reviewedReport?.className),
    schoolYear: normalizeText(reviewedReport?.schoolYear),
    quarter: normalizeText(reviewedReport?.quarter),
    reportId: normalizeText(reviewedReport?.id),
  })
  if (artifactPayload) {
    return {
      ...artifactPayload,
      attendance: livePayload.attendance,
    }
  }

  return livePayload
}

function normalizeAssignmentBundleRecord(value = {}) {
  const source = value && typeof value === "object" ? value : {}
  const bundle = {
    assignmentTemplateId: normalizeText(source.assignmentTemplateId),
    eaglesId: normalizeText(source.eaglesId),
    level: normalizeText(source.level),
    assignmentTitle: normalizeText(source.assignmentTitle),
    assignedAt: normalizeText(source.assignedAt),
    dueAt: normalizeText(source.dueAt),
    items: Array.isArray(source.items)
      ? source.items
          .map((item, index) => ({
            assignmentTemplateItemId: normalizeText(item?.assignmentTemplateItemId || item?.id) || `assignment-item-${index + 1}`,
            title: normalizeText(item?.title),
            url: normalizeText(item?.url),
          }))
          .filter((item) => Boolean(item.assignmentTemplateItemId && item.title && item.url))
      : [],
    itemTitles: Array.isArray(source.itemTitles)
      ? source.itemTitles.map((entry) => normalizeText(entry)).filter(Boolean)
      : [],
    exerciseUrls: Array.isArray(source.exerciseUrls)
      ? source.exerciseUrls.map((entry) => normalizeText(entry)).filter(Boolean)
      : [],
  }
  const validation = validateAssignmentTemplateBundle(bundle)
  return validation.valid ? validation.bundle : null
}

function buildAssignmentBundleKey(bundle = {}) {
  const normalized = normalizeAssignmentBundleRecord(bundle)
  if (!normalized) return ""
  return JSON.stringify({
    assignmentTemplateId: normalized.assignmentTemplateId,
    eaglesId: normalized.eaglesId,
    level: normalized.level,
    assignmentTitle: normalized.assignmentTitle,
    assignedAt: normalized.assignedAt,
    dueAt: normalized.dueAt,
    items: normalized.items.map((item) => ({
      assignmentTemplateItemId: item.assignmentTemplateItemId,
      title: item.title,
      url: item.url,
    })),
  })
}

function buildStudentAssignmentDetailRows({
  child = {},
  assignmentTemplates = [],
  gradeRows = [],
  schoolSetup = null,
  now = new Date(),
} = {}) {
  const studentEaglesId = normalizeText(child?.eaglesId)
  const schoolSetupState = normalizeText(schoolSetup?.schoolSetupState) || "maintenance"
  const currentQuarterInfo = resolveQuarterInfo(now, schoolSetup)
  const currentQuarterCode = currentQuarterInfo?.quarter ? `q${currentQuarterInfo.quarter}` : ""
  const currentQuarterDeadline = normalizeText(currentQuarterInfo?.endDate)
  let hasQuarterClassificationIssues = false
  const templateBundles = (Array.isArray(assignmentTemplates) ? assignmentTemplates : [])
    .map((template) => {
      const rawBundle =
        template?.assignmentBundleJson && typeof template.assignmentBundleJson === "object" ?
          template.assignmentBundleJson
          : buildAssignmentTemplateBundle(template)
      const bundle = normalizeAssignmentBundleRecord(rawBundle)
      if (!bundle) return null
      if (studentEaglesId && normalizeText(bundle.eaglesId) && normalizeText(bundle.eaglesId) !== studentEaglesId) {
        return null
      }
      return bundle
    })
    .filter(Boolean)

  const currentQuarterRows = []
  const pastQuarterRows = []

  templateBundles.forEach((bundle) => {
    const key = buildAssignmentBundleKey(bundle)
    const matchedGradeRows = (Array.isArray(gradeRows) ? gradeRows : []).filter((row) => {
      const gradeBundle = row?.assignmentBundleJson && typeof row.assignmentBundleJson === "object"
        ? row.assignmentBundleJson
        : {}
      return normalizeText(gradeBundle.assignmentTemplateId) === bundle.assignmentTemplateId
    })
    const matchedGradeRow = matchedGradeRows
      .slice()
      .sort((left, right) => (parseIsoDateTime(right?.submittedAt)?.getTime?.() || 0) - (parseIsoDateTime(left?.submittedAt)?.getTime?.() || 0))[0] || null
    const progress = assignmentProgress(bundle, matchedGradeRows)
    const dueAt = parseIsoDateTime(bundle.dueAt)
    if (!dueAt) return
    const explicitQuarter = normalizeLower(matchedGradeRow?.quarter || matchedGradeRow?.quarterCode || matchedGradeRow?.quarterLabel)
    const quarterInfo = /^q[1-4]$/.test(explicitQuarter) ? {
      quarter: Number.parseInt(explicitQuarter.slice(1), 10) || 0,
      key: explicitQuarter,
      quarterLabel: explicitQuarter.toUpperCase(),
      displayLabel: explicitQuarter.toUpperCase(),
      startDate: "",
      endDate: "",
    } : resolveQuarterInfo(dueAt, schoolSetup)
    const quarterCode = quarterInfo?.quarter ? `q${quarterInfo.quarter}` : ""
    if (!quarterCode) {
      hasQuarterClassificationIssues = true
      return
    }
    const quarterDeadline = normalizeText(quarterInfo?.endDate || bundle.dueAt)
    const completed = progress.isComplete
    const submittedAt = progress.completedAt
    const lateCompleted = Boolean(completed && submittedAt && submittedAt > dueAt)
    const late = Boolean(!completed && parseIsoDateTime(now)?.getTime?.() > dueAt.getTime())
    const itemLinks = bundle.items.map((item, index) => ({
      id: `${bundle.assignmentTemplateId}:${item.assignmentTemplateItemId}`,
      title: item.title || bundle.assignmentTitle || `Exercise ${index + 1}`,
      url: item.url,
    }))
    const baseRow = {
      id: key || `${bundle.assignmentTemplateId}:${bundle.assignmentTitle}`,
      assignmentTemplateId: bundle.assignmentTemplateId,
      assignmentTemplateItemId: bundle.items.map((item) => item.assignmentTemplateItemId),
      assignmentTitle: bundle.assignmentTitle,
      itemTitles: bundle.itemTitles,
      itemLinks,
      href: itemLinks[0]?.url || "",
      title: bundle.assignmentTitle || itemLinks[0]?.title || "Assignment",
      meta: `Assigned ${formatPortalDate(bundle.assignedAt)} | Due ${formatPortalDate(bundle.dueAt)} | Deadline ${formatPortalDate(quarterDeadline)} | Progress ${progress.completed}/${progress.required} above 82% | ${completed ? (lateCompleted ? "Completed late" : "Completed") : late ? "Late" : "Open"}`,
      note: bundle.items.length > 1 ?
        "Open the exercise links below to finish this assignment." :
        "Open the exercise link below to finish this assignment.",
      quarterDeadline,
      quarterCode,
      assignedAt: bundle.assignedAt,
      dueAt: bundle.dueAt,
      completed,
      late,
      lateCompleted,
      progress: { completed: progress.completed, required: progress.required, passingScore: 82 },
      progressLabel: `${progress.completed}/${progress.required} exercises above 82%`,
      status: completed ? "completed" : late ? "late" : "open",
      gradeDisposition: quarterCode === currentQuarterCode ? (completed ? "current-completed" : late ? "current-late" : "current-open") : (completed ? "past-completed" : late ? "past-late" : "past-open"),
      countsTowardQuarter: quarterCode === currentQuarterCode && !completed,
      tone: completed ? "good" : "warn",
    }

    if (quarterCode === currentQuarterCode) {
      if (!completed) currentQuarterRows.push(baseRow)
      return
    }
    pastQuarterRows.push({
      ...baseRow,
      note: completed ?
        "Completed for progress tracking only." :
        "You can still finish this for practice and progress, but it will not change quarter grades.",
      tone: completed ? "good" : "warn",
      countsTowardQuarter: false,
    })
  })

  currentQuarterRows.sort((left, right) => {
    const leftDue = parseIsoDateTime(left.dueAt)?.valueOf() || 0
    const rightDue = parseIsoDateTime(right.dueAt)?.valueOf() || 0
    if (leftDue !== rightDue) return leftDue - rightDue
    return normalizeText(left.title).localeCompare(normalizeText(right.title))
  })
  pastQuarterRows.sort((left, right) => {
    const leftQuarter = normalizeText(left.quarterCode)
    const rightQuarter = normalizeText(right.quarterCode)
    if (leftQuarter !== rightQuarter) return leftQuarter.localeCompare(rightQuarter)
    const leftDue = parseIsoDateTime(left.dueAt)?.valueOf() || 0
    const rightDue = parseIsoDateTime(right.dueAt)?.valueOf() || 0
    if (leftDue !== rightDue) return leftDue - rightDue
    if (left.completed !== right.completed) return left.completed ? 1 : -1
    return normalizeText(left.title).localeCompare(normalizeText(right.title))
  })

  return {
    currentQuarterDeadline,
    currentQuarterRows,
    pastQuarterRows,
    currentQuarterCode,
    quarterBoardState: schoolSetupState !== "ok" || hasQuarterClassificationIssues ? "maintenance" : "ok",
  }
}

function buildChildDashboardDetails({
  child = {},
  attendanceRows = [],
  gradeRows = [],
  reportRows = [],
  assignmentTemplates = [],
  schoolSetup = null,
  now = new Date(),
} = {}) {
  const assignmentHistory = serializeGradeRows(gradeRows, now)
  const gradeHistory = assignmentHistory.filter((row) => row.status === "completed" || row.scorePercent !== null)
  const assignmentFocus = buildStudentAssignmentDetailRows({
    child,
    assignmentTemplates,
    gradeRows,
    schoolSetup,
    now,
  })
  return {
    attendanceHistory: serializeAttendanceRows(attendanceRows).slice(0, 90),
    assignmentHistory: assignmentHistory.slice(0, 48),
    currentHomework: assignmentHistory.filter((row) => row.status === "pending").slice(0, 24),
    overdueHomework: assignmentHistory.filter((row) => row.status === "overdue").slice(0, 24),
    gradeHistory: gradeHistory.slice(0, 36),
    reportArchive: serializeReportRows(reportRows).slice(0, 24),
    currentQuarterDeadline: assignmentFocus.currentQuarterDeadline,
    unfinishedCurrentQuarterAssignments: assignmentFocus.currentQuarterRows.slice(0, 24),
    pastQuartersUnfinishedAssignments: assignmentFocus.pastQuarterRows.slice(0, 24),
    quarterBoardState: assignmentFocus.quarterBoardState,
  }
}

export function buildStudentPortalCalendarTracks({ now = new Date(), gradeRows = [], reportRows = [] } = {}) {
  const nowDate = parseIsoDateTime(now) || new Date()
  const homework = (Array.isArray(gradeRows) ? gradeRows : [])
    .filter((row) => {
      if (row?.homeworkCompleted === true || row?.submittedAt) return false
      return Boolean(parseIsoDateTime(row?.dueAt))
    })
    .sort((left, right) => {
      const leftTime = parseIsoDateTime(left?.dueAt)?.getTime?.() || 0
      const rightTime = parseIsoDateTime(right?.dueAt)?.getTime?.() || 0
      return leftTime - rightTime
    })
    .slice(0, 18)
    .map((row, index) => {
      const dueAt = parseIsoDateTime(row?.dueAt)
      const weekStart = startOfPortalWeek(dueAt)
      const weekEndExclusive = addPortalDays(weekStart, 7)
      return {
        id: normalizeText(row?.id) || `homework-${index}-${toPortalDateKey(dueAt)}`,
        title: normalizeText(row?.assignmentName) || normalizeText(row?.className) || "Current homework track",
        className: normalizeText(row?.className),
        dueDate: toPortalDateKey(dueAt),
        startDate: toPortalDateKey(weekStart),
        endDate: toPortalDateKey(weekEndExclusive),
        overdue: Boolean(dueAt && dueAt < nowDate),
      }
    })
    .filter((row) => row.startDate && row.endDate && row.dueDate)

  const review = (Array.isArray(reportRows) ? reportRows : [])
    .filter((row) => Boolean(parseIsoDateTime(row?.generatedAt)))
    .sort((left, right) => {
      const leftTime = parseIsoDateTime(left?.generatedAt)?.getTime?.() || 0
      const rightTime = parseIsoDateTime(right?.generatedAt)?.getTime?.() || 0
      return rightTime - leftTime
    })
    .slice(0, 16)
    .map((row, index) => {
      const generatedAt = parseIsoDateTime(row?.generatedAt)
      const weekStart = startOfPortalWeek(generatedAt)
      const weekEndExclusive = addPortalDays(weekStart, 7)
      return {
        id: normalizeText(row?.id) || `review-${index}-${toPortalDateKey(generatedAt)}`,
        title: normalizeText(row?.className) || "Notes review track",
        quarter: normalizeText(row?.quarter),
        startDate: toPortalDateKey(weekStart),
        endDate: toPortalDateKey(weekEndExclusive),
        generatedDate: toPortalDateKey(generatedAt),
      }
    })
    .filter((row) => row.startDate && row.endDate && row.generatedDate)

  return { homework, review }
}

async function buildParentDashboardPayload(session = {}) {
  const linkedChildren = await listParentLinkedStudents({
    parentsId: normalizeText(session?.parentsId),
    parentAccountId: normalizeText(session?.accountId),
  })
  const childIds = linkedChildren.map((entry) => normalizeText(entry.studentRefId)).filter(Boolean)
  if (!childIds.length) {
    return {
      ok: true,
      generatedAt: nowIso(),
      children: [],
    }
  }

  try {
    const prisma = await getSharedPrismaClient()
    const [attendanceRows, gradeRows, reportRows, assignmentTemplates] = await Promise.all([
      prisma.studentAttendance.findMany({
        where: { studentRefId: { in: childIds } },
        orderBy: { attendanceDate: "desc" },
      }),
      prisma.studentGradeRecord.findMany({
        where: { studentRefId: { in: childIds } },
        orderBy: { dueAt: "desc" },
      }),
      prisma.parentClassReport.findMany({
        where: { studentRefId: { in: childIds } },
        orderBy: { generatedAt: "desc" },
      }),
      listAssignmentTemplates({ take: 1000 }),
    ])
    const backfilledReportRows = await backfillLegacyParentReportMetadataRows({
      prisma,
      reportRows,
      gradeRows,
    })

    const groupedAttendance = new Map()
    const groupedGrades = new Map()
    const groupedReports = new Map()
    attendanceRows.forEach((row) => {
      const id = normalizeText(row?.studentRefId)
      if (!groupedAttendance.has(id)) groupedAttendance.set(id, [])
      groupedAttendance.get(id).push(row)
    })
    gradeRows.forEach((row) => {
      const id = normalizeText(row?.studentRefId)
      if (!groupedGrades.has(id)) groupedGrades.set(id, [])
      groupedGrades.get(id).push(row)
    })
    backfilledReportRows
      .filter((row) => isPortalVisibleReportWorkflowState(row))
      .forEach((row) => {
      const id = normalizeText(row?.studentRefId)
      if (!groupedReports.has(id)) groupedReports.set(id, [])
      groupedReports.get(id).push(row)
      })
  const newsSummaries = new Map()
  const newsSnapshots = new Map()
  await Promise.all(
    linkedChildren.map(async (child) => {
      try {
        const summary = await listStudentNewsCalendar(child.studentRefId, { now: new Date(), days: 60 })
        const statusSummary = summary?.statusSummary || { submitted: 0, approved: 0, revisionRequested: 0 }
        newsSummaries.set(child.studentRefId, statusSummary)
        newsSnapshots.set(child.studentRefId, summary || null)
      } catch (error) {
        void error
        newsSummaries.set(child.studentRefId, { submitted: 0, approved: 0, revisionRequested: 0 })
        newsSnapshots.set(child.studentRefId, null)
      }
    })
  )
  const persistedConfig = await ensureSisConfigLoaded()
  const schoolSetup = persistedConfig?.uiSettings?.schoolSetup || null

    return {
      ok: true,
      generatedAt: nowIso(),
      children: linkedChildren.map((child) => {
        const newsSummary = newsSummaries.get(child.studentRefId) || { submitted: 0, approved: 0, revisionRequested: 0 }
        const newsSnapshot = newsSnapshots.get(child.studentRefId)
        const latestSubmittedAt = Array.isArray(newsSnapshot?.items)
          ? normalizeText(
              newsSnapshot.items
                .map((entry) => entry?.submittedAt)
                .filter(Boolean)
                .sort()
                .reverse()[0]
            )
          : ""
        const snapshot = buildChildDashboardSnapshot({
          child,
          attendanceRows: groupedAttendance.get(child.studentRefId) || [],
          gradeRows: groupedGrades.get(child.studentRefId) || [],
          reportRows: groupedReports.get(child.studentRefId) || [],
          assignmentTemplates,
          schoolSetup,
        })
        return {
          ...snapshot,
          newsReports: {
            weeklyMinimumReports: getWeeklyMinimumReportsSync(),
            submittedCount: newsSummary.submitted + newsSummary.approved + newsSummary.revisionRequested,
            statusSummary: newsSummary,
            latestSubmittedAt,
            window: newsSnapshot?.window || null,
            openReport: newsSnapshot?.openReport || null,
            openReports: Array.isArray(newsSnapshot?.openReports) ? newsSnapshot.openReports : [],
            items: Array.isArray(newsSnapshot?.items) ? newsSnapshot.items : [],
            calendar: Array.isArray(newsSnapshot?.calendar) ? newsSnapshot.calendar : [],
          },
        }
      }),
    }
  } catch (error) {
    const wrapped = new Error("Unable to load parent dashboard")
    wrapped.statusCode = 503
    throw wrapped
  }
}

async function buildStudentDashboardPayload({ studentRefId = "", eaglesId = "" } = {}) {
  const id = normalizeText(studentRefId)
  if (!id) {
    const error = new Error("studentRefId is required")
    error.statusCode = 400
    throw error
  }

  try {
    const prisma = await getSharedPrismaClient()
    const [student, attendanceRows, gradeRows, reportRows, pointsLedger, assignmentTemplates] = await Promise.all([
      prisma.student.findUnique({
        where: { id },
        select: {
          id: true,
          eaglesId: true,
          studentNumber: true,
          studentMailLink: { select: { mailboxEmail: true, status: true } },
          profile: true,
        },
      }),
      prisma.studentAttendance.findMany({
        where: { studentRefId: id },
        orderBy: { attendanceDate: "desc" },
      }),
      prisma.studentGradeRecord.findMany({
        where: { studentRefId: id },
        orderBy: { dueAt: "desc" },
      }),
      prisma.parentClassReport.findMany({
        where: { studentRefId: id },
        orderBy: { generatedAt: "desc" },
      }),
      listStudentPointsLedger(id, { take: 1 }),
      listAssignmentTemplates({ take: 1000 }),
    ])
    const newsCalendar = await listStudentNewsCalendar(id, { now: new Date(), days: 60, vocabularyOverrideLookup: getStudentNewsVocabularyOverride })
    const backfilledReportRows = await backfillLegacyParentReportMetadataRows({
      prisma,
      reportRows,
      gradeRows,
    })
    const persistedConfig = await ensureSisConfigLoaded()
    const schoolSetup = persistedConfig?.uiSettings?.schoolSetup || null

    const mappedChild = mapStudentToParentChildSummary(student || { id, eaglesId })
    const child = {
      ...mappedChild,
      eaglesId: normalizeText(mappedChild.eaglesId) || normalizeText(eaglesId),
    }
    const visibleReportRows = backfilledReportRows.filter((row) =>
      isPortalVisibleReportWorkflowState(row)
    )
    const dashboard = buildChildDashboardSnapshot({
      child,
      attendanceRows,
      gradeRows,
      reportRows: visibleReportRows,
      assignmentTemplates,
      schoolSetup,
    })
    const pointsSummary = pointsLedger?.summary && typeof pointsLedger.summary === "object"
      ? pointsLedger.summary
      : {}
    const statusSummary = newsCalendar?.statusSummary || { submitted: 0, approved: 0, revisionRequested: 0 }
    const submittedCount = Number.parseInt(
      String(statusSummary.submitted + statusSummary.approved + statusSummary.revisionRequested || 0),
      10
    ) || 0
    const latestSubmittedAt = Array.isArray(newsCalendar?.items)
      ? normalizeText(
          newsCalendar.items
            .map((entry) => entry?.submittedAt)
            .filter(Boolean)
            .sort()
            .reverse()[0]
        )
      : ""
    const calendarTracks = buildStudentPortalCalendarTracks({
      gradeRows,
      reportRows: backfilledReportRows,
    })

    return {
      ok: true,
      generatedAt: nowIso(),
      mailbox: student?.studentMailLink
        ? { email: student.studentMailLink.mailboxEmail, status: student.studentMailLink.status }
        : { email: `${normalizeText(student?.eaglesId || eaglesId).toLowerCase()}@eagles.vn`, status: "pending" },
      child: {
        ...dashboard,
        studentNumber: child.studentNumber,
        fullName: child.fullName,
        englishName: child.englishName,
        currentGrade: child.currentGrade,
      },
      points: {
        totalPoints: Number.parseInt(String(pointsSummary.totalPoints || 0), 10) || 0,
        scheduledOnTimeCount: Number.parseInt(String(pointsSummary.scheduledOnTimeCount || 0), 10) || 0,
        electiveCount: Number.parseInt(String(pointsSummary.electiveCount || 0), 10) || 0,
        approvedReportCount: Number.parseInt(String(pointsSummary.approvedReportCount || 0), 10) || 0,
        adjustmentTotal: Number.parseInt(String(pointsSummary.adjustmentTotal || 0), 10) || 0,
        lastActivityAt: normalizeText(pointsSummary.lastActivityAt),
      },
      calendarTracks,
      newsReports: {
        weeklyMinimumReports: getWeeklyMinimumReportsSync(),
        submittedCount,
        latestSubmittedAt,
        statusSummary,
      },
    }
  } catch (error) {
    const wrapped = new Error("Unable to load student dashboard")
    wrapped.statusCode = 503
    throw wrapped
  }
}

async function buildQueueHubPayload({ compact = false } = {}) {
  assertStoreEnabled()
  const dashboard = await getAdminDashboardSummary()
  const [parentQueue, announcementFailures, incomingQueue, submissions, newsReviewQueue, vocabularyHelpRequests] = await Promise.all([
    listQueuedAnnouncements({
      queueType: NOTIFICATION_QUEUE_TYPE_PARENT_REPORT,
      includeSent: false,
      take: compact ? 1 : 20,
    }),
    listAnnouncementDeliveryFailures({ take: compact ? 1 : 25 }),
    listIncomingExerciseResults({
      statuses: [INCOMING_EXERCISE_RESULT_STATUS_QUEUED],
      take: 20,
      showAll: false,
    }),
    listParentProfileSubmissions({
      statuses: [PARENT_PROFILE_QUEUE_STATUS_SUBMITTED],
      take: 20,
    }),
    compact ? Promise.resolve({ deferred: true, total: null, statusSummary: {}, items: [] }) : (async () => {
      try {
        await reconcileStudentNewsAutoApprovals()
        const prisma = await getSharedPrismaClient()
        const now = new Date()
        const start = new Date(now)
        start.setHours(0, 0, 0, 0)
        start.setDate(start.getDate() - 180)
        const rows = await prisma.studentNewsReport.findMany({
          where: {
            reportDate: {
              gte: start,
              lte: now,
            },
          },
          orderBy: [{ submittedAt: "desc" }, { reportDate: "desc" }],
          take: 500,
          select: {
            ...buildStudentNewsAutoApprovalSelect(),
            student: {
              select: {
                id: true,
                eaglesId: true,
                studentNumber: true,
                profile: {
                  select: {
                    fullName: true,
                    englishName: true,
                    currentGrade: true,
                  },
                },
              },
            },
          },
        })
        const autoApprovalConfig = getStudentNewsAutoApprovalConfigSync()
        const autoApprovalStates = await Promise.all(
          rows.map((row) =>
            evaluateStudentNewsAutoApprovalState(row, {
              config: autoApprovalConfig,
              now,
            })
          )
        )
        const visibleRows = rows.filter((row, index) => {
          const autoApprovalState = autoApprovalStates[index] || null
          if (autoApprovalState?.enabled && autoApprovalState.candidate && !autoApprovalState.due) return false
          return true
        })

        const startOfNewsWeek = (value) => {
          const parsed = parseIsoDateTime(value)
          if (!parsed) return null
          const shifted = shiftToFixedTimeZone(new Date(parsed.getTime()))
          shifted.setUTCHours(0, 0, 0, 0)
          const diffToMonday = (shifted.getUTCDay() + 6) % 7
          shifted.setUTCDate(shifted.getUTCDate() - diffToMonday)
          return shiftFromFixedTimeZone(shifted)
        }
        const endOfNewsWeek = (weekStartDate) => {
          const startDate = weekStartDate instanceof Date ? weekStartDate : null
          if (!startDate || Number.isNaN(startDate.valueOf())) return null
          const shifted = shiftToFixedTimeZone(new Date(startDate.getTime()))
          shifted.setUTCDate(shifted.getUTCDate() + 6)
          return shiftFromFixedTimeZone(shifted)
        }
        const groupedByWeekSet = new Map()
        visibleRows.forEach((row) => {
          const studentRefId = normalizeText(row?.studentRefId)
          const student = row?.student && typeof row.student === "object" ? row.student : {}
          const eaglesId = normalizeText(student?.eaglesId)
          const weekStartDate = startOfNewsWeek(row?.reportDate)
          const weekStart = toPortalDateKey(weekStartDate)
          if (!weekStart) return
          const weekEnd = toPortalDateKey(endOfNewsWeek(weekStartDate))
          const key = `${studentRefId || eaglesId || normalizeText(row?.id)}:${weekStart}`
          if (!key) return

          const existing = groupedByWeekSet.get(key) || {
            id: `news-week-set:${key}`,
            studentRefId,
            eaglesId,
            studentNumber: Number.parseInt(String(student?.studentNumber || ""), 10) || null,
            fullName: normalizeText(student?.profile?.fullName || student?.profile?.englishName),
            englishName: normalizeText(student?.profile?.englishName),
            level: normalizeText(student?.profile?.currentGrade),
            weekStart,
            weekEnd,
            reportCount: 0,
            submittedCount: 0,
            approvedCount: 0,
            revisionRequestedCount: 0,
            awaitingReReviewCount: 0,
            latestReportId: "",
            latestReportDate: "",
            latestSubmittedAt: "",
            latestReviewStatus: "",
            latestArticleTitle: "",
            latestSourceLink: "",
            setStatus: "submitted",
            setAction: "incomplete",
            _reportDates: new Set(),
          }
          const reportDateKey = toPortalDateKey(row?.reportDate)
          if (reportDateKey) existing._reportDates.add(reportDateKey)
          const status = normalizeLower(row?.reviewStatus)
          const awaitingReReview = resolveNewsAwaitingReReviewFlag(row)
          if (status === "approved") existing.approvedCount += 1
          else if (status === "revision-requested") existing.revisionRequestedCount += 1
          else {
            existing.submittedCount += 1
            if (awaitingReReview) existing.awaitingReReviewCount += 1
          }

          const submittedAtIso = row?.submittedAt?.toISOString?.() || ""
          const latestSubmittedAtIso = normalizeText(existing.latestSubmittedAt)
          if (!latestSubmittedAtIso || submittedAtIso > latestSubmittedAtIso) {
            existing.latestReportId = normalizeText(row?.id)
            existing.latestReportDate = row?.reportDate?.toISOString?.()?.slice?.(0, 10) || ""
            existing.latestSubmittedAt = submittedAtIso
            existing.latestReviewStatus = normalizeText(row?.reviewStatus)
            existing.latestArticleTitle = normalizeText(row?.articleTitle)
            existing.latestSourceLink = normalizeText(row?.sourceLink)
          }
          groupedByWeekSet.set(key, existing)
        })

        const weekSets = Array.from(groupedByWeekSet.values())
          .map((entry) => {
            const reportDates = entry?._reportDates instanceof Set ? entry._reportDates : new Set()
            const reportCount = Math.max(0, reportDates.size)
            const setStatus = resolveAdminNewsSetStatus({
              reportCount,
              approvedCount: entry?.approvedCount,
              submittedCount: entry?.submittedCount,
              revisionRequestedCount: entry?.revisionRequestedCount,
              awaitingReReviewCount: entry?.awaitingReReviewCount,
            })
            const setAction = resolveNewsSetAction({
              reportCount,
              approvedCount: entry?.approvedCount,
              submittedCount: entry?.submittedCount,
              revisionRequestedCount: entry?.revisionRequestedCount,
            })
            const { _reportDates, ...safeEntry } = entry || {}
            void _reportDates
            return {
              ...safeEntry,
              reportCount,
              setStatus,
              setAction,
              setActionColor: resolveNewsSetActionColor(setAction),
            }
          })
        const sortedItems = weekSets
          .sort((left, right) => {
            const byWeek = normalizeText(right?.weekStart).localeCompare(normalizeText(left?.weekStart))
            if (byWeek !== 0) return byWeek
            return normalizeText(right?.latestSubmittedAt).localeCompare(normalizeText(left?.latestSubmittedAt))
          })
        const items = sortedItems.slice(0, 200)
        const statusSummary = sortedItems.reduce(
          (acc, entry) => {
            const status = normalizeNewsReviewStatus(entry?.latestReviewStatus)
            if (status === "approved") acc.approved += 1
            else if (status === "revision-requested") acc.revisionRequested += 1
            else acc.submitted += 1
            return acc
          },
          { submitted: 0, approved: 0, revisionRequested: 0 }
        )

        return {
          total: sortedItems.length,
          statusSummary,
          items: items.map((entry) => ({
            ...entry,
            statusColor: resolveNewsStatusColor(entry.setStatus),
            setStatus: resolveAdminNewsSetStatus(entry),
            setAction: normalizeText(entry?.setAction) || resolveNewsSetAction(entry),
            setActionColor: normalizeText(entry?.setActionColor) || resolveNewsSetActionColor(entry?.setAction),
          })),
        }
      } catch (error) {
        void error
        return {
          total: 0,
          statusSummary: { submitted: 0, approved: 0, revisionRequested: 0 },
          items: [],
        }
      }
    })(),
    listOpenStudentNewsVocabularyHelpRequests({ take: compact ? 20 : 200 }),
  ])

  let overdueItems
  try {
    const prisma = await getSharedPrismaClient()
    overdueItems = await prisma.studentGradeRecord.findMany({
      where: {
        dueAt: { lt: new Date() },
        OR: [
          { homeworkCompleted: false },
          { homeworkCompleted: null },
          { submittedAt: null },
        ],
      },
      orderBy: { dueAt: "asc" },
      take: 50,
      select: {
        id: true,
        studentRefId: true,
        className: true,
        assignmentName: true,
        dueAt: true,
        submittedAt: true,
        student: {
          select: {
            eaglesId: true,
            studentNumber: true,
            profile: {
              select: {
                fullName: true,
                englishName: true,
              },
            },
          },
        },
      },
    })
  } catch (error) {
    void error
    overdueItems = []
  }

  const panelOrder = normalizeQueueHubPanelOrder(readPersistedUiSettings()?.uiSettings?.queueHub?.panelOrder || [])
  return {
    ok: true,
    generatedAt: nowIso(),
    panelOrder,
    panels: [
      {
        id: "queued-performance-reports",
        title: "Queued Performance Reports",
        total: parentQueue.total,
        items: parentQueue.items,
        deferred: compact,
      },
      {
        id: "announcement-delivery-failures",
        title: "Announcement Delivery Failures",
        total: announcementFailures.length,
        items: announcementFailures,
        deferred: false,
      },
      {
        id: "unmatched-exercise-submissions",
        title: "Exercise Submissions (Unmatched eaglesId)",
        total: incomingQueue.total,
        items: incomingQueue.items.filter((item) => !normalizeText(item?.matchedStudentRefId)),
      },
      {
        id: "current-assignments-pending",
        title: "Current Assignments Not Yet Completed",
        total: Number.parseInt(String(dashboard?.assignments?.currentPendingStudents || 0), 10) || 0,
        items: Array.isArray(dashboard?.levelCompletion) ? dashboard.levelCompletion : [],
      },
      {
        id: "overdue-homework",
        title: "Overdue Homework",
        total: overdueItems.length,
        items: overdueItems.map((row) => ({
          id: normalizeText(row?.id),
          dueAt: row?.dueAt ? new Date(row.dueAt).toISOString() : "",
          assignmentName: normalizeText(row?.assignmentName),
          className: normalizeText(row?.className),
          studentRefId: normalizeText(row?.studentRefId),
          eaglesId: normalizeText(row?.student?.eaglesId),
          studentNumber: Number.parseInt(String(row?.student?.studentNumber || ""), 10) || null,
          fullName: normalizeText(row?.student?.profile?.fullName || row?.student?.profile?.englishName),
        })),
      },
      {
        id: "attendance-risk",
        title: "At-Risk Attendance",
        total: Number.parseInt(String(dashboard?.attendanceRiskWeek?.total || 0), 10) || 0,
        items: Array.isArray(dashboard?.attendanceRiskWeek?.students) ? dashboard.attendanceRiskWeek.students : [],
      },
      {
        id: "student-news-vocabulary-help",
        title: "Student News Vocabulary Help",
        total: vocabularyHelpRequests.length,
        items: vocabularyHelpRequests,
      },
      {
        id: "news-report-review",
        title: "News Week Sets",
        total: Number.parseInt(String(newsReviewQueue?.total || 0), 10) || 0,
        weeklyMinimumReports: getWeeklyMinimumReportsSync(),
        statusSummary: newsReviewQueue?.statusSummary || { submitted: 0, approved: 0, revisionRequested: 0 },
        items: Array.isArray(newsReviewQueue?.items) ? newsReviewQueue.items : [],
        deferred: Boolean(newsReviewQueue?.deferred),
      },
      {
        id: "pending-profile-submissions",
        title: "Pending Profile Submissions",
        total: submissions.length,
        items: submissions,
      },
    ],
  }
}

async function handleApiRequest(request, response, pathname, url) {
  const { method } = request
  const legacyLoginPath = `${ADMIN_API_PREFIX}/login`
  const loginPath = `${ADMIN_AUTH_PREFIX}/login`
  const logoutPath = `${ADMIN_AUTH_PREFIX}/logout`
  const mePath = `${ADMIN_AUTH_PREFIX}/me`

  const libraryClick = pathname.match(LIBRARY_ASSIGNMENT_CLICK_PATH_RE)
  if (method === "GET" && libraryClick) {
    const engagement = await trackLibraryAssignment(decodeURIComponent(libraryClick[1]), "click")
    if (!engagement) { sendJson(response, 404, { error: "Library assignment link not found" }); return true }
    const target = `${STUDENT_PORTAL_PAGE_PATH}/library.html`
    sendRedirect(response, 302, target)
    return true
  }
  const libraryOpen = pathname.match(LIBRARY_ASSIGNMENT_OPEN_PATH_RE)
  if (method === "GET" && libraryOpen) {
    await trackLibraryAssignment(decodeURIComponent(libraryOpen[1]), "open")
    const pixel = Buffer.from("R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=", "base64")
    response.writeHead(200, { "Content-Type": "image/gif", "Cache-Control": "no-store", "Content-Length": String(pixel.length) })
    response.end(pixel)
    return true
  }

  if (method === "POST" && (pathname === loginPath || pathname === legacyLoginPath)) {
    await assertCredentialsConfigured()
    await handleLogin(request, response)
    return true
  }

  if (method === "POST" && pathname === logoutPath) {
    await handleLogout(request, response)
    return true
  }

  if (method === "GET" && pathname === mePath) {
    if (url.searchParams.get("bootstrap") === "1") await handleAuthBootstrap(request, response)
    else await handleMe(request, response)
    return true
  }

  const session = await requireAuthenticatedSession(request, response)
  // Repair a missing or stale SIS config file before any authenticated admin
  // route reads the synchronous snapshot used by school setup and dashboard
  // payloads. Development still keeps file precedence after this repair.
  await ensureSisConfigLoaded()
  const rolePolicy = enforceRoleAccess(session, method, pathname)
  const dictionaryBuilderOwnerKey = readSessionIdFromRequest(request)
  if (
    (method === "POST" && pathname === ADMIN_STUDENTS_PREFIX) ||
    (method === "PUT" && ADMIN_STUDENT_PATH_RE.test(pathname)) ||
    (method === "POST" && ADMIN_ATTENDANCE_PATH_RE.test(pathname)) ||
    (method === "DELETE" && ADMIN_ATTENDANCE_DELETE_PATH_RE.test(pathname)) ||
    (method === "POST" && ADMIN_GRADES_PATH_RE.test(pathname)) ||
    (method === "DELETE" && ADMIN_GRADE_DELETE_PATH_RE.test(pathname))
  ) {
    markStudentWriteRequestAuthenticated()
  }

  if (pathname === ADMIN_PREFERENCES_PATH) {
    const principalId = normalizeText(session?.username)
    if (method === "GET") {
      sendJson(response, 200, { ok: true, ...(await getPortalPreferences("admin", principalId)) })
      return true
    }
    if (method === "PUT" || method === "POST") {
      const payload = await parseBody(request)
      const result = await savePortalPreferencesWithPrivacyAlert("admin", principalId, payload?.preferences || payload, {
        migrationVersion: payload?.migrationVersion,
        privacyPreferenceSource: payload?.privacyPreferenceSource,
      })
      sendJson(response, 200, { ok: true, ...result })
      return true
    }
  }

  if (method === "GET" && pathname === ADMIN_LIBRARY_ETYMONLINE_PATH) {
    sendJson(response, 200, { ok: true, ...(await fetchEtymonlinePreview(url.searchParams.get("word"))) })
    return true
  }

  if (method === "GET" && pathname === ADMIN_LIBRARY_API_PATH) {
    sendJson(response, 200, await listLibraryEntries(Object.fromEntries(url.searchParams.entries())))
    return true
  }
  if (pathname === `${ADMIN_LIBRARY_API_PATH}/reference-catalogs` && method === "GET") {
    if (normalizeRoleName(session?.role) !== "admin") { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    sendJson(response, 200, { ok: true, items: Object.entries(REFERENCE_CATALOGS).map(([key, value]) => ({ key, ...value })) })
    return true
  }
  const catalogExportMatch = pathname.match(ADMIN_LIBRARY_REFERENCE_CATALOG_EXPORT_PATH_RE)
  if (catalogExportMatch && method === "GET") {
    if (normalizeRoleName(session?.role) !== "admin") { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    sendReferenceCatalogFile(response, decodeURIComponent(catalogExportMatch[1]), await exportReferenceCatalog(decodeURIComponent(catalogExportMatch[1])), url.searchParams.get("format"))
    return true
  }
  const catalogPreviewMatch = pathname.match(ADMIN_LIBRARY_REFERENCE_CATALOG_PREVIEW_PATH_RE)
  if (catalogPreviewMatch && method === "POST") {
    if (normalizeRoleName(session?.role) !== "admin") { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    const payload = await parseBody(request)
    sendJson(response, 200, await previewReferenceCatalogImport(decodeURIComponent(catalogPreviewMatch[1]), parseSpreadsheetRowsFromUploadPayload(payload)))
    return true
  }
  const catalogImportMatch = pathname.match(ADMIN_LIBRARY_REFERENCE_CATALOG_IMPORT_PATH_RE)
  if (catalogImportMatch && method === "POST") {
    if (normalizeRoleName(session?.role) !== "admin") { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    const payload = await parseBody(request)
    sendJson(response, 200, await importReferenceCatalog(decodeURIComponent(catalogImportMatch[1]), session.username, parseSpreadsheetRowsFromUploadPayload(payload)))
    return true
  }
  const catalogMatch = pathname.match(ADMIN_LIBRARY_REFERENCE_CATALOG_PATH_RE)
  if (catalogMatch && method === "GET") {
    if (normalizeRoleName(session?.role) !== "admin") { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    sendJson(response, 200, await listReferenceCatalog(decodeURIComponent(catalogMatch[1]), Object.fromEntries(url.searchParams.entries())))
    return true
  }
  if (method === "POST" && pathname === `${ADMIN_LIBRARY_API_PATH}/transitivity-check`) {
    const payload = await parseBody(request)
    sendJson(response, 200, { ok: true, ...checkLibraryEntryVerbTransitivity(payload) })
    return true
  }
  if (method === "POST" && pathname === `${ADMIN_LIBRARY_API_PATH}/transitivity-autofill`) {
    const payload = await parseBody(request)
    sendJson(response, 200, { ok: true, ...autoFillLibraryEntryVerbTransitivity(payload) })
    return true
  }
  if (method === "GET" && pathname === `${ADMIN_LIBRARY_API_PATH}/queue`) {
    sendJson(response, 200, await listLibraryReviewQueue(Object.fromEntries(url.searchParams.entries())))
    return true
  }
  if (method === "GET" && pathname === `${ADMIN_LIBRARY_API_PATH}/students`) {
    sendJson(response, 200, await listLibraryStudents())
    return true
  }
  if (method === "GET" && pathname === `${ADMIN_LIBRARY_API_PATH}/engagement`) {
    sendJson(response, 200, await listLibraryAssignmentEngagement(Object.fromEntries(url.searchParams.entries())))
    return true
  }
  if (method === "POST" && pathname === `${ADMIN_LIBRARY_API_PATH}/contributions`) {
    const payload = await parseBody(request)
    sendJson(response, 201, await submitLibraryContribution(null, normalizeText(session?.username), payload))
    return true
  }
  if (method === "POST" && pathname === `${ADMIN_LIBRARY_API_PATH}/legacy/preflight`) {
    const payload = await parseBody(request)
    sendJson(response, 200, await createLibraryLegacyPreflight(normalizeText(payload?.runKey) || "legacy-cutover-v1"))
    return true
  }
  if (method === "POST" && pathname === `${ADMIN_LIBRARY_API_PATH}/legacy/cutover`) {
    const payload = await parseBody(request)
    sendJson(response, 200, await cutoverLegacyLibrary({ name: session.username, role: session.role }, normalizeText(payload?.runKey) || "legacy-cutover-v1"))
    return true
  }
  if (method === "POST" && pathname === `${ADMIN_LIBRARY_API_PATH}/assignments`) {
    const payload = await parseBody(request)
    sendJson(response, 201, await assignLibraryWork({ name: session.username, role: session.role }, payload))
    return true
  }
  if (method === "GET" && pathname === ADMIN_LIBRARY_DEFINITIONS_MATRIX_PATH) {
    if (!rolePolicy.canRead) { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    sendJson(response, 200, { ok: true, ...(await getDictionaryBuilderScoringMatrix()) })
    return true
  }
  if (method === "PUT" && pathname === ADMIN_LIBRARY_DEFINITIONS_SETTINGS_PATH) {
    assertCanManageSettings(rolePolicy)
    const payload = await parseBody(request)
    sendJson(response, 200, { ok: true, ...(await updateDictionaryBuilderScoringSettings(payload, session.username)) })
    return true
  }
  if (method === "GET" && pathname === ADMIN_LIBRARY_DEFINITIONS_EXPORT_PATH) {
    if (!rolePolicy.canRead) { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    const matrix = await getDictionaryBuilderScoringMatrix()
    const workbook = XLSX.utils.book_new()
    for (const source of matrix.sources) {
      const rows = matrix.partOfSpeech.map((partOfSpeech) => Object.fromEntries(matrix.datums.map((datum) => {
        const row = matrix.rows.find((item) => item.provider === source.id && item.partOfSpeech === partOfSpeech && item.datum === datum)
        return [datum, row?.score ?? 0]
      }).concat([["POS", partOfSpeech]])))
      const worksheet = XLSX.utils.json_to_sheet(rows, { header: ["POS", ...matrix.datums] })
      XLSX.utils.book_append_sheet(workbook, worksheet, normalizeWorksheetName(source.label, "Scores"))
    }
    const bicRows = matrix.rows.filter((row) => row.supported).sort((left, right) => left.partOfSpeech.localeCompare(right.partOfSpeech) || left.datum.localeCompare(right.datum) || right.score - left.score).map((row) => ({ POS: row.partOfSpeech, Datum: row.datum, Provider: row.label, Score: row.score, Quality: row.quality, Availability: row.availability, Acceptance: row.acceptance, Coverage: row.coverage }))
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(bicRows), "BIC")
    const componentRows = matrix.rows.map((row) => ({ Source: row.label, Provider: row.provider, POS: row.partOfSpeech, Datum: row.datum, Eligible: row.enabled, Supported: row.supported, Score: row.score, Quality: row.quality, Availability: row.availability, Acceptance: row.acceptance, Coverage: row.coverage, Attempts: row.attempts, Successes: row.successes, Selected: row.selected, QualityPreference: row.qualityOverride ?? "" }))
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(componentRows), "Components")
    const settingRows = matrix.sources.map((source) => {
      const setting = matrix.providerSettings.find((item) => item.provider === source.id) || {}
      return { Source: source.label, Provider: source.id, Enabled: setting.enabled ?? true, TimeoutMs: setting.timeoutMs ?? 8000, MaxConcurrentRequests: setting.maxConcurrentRequests ?? 2, MaxRequestsPerMinute: setting.maxRequestsPerMinute ?? 30 }
    })
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(settingRows), "Settings")
    sendXlsx(response, "dictionary-builder-current-matrix.xlsx", XLSX.write(workbook, { bookType: "xlsx", type: "buffer" }))
    return true
  }
  const assignmentNotifyMatch = pathname.match(new RegExp(`^${escapeRegex(ADMIN_LIBRARY_API_PATH)}/assignments/([^/]+)/notify$`))
  if (assignmentNotifyMatch && method === "POST") {
    sendJson(response, 200, await sendLibraryAssignmentEmail(decodeURIComponent(assignmentNotifyMatch[1]), { name: session.username, role: session.role }))
    return true
  }
  const dictionaryBuilderPreviewMatch = pathname.match(ADMIN_LIBRARY_DICTIONARY_BUILDER_PREVIEW_PATH_RE)
  if (dictionaryBuilderPreviewMatch && method === "POST") {
    if (normalizeRoleName(session?.role) !== "admin") { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    const payload = await parseBody(request)
    const sourceId = decodeURIComponent(dictionaryBuilderPreviewMatch[1])
    const stored = sourceId === "new-canonical" ? null : await getLibraryEntry(sourceId)
    const entry = normalizeText(payload?.entry?.english) ? { ...(stored || {}), ...payload.entry, id: sourceId === "new-canonical" ? sourceId : stored?.id || "" } : stored
    if (!entry) { const error = new Error("Library entry was not found"); error.statusCode = 404; throw error }
    sendJson(response, 200, { ok: true, ...(await previewDictionaryBuilder(entry, { ownerKey: dictionaryBuilderOwnerKey })) })
    return true
  }
  const dictionaryBuilderRetryMatch = pathname.match(ADMIN_LIBRARY_DICTIONARY_BUILDER_RETRY_PATH_RE)
  if (dictionaryBuilderRetryMatch && method === "POST") {
    if (normalizeRoleName(session?.role) !== "admin") { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    const payload = await parseBody(request)
    const entryId = decodeURIComponent(dictionaryBuilderRetryMatch[1])
    const stored = entryId === "new-canonical" ? null : await getLibraryEntry(entryId)
    const entry = normalizeText(payload?.entry?.english) ? { ...(stored || {}), ...payload.entry, id: entryId === "new-canonical" ? entryId : stored?.id || "" } : stored
    if (!entry) { const error = new Error("Library entry was not found"); error.statusCode = 404; throw error }
    const snapshot = await retryDictionaryBuilderSnapshot(
      decodeURIComponent(dictionaryBuilderRetryMatch[2]),
      entry,
      { ownerKey: dictionaryBuilderOwnerKey, provider: payload?.provider, datum: payload?.datum },
    )
    if (!snapshot) { const error = new Error("Dictionary Builder preview or challenged provider was not found"); error.statusCode = 404; throw error }
    sendJson(response, 200, { ok: true, ...snapshot })
    return true
  }
  const dictionaryBuilderSnapshotMatch = pathname.match(ADMIN_LIBRARY_DICTIONARY_BUILDER_SNAPSHOT_PATH_RE)
  if (dictionaryBuilderSnapshotMatch && method === "GET") {
    if (normalizeRoleName(session?.role) !== "admin") { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    const snapshot = readDictionaryBuilderSnapshot(decodeURIComponent(dictionaryBuilderSnapshotMatch[2]), { ownerKey: dictionaryBuilderOwnerKey, entryId: decodeURIComponent(dictionaryBuilderSnapshotMatch[1]) })
    if (!snapshot) { const error = new Error("Dictionary Builder preview was not found"); error.statusCode = 404; throw error }
    sendJson(response, 200, { ok: true, ...snapshot })
    return true
  }
  const dictionaryBuilderApplyMatch = pathname.match(ADMIN_LIBRARY_DICTIONARY_BUILDER_APPLY_PATH_RE)
  if (dictionaryBuilderApplyMatch && method === "POST") {
    if (normalizeRoleName(session?.role) !== "admin") { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    const entryId = decodeURIComponent(dictionaryBuilderApplyMatch[1])
    if (entryId === "new-canonical") { const error = new Error("Save the canonical Library entry before applying Dictionary Builder data"); error.statusCode = 409; throw error }
    const payload = await parseBody(request)
    sendJson(response, 200, await applyDictionaryBuilderSnapshot(entryId, { name: session.username, role: session.role }, { ...payload, snapshotId: decodeURIComponent(dictionaryBuilderApplyMatch[2]) }, { ownerKey: dictionaryBuilderOwnerKey, snapshotEntryId: normalizeText(payload?.snapshotEntryId) || entryId }))
    return true
  }
  const entryMatch = pathname.match(ADMIN_LIBRARY_ENTRIES_PATH_RE)
  if (entryMatch && method === "PUT") {
    const payload = await parseBody(request)
    sendJson(response, 200, await updateLibraryEntry(decodeURIComponent(entryMatch[1]), { name: session.username, role: session.role }, payload))
    return true
  }
  const contributionMatch = pathname.match(ADMIN_LIBRARY_CONTRIBUTIONS_PATH_RE)
  if (contributionMatch && method === "POST") {
    const payload = await parseBody(request)
    sendJson(response, 200, await reviewLibraryContribution(decodeURIComponent(contributionMatch[1]), { name: session.username, role: session.role }, payload))
    return true
  }
  const mwPreviewMatch = pathname.match(ADMIN_LIBRARY_MW_PREVIEW_PATH_RE)
  if (mwPreviewMatch && method === "POST") {
    const payload = await parseBody(request)
    const providedEntry = payload?.entry || payload
    const entry = normalizeText(providedEntry?.english)
      ? providedEntry
      : await getLibraryEntry(decodeURIComponent(mwPreviewMatch[1]))
    sendJson(response, 200, await previewMerriamWebsterLibraryEntry(entry))
    return true
  }
  const ldocePreviewMatch = pathname.match(ADMIN_LIBRARY_LDOCE_PREVIEW_PATH_RE)
  if (ldocePreviewMatch && method === "POST") {
    if (normalizeRoleName(session?.role) !== "admin") { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    const payload = await parseBody(request)
    const providedEntry = payload?.entry || payload
    const entry = normalizeText(providedEntry?.english)
      ? providedEntry
      : await getLibraryEntry(decodeURIComponent(ldocePreviewMatch[1]))
    sendJson(response, 200, sanitizeLdocePreview(await previewLdoceLibraryEntry(entry)))
    return true
  }
  const oxfordPreviewMatch = pathname.match(ADMIN_LIBRARY_OXFORD_PREVIEW_PATH_RE)
  if (oxfordPreviewMatch && method === "POST") {
    if (normalizeRoleName(session?.role) !== "admin") { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    const payload = await parseBody(request)
    const providedEntry = payload?.entry || payload
    const entry = normalizeText(providedEntry?.english)
      ? providedEntry
      : await getLibraryEntry(decodeURIComponent(oxfordPreviewMatch[1]))
    sendJson(response, 200, sanitizeOxfordPreview(await previewOxfordLibraryEntry(entry)))
    return true
  }
  const britannicaPreviewMatch = pathname.match(ADMIN_LIBRARY_BRITANNICA_PREVIEW_PATH_RE)
  if (britannicaPreviewMatch && method === "POST") {
    if (normalizeRoleName(session?.role) !== "admin") { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    const payload = await parseBody(request)
    const providedEntry = payload?.entry || payload
    const entry = normalizeText(providedEntry?.english)
      ? providedEntry
      : await getLibraryEntry(decodeURIComponent(britannicaPreviewMatch[1]))
    sendJson(response, 200, sanitizeBritannicaPreview(await previewBritannicaLibraryEntry(entry)))
    return true
  }
  const merriamWebsterPreviewMatch = pathname.match(ADMIN_LIBRARY_MERRIAM_WEBSTER_PREVIEW_PATH_RE)
  if (merriamWebsterPreviewMatch && method === "POST") {
    if (normalizeRoleName(session?.role) !== "admin") { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    const payload = await parseBody(request)
    const providedEntry = payload?.entry || payload
    const entry = normalizeText(providedEntry?.english)
      ? providedEntry
      : await getLibraryEntry(decodeURIComponent(merriamWebsterPreviewMatch[1]))
    sendJson(response, 200, sanitizeMerriamWebsterPreview(await previewMerriamWebsterDictionaryEntryWithApiFallback(entry)))
    return true
  }
  const originAnalysisMatch = pathname.match(ADMIN_LIBRARY_ORIGIN_ANALYSIS_PATH_RE)
  if (originAnalysisMatch && method === "POST") {
    if (normalizeRoleName(session?.role) !== "admin") { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    const payload = await parseBody(request)
    const providedEntry = payload?.entry || payload
    const entry = normalizeText(providedEntry?.english)
      ? providedEntry
      : await getLibraryEntry(decodeURIComponent(originAnalysisMatch[1]))
    sendJson(response, 200, await analyzeLibraryOrigin(entry, { stem: payload?.stem }))
    return true
  }
  const mwApplyMatch = pathname.match(ADMIN_LIBRARY_MW_APPLY_PATH_RE)
  if (mwApplyMatch && method === "POST") {
    const payload = await parseBody(request)
    sendJson(response, 200, await applyMerriamWebsterLibraryEntry(decodeURIComponent(mwApplyMatch[1]), { name: session.username, role: session.role }, payload))
    return true
  }
  const ldoceApplyMatch = pathname.match(ADMIN_LIBRARY_LDOCE_APPLY_PATH_RE)
  if (ldoceApplyMatch && method === "POST") {
    if (normalizeRoleName(session?.role) !== "admin") { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    const payload = await parseBody(request)
    sendJson(response, 200, await applyLdoceLibraryEntry(decodeURIComponent(ldoceApplyMatch[1]), { name: session.username, role: session.role }, payload))
    return true
  }
  const oxfordApplyMatch = pathname.match(ADMIN_LIBRARY_OXFORD_APPLY_PATH_RE)
  if (oxfordApplyMatch && method === "POST") {
    if (normalizeRoleName(session?.role) !== "admin") { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    const payload = await parseBody(request)
    sendJson(response, 200, await applyOxfordLibraryEntry(decodeURIComponent(oxfordApplyMatch[1]), { name: session.username, role: session.role }, payload))
    return true
  }
  const britannicaApplyMatch = pathname.match(ADMIN_LIBRARY_BRITANNICA_APPLY_PATH_RE)
  if (britannicaApplyMatch && method === "POST") {
    if (normalizeRoleName(session?.role) !== "admin") { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    const payload = await parseBody(request)
    sendJson(response, 200, await applyBritannicaLibraryEntry(decodeURIComponent(britannicaApplyMatch[1]), { name: session.username, role: session.role }, payload))
    return true
  }
  const merriamWebsterApplyMatch = pathname.match(ADMIN_LIBRARY_MERRIAM_WEBSTER_APPLY_PATH_RE)
  if (merriamWebsterApplyMatch && method === "POST") {
    if (normalizeRoleName(session?.role) !== "admin") { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    const payload = await parseBody(request)
    sendJson(response, 200, await applyMerriamWebsterDictionaryLibraryEntry(decodeURIComponent(merriamWebsterApplyMatch[1]), { name: session.username, role: session.role }, payload))
    return true
  }

  const mediaMatch = pathname.match(ADMIN_LIBRARY_MEDIA_PATH_RE)
  if (mediaMatch) {
    if (normalizeRoleName(session?.role) !== "admin") { const error = new Error("Forbidden"); error.statusCode = 403; throw error }
    if (method !== "GET") { const error = new Error("Library media is read-only"); error.statusCode = 405; throw error }
    const asset = await getLibraryMediaAsset(decodeURIComponent(mediaMatch[1]))
    if (!asset) { const error = new Error("Library media was not found"); error.statusCode = 404; throw error }
    const stat = await fs.promises.stat(asset.filePath).catch(() => null)
    if (!stat?.isFile()) { const error = new Error("Library media file was not found"); error.statusCode = 404; throw error }
    const rangeHeader = normalizeText(request.headers.range)
    let start = 0
    let end = stat.size - 1
    let statusCode = 200
    if (rangeHeader) {
      const range = rangeHeader.match(/^bytes=(\d*)-(\d*)$/u)
      if (!range) { response.writeHead(416, { "Content-Range": `bytes */${stat.size}` }); response.end(); return true }
      if (range[1]) start = Number.parseInt(range[1], 10)
      if (range[2]) end = Number.parseInt(range[2], 10)
      else end = stat.size - 1
      if (!range[1] && range[2]) { const suffix = Number.parseInt(range[2], 10); start = Math.max(0, stat.size - suffix); end = stat.size - 1 }
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || start >= stat.size) { response.writeHead(416, { "Content-Range": `bytes */${stat.size}` }); response.end(); return true }
      end = Math.min(end, stat.size - 1)
      statusCode = 206
    }
    const headers = {
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, no-store",
      "Content-Length": String(end - start + 1),
      "Content-Type": asset.mimeType,
      "X-Content-Type-Options": "nosniff",
    }
    if (statusCode === 206) headers["Content-Range"] = `bytes ${start}-${end}/${stat.size}`
    response.writeHead(statusCode, headers)
    fs.createReadStream(asset.filePath, { start, end }).pipe(response)
    return true
  }

  const assetMatch = pathname.match(ADMIN_ASSET_PATH_RE)
  const rawAssetMatch = pathname.match(ADMIN_ASSET_RAW_PATH_RE)
  if (rawAssetMatch) {
    if (method !== "GET") {
      const error = new Error("Raw asset endpoint is read-only")
      error.statusCode = 405
      throw error
    }
    const assetKey = decodeURIComponent(rawAssetMatch[1])
    const asset = await readPortalAsset(assetKey)
    if (!asset) {
      const error = new Error("Asset not found")
      error.statusCode = 404
      throw error
    }
    const etag = `"${asset.sha256}"`
    if (request.headers["if-none-match"] === etag) {
      response.writeHead(304, {
        "Cache-Control": "private, max-age=300, stale-while-revalidate=86400",
        ETag: etag,
      })
      response.end()
      return true
    }
    response.writeHead(200, {
      "Cache-Control": "private, max-age=300, stale-while-revalidate=86400",
      "Content-Length": String(asset.content.length),
      "Content-Type": asset.mimeType,
      ETag: etag,
      "X-Content-Type-Options": "nosniff",
    })
    response.end(asset.content)
    return true
  }
  if (assetMatch) {
    const assetKey = decodeURIComponent(assetMatch[1])
    if (method === "GET") {
      const asset = await readPortalAsset(assetKey)
      if (!asset) {
        const error = new Error("Asset not found")
        error.statusCode = 404
        throw error
      }
      sendJson(response, 200, {
        ok: true,
        asset: {
          assetKey: asset.assetKey,
          kind: asset.kind,
          mimeType: asset.mimeType,
          isAnimated: asset.isAnimated,
          sha256: asset.sha256,
          dataUrl: `data:${asset.mimeType};base64,${asset.content.toString("base64")}`,
        },
      })
      return true
    }
    if (method === "PUT" || method === "POST") {
      assertCanManageSettings(rolePolicy)
      const payload = await parseBody(request)
      const result = await savePortalAsset({ ...payload, assetKey })
      sendJson(response, 200, { ok: true, asset: result })
      return true
    }
  }

  if (pathname === ADMIN_PERMISSIONS_PATH) {
    if (method === "GET") {
      await handlePermissionsGet(response, session)
      return true
    }

    if (method === "PUT") {
      await handlePermissionsPut(request, response, rolePolicy)
      return true
    }
  }

  if (pathname === ADMIN_UI_SETTINGS_PATH) {
    if (method === "GET") {
      if (!rolePolicy.canRead) {
        const error = new Error("Forbidden")
        error.statusCode = 403
        throw error
      }
      const result = readPersistedUiSettings()
      sendJson(response, 200, {
        ok: true,
        ...result,
      })
      return true
    }

    if (method === "PUT") {
      assertCanManageSettings(rolePolicy)
      const payload = await parseBody(request)
      const result = await writePersistedUiSettings(payload, session?.username)
      sendJson(response, 200, {
        ok: true,
        ...result,
      })
      return true
    }
  }

  if (method === "GET" && pathname === ADMIN_RUNTIME_HEALTH_PATH) {
    const payload = await resolveAdminRuntimeHealthPayload()
    sendJson(response, 200, payload)
    return true
  }

  if (method === "POST" && pathname === ADMIN_REDIS_PING_PATH) {
    sendJson(response, 200, await resolveAdminRedisPingPayload())
    return true
  }

  if (method === "GET" && pathname === ADMIN_BREVO_STATISTICS_PATH) {
    const days = Math.min(90, Math.max(1, Number.parseInt(url.searchParams.get("days") || "30", 10) || 30))
    const payload = await getBrevoStatistics({ days })
    sendJson(response, 200, payload)
    return true
  }

  if (method === "POST" && pathname === ADMIN_SIS_CONFIG_REPAIR_PATH) {
    assertCanManageUsers(rolePolicy)
    const snapshot = await ensureSisConfigLoaded({ refresh: true })
    const mirrorHealth = await getSisConfigMirrorHealthSnapshot()
    sendJson(response, 200, {
      ok: true,
      snapshot: {
        source: snapshot.source,
        updatedAt: snapshot.updatedAt,
        updatedBy: snapshot.updatedBy,
      },
      mirrorHealth,
    })
    return true
  }

  if (pathname === ADMIN_SERVICE_CONTROL_PATH) {
    assertCanManageUsers(rolePolicy)

    if (method === "GET") {
      const status = await getExerciseMailerServiceControlStatus()
      sendJson(response, 200, status)
      return true
    }

    if (method === "POST") {
      const payload = await parseBody(request)
      const action = normalizeLower(payload?.action || "restart")
      if (
        action !== "restart" &&
        action !== "restart-exercise-mailer" &&
        action !== "sync-and-restart" &&
        action !== "self-heal"
      ) {
        const error = new Error("Unsupported service-control action")
        error.statusCode = 400
        throw error
      }
      const result =
        action === "sync-and-restart" || action === "self-heal" ?
          await syncAndRestartExerciseMailerServiceControl()
        : await restartExerciseMailerServiceControl()
      sendJson(response, 200, result)
      return true
    }
  }

  if (method === "POST" && pathname === ADMIN_ASSIGNMENT_ANNOUNCEMENT_PREVIEW_CREATE_PATH) {
    const payload = await parseBody(request)
    const preview = createAssignmentAnnouncementPreview(payload)
    sendJson(response, 200, {
      ok: true,
      token: preview.token,
      url: buildAssignmentAnnouncementPreviewUrl(request, preview.token),
      path: `${ASSIGNMENT_ANNOUNCEMENT_PREVIEW_PATH}/${preview.token}`,
      expiresAt: new Date(preview.expiresAtMs).toISOString(),
      ttlMinutes: preview.ttlMinutes,
      assignmentTitle: preview.assignmentTitle,
      level: preview.level,
      dueAt: preview.dueAt,
    })
    return true
  }

  if (method === "GET" && pathname === ADMIN_DASHBOARD_PATH) {
    assertStoreEnabled()
    const data = await getAdminDashboardSummary()
    if (canManageUsers(rolePolicy)) {
      const parentQueue = await listQueuedAnnouncements({
        queueType: NOTIFICATION_QUEUE_TYPE_PARENT_REPORT,
        includeSent: false,
        take: 10,
      })
      data.parentReportQueue = {
        total: parentQueue.total,
        hasMore: parentQueue.hasMore,
        items: parentQueue.items,
      }
      data.analyticsOptOutAlerts = await listAnalyticsOptOutAlerts({ take: 20 })
    }
    sendJson(response, 200, data)
    return true
  }

  if (pathname === ADMIN_ASSIGNMENT_TEMPLATES_PATH) {
    assertStoreEnabled()

    if (method === "GET") {
      const items = await listAssignmentTemplates({
        query: url.searchParams.get("q") || "",
        level: url.searchParams.get("level") || "",
        take: url.searchParams.get("take") || "250",
        currentWeek: resolveBoolean(url.searchParams.get("currentWeek"), false),
      })
      sendJson(response, 200, {
        ok: true,
        total: items.length,
        items,
      })
      return true
    }

    if (method === "POST") {
      const payload = await parseBody(request)
      const result = await saveAssignmentTemplate(payload, {
        updatedByUsername: normalizeText(session?.username),
      })
      let creationNotifications = null
      if (!normalizeText(payload?.id) && result?.item?.id) {
        try {
          creationNotifications = await dispatchAssignmentCreated(result.item.id)
        } catch (error) {
          creationNotifications = {
            ok: false,
            error: normalizeText(error?.message || error) || "Assignment email dispatch failed",
          }
        }
      }
      sendJson(response, 200, {
        ok: true,
        ...result,
        creationNotifications,
      })
      return true
    }
  }

  if (method === "POST" && pathname === ADMIN_ASSIGNMENT_TEMPLATES_IMPORT_PATH) {
    assertStoreEnabled()
    const payload = await parseBody(request)
    const result = await importAssignmentTemplates(payload, {
      updatedByUsername: normalizeText(session?.username),
    })
    sendJson(response, 200, {
      ok: true,
      ...result,
    })
    return true
  }

  const assignmentTemplateMatch = pathname.match(ADMIN_ASSIGNMENT_TEMPLATE_PATH_RE)
  if (assignmentTemplateMatch) {
    assertStoreEnabled()
    const templateId = decodeURIComponent(assignmentTemplateMatch[1])

    if (method === "GET") {
      const item = await getAssignmentTemplateById(templateId)
      if (!item) {
        const error = new Error("Assignment template not found")
        error.statusCode = 404
        throw error
      }
      sendJson(response, 200, {
        ok: true,
        item,
      })
      return true
    }

    if (method === "PUT") {
      const payload = await parseBody(request)
      const result = await saveAssignmentTemplate(
        {
          ...payload,
          id: templateId,
        },
        {
          templateId,
          updatedByUsername: normalizeText(session?.username),
        }
      )
      sendJson(response, 200, {
        ok: true,
        ...result,
      })
      return true
    }

    if (method === "DELETE") {
      const result = await deleteAssignmentTemplateById(templateId)
      sendJson(response, 200, {
        ok: true,
        ...result,
      })
      return true
    }
  }

  if (method === "GET" && pathname === ADMIN_POINTS_SUMMARY_PATH) {
    assertStoreEnabled()
    const data = await getSchoolPointsYtdSummary({
      startDate: url.searchParams.get("startDate") || "",
      endDate: url.searchParams.get("endDate") || "",
    })
    sendJson(response, 200, data)
    return true
  }

  if (method === "GET" && pathname === ADMIN_POINTS_STUDENTS_PATH) {
    assertStoreEnabled()
    const data = await listStudentPointsSnapshots({
      query: url.searchParams.get("q") || "",
      level: url.searchParams.get("level") || "",
      take: url.searchParams.get("take") || "250",
      sortField: url.searchParams.get("sortField") || "totalPoints",
      sortDir: url.searchParams.get("sortDir") || "desc",
    })
    sendJson(response, 200, data)
    return true
  }

  if (method === "GET" && pathname === ADMIN_POINTS_LEDGER_PATH) {
    assertStoreEnabled()
    const studentRefId = normalizeText(url.searchParams.get("studentRefId") || "")
    if (!studentRefId) {
      const error = new Error("studentRefId is required")
      error.statusCode = 400
      throw error
    }
    const data = await listStudentPointsLedger(studentRefId, {
      take: url.searchParams.get("take") || "200",
      startDate: url.searchParams.get("startDate") || "",
      endDate: url.searchParams.get("endDate") || "",
    })
    sendJson(response, 200, data)
    return true
  }

  if (method === "POST" && pathname === ADMIN_POINTS_ADJUSTMENTS_PATH) {
    assertStoreEnabled()
    const payload = await parseBody(request)
    const studentRefId = normalizeText(payload?.studentRefId)
    if (!studentRefId) {
      const error = new Error("studentRefId is required")
      error.statusCode = 400
      throw error
    }
    const adjustment = await createStudentPointsAdjustment(studentRefId, payload, {
      adjustedByUsername: normalizeText(session?.username),
    })
    sendJson(response, 200, {
      ok: true,
      item: adjustment,
    })
    return true
  }

  const adminPointsStudentMatch = pathname.match(ADMIN_POINTS_STUDENT_PATH_RE)
  if (adminPointsStudentMatch && method === "PUT") {
    assertStoreEnabled()
    const studentRefId = decodeURIComponent(adminPointsStudentMatch[1])
    const payload = await parseBody(request)
    const result = await setStudentPointsTotal(studentRefId, payload, {
      adjustedByUsername: normalizeText(session?.username),
    })
    sendJson(response, 200, {
      ok: true,
      ...result,
    })
    return true
  }

  if (method === "GET" && pathname === ADMIN_QUEUE_HUB_PATH) {
    assertCanManageUsers(rolePolicy)
    const payload = await buildQueueHubPayload({
      compact: url.searchParams.get("mode") === "compact",
    })
    sendJson(response, 200, payload)
    return true
  }

  const vocabularyHelpResolveMatch = pathname.match(ADMIN_NEWS_VOCABULARY_HELP_RESOLVE_PATH_RE)
  if (method === "POST" && vocabularyHelpResolveMatch) {
    assertCanManageUsers(rolePolicy)
    const requestId = decodeURIComponent(vocabularyHelpResolveMatch[1])
    const result = await resolveStudentNewsVocabularyHelpRequest(requestId, normalizeText(session?.username))
    sendJson(response, 200, result)
    return true
  }

  const vocabularyHelpOverrideMatch = pathname.match(ADMIN_NEWS_VOCABULARY_HELP_OVERRIDE_PATH_RE)
  if (method === "POST" && vocabularyHelpOverrideMatch) {
    assertCanManageUsers(rolePolicy)
    const requestId = decodeURIComponent(vocabularyHelpOverrideMatch[1])
    const payload = await parseBody(request)
    const result = await approveStudentNewsVocabularyOverride(
      requestId,
      normalizeText(session?.username),
      payload?.syllabication,
    )
    sendJson(response, 200, result)
    return true
  }

  if (method === "GET" && pathname === ADMIN_NEWS_REPORTS_PATH) {
    assertStoreEnabled()
    const data = await listStudentNewsReportsForReview({
      status: url.searchParams.get("status") || "submitted",
      level: url.searchParams.get("level") || "",
      studentRefId: url.searchParams.get("studentRefId") || "",
      dateFrom: url.searchParams.get("dateFrom") || "",
      dateTo: url.searchParams.get("dateTo") || "",
      query: url.searchParams.get("q") || "",
      take: url.searchParams.get("take") || "200",
    })
    sendJson(response, 200, {
      ...data,
      weeklyMinimumReports: getWeeklyMinimumReportsSync(),
    })
    return true
  }

  if (method === "POST" && pathname === ADMIN_NEWS_REPORTS_BULK_PATH) {
    assertStoreEnabled()
    assertCanManageUsers(rolePolicy)
    const payload = await parseBody(request)
    const result = await reviewStudentNewsReportsBulk(payload, {
      reviewedByUsername: normalizeText(session?.username),
    })
    sendJson(response, 200, {
      ok: true,
      ...result,
    })
    return true
  }

  const newsReportMatch = pathname.match(ADMIN_NEWS_REPORT_PATH_RE)
  if (newsReportMatch && method === "POST") {
    assertStoreEnabled()
    assertCanManageUsers(rolePolicy)
    const reportId = decodeURIComponent(newsReportMatch[1])
    const payload = await parseBody(request)
    const result = await reviewStudentNewsReport(reportId, payload, {
      reviewedByUsername: normalizeText(session?.username),
    })
    sendJson(response, 200, {
      ok: true,
      ...result,
    })
    return true
  }

  if (method === "GET" && pathname === ADMIN_EXERCISE_TITLES_PATH) {
    assertStoreEnabled()
    const result = await listExerciseTitles({
      query: url.searchParams.get("q") || "",
      take: url.searchParams.get("take") || "200",
    })
    sendJson(response, 200, result)
    return true
  }

  if (method === "GET" && pathname === ADMIN_INCOMING_EXERCISE_RESULTS_PATH) {
    const statusesParam = normalizeText(url.searchParams.get("statuses"))
    const statuses = statusesParam
      ? statusesParam
          .split(",")
          .map((entry) => normalizeText(entry))
          .filter(Boolean)
      : []

    const listed = await listIncomingExerciseResults({
      statuses,
      take: url.searchParams.get("take") || "50",
      showAll: resolveBoolean(url.searchParams.get("showAll"), false),
      query: url.searchParams.get("q") || "",
    })

    sendJson(response, 200, {
      ok: true,
      ...listed,
    })
    return true
  }

  if (method === "POST" && pathname === ADMIN_INCOMING_EXERCISE_RESULTS_PATH) {
    assertCanManageUsers(rolePolicy)
    const payload = await parseBody(request)
    const action = normalizeLower(payload?.action)
    const incomingResultId = normalizeText(payload?.incomingResultId)
    const reviewedByUsername = normalizeText(session?.username)
    const notes =
      Object.prototype.hasOwnProperty.call(payload || {}, "notes")
        ? normalizeText(payload?.notes)
        : undefined
    const reviewPatch =
      notes === undefined
        ? { reviewedByUsername }
        : { reviewedByUsername, notes }

    if (action === "save-temp" || action === "temporary" || action === "temp") {
      const item = await setIncomingExerciseResultStatus(
        incomingResultId,
        INCOMING_EXERCISE_RESULT_STATUS_TEMPORARY,
        reviewPatch
      )
      sendJson(response, 200, { ok: true, action: "save-temp", item })
      return true
    }

    if (action === "archive") {
      const item = await setIncomingExerciseResultStatus(
        incomingResultId,
        INCOMING_EXERCISE_RESULT_STATUS_ARCHIVED,
        reviewPatch
      )
      sendJson(response, 200, { ok: true, action: "archive", item })
      return true
    }

    if (action === "requeue") {
      const item = await setIncomingExerciseResultStatus(
        incomingResultId,
        INCOMING_EXERCISE_RESULT_STATUS_QUEUED,
        reviewPatch
      )
      sendJson(response, 200, { ok: true, action: "requeue", item })
      return true
    }

    if (action === "delete") {
      const result = await deleteIncomingExerciseResultById(incomingResultId)
      sendJson(response, 200, { ok: true, action: "delete", ...result })
      return true
    }

    if (action === "match" || action === "resolve") {
      const studentRefId = normalizeText(payload?.studentRefId)
      if (!studentRefId) {
        const error = new Error("studentRefId is required")
        error.statusCode = 400
        throw error
      }
      const resolved = await resolveIncomingExerciseResultToStudent(incomingResultId, studentRefId, {
        ...reviewPatch,
      })
      sendJson(response, 200, { ok: true, action: "match", ...resolved })
      return true
    }

    if (action === "create-account") {
      const incoming = await getIncomingExerciseResultById(incomingResultId)
      const fallbackEaglesId = normalizeText(incoming?.submittedEaglesId)
      const requestedEaglesId = normalizeText(payload?.eaglesId || fallbackEaglesId)
      const eaglesId = requestedEaglesId && requestedEaglesId !== "(not provided)" ? requestedEaglesId : ""
      if (!eaglesId) {
        const error = new Error("eaglesId is required to create account")
        error.statusCode = 400
        throw error
      }

      const studentEmail = normalizeText(payload?.email || incoming?.submittedEmail)
      const fullName = normalizeText(payload?.fullName)
      const saved = await saveStudent({
        eaglesId,
        email: studentEmail,
        profile: {
          sourceFormId: "incoming-exercise-result",
          sourceUrl: "exercise-submission",
          fullName,
          studentEmail: studentEmail,
        },
      })

      const targetStudentRefId = normalizeText(saved?.student?.id)
      if (!targetStudentRefId) {
        const error = new Error("Unable to create or update student account")
        error.statusCode = 500
        throw error
      }

      const resolved = await resolveIncomingExerciseResultToStudent(incomingResultId, targetStudentRefId, {
        ...reviewPatch,
      })

      sendJson(response, 200, {
        ok: true,
        action: "create-account",
        student: saved.student,
        ...resolved,
      })
      return true
    }

    {
      const error = new Error("Unsupported incoming exercise-result action")
      error.statusCode = 400
      throw error
    }
  }

  if (method === "GET" && pathname === ADMIN_NOTIFY_BATCH_STATUS_PATH) {
    const queueType = normalizeQueueType(url.searchParams.get("queueType") || NOTIFICATION_QUEUE_TYPE_PARENT_REPORT)
    const take = Math.max(1, Math.min(Number.parseInt(String(url.searchParams.get("take") || "10"), 10) || 10, 1000))
    const showAll = resolveBoolean(url.searchParams.get("showAll"), false)
    const statusesParam = normalizeText(url.searchParams.get("statuses"))
    const statuses = statusesParam
      ? statusesParam
          .split(",")
          .map((entry) => normalizeText(entry))
          .filter(Boolean)
      : []
    const listed = await listQueuedAnnouncements({
      queueType,
      includeSent: showAll,
      statuses,
      take,
    })
    const status = await getEmailBatchQueueStatus(queueType)
    sendJson(response, 200, {
      ok: true,
      queueType,
      showAll,
      total: listed.total,
      hasMore: listed.hasMore,
      items: listed.items,
      ...status,
    })
    return true
  }

  if (method === "GET" && pathname === ADMIN_ASSIGNMENT_REMINDER_ENGAGEMENT_PATH) {
    assertCanManageUsers(rolePolicy)
    assertStoreEnabled()
    const take = Math.max(1, Math.min(Number.parseInt(String(url.searchParams.get("take") || "200"), 10) || 200, 1000))
    const prisma = await getSharedPrismaClient()
    const items = prisma?.assignmentReminderEngagement
      ? await prisma.assignmentReminderEngagement.findMany({
          where: {
            sentAt: { not: null },
            OR: [{ actionCompletedAt: null }, { actionCompletedAt: { gte: engagementRetentionCutoff() } }],
          },
          orderBy: { queuedAt: "desc" },
          take,
          include: { dispatch: true },
        })
      : []
    const visibleItems = items.filter((item) => isEngagementVisible({
      sentAt: item.sentAt,
      completedAt: item.actionCompletedAt,
    }))
    const assignmentBatchIds = Array.from(new Set(visibleItems.map((item) => normalizeText(item.dispatch?.queueId)).filter(Boolean)))
    const assignmentRecipientEmails = Array.from(new Set(visibleItems.map((item) => normalizeLower(item.recipientEmail)).filter(Boolean)))
    const assignmentTemplateIds = Array.from(new Set(visibleItems.map((item) => normalizeText(item.dispatch?.assignmentTemplateId)).filter(Boolean)))
    const assignmentTemplates = prisma?.assignmentTemplate && assignmentTemplateIds.length
      ? await prisma.assignmentTemplate.findMany({
          where: { id: { in: assignmentTemplateIds } },
          select: { id: true, assignmentTitle: true, weekNumber: true, assignedAt: true, dueAt: true },
        })
      : []
    const assignmentTemplateById = new Map(assignmentTemplates.map((template) => [template.id, template]))
    const brevoDeliveries = prisma?.brevoEmailDelivery && assignmentBatchIds.length && assignmentRecipientEmails.length
      ? await prisma.brevoEmailDelivery.findMany({
          where: {
            batchId: { in: assignmentBatchIds },
            recipientEmail: { in: assignmentRecipientEmails },
          },
          orderBy: { sentAt: "asc" },
        })
      : []
    const brevoDeliveryByAssignment = new Map()
    for (const delivery of brevoDeliveries) {
      const key = `${normalizeText(delivery.batchId)}|${normalizeLower(delivery.recipientEmail)}`
      brevoDeliveryByAssignment.set(key, mergeBrevoEngagementDelivery(brevoDeliveryByAssignment.get(key), delivery))
    }
    const studentIds = Array.from(new Set(visibleItems.map((item) => normalizeText(item.dispatch?.studentRefId)).filter(Boolean)))
    const students = prisma?.student && studentIds.length
      ? await prisma.student.findMany({
          where: { id: { in: studentIds } },
          select: {
            id: true,
            eaglesId: true,
            profile: { select: { englishName: true, currentGrade: true, parentsId: true, familyId: true } },
          },
        })
      : []
    const studentIdentityByRef = new Map(students.map((student) => [student.id, {
      eaglesId: normalizeText(student.eaglesId),
      parentsId: normalizeText(student.profile?.parentsId),
      englishName: normalizeText(student.profile?.englishName),
      level: normalizeText(student.profile?.currentGrade),
      familyId: normalizeText(student.profile?.familyId || student.profile?.parentsId),
    }]))
    sendJson(response, 200, {
      ok: true,
      total: visibleItems.length,
      items: visibleItems.map((item) => ({
        id: item.id,
        audience: item.audience,
        recipientEmail: item.recipientEmail,
        actionUrl: item.actionUrl,
        queuedAt: item.queuedAt?.toISOString?.() || "",
        sentAt: item.sentAt?.toISOString?.() || "",
        deliveredAt: item.deliveredAt?.toISOString?.() || "",
        openedAt: item.openedAt?.toISOString?.() || "",
        clickedAt: item.clickedAt?.toISOString?.() || "",
        actionCompletedAt: item.actionCompletedAt?.toISOString?.() || "",
        brevoDelivery: (() => {
          const delivery = brevoDeliveryByAssignment.get(
            `${normalizeText(item.dispatch?.queueId)}|${normalizeLower(item.recipientEmail)}`,
          )
          if (!delivery) return null
          return {
            providerMessageId: delivery.providerMessageId,
            batchId: delivery.batchId,
            queueType: delivery.queueType,
            queuedAt: delivery.queuedAt?.toISOString?.() || "",
            sentAt: delivery.sentAt?.toISOString?.() || "",
            deliveredAt: delivery.deliveredAt?.toISOString?.() || "",
            proxyLoadedAt: delivery.proxyLoadedAt?.toISOString?.() || "",
            firstOpenedAt: delivery.firstOpenedAt?.toISOString?.() || "",
            uniqueOpenedAt: delivery.uniqueOpenedAt?.toISOString?.() || "",
            openedAt: delivery.openedAt?.toISOString?.() || "",
            clickedAt: delivery.clickedAt?.toISOString?.() || "",
            deferredAt: delivery.deferredAt?.toISOString?.() || "",
            errorAt: delivery.errorAt?.toISOString?.() || "",
            invalidAt: delivery.invalidAt?.toISOString?.() || "",
            blockedAt: delivery.blockedAt?.toISOString?.() || "",
            softBouncedAt: delivery.softBouncedAt?.toISOString?.() || "",
            hardBouncedAt: (delivery.hardBouncedAt || delivery.bouncedAt)?.toISOString?.() || "",
            complainedAt: delivery.complainedAt?.toISOString?.() || "",
            unsubscribedAt: delivery.unsubscribedAt?.toISOString?.() || "",
          }
        })(),
        dispatch: {
          assignmentTemplateId: item.dispatch?.assignmentTemplateId || "",
          studentRefId: item.dispatch?.studentRefId || "",
          ...(studentIdentityByRef.get(normalizeText(item.dispatch?.studentRefId)) || {}),
          weekNumber: (() => {
            const template = assignmentTemplateById.get(normalizeText(item.dispatch?.assignmentTemplateId))
            const match = String(template?.assignmentTitle || "").match(/\bweek\s*(\d{1,2})\b/i)
            if (match) return Number.parseInt(match[1], 10)
            const persisted = Number.parseInt(String(template?.weekNumber || ""), 10)
            return Number.isInteger(persisted) ? persisted : null
          })(),
          assignedAt: assignmentTemplateById.get(normalizeText(item.dispatch?.assignmentTemplateId))?.assignedAt || "",
          dueAt: assignmentTemplateById.get(normalizeText(item.dispatch?.assignmentTemplateId))?.dueAt || "",
          reminderKind: item.dispatch?.reminderKind || "",
          localDate: item.dispatch?.localDate || "",
          status: item.dispatch?.status || "",
        },
      })),
    })
    return true
  }

  if (method === "POST" && pathname === ADMIN_NOTIFY_BATCH_STATUS_PATH) {
    assertCanManageUsers(rolePolicy)
    const payload = await parseBody(request)
    const action = normalizeLower(payload?.action)
    const queueId = normalizeText(payload?.queueId)
    const queueType = normalizeQueueType(payload?.queueType || NOTIFICATION_QUEUE_TYPE_PARENT_REPORT)

    if (action === "sendall" || action === "send-all" || action === "sendselected" || action === "send-selected") {
      const queueIds = Array.isArray(payload?.queueIds) ? payload.queueIds : []
      const result = await sendAllQueuedAnnouncements({
        queueType,
        reviewedByUsername: normalizeText(session?.username),
        queueIds,
      })
      sendJson(response, 200, result)
      return true
    }

    if (action === "hold") {
      const updated = await updateQueuedAnnouncement(
        queueId,
        {
          status: NOTIFICATION_QUEUE_STATUS_HOLD,
        },
        { reviewedByUsername: normalizeText(session?.username) }
      )
      sendJson(response, 200, { ok: true, action: "hold", item: updated })
      return true
    }

    if (action === "delete") {
      const result = await deleteQueuedAnnouncement(queueId)
      sendJson(response, 200, { ok: true, action: "delete", ...result })
      return true
    }

    if (action === "unqueue") {
      const result = await unqueueQueuedAnnouncement(queueId, {
        returnedByUsername: normalizeText(session?.username),
      })
      sendJson(response, 200, { ok: true, action: "unqueue", ...result })
      return true
    }

    if (action === "requeue") {
      const scheduledAt = nextWeekendBatchDispatchAt(new Date())
      const updated = await updateQueuedAnnouncement(
        queueId,
        {
          status: NOTIFICATION_QUEUE_STATUS_QUEUED,
          scheduledFor: scheduledAt ? scheduledAt.toISOString() : "",
          sentAt: "",
          lastError: "",
        },
        { reviewedByUsername: normalizeText(session?.username) }
      )
      sendJson(response, 200, { ok: true, action: "requeue", item: updated })
      return true
    }

    if (action === "edit") {
      const recipientInput = Array.isArray(payload?.recipients)
        ? payload.recipients
        : normalizeText(payload?.recipients)
            .split(",")
            .map((entry) => normalizeText(entry))
            .filter(Boolean)
      const updated = await updateQueuedAnnouncement(
        queueId,
        {
          assignmentTitle: payload?.assignmentTitle,
          exerciseTitle: payload?.exerciseTitle,
          dueAt: payload?.dueAt,
          level: payload?.level,
          message: payload?.message,
          recipients: recipientInput,
          status: payload?.status || NOTIFICATION_QUEUE_STATUS_QUEUED,
          payloadJson:
            payload?.payloadJson && typeof payload.payloadJson === "object"
              ? payload.payloadJson
              : undefined,
        },
        { reviewedByUsername: normalizeText(session?.username) }
      )
      sendJson(response, 200, { ok: true, action: "edit", item: updated })
      return true
    }

    {
      const error = new Error("Unsupported batch action")
      error.statusCode = 400
      throw error
    }
  }

  if (method === "GET" && pathname === ADMIN_PROFILE_SUBMISSIONS_PATH) {
    assertCanManageUsers(rolePolicy)
    const statusesParam = normalizeText(url.searchParams.get("statuses"))
    const statuses = statusesParam
      ? statusesParam.split(",").map((entry) => normalizeText(entry)).filter(Boolean)
      : [PARENT_PROFILE_QUEUE_STATUS_SUBMITTED]
    const submissions = await listParentProfileSubmissions({
      statuses,
      take: url.searchParams.get("take") || "50",
    })
    sendJson(response, 200, {
      ok: true,
      total: submissions.length,
      items: submissions,
    })
    return true
  }

  const profileSubmissionMatch = pathname.match(ADMIN_PROFILE_SUBMISSION_PATH_RE)
  if (profileSubmissionMatch && method === "PUT") {
    assertCanManageUsers(rolePolicy)
    const submissionId = decodeURIComponent(profileSubmissionMatch[1])
    const payload = await parseBody(request)
    const adminPatch = normalizeParentProfilePatch(payload?.patch || payload?.draftPayloadJson || {})
    const updated = await updateParentProfileSubmissionById(submissionId, {
      adminEditedPayloadJson: adminPatch,
      reviewedByUsername: normalizeText(session?.username),
      reviewedAt: nowIso(),
    })
    if (!updated) {
      const error = new Error("Profile submission not found")
      error.statusCode = 404
      throw error
    }
    sendJson(response, 200, {
      ok: true,
      item: updated,
    })
    return true
  }

  if (profileSubmissionMatch && method === "POST") {
    assertCanManageUsers(rolePolicy)
    const submissionId = decodeURIComponent(profileSubmissionMatch[1])
    const payload = await parseBody(request)
    const action = normalizeLower(payload?.action)
    const submission = await getParentProfileSubmissionById(submissionId)
    if (!submission) {
      const error = new Error("Profile submission not found")
      error.statusCode = 404
      throw error
    }

    if (action !== "approve" && action !== "reject") {
      const error = new Error("Unsupported profile submission action")
      error.statusCode = 400
      throw error
    }
    const currentStatus = normalizeLower(submission.status)
    const decisionStatus = action === "approve"
      ? PARENT_PROFILE_QUEUE_STATUS_APPROVED
      : PARENT_PROFILE_QUEUE_STATUS_REJECTED
    if (currentStatus === decisionStatus) {
      sendJson(response, 200, { ok: true, action, item: submission, alreadyReviewed: true })
      return true
    }
    if (currentStatus !== PARENT_PROFILE_QUEUE_STATUS_SUBMITTED) {
      sendJson(response, 409, {
        ok: false,
        error: "Profile submission has already been reviewed or is not submitted",
        item: submission,
      })
      return true
    }

    if (action === "reject") {
      const rejectionReason = normalizeText(payload?.rejectionReason || payload?.reason)
      if (!rejectionReason) {
        const error = new Error("A rejection reason is required")
        error.statusCode = 400
        throw error
      }
      const updated = await updateParentProfileSubmissionById(submissionId, {
        status: PARENT_PROFILE_QUEUE_STATUS_REJECTED,
        rejectionReason,
        reviewedByUsername: normalizeText(session?.username),
        reviewedAt: nowIso(),
      })
      sendJson(response, 200, { ok: true, action: "reject", item: updated })
      return true
    }

    if (action === "approve") {
      const patchSource =
        submission.adminEditedPayloadJson && typeof submission.adminEditedPayloadJson === "object"
          ? submission.adminEditedPayloadJson
          : submission.draftPayloadJson
      const mergedPatch = normalizeParentProfilePatch(patchSource)
      const lockedFields = await listParentProfileFieldLocks(submission.studentRefId)
      const blockedFields = Object.keys(mergedPatch).filter((fieldKey) => lockedFields.includes(fieldKey))
      if (blockedFields.length) {
        const updated = await updateParentProfileSubmissionById(submissionId, {
          failurePoint: "lock-conflict",
          rejectionReason: `Locked fields: ${blockedFields.join(", ")}`,
          reviewedByUsername: normalizeText(session?.username),
          reviewedAt: nowIso(),
        })
        const error = new Error("Submission includes locked fields")
        error.statusCode = 409
        sendJson(response, 409, { ok: false, error: error.message, item: updated })
        return true
      }

      const writablePatch = {}
      Object.entries(mergedPatch).forEach(([key, value]) => {
        if (PARENT_PROFILE_IMMUTABLE_FIELDS.has(key)) return
        if (lockedFields.includes(key)) return
        if (!PARENT_PROFILE_EDITABLE_FIELDS.has(key)) return
        writablePatch[key] = value
      })

      try {
        const prisma = await getSharedPrismaClient()
        if (!prisma || !prisma.studentProfile) {
          const error = new Error("Student profile persistence unavailable")
          error.statusCode = 503
          throw error
        }
        const hasStudentEmail = Object.prototype.hasOwnProperty.call(writablePatch, "studentEmail")
        if (hasStudentEmail) {
          const studentEmail = normalizeLower(writablePatch.studentEmail)
          if (studentEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(studentEmail)) {
            const error = new Error("Student email is invalid")
            error.statusCode = 400
            throw error
          }
          writablePatch.studentEmail = studentEmail
        }
        const persistProfile = async (tx) => {
          const existing = await tx.studentProfile.findUnique({
            where: { studentRefId: submission.studentRefId },
          })
          const profileDiff = buildProfileDiffSnapshot(existing || {}, writablePatch)
          const updateData = { ...writablePatch }
          delete updateData.signatureAgreed
          updateData.normalizedFormPayload = {
            ...(existing?.normalizedFormPayload && typeof existing.normalizedFormPayload === "object"
              ? existing.normalizedFormPayload
              : {}),
            ...writablePatch,
          }
          updateData.rawFormPayload = {
            ...(existing?.rawFormPayload && typeof existing.rawFormPayload === "object" ? existing.rawFormPayload : {}),
            ...writablePatch,
          }
          let savedProfile
          if (!existing) {
            savedProfile = await tx.studentProfile.create({
              data: {
                studentRefId: submission.studentRefId,
                sourceFormId: "parent-portal",
                sourceUrl: "parent-portal",
                ...updateData,
              },
            })
          } else {
            savedProfile = await tx.studentProfile.update({
              where: { studentRefId: submission.studentRefId },
              data: updateData,
            })
          }
          let updatedStudent = null
          if (hasStudentEmail) {
            updatedStudent = await tx.student.update({
              where: { id: submission.studentRefId },
              data: { email: writablePatch.studentEmail || null },
            })
            if (isMoodleProvisioningEnabled()) {
              await queueStudentProvisioning(tx, {
                student: updatedStudent,
                profile: savedProfile,
                previousLevel: existing?.currentGrade,
              })
            }
          }
          return profileDiff
        }
        if (hasStudentEmail && typeof prisma.$transaction !== "function") {
          const error = new Error("Student profile transaction support is unavailable")
          error.statusCode = 503
          throw error
        }
        const diffPayload = hasStudentEmail
          ? await prisma.$transaction(persistProfile)
          : await persistProfile(prisma)
        const updated = await updateParentProfileSubmissionById(submissionId, {
          status: PARENT_PROFILE_QUEUE_STATUS_APPROVED,
          failurePoint: "",
          rejectionReason: "",
          diffPayloadJson: diffPayload,
          reviewedByUsername: normalizeText(session?.username),
          reviewedAt: nowIso(),
        })
        sendJson(response, 200, { ok: true, action: "approve", item: updated })
        return true
      } catch (error) {
        await updateParentProfileSubmissionById(submissionId, {
          failurePoint: "merge-write",
          rejectionReason: normalizeText(error?.message || error),
          reviewedByUsername: normalizeText(session?.username),
          reviewedAt: nowIso(),
        })
        throw error
      }
    }
  }

  if (method === "POST" && pathname === ADMIN_NOTIFY_EMAIL_PATH) {
    const payload = await parseBody(request)
    const deliveryMode = normalizeDeliveryMode(payload?.deliveryMode)
    const queueType = normalizeQueueType(payload?.queueType || NOTIFICATION_QUEUE_TYPE_ANNOUNCEMENT)
    if (!rolePolicy.canWrite) {
      const error = new Error("Forbidden")
      error.statusCode = 403
      throw error
    }
    const result =
      deliveryMode === "weekend-batch"
        ? await queueAnnouncementEmail(payload, { queuedByUsername: normalizeText(session?.username) })
        : await enqueueAsyncSideEffectJob(
            ASYNC_SIDE_EFFECT_JOB_TYPE_ANNOUNCEMENT_EMAIL,
            {
              queueType,
              reviewedByUsername: normalizeText(session?.username),
              announcementPayload: payload,
            },
            { dedupeKey: "" }
          ).then((job) => ({
            ok: true,
            queued: true,
            deliveryMode: "immediate",
            queueId: job.id,
            scheduledFor: job.availableAt,
            queueSize: 1,
          }))
    sendJson(response, 200, result)
    return true
  }

  if (method === "POST" && pathname === ADMIN_EXPORT_XLSX_PATH) {
    const payload = await parseBody(request)
    const exportBundle = buildXlsxFromPayload(payload)
    sendXlsx(response, exportBundle.filename, exportBundle.buffer)
    return true
  }

  if (method === "GET" && pathname === `${ADMIN_STUDENTS_PREFIX}/import-template.xlsx`) {
    if (!fs.existsSync(ADMIN_IMPORT_TEMPLATE_PATH)) {
      const error = new Error("Import template not found")
      error.statusCode = 404
      throw error
    }
    const fileBuffer = fs.readFileSync(ADMIN_IMPORT_TEMPLATE_PATH)
    sendXlsx(response, "student-import-template.xlsx", fileBuffer)
    return true
  }

  if ((method === "GET" || method === "POST") && (pathname === `${ADMIN_STUDENTS_PREFIX}/moodle-import.xlsx` || pathname === `${ADMIN_STUDENTS_PREFIX}/moodle-import.csv`)) {
    assertStoreEnabled()
    assertCanManageUsers(rolePolicy)
    let fallbackPassword = ""
    if (method === "POST") {
      const payload = await parseBody(request)
      if (!payload || typeof payload !== "object" || Array.isArray(payload) || Object.keys(payload).some((key) => key !== "fallbackPassword")) {
        throw Object.assign(new Error("Moodle export accepts only a fallbackPassword field"), { statusCode: 400 })
      }
      if (typeof payload.fallbackPassword !== "string" || !payload.fallbackPassword.trim() || payload.fallbackPassword.length > 256) {
        throw Object.assign(new Error("fallbackPassword must be a non-empty password of at most 256 characters"), { statusCode: 400 })
      }
      fallbackPassword = payload.fallbackPassword
    }
    const allowIncomplete = url.searchParams.get("allowIncomplete") === "1"
    if (url.searchParams.has("allowIncomplete") &&
        (method !== "GET" || !allowIncomplete || process.env.NODE_ENV !== "test" || !pathname.endsWith(".csv"))) {
      throw Object.assign(new Error("Incomplete Moodle roster export is available only as a test CSV diagnostic"), { statusCode: 403 })
    }
    const roster = await listEnrollmentRoster({ take: 1000, includeUnenrolled: false, includeMoodlePassword: true })
    if (roster.items.length >= 1000) {
      throw Object.assign(new Error("Current SIS roster exceeds the 1,000-row Moodle export limit"), { statusCode: 413 })
    }
    const students = roster.items.filter((entry) => entry.currentEnrollment?.status === "active")
    const exported = buildMoodleRosterExport(students, { allowIncomplete, fallbackPassword })
    response.setHeader("X-Moodle-Roster-Excluded-Rows", String(exported.diagnostics.incompleteRows))
    response.setHeader("X-Moodle-Roster-Issue-Counts", JSON.stringify(exported.diagnostics.issueCounts))
    if (pathname.endsWith(".csv")) {
      if (allowIncomplete) {
        response.setHeader("X-Moodle-Roster-Export-Mode", "test-diagnostic-incomplete")
        response.setHeader("X-Moodle-Roster-Export-Diagnostics", JSON.stringify(exported.diagnostics))
        sendCsv(response, "moodle-test-roster-diagnostic-do-not-import.csv", exported.csv)
      } else {
        const suffix = exported.diagnostics.incompleteRows ? `-${exported.diagnostics.incompleteRows}-rows-excluded` : ""
        sendCsv(response, `moodle-current-students${suffix}.csv`, exported.csv)
      }
    } else {
      const suffix = exported.diagnostics.incompleteRows ? `-${exported.diagnostics.incompleteRows}-rows-excluded` : ""
      sendXlsx(response, `moodle-current-students${suffix}.xlsx`, exported.workbook)
    }
    return true
  }

  if (method === "GET" && pathname === `${ADMIN_STUDENTS_PREFIX}/moodle-fixes.xlsx`) {
    assertStoreEnabled()
    assertCanManageUsers(rolePolicy)
    const roster = await listEnrollmentRoster({ take: 1000, includeUnenrolled: false })
    if (roster.items.length >= 1000) {
      throw Object.assign(new Error("Current SIS roster exceeds the 1,000-row Moodle correction export limit"), { statusCode: 413 })
    }
    const students = roster.items.filter((entry) => entry.currentEnrollment?.status === "active")
    const exported = buildMoodleRosterCorrectionExport(students)
    sendXlsx(response, "moodle-student-corrections.xlsx", exported.workbook)
    return true
  }

  if (method === "GET" && pathname === `${ADMIN_API_PREFIX}/filters`) {
    assertStoreEnabled()
    const data = await listLevelAndSchoolFilters()
    sendJson(response, 200, data)
    return true
  }

  if (method === "GET" && pathname === ADMIN_NEXT_STUDENT_NUMBER_PATH) {
    assertStoreEnabled()
    const data = await getNextStudentNumber()
    sendJson(response, 200, data)
    return true
  }

  if (method === "GET" && pathname === `${ADMIN_ENROLLMENT_PREFIX}/students`) {
    assertStoreEnabled()
    const data = await listEnrollmentRoster({
      query: url.searchParams.get("q") || "",
      level: url.searchParams.get("level") || "",
      includeUnenrolled: resolveBoolean(url.searchParams.get("includeUnenrolled"), false),
      take: url.searchParams.get("take") || "500",
    })
    sendJson(response, 200, {
      ok: true,
      ...data,
      reasons: [...STUDENT_UNENROLLMENT_REASONS],
      unenrolledOnlyValue: ENROLLMENT_LEVEL_FILTER_UNENROLLED_ONLY,
    })
    return true
  }

  if (method === "GET" && pathname === ADMIN_STUDENTS_PREFIX) {
    assertStoreEnabled()
    const data = await listStudents({
      query: url.searchParams.get("q") || "",
      level: url.searchParams.get("level") || "",
      school: url.searchParams.get("school") || "",
      take: url.searchParams.get("take") || "250",
      includeUnenrolled: resolveBoolean(url.searchParams.get("includeUnenrolled"), false),
    })
    sendJson(response, 200, data)
    return true
  }

  if (method === "POST" && pathname === ADMIN_STUDENTS_PREFIX) {
    assertStoreEnabled()
    const payload = await parseBody(request)
    const parentEmail = normalizeText(payload?.profile?.motherEmail || payload?.profile?.studentEmail)
    if (payload?.sendParentCompletionEmail === true || (normalizeText(payload?.profile?.parentsId) && parentEmail)) {
      const prisma = await getSharedPrismaClient()
      await resolveParentPortalAccountIdentity(prisma, {
        eaglesId: payload?.eaglesId,
        studentNumber: payload?.studentNumber,
        profile: payload?.profile,
      })
    }
    const result = await saveStudent(payload, "", {
      updatedByUsername: session?.username,
      updatedByRole: session?.role,
      requireStudentPassword: true,
    })
    let invitation = null
    let invitationWarning = false
    if (payload?.sendParentCompletionEmail === true) {
      const recipientEmail = normalizeText(result?.student?.profile?.motherEmail || result?.student?.profile?.studentEmail)
      try {
        invitation = await createParentProfileInvitation({
          studentRefId: result.student.id,
          recipientEmail,
          queuedBy: session?.username,
        })
      } catch (error) {
        invitationWarning = true
        console.error("Student saved, but parent profile invitation setup failed", {
          statusCode: Number.isInteger(error?.statusCode) ? error.statusCode : 500,
          code: normalizeText(error?.code) || "INVITATION_SETUP_FAILED",
        })
      }
    }
    sendJson(response, 200, { ...result, invitation, invitationWarning })
    return true
  }

  if (method === "POST" && pathname === ADMIN_PARENT_PROFILE_INVITATION_PATH) {
    assertCanManageUsers(rolePolicy)
    const payload = await parseBody(request)
    const invitation = await createParentProfileInvitation({
      studentRefId: payload?.studentRefId,
      queuedBy: session?.username,
      sendEmail: false,
      includeUrl: true,
      allowProfileEmail: false,
    })
    sendJson(response, 200, { ok: true, invitation })
    return true
  }

  if (method === "GET" && pathname === ADMIN_PARENT_PROFILE_INVITATION_PATH) {
    assertCanManageUsers(rolePolicy)
    const items = await listParentProfileInvitations({
      studentRefId: url.searchParams.get("studentRefId") || "",
      take: url.searchParams.get("take") || "100",
    })
    sendJson(response, 200, { ok: true, items })
    return true
  }

  const resendInvitationMatch = pathname.match(ADMIN_PARENT_PROFILE_INVITATION_RESEND_PATH_RE)
  if (resendInvitationMatch && method === "POST") {
    assertCanManageUsers(rolePolicy)
    const invitation = await resendParentProfileInvitation({
      invitationId: decodeURIComponent(resendInvitationMatch[1]),
      queuedBy: session?.username,
    })
    sendJson(response, 200, { ok: true, invitation })
    return true
  }

  if (method === "GET" && pathname === `${ADMIN_API_PREFIX}/family-ids`) {
    assertStoreEnabled()
    const prisma = await getSharedPrismaClient()
    const [profileRows, generatedFamilies, activeParentAccounts] = await Promise.all([
      prisma.studentProfile.findMany({
        where: { familyId: { not: null } },
        select: {
          familyId: true,
          parentsId: true,
          motherEmail: true,
          student: { select: { eaglesId: true, createdAt: true } },
        },
      }),
      prisma.family.findMany({ select: { familyId: true }, orderBy: { sequence: "asc" } }),
      prisma.parentPortalAccount.findMany({
        where: { status: "active" },
        select: {
          parentsId: true,
          email: true,
          links: {
            select: { student: { select: { profile: { select: { familyId: true } } } } },
          },
        },
      }),
    ])
    const { familyIds, familyOptions } = buildFamilyOptionPayload({
      profileRows,
      generatedFamilies,
      activeParentAccounts,
    })
    sendJson(response, 200, { ok: true, familyIds, familyOptions })
    return true
  }

  if (method === "GET" && pathname === `${ADMIN_API_PREFIX}/profile-engagement`) {
    assertStoreEnabled()
    const prisma = await getSharedPrismaClient()
    const students = await prisma.student.findMany({
      where: {
        parentProfileInvitations: {
          some: {
            OR: [
              { sentAt: { not: null } },
              { recipientEmail: null, status: { in: ["queued", "clicked", "activated", "completed"] } },
            ],
          },
        },
      },
      include: {
        profile: true,
        parentProfileInvitations: {
          where: {
            OR: [
              { sentAt: { not: null } },
              { recipientEmail: null, status: { in: ["queued", "clicked", "activated", "completed"] } },
            ],
          },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: [{ profile: { familyId: "asc" } }, { eaglesId: "asc" }],
      take: Math.min(2000, Math.max(1, Number.parseInt(url.searchParams.get("take") || "1000", 10) || 1000)),
    })
    const profileBatchIds = Array.from(new Set(
      students
        .flatMap((student) => student.parentProfileInvitations || [])
        .map((invitation) => normalizeText(invitation.batchId))
        .filter(Boolean),
    ))
    const profileBrevoDeliveries = prisma.brevoEmailDelivery && profileBatchIds.length
      ? await prisma.brevoEmailDelivery.findMany({
          where: { batchId: { in: profileBatchIds } },
          orderBy: { sentAt: "asc" },
        })
      : []
    const profileBrevoByBatch = new Map()
    for (const delivery of profileBrevoDeliveries) {
      const key = `${normalizeText(delivery.batchId)}|${normalizeLower(delivery.recipientEmail)}`
      profileBrevoByBatch.set(key, mergeBrevoEngagementDelivery(profileBrevoByBatch.get(key), delivery))
    }
    const familyRows = new Map()
    students.forEach((student) => {
      const profile = student.profile || {}
      const invitation = student.parentProfileInvitations?.[0] || null
      const required = [profile.fullName, profile.currentGrade, profile.motherName, profile.motherEmail, profile.motherPhone]
      const familyId = normalizeText(profile.familyId || profile.parentsId)
      const key = familyId || `unassigned:${normalizeText(profile.parentsId) || student.id}`
      const row = familyRows.get(key) || {
        id: key,
        parentsId: "",
        familyId: familyId || "Unassigned",
        parentName: "",
        parentEmail: "",
        parentPhone: "",
        eaglesIds: [],
        learners: [],
        learnerCount: 0,
        completeCount: 0,
        invitation: null,
      }
      row.parentsId ||= normalizeText(profile.parentsId)
      row.parentName ||= normalizeText(profile.motherName)
      row.parentEmail ||= normalizeText(profile.motherEmail)
      row.parentPhone ||= normalizeText(profile.motherPhone)
      const eaglesId = normalizeText(student.eaglesId)
      if (eaglesId && !row.eaglesIds.includes(eaglesId)) row.eaglesIds.push(eaglesId)
      row.learners.push(normalizeText(profile.fullName || profile.englishName || student.eaglesId))
      row.learnerCount += 1
      if (required.every(Boolean)) row.completeCount += 1
      if (invitation && (!row.invitation || invitation.createdAt > row.invitation.createdAt)) row.invitation = invitation
      familyRows.set(key, row)
    })
    const rows = [...familyRows.values()].map((row) => ({
      id: row.parentsId,
      parentsId: row.parentsId,
      familyId: row.familyId,
      eaglesIds: row.eaglesIds.join(", "),
      parentName: row.parentName,
      parentEmail: row.parentEmail,
      parentPhone: row.parentPhone,
      learners: row.learners.filter(Boolean).join(", "),
      learnerCount: row.learnerCount,
      profileComplete: row.completeCount === row.learnerCount ? "yes" : "no",
      invitationStatus: normalizeText(row.invitation?.status),
      invitationQueuedAt: row.invitation?.queuedAt || null,
      invitationSentAt: row.invitation?.sentAt || null,
      invitationDeliveredAt: row.invitation?.deliveredAt || null,
      invitationProxyLoadedAt: row.invitation?.proxyLoadedAt || null,
      invitationFirstOpenedAt: row.invitation?.firstOpenedAt || null,
      invitationUniqueOpenedAt: row.invitation?.uniqueOpenedAt || null,
      invitationOpenedAt: row.invitation?.openedAt || null,
      invitationClickedAt: row.invitation?.clickedAt || null,
      invitationLastError: normalizeText(row.invitation?.lastError),
      invitationCompletedAt: row.invitation?.completedAt || null,
      brevoDelivery: (() => {
        const invitation = row.invitation
        const delivery = invitation
          ? profileBrevoByBatch.get(`${normalizeText(invitation.batchId)}|${normalizeLower(invitation.recipientEmail)}`)
          : null
        if (!delivery) return null
        return {
          providerMessageId: delivery.providerMessageId,
          batchId: delivery.batchId,
          queueType: delivery.queueType,
          queuedAt: delivery.queuedAt?.toISOString?.() || "",
          sentAt: delivery.sentAt?.toISOString?.() || "",
          deliveredAt: delivery.deliveredAt?.toISOString?.() || "",
          proxyLoadedAt: delivery.proxyLoadedAt?.toISOString?.() || "",
          firstOpenedAt: delivery.firstOpenedAt?.toISOString?.() || "",
          uniqueOpenedAt: delivery.uniqueOpenedAt?.toISOString?.() || "",
          openedAt: delivery.openedAt?.toISOString?.() || "",
          clickedAt: delivery.clickedAt?.toISOString?.() || "",
          deferredAt: delivery.deferredAt?.toISOString?.() || "",
          errorAt: delivery.errorAt?.toISOString?.() || "",
          invalidAt: delivery.invalidAt?.toISOString?.() || "",
          blockedAt: delivery.blockedAt?.toISOString?.() || "",
          softBouncedAt: delivery.softBouncedAt?.toISOString?.() || "",
          hardBouncedAt: (delivery.hardBouncedAt || delivery.bouncedAt)?.toISOString?.() || "",
          complainedAt: delivery.complainedAt?.toISOString?.() || "",
          unsubscribedAt: delivery.unsubscribedAt?.toISOString?.() || "",
        }
      })(),
    }))
    sendJson(response, 200, {
      ok: true,
      rows: rows.filter((row) => isEngagementVisible({
        sentAt: row.invitationSentAt || row.invitationQueuedAt,
        completedAt: row.invitationCompletedAt,
      })),
    })
    return true
  }

  if (method === "POST" && pathname === `${ADMIN_STUDENTS_PREFIX}/import`) {
    assertStoreEnabled()
    const payload = await parseBody(request)
    const rows = parseSpreadsheetRowsFromUploadPayload(payload)
    const result = await importStudentsFromRows(rows)
    sendJson(response, 200, result)
    return true
  }

  const moodleDisableMatch = pathname.match(new RegExp(`^${escapeRegex(ADMIN_STUDENTS_PREFIX)}/([^/]+)/moodle/disable$`))
  if (moodleDisableMatch && method === "POST") {
    assertStoreEnabled()
    assertCanManageUsers(rolePolicy)
    const result = await disableMoodleStudent(decodeURIComponent(moodleDisableMatch[1]))
    sendJson(response, 202, result)
    return true
  }

  if (method === "GET" && pathname === `${ADMIN_API_PREFIX}/family`) {
    assertStoreEnabled()
    const phone = url.searchParams.get("phone") || ""
    const result = await findFamilyByEmergencyPhone(phone)
    sendJson(response, 200, result)
    return true
  }

  if (pathname === ADMIN_USERS_PREFIX) {
    assertCanManageUsers(rolePolicy)
    assertStoreEnabled()

    if (method === "GET") {
      const result = await listAdminUsers({
        query: url.searchParams.get("q") || "",
        role: url.searchParams.get("role") || "",
      })
      sendJson(response, 200, result)
      return true
    }

    if (method === "POST") {
      const payload = await parseBody(request)
      const result = await createAdminUser(payload)
      sendJson(response, 200, result)
      return true
    }
  }

  const adminUserPathMatch = pathname.match(ADMIN_USER_PATH_RE)
  if (adminUserPathMatch) {
    assertCanManageUsers(rolePolicy)
    assertStoreEnabled()
    const userId = decodeURIComponent(adminUserPathMatch[1])

    if (method === "PUT") {
      const payload = await parseBody(request)
      const result = await updateAdminUserById(userId, payload)
      sendJson(response, 200, result)
      return true
    }

    if (method === "DELETE") {
      const result = await deleteAdminUserById(userId, {
        currentUsername: session.username,
      })
      sendJson(response, 200, result)
      return true
    }
  }

  const reportCardPathMatch = pathname.match(ADMIN_REPORT_CARD_PATH_RE)
  if (reportCardPathMatch && method === "GET") {
    assertStoreEnabled()
    const studentRefId = decodeURIComponent(reportCardPathMatch[1])
    const className = normalizeText(url.searchParams.get("className") || "")
    const schoolYear = normalizeText(url.searchParams.get("schoolYear") || "")
    const quarter = normalizeText(url.searchParams.get("quarter") || "")
    const reportId = normalizeText(url.searchParams.get("reportId") || "")

    const student = await getStudentByIdWithReportBackfill(studentRefId)
    const pdfBuffer = await generateStudentReportCardPdf(student, {
      className,
      schoolYear,
      quarter,
      reportId,
    })
    const filename = buildReportCardFilename(student, {
      className,
      schoolYear,
      quarter,
    })
    sendPdf(response, filename, pdfBuffer)
    return true
  }

  const reportCardSnapshotPathMatch = pathname.match(ADMIN_REPORT_CARD_SNAPSHOT_PATH_RE)
  if (reportCardSnapshotPathMatch && method === "GET") {
    assertStoreEnabled()
    const studentRefId = decodeURIComponent(reportCardSnapshotPathMatch[1])
    const className = normalizeText(url.searchParams.get("className") || "")
    const schoolYear = normalizeText(url.searchParams.get("schoolYear") || "")
    const quarter = normalizeText(url.searchParams.get("quarter") || "")
    const reportId = normalizeText(url.searchParams.get("reportId") || "")
    const student = await getStudentByIdWithReportBackfill(studentRefId)
    const livePayload = buildStudentReportCardPayload(student, {
      className,
      schoolYear,
      quarter,
      reportId,
    })
    let payload = null
    if (reportId) {
      const matchedReport = Array.isArray(student?.parentReports)
        ? student.parentReports.find((entry) => normalizeText(entry?.id) === reportId)
        : null
      const mappedReport = mapParentClassReport(matchedReport)
      if (mappedReport?.finalArtifactPayload && typeof mappedReport.finalArtifactPayload === "object") {
        payload = {
          ...mappedReport.finalArtifactPayload,
          attendance: livePayload.attendance,
        }
      }
    }
    if (!payload) {
      payload = livePayload
    }
    sendJson(response, 200, payload)
    return true
  }

  const studentPathMatch = pathname.match(ADMIN_STUDENT_PATH_RE)
  if (studentPathMatch) {
    assertStoreEnabled()
    const studentRefId = decodeURIComponent(studentPathMatch[1])

    if (method === "GET") {
      const student = await getStudentByIdWithReportBackfill(studentRefId, {
        enrollmentPeriodId: url.searchParams.get("enrollmentPeriodId") || "",
      })
      sendJson(response, 200, student)
      return true
    }

    if (method === "PUT") {
      const payload = await parseBody(request)
      const parentEmail = normalizeText(payload?.profile?.motherEmail || payload?.profile?.studentEmail)
      if (normalizeText(payload?.profile?.parentsId) && parentEmail) {
        const prisma = await getSharedPrismaClient()
        await resolveParentPortalAccountIdentity(prisma, {
          eaglesId: payload?.eaglesId,
          studentNumber: payload?.studentNumber,
          profile: payload?.profile,
        })
      }
      const result = await saveStudent(payload, studentRefId, {
        updatedByUsername: session?.username,
        updatedByRole: session?.role,
      })
      sendJson(response, 200, result)
      return true
    }

    if (method === "DELETE") {
      const payload = await parseBody(request)
      const result = await deleteStudent(studentRefId, {
        deleteParentAccounts: payload?.deleteParentAccounts === true,
      })
      sendJson(response, 200, result)
      return true
    }
  }

  const studentEnrollmentMatch = pathname.match(
    new RegExp(`^${escapeRegex(ADMIN_STUDENTS_PREFIX)}/([^/]+)/enrollment$`)
  )
  if (studentEnrollmentMatch) {
    assertStoreEnabled()
    const studentRefId = decodeURIComponent(studentEnrollmentMatch[1])

    if (method === "GET") {
      const result = await getStudentEnrollmentDetail(studentRefId)
      sendJson(response, 200, {
        ok: true,
        ...result,
        reasons: [...STUDENT_UNENROLLMENT_REASONS],
        unenrolledOnlyValue: ENROLLMENT_LEVEL_FILTER_UNENROLLED_ONLY,
      })
      return true
    }

    if (method === "POST") {
      markStudentWriteRequestAuthenticated()
      const payload = await parseBody(request)
      const result = await changeStudentEnrollment(studentRefId, payload, {
        updatedByUsername: normalizeText(session?.username),
      })
      const student = await getStudentByIdWithReportBackfill(studentRefId)
      sendJson(response, 200, {
        ok: true,
        ...result,
        student,
      })
      return true
    }
  }

  const attendancePathMatch = pathname.match(ADMIN_ATTENDANCE_PATH_RE)
  if (attendancePathMatch && method === "POST") {
    assertStoreEnabled()
    const studentRefId = decodeURIComponent(attendancePathMatch[1])
    const payload = await parseBody(request)
    const record = await saveAttendanceRecord(studentRefId, payload)
    const student = await getStudentByIdWithReportBackfill(studentRefId)
    sendJson(response, 200, { record, student })
    return true
  }

  const attendanceDeleteMatch = pathname.match(ADMIN_ATTENDANCE_DELETE_PATH_RE)
  if (attendanceDeleteMatch && method === "DELETE") {
    assertStoreEnabled()
    const studentRefId = decodeURIComponent(attendanceDeleteMatch[1])
    const recordId = decodeURIComponent(attendanceDeleteMatch[2])
    const result = await deleteAttendanceRecord(studentRefId, recordId)
    const student = await getStudentByIdWithReportBackfill(studentRefId)
    sendJson(response, 200, { ...result, student })
    return true
  }

  const gradePathMatch = pathname.match(ADMIN_GRADES_PATH_RE)
  if (gradePathMatch && method === "POST") {
    assertStoreEnabled()
    const studentRefId = decodeURIComponent(gradePathMatch[1])
    const payload = await parseBody(request)
    const record = await saveGradeRecord(studentRefId, payload)
    const student = await getStudentByIdWithReportBackfill(studentRefId)
    sendJson(response, 200, { record, student })
    return true
  }

  const gradeDeleteMatch = pathname.match(ADMIN_GRADE_DELETE_PATH_RE)
  if (gradeDeleteMatch && method === "DELETE") {
    assertStoreEnabled()
    const studentRefId = decodeURIComponent(gradeDeleteMatch[1])
    const recordId = decodeURIComponent(gradeDeleteMatch[2])
    const result = await deleteGradeRecord(studentRefId, recordId)
    const student = await getStudentByIdWithReportBackfill(studentRefId)
    sendJson(response, 200, { ...result, student })
    return true
  }

  const reportPathMatch = pathname.match(ADMIN_REPORTS_PATH_RE)
  if (reportPathMatch && method === "POST") {
    assertStoreEnabled()
    const studentRefId = decodeURIComponent(reportPathMatch[1])
    const payload = await parseBody(request)
    const report = await saveParentClassReport(studentRefId, {
      ...payload,
      updatedByRole: normalizeText(session?.role),
      updatedByUsername: normalizeText(session?.username),
    })
    const student = await getStudentByIdWithReportBackfill(studentRefId)
    sendJson(response, 200, { report, student })
    return true
  }

  const reportGenerateMatch = pathname.match(ADMIN_REPORTS_GENERATE_PATH_RE)
  if (reportGenerateMatch && method === "POST") {
    assertStoreEnabled()
    const studentRefId = decodeURIComponent(reportGenerateMatch[1])
    const payload = await parseBody(request)
    const report = await generateParentClassReportFromGrades(studentRefId, {
      ...payload,
      updatedByRole: normalizeText(session?.role),
      updatedByUsername: normalizeText(session?.username),
    })
    const student = await getStudentByIdWithReportBackfill(studentRefId)
    sendJson(response, 200, { report, student })
    return true
  }

  const reportWorkflowMatch = pathname.match(ADMIN_REPORTS_WORKFLOW_PATH_RE)
  if (reportWorkflowMatch && method === "POST") {
    assertStoreEnabled()
    const studentRefId = decodeURIComponent(reportWorkflowMatch[1])
    const reportId = decodeURIComponent(reportWorkflowMatch[2])
    const payload = await parseBody(request)
    const action = normalizeLower(payload?.action)
    let report = null
    if (action === "submit") {
      report = await submitParentClassReportForAdminReview(reportId, {
        submittedByUsername: normalizeText(session?.username),
      })
    } else if (action === "start-review") {
      assertCanManageUsers(rolePolicy)
      report = await startParentClassReportAdminReview(reportId, {
        adminReviewStartedByUsername: normalizeText(session?.username),
      })
    } else if (action === "stage") {
      assertCanManageUsers(rolePolicy)
      report = await markParentClassReportAwaitingApproval(reportId, {
        rcDraftedByUsername: normalizeText(session?.username),
      })
    } else if (action === "approve-publish") {
      assertCanManageUsers(rolePolicy)
      report = await approveParentClassReport(reportId, {
        studentRefId,
        approvedByUsername: normalizeText(session?.username),
      })
    } else {
      const error = new Error("Unsupported report workflow action")
      error.statusCode = 400
      throw error
    }
    const student = await getStudentByIdWithReportBackfill(studentRefId)
    sendJson(response, 200, { ok: true, action, report, student })
    return true
  }

  const reportDeleteMatch = pathname.match(ADMIN_REPORTS_DELETE_PATH_RE)
  if (reportDeleteMatch && method === "DELETE") {
    assertStoreEnabled()
    const studentRefId = decodeURIComponent(reportDeleteMatch[1])
    const reportId = decodeURIComponent(reportDeleteMatch[2])
    const result = await deleteParentClassReport(studentRefId, reportId)
    const student = await getStudentByIdWithReportBackfill(studentRefId)
    sendJson(response, 200, { ...result, student })
    return true
  }

  return false
}

async function handleParentApiRequest(request, response, pathname, url) {
  const { method } = request
  const loginPath = `${PARENT_AUTH_PREFIX}/login`
  const logoutPath = `${PARENT_AUTH_PREFIX}/logout`
  const mePath = `${PARENT_AUTH_PREFIX}/me`
  const requestOrigin = resolveRequestOrigin(request)

  const invitationOpenMatch = pathname.match(PARENT_PROFILE_INVITATION_OPEN_PATH_RE)
  if (method === "GET" && invitationOpenMatch) {
    await consumeParentProfileInvitation(decodeURIComponent(invitationOpenMatch[1]), { mark: "opened" })
    response.writeHead(200, { "Content-Type": "image/gif", "Content-Length": "43", "Cache-Control": "no-store" })
    response.end(Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64"))
    return true
  }

  if (method === "POST" && pathname === loginPath) {
    const payload = await parseBody(request)
    const parentsId = normalizeText(payload?.parentsId || payload?.username)
    const password = normalizeText(payload?.password)
    const principal = await verifyParentPortalCredentials(parentsId, password)
    if (!principal) {
      const error = new Error("Invalid parentsId or password")
      error.statusCode = 401
      throw error
    }

    const session = await PARENT_SESSION_STORE.createSession({
      username: principal.parentsId,
      role: "parent",
      parentsId: principal.parentsId,
      email: principal.email,
      accountId: principal.accountId,
      mustChangePassword: Boolean(principal.mustChangePassword),
    })
    if (!session?.id) {
      const error = new Error("Unable to establish parent session")
      error.statusCode = 500
      throw error
    }
    response.setHeader("Set-Cookie", makeParentSessionCookieValue(session.id, PARENT_SESSION_TTL_SECONDS))
    sendJson(response, 200, {
      authenticated: true,
      user: {
        parentsId: principal.parentsId,
        role: "parent",
        mustChangePassword: Boolean(principal.mustChangePassword),
      },
    })
    return true
  }

  if (method === "POST" && pathname === PARENT_ACTIVATION_EXCHANGE_PATH) {
    const payload = await parseBody(request)
    const invitation = await redeemParentProfileInvitation({
      token: normalizeText(payload?.token),
      sourceKey: parentActivationSourceKey(request),
    })
    const account = await establishParentActivationSession(response, invitation)
    sendJson(response, 200, {
      ok: true,
      authenticated: true,
      user: {
        parentsId: account.parentsId,
        role: "parent",
        mustChangePassword: Boolean(account.mustChangePassword),
      },
    })
    return true
  }

  if (method === "POST" && pathname === PARENT_ACTIVATION_RECOVERY_PATH) {
    const payload = await parseBody(request)
    const invitation = await recoverParentProfileInvitation({
      token: normalizeText(payload?.token),
      queuedBy: `parent-recovery:${parentActivationSourceKey(request)}`,
    })
    sendJson(response, 200, {
      ok: true,
      invitation: {
        status: invitation.status,
        expiresAt: invitation.expiresAt,
        ...(invitation.deliveryMethod ? { deliveryMethod: invitation.deliveryMethod } : {}),
        ...(invitation.url ? { url: invitation.url } : {}),
      },
    })
    return true
  }

  if (method === "POST" && pathname === PARENT_SET_PASSWORD_PATH) {
    const session = await requireAuthenticatedParentSession(request, response)
    if (!session?.mustChangePassword) {
      const error = new Error("Password setup is not required")
      error.statusCode = 400
      throw error
    }
    const payload = await parseBody(request)
    const password = normalizeText(payload?.password)
    const confirmation = normalizeText(payload?.confirmation || payload?.confirmPassword)
    const validatedPassword = assertPortalPasswordPolicy(password)
    if (password !== confirmation) {
      const error = new Error("The passwords do not match")
      error.statusCode = 400
      throw error
    }
    const prisma = await getSharedPrismaClient()
    if (!session.accountId || !prisma?.parentPortalAccount) {
      const error = new Error("Parent account persistence is unavailable")
      error.statusCode = 503
      throw error
    }
    await prisma.parentPortalAccount.update({
      where: { id: session.accountId },
      data: { passwordHash: hashScryptPassword(validatedPassword), mustChangePassword: false },
    })
    const replacement = await PARENT_SESSION_STORE.createSession({
      username: session.username,
      role: "parent",
      parentsId: session.parentsId,
      email: session.email,
      accountId: session.accountId,
      mustChangePassword: false,
    })
    const oldSessionId = readParentSessionIdFromRequest(request)
    if (oldSessionId) await PARENT_SESSION_STORE.deleteSession(oldSessionId)
    response.setHeader("Set-Cookie", makeParentSessionCookieValue(replacement.id, PARENT_SESSION_TTL_SECONDS))
    sendJson(response, 200, {
      ok: true,
      authenticated: true,
      user: { parentsId: normalizeText(session.parentsId || session.username), role: "parent", mustChangePassword: false },
    })
    return true
  }

  if (method === "POST" && pathname === logoutPath) {
    const sessionId = readParentSessionIdFromRequest(request)
    if (sessionId) await PARENT_SESSION_STORE.deleteSession(sessionId)
    clearParentSessionCookie(response)
    sendJson(response, 200, { ok: true, authenticated: false })
    return true
  }

  if (method === "GET" && pathname === mePath) {
    const session = await requireAuthenticatedParentSession(request, response)
    sendJson(response, 200, {
      authenticated: true,
      user: {
        parentsId: normalizeText(session?.parentsId || session?.username),
        role: "parent",
        mustChangePassword: Boolean(session?.mustChangePassword),
      },
    })
    return true
  }

  const invitationLinkMatch = pathname.match(PARENT_PROFILE_INVITATION_PATH_RE)
  if (method === "GET" && invitationLinkMatch) {
    try {
      await consumeParentProfileInvitation(decodeURIComponent(invitationLinkMatch[1]), { mark: "clicked" })
      const next = new URL(PARENT_PORTAL_PAGE_PATH, requestOrigin)
      next.searchParams.set("activate", decodeURIComponent(invitationLinkMatch[1]))
      sendRedirect(response, 302, `${next.pathname}${next.search}`)
    } catch (error) {
      sendJson(response, Number(error?.statusCode || 410), { error: normalizeText(error?.message || error) })
    }
    return true
  }

  const session = await requireAuthenticatedParentSession(request, response)
  const parentContext = {
    parentsId: normalizeText(session?.parentsId || session?.username),
    parentAccountId: normalizeText(session?.accountId),
  }

  if (pathname === PARENT_PREFERENCES_PATH) {
    const principalId = parentContext.parentAccountId || parentContext.parentsId
    if (method === "GET") {
      sendJson(response, 200, { ok: true, ...(await getPortalPreferences("parent", principalId)) })
      return true
    }
    if (method === "PUT" || method === "POST") {
      const payload = await parseBody(request)
      const result = await savePortalPreferencesWithPrivacyAlert("parent", principalId, payload?.preferences || payload, {
        migrationVersion: payload?.migrationVersion,
        privacyPreferenceSource: payload?.privacyPreferenceSource,
        alertPrincipalId: parentContext.parentsId,
      })
      sendJson(response, 200, { ok: true, ...result })
      return true
    }
  }

  if (method === "GET" && pathname === PARENT_CHILDREN_PATH) {
    const children = await listParentLinkedStudents({
      parentsId: parentContext.parentsId,
      parentAccountId: parentContext.parentAccountId,
    })
    sendJson(response, 200, {
      ok: true,
      items: children.map((child) => ({
        eaglesId: child.eaglesId,
        eaglesRefId: child.eaglesRefId,
        studentNumber: child.studentNumber,
        fullName: child.fullName,
        englishName: child.englishName,
        currentGrade: child.currentGrade,
        mailbox: child.mailbox,
      })),
    })
    return true
  }

  const childMailLaunchMatch = pathname.match(PARENT_CHILD_MAIL_LAUNCH_PATH_RE)
  if (method === "GET" && childMailLaunchMatch) {
    const requestedEaglesId = normalizeText(decodeURIComponent(childMailLaunchMatch[1]))
    const children = await listParentLinkedStudents({
      parentsId: parentContext.parentsId,
      parentAccountId: parentContext.parentAccountId,
    })
    const child = children.find((entry) => normalizeLower(entry?.eaglesId) === normalizeLower(requestedEaglesId))
    if (!child) {
      const error = new Error("Child is not linked to this parent account")
      error.statusCode = 403
      throw error
    }
    const ticket = await createStudentMailSsoTicket(await getSharedPrismaClient(), child.studentRefId)
    const destination = new URL("https://mail.eagles.vn/sso/launch")
    destination.hash = new URLSearchParams({ ticket: ticket.ticket }).toString()
    response.setHeader("Cache-Control", "no-store")
    response.setHeader("Referrer-Policy", "no-referrer")
    sendRedirect(response, 302, destination.toString())
    return true
  }

  if (method === "GET" && pathname === PARENT_DASHBOARD_PATH) {
    const payload = await buildParentDashboardPayload({
      parentsId: parentContext.parentsId,
      accountId: parentContext.parentAccountId,
    })
    sendJson(response, 200, payload)
    return true
  }

  const parentReportAckMatch = pathname.match(PARENT_REPORT_ACK_PATH_RE)
  if (parentReportAckMatch && method === "POST") {
    markStudentWriteRequestAuthenticated()
    const reportId = decodeURIComponent(parentReportAckMatch[1])
    const authorizedReport = await getAuthorizedReportRecordForViewer(reportId, {
      viewerRole: "parent",
      parentsId: parentContext.parentsId,
      parentAccountId: parentContext.parentAccountId,
    })
    const updated = await acknowledgeParentClassReportReview(authorizedReport.id, {
      viewerRole: "parent",
      reviewedBy: parentContext.parentsId || parentContext.parentAccountId,
    })
    sendJson(response, 200, { ok: true, report: updated })
    return true
  }

  const childNewsCalendarPathMatch = pathname.match(PARENT_CHILD_NEWS_CALENDAR_PATH_RE)
  if (childNewsCalendarPathMatch && method === "GET") {
    const requestedEaglesId = normalizeText(decodeURIComponent(childNewsCalendarPathMatch[1]))
    const children = await listParentLinkedStudents({
      parentsId: parentContext.parentsId,
      parentAccountId: parentContext.parentAccountId,
    })
    const child = children.find((entry) => normalizeLower(entry?.eaglesId) === normalizeLower(requestedEaglesId))
    if (!child) {
      const error = new Error("Child is not linked to this parent account")
      error.statusCode = 403
      throw error
    }
    const payload = await listStudentNewsCalendar(child.studentRefId, {
      days: url.searchParams.get("days") || "60",
      vocabularyOverrideLookup: getStudentNewsVocabularyOverride,
    })
    sendJson(response, 200, payload)
    return true
  }

  const profilePathMatch = pathname.match(PARENT_CHILD_PROFILE_PATH_RE)
  if (profilePathMatch && method === "GET") {
    const requestedEaglesId = normalizeText(decodeURIComponent(profilePathMatch[1]))
    const children = await listParentLinkedStudents({
      parentsId: parentContext.parentsId,
      parentAccountId: parentContext.parentAccountId,
    })
    const child = children.find((entry) => normalizeLower(entry?.eaglesId) === normalizeLower(requestedEaglesId))
    if (!child) {
      const error = new Error("Child is not linked to this parent account")
      error.statusCode = 403
      throw error
    }
    const lockedFields = await listParentProfileFieldLocks(child.studentRefId)
    const draftPayloadJson = await loadParentProfileDraftPayload({
      parentAccountId: parentContext.parentAccountId || `parents:${parentContext.parentsId}`,
      studentRefId: child.studentRefId,
    })
    sendJson(response, 200, {
      ok: true,
      child: {
        eaglesId: child.eaglesId,
        eaglesRefId: child.eaglesRefId,
        studentNumber: child.studentNumber,
        fullName: child.fullName,
        englishName: child.englishName,
        currentGrade: child.currentGrade,
      },
      immutableFields: Array.from(PARENT_PROFILE_IMMUTABLE_FIELDS),
      lockedFields,
      profile: child.profile || {},
      draftPayloadJson,
    })
    return true
  }

  const draftPathMatch = pathname.match(PARENT_CHILD_PROFILE_DRAFT_PATH_RE)
  if (draftPathMatch && method === "PUT") {
    const requestedEaglesId = normalizeText(decodeURIComponent(draftPathMatch[1]))
    const payload = await parseBody(request)
    const children = await listParentLinkedStudents({
      parentsId: parentContext.parentsId,
      parentAccountId: parentContext.parentAccountId,
    })
    const child = children.find((entry) => normalizeLower(entry?.eaglesId) === normalizeLower(requestedEaglesId))
    if (!child) {
      const error = new Error("Child is not linked to this parent account")
      error.statusCode = 403
      throw error
    }
    const patch = normalizeParentProfilePatch(payload?.patch || {})
    if (!Object.keys(patch).length) {
      const error = new Error("No editable changes detected in patch payload")
      error.statusCode = 400
      throw error
    }
    const lockedFields = await listParentProfileFieldLocks(child.studentRefId)
    const blockedFields = Object.keys(patch).filter((fieldKey) => lockedFields.includes(fieldKey))
    if (blockedFields.length) {
      const error = new Error(`Locked fields cannot be changed: ${blockedFields.join(", ")}`)
      error.statusCode = 403
      throw error
    }

    const diffPayload = buildProfileDiffSnapshot(child.profile || {}, patch)
    const draft = await saveParentProfileDraftSubmission({
      parentAccountId: parentContext.parentAccountId || `parents:${parentContext.parentsId}`,
      studentRefId: child.studentRefId,
      draftPayloadJson: patch,
      diffPayloadJson: diffPayload,
      currentProfile: child.profile || {},
      comment: normalizeText(payload?.comment),
    })
    sendJson(response, 200, {
      ok: true,
      submissionId: draft.id,
      status: PARENT_PROFILE_QUEUE_STATUS_DRAFT,
      diff: draft.diffPayloadJson,
    })
    return true
  }

  const submitPathMatch = pathname.match(PARENT_CHILD_PROFILE_SUBMIT_PATH_RE)
  if (submitPathMatch && method === "POST") {
    const requestedEaglesId = normalizeText(decodeURIComponent(submitPathMatch[1]))
    const payload = await parseBody(request)
    const children = await listParentLinkedStudents({
      parentsId: parentContext.parentsId,
      parentAccountId: parentContext.parentAccountId,
    })
    const child = children.find((entry) => normalizeLower(entry?.eaglesId) === normalizeLower(requestedEaglesId))
    if (!child) {
      const error = new Error("Child is not linked to this parent account")
      error.statusCode = 403
      throw error
    }
    const submitted = await setParentProfileSubmissionSubmitted({
      parentAccountId: parentContext.parentAccountId || `parents:${parentContext.parentsId}`,
      studentRefId: child.studentRefId,
      comment: normalizeText(payload?.comment),
    })
    if (!submitted) {
      const error = new Error("No saved draft found to submit")
      error.statusCode = 400
      throw error
    }
    await markParentProfileInvitationCompleted({ studentRefId: child.studentRefId })
    sendJson(response, 200, {
      ok: true,
      submissionId: submitted.id,
      status: PARENT_PROFILE_QUEUE_STATUS_SUBMITTED,
      notifications: {
        email: "received",
      },
    })
    return true
  }

  return false
}

async function handleStudentApiRequest(request, response, pathname, url) {
  const { method } = request
  const loginPath = `${STUDENT_AUTH_PREFIX}/login`
  const logoutPath = `${STUDENT_AUTH_PREFIX}/logout`
  const mePath = `${STUDENT_AUTH_PREFIX}/me`

  if (method === "POST" && pathname === loginPath) {
    const payload = await parseBody(request)
    const eaglesId = normalizeText(payload?.eaglesId || payload?.username)
    const password = normalizeText(payload?.password)
    const principal = await verifyStudentPortalCredentials(eaglesId, password)
    if (!principal) {
      const error = new Error("Invalid eaglesId or password")
      error.statusCode = 401
      throw error
    }

    const session = await STUDENT_SESSION_STORE.createSession({
      username: principal.eaglesId,
      role: "student",
      eaglesId: principal.eaglesId,
      studentRefId: principal.studentRefId,
      accountId: principal.accountId,
    })
    if (!session?.id) {
      const error = new Error("Unable to establish student session")
      error.statusCode = 500
      throw error
    }
    response.setHeader("Set-Cookie", makeStudentSessionCookieValue(session.id, STUDENT_SESSION_TTL_SECONDS))
    sendJson(response, 200, {
      authenticated: true,
      user: {
        eaglesId: principal.eaglesId,
        role: "student",
      },
    })
    return true
  }

  if (method === "POST" && pathname === logoutPath) {
    const sessionId = readStudentSessionIdFromRequest(request)
    if (sessionId) await STUDENT_SESSION_STORE.deleteSession(sessionId)
    clearStudentSessionCookie(response)
    sendJson(response, 200, { ok: true, authenticated: false })
    return true
  }

  if (method === "GET" && pathname === mePath) {
    const session = await requireAuthenticatedStudentSession(request, response)
    sendJson(response, 200, {
      authenticated: true,
      user: {
        eaglesId: normalizeText(session?.eaglesId || session?.username),
        role: "student",
      },
    })
    return true
  }

  const session = await requireAuthenticatedStudentSession(request, response, {
    unauthorizedMessage:
      pathname === STUDENT_NEWS_REPORTS_CHECK_PATH ? STUDENT_NEWS_CHECK_UNAUTHORIZED_MESSAGE : "",
    recordNewsCheckAuthRejection: pathname === STUDENT_NEWS_REPORTS_CHECK_PATH,
    preserveCookieOnSessionMiss: pathname === STUDENT_NEWS_REPORTS_CHECK_PATH,
  })
  const studentRefId = await resolveStudentPortalSessionStudentRefId(session)
  if (!studentRefId) {
    const error = new Error("Student portal account is not linked to a student record")
    error.statusCode = 403
    throw error
  }

  if (pathname === STUDENT_PREFERENCES_PATH) {
    const principalId = normalizeText(session?.accountId || studentRefId || session?.eaglesId)
    if (method === "GET") {
      sendJson(response, 200, { ok: true, ...(await getPortalPreferences("student", principalId)) })
      return true
    }
    if (method === "PUT" || method === "POST") {
      const payload = await parseBody(request)
      const result = await savePortalPreferencesWithPrivacyAlert("student", principalId, payload?.preferences || payload, {
        migrationVersion: payload?.migrationVersion,
        privacyPreferenceSource: payload?.privacyPreferenceSource,
        alertPrincipalId: normalizeText(session?.eaglesId || session?.username),
      })
      sendJson(response, 200, { ok: true, ...result })
      return true
    }
  }

  if (method === "GET" && pathname === STUDENT_DASHBOARD_PATH) {
    const data = await buildStudentDashboardPayload({
      studentRefId,
      eaglesId: normalizeText(session?.eaglesId || session?.username),
    })
    sendJson(response, 200, data)
    return true
  }

  if (method === "GET" && pathname === "/api/student/mail/launch") {
    const ticket = await createStudentMailSsoTicket(await getSharedPrismaClient(), studentRefId)
    const destination = new URL("https://mail.eagles.vn/sso/launch")
    destination.hash = new URLSearchParams({ ticket: ticket.ticket }).toString()
    response.setHeader("Cache-Control", "no-store")
    response.setHeader("Referrer-Policy", "no-referrer")
    sendRedirect(response, 302, destination.toString())
    return true
  }

  if (method === "GET" && pathname === STUDENT_LIBRARY_API_PATH) {
    sendJson(response, 200, await listLibraryEntries({
      ...Object.fromEntries(url.searchParams.entries()),
      studentRefId,
    }))
    return true
  }

  if (method === "POST" && pathname === STUDENT_LIBRARY_MW_PREVIEW_PATH) {
    const payload = await parseBody(request)
    const entry = payload?.entry || payload
    if (!normalizeText(entry?.english)) {
      sendJson(response, 400, { ok: false, message: "Enter an English word before requesting the AP preview." })
      return true
    }
    sendJson(response, 200, await previewMerriamWebsterLibraryEntry(entry))
    return true
  }

  if (method === "GET" && pathname === `${STUDENT_LIBRARY_API_PATH}/etymonline`) {
    sendJson(response, 200, { ok: true, ...(await fetchEtymonlinePreview(url.searchParams.get("word"))) })
    return true
  }

  if (method === "GET" && pathname === STUDENT_LIBRARY_ASSIGNMENTS_PATH) {
    sendJson(response, 200, await getStudentLibraryAssignments(studentRefId))
    return true
  }

  if (method === "POST" && pathname === STUDENT_LIBRARY_SUBMISSIONS_PATH) {
    const payload = await parseBody(request)
    sendJson(response, 201, await submitLibraryContribution(studentRefId, normalizeText(session?.eaglesId || session?.username), payload))
    return true
  }

  const libraryEditMatch = pathname.match(new RegExp(`^${STUDENT_LIBRARY_API_PATH.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&")}/entries/([^/]+)/edit$`))
  if (method === "POST" && libraryEditMatch) {
    const payload = await parseBody(request)
    sendJson(response, 201, await submitLibraryContribution(studentRefId, normalizeText(session?.eaglesId || session?.username), { ...payload, entryId: decodeURIComponent(libraryEditMatch[1]) }))
    return true
  }

  const studentReportAckMatch = pathname.match(STUDENT_REPORT_ACK_PATH_RE)
  if (studentReportAckMatch && method === "POST") {
    const reportId = decodeURIComponent(studentReportAckMatch[1])
    const authorizedReport = await getAuthorizedReportRecordForViewer(reportId, {
      viewerRole: "student",
      studentRefId,
    })
    const updated = await acknowledgeParentClassReportReview(authorizedReport.id, {
      viewerRole: "student",
      reviewedBy: normalizeText(session?.eaglesId || session?.username),
    })
    sendJson(response, 200, { ok: true, report: updated })
    return true
  }

  if (method === "GET" && pathname === STUDENT_NEWS_CALENDAR_PATH) {
    const data = await listStudentNewsCalendar(studentRefId, {
      days: url.searchParams.get("days") || "30",
      vocabularyOverrideLookup: getStudentNewsVocabularyOverride,
    })
    sendJson(response, 200, {
      ...data,
      validationConfig: resolveStudentNewsValidationConfigFromSettings(),
    })
    return true
  }

  if (method === "GET" && pathname === STUDENT_NEW_WORDS_PATH) {
    sendJson(response, 200, await listStudentNewWords(studentRefId))
    return true
  }

  if (method === "PUT" && pathname === STUDENT_NEW_WORDS_PATH) {
    const payload = await parseBody(request)
    const result = await saveStudentNewWords(studentRefId, payload?.items, { reviewSubmission: payload?.reviewSubmission === true })
    if (payload?.reviewSubmission !== true) {
      await refreshStudentLibraryContributions(studentRefId, normalizeText(session?.eaglesId || session?.username), payload?.items)
    }
    sendJson(response, 200, result)
    return true
  }

  if (method === "GET" && pathname === STUDENT_NEWS_REPORTS_PATH) {
    const data = await listStudentNewsCalendar(studentRefId, {
      days: url.searchParams.get("days") || "30",
      vocabularyOverrideLookup: getStudentNewsVocabularyOverride,
    })
    sendJson(response, 200, {
      ...data,
      validationConfig: resolveStudentNewsValidationConfigFromSettings(),
    })
    return true
  }

  if (method === "POST" && pathname === STUDENT_NEWS_REPORTS_PATH) {
    const payload = await parseBody(request)
    const validationConfig = resolveStudentNewsValidationConfigFromSettings()
    const result = await saveStudentNewsReport(studentRefId, payload, {
      validationConfig,
      vocabularyOverrideLookup: getStudentNewsVocabularyOverride,
    })
    sendJson(response, 200, result)
    return true
  }

  if (method === "POST" && pathname === `${STUDENT_NEWS_REPORTS_PATH}/draft`) {
    const payload = await parseBody(request)
    const validationConfig = resolveStudentNewsValidationConfigFromSettings()
    const result = await saveStudentNewsDraft(studentRefId, payload, {
      validationConfig,
      vocabularyOverrideLookup: getStudentNewsVocabularyOverride,
    })
    sendJson(response, 200, result)
    return true
  }

  if (method === "POST" && pathname === STUDENT_NEWS_REPORTS_CHECK_PATH) {
    const payload = await parseBody(request)
    const validationConfig = resolveStudentNewsValidationConfigFromSettings()
    const result = await saveStudentNewsDraftCheck(studentRefId, payload, {
      validationConfig,
      vocabularyOverrideLookup: getStudentNewsVocabularyOverride,
    })
    sendJson(response, 200, result)
    return true
  }

  if (method === "POST" && pathname === STUDENT_NEWS_VOCABULARY_HELP_PATH) {
    const payload = await parseBody(request)
    const result = await submitStudentNewsVocabularyHelpRequest(studentRefId, payload)
    sendJson(response, result.created ? 201 : 200, result)
    return true
  }

  return false
}

export async function handleStudentAdminRequest(request, response) {
  const method = normalizeText(request.method).toUpperCase()
  const host = normalizeText(request.headers.host) || "localhost"
  const url = new URL(request.url || "/", `http://${host}`)
  const pathname = url.pathname
  const requestOrigin = resolveRequestOrigin(request)

  if (method === "POST" && pathname === GOOGLE_FORMS_GRADES_PATH) {
    try {
      assertStoreEnabled()
      const result = await processGoogleFormsGradeSubmission(request)
      sendJson(response, 200, result)
    } catch (error) {
      withError(response, request, error)
    }
    return true
  }

  if (method === "POST" && pathname === BREVO_WEBHOOK_PATH) {
    try {
      assertBrevoWebhookAuthorized(request)
      const payload = await parseBody(request)
      const result = await processBrevoWebhookEvent(payload)
      sendJson(response, 200, { ok: true, ...result })
    } catch (error) {
      withError(response, request, error)
    }
    return true
  }

  if (method === "GET" && PARENT_PROFILE_INVITATION_PATH_RE.test(pathname)) {
    try {
      return await handleParentApiRequest(request, response, pathname, url)
    } catch (error) {
      withError(response, request, error)
      return true
    }
  }

  const llmsRoutes = new Map([
    ["/", ROOT_LLMS_PATH],
    [ADMIN_PAGE_PATH, ADMIN_LLMS_PATH],
    [PARENT_PORTAL_PAGE_PATH, PARENT_LLMS_PATH],
    [STUDENT_PORTAL_PAGE_PATH, STUDENT_LLMS_PATH],
  ])
  if ((method === "GET" || method === "HEAD") && pathname.endsWith("/llms.txt")) {
    const basePath = pathname.slice(0, -"/llms.txt".length) || "/"
    const llmsPath = llmsRoutes.get(basePath)
    if (!llmsPath) return false
    if (!fs.existsSync(llmsPath)) {
      sendText(response, 404, "Not Found")
      return true
    }
    if (method === "HEAD") {
      const body = fs.readFileSync(llmsPath, "utf8")
      response.writeHead(200, {
        "Content-Length": String(Buffer.byteLength(`${body}\n`)),
        "Content-Type": "text/plain; charset=utf-8",
      })
      response.end()
      return true
    }
    sendText(response, 200, fs.readFileSync(llmsPath, "utf8"), {
      "Cache-Control": "public, max-age=3600",
    })
    return true
  }

  const reminderClickMatch = pathname.match(ASSIGNMENT_REMINDER_CLICK_PATH_RE)
  if (method === "GET" && reminderClickMatch) {
    const token = decodeURIComponent(reminderClickMatch[1])
    const prisma = await getSharedPrismaClient().catch(() => null)
    const engagement = prisma?.assignmentReminderEngagement
      ? await prisma.assignmentReminderEngagement.findUnique({ where: { trackingToken: token } })
      : null
    if (!engagement) {
      sendJson(response, 404, { error: "Reminder link not found" })
      return true
    }
    await prisma.assignmentReminderEngagement.update({
      where: { id: engagement.id },
      data: { clickedAt: engagement.clickedAt || new Date() },
    })
    const target = normalizeText(engagement.actionUrl)
    if (!/^https:\/\//iu.test(target)) {
      sendJson(response, 400, { error: "Reminder target is invalid" })
      return true
    }
    sendRedirect(response, 302, target)
    return true
  }

  const reminderOpenMatch = pathname.match(ASSIGNMENT_REMINDER_OPEN_PATH_RE)
  if (method === "GET" && reminderOpenMatch) {
    const token = decodeURIComponent(reminderOpenMatch[1])
    const prisma = await getSharedPrismaClient().catch(() => null)
    if (prisma?.assignmentReminderEngagement) {
      await prisma.assignmentReminderEngagement.updateMany({
        where: { trackingToken: token, openedAt: null },
        data: { openedAt: new Date() },
      })
    }
    const pixel = Buffer.from("R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=", "base64")
    response.writeHead(200, {
      "Content-Type": "image/gif",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "Content-Length": String(pixel.length),
    })
    response.end(pixel)
    return true
  }

  const previewMatch = pathname.match(ASSIGNMENT_ANNOUNCEMENT_PREVIEW_PATH_RE)
  if (method === "GET" && previewMatch) {
    const preview = readAssignmentAnnouncementPreview(previewMatch[1])
    if (!preview) {
      sendAssignmentAnnouncementPreviewExpired(response)
      return true
    }
    sendAssignmentAnnouncementPreview(response, preview)
    return true
  }

  if (method === "GET") {
    const redirectLocation = buildCanonicalRedirectLocation(pathname, url)
    if (redirectLocation) {
      sendRedirect(response, 308, redirectLocation)
      return true
    }
  }

  if (method === "GET" && pathname === "/") {
    if (!fs.existsSync(ADMIN_HUB_HTML_PATH)) {
      sendJson(response, 404, { error: "Public portal hub not found" })
      return true
    }
    const html = injectPortalHubRuntimeConfig(fs.readFileSync(ADMIN_HUB_HTML_PATH, "utf8"))
    sendHtml(response, 200, html, {
      "Cache-Control": "no-cache, must-revalidate",
    })
    return true
  }

  if (method === "GET" && pathname === ADMIN_REPORT_CARD_PREVIEW_PATH) {
    if (!fs.existsSync(REPORT_CARD_PREVIEW_HTML_PATH)) {
      sendJson(response, 404, { error: "Report card preview page not found" })
      return true
    }
    const initialAuthState = buildAdminInitialAuthState(await peekAdminSession(request))
    const previewStudentRefId = normalizeText(url.searchParams.get("studentRefId") || "")
    const className = normalizeText(url.searchParams.get("className") || "")
    const schoolYear = normalizeText(url.searchParams.get("schoolYear") || "")
    const quarter = normalizeText(url.searchParams.get("quarter") || "")
    const reportId = normalizeText(url.searchParams.get("reportId") || "")
    let reportPayload = buildReportCardPreviewSamplePayload()

    if (previewStudentRefId && initialAuthState.authenticated) {
      try {
        const student = await getStudentByIdWithReportBackfill(previewStudentRefId)
        if (student) {
          reportPayload = buildStudentReportCardPayload(student, {
            className: className || reportPayload.scope?.className || "",
            schoolYear: schoolYear || reportPayload.scope?.schoolYear || "",
            quarter: quarter || reportPayload.scope?.quarter || "",
            reportId,
          })
        }
      } catch (error) {
        void error
      }
    } else {
      reportPayload = buildStudentReportCardPayload(
        {
          eaglesId: reportPayload.identity?.eaglesId || "PREVIEW-001",
          studentNumber: reportPayload.identity?.studentNumber || 1001,
          profile: {
            fullName: reportPayload.identity?.fullName || "Preview Student",
            englishName: reportPayload.identity?.englishName || "Preview Student",
            currentGrade: className || reportPayload.scope?.className || "A2 Flyers",
          },
          attendanceRecords: [
            { attendanceDate: "2026-06-01", status: "present" },
            { attendanceDate: "2026-06-08", status: "late" },
            { attendanceDate: "2026-06-15", status: "absent" },
          ],
          gradeRecords: [
            {
              assignmentName: "Weekend Reading Packet",
              className: className || reportPayload.scope?.className || "A2 Flyers",
              dueAt: "2026-06-10T00:00:00.000Z",
              submittedAt: "2026-06-09T00:00:00.000Z",
              score: 8,
              maxScore: 10,
              homeworkCompleted: true,
              homeworkOnTime: true,
              behaviorScore: 4,
              participationScore: 5,
              inClassScore: 4,
              comments: "Completed on time.",
              assignmentBundleJson: {
                items: [
                  { title: "Exercise 1" },
                  { title: "Exercise 2" },
                ],
              },
            },
            {
              assignmentName: "Vocab Review",
              className: className || reportPayload.scope?.className || "A2 Flyers",
              dueAt: "2026-06-18T00:00:00.000Z",
              score: 0,
              maxScore: 10,
              homeworkCompleted: false,
              homeworkOnTime: false,
              behaviorScore: 3,
              participationScore: 4,
              inClassScore: 3,
              comments: "Pending submission.",
              assignmentBundleJson: {
                items: [
                  { title: "Exercise A" },
                  { title: "Exercise B" },
                  { title: "Exercise C" },
                ],
              },
            },
          ],
          parentReports: [
            {
              id: "preview-report-1",
              generatedAt: "2026-06-11T00:00:00.000Z",
              approvedAt: "2026-06-11T00:00:00.000Z",
              approvedByUsername: "teacher.preview",
              homeworkCompletionRate: 50,
              homeworkOnTimeRate: 50,
              behaviorScore: 4,
              participationScore: 4.5,
              inClassScore: 3.5,
              comments: "Preview fixture report.",
              className: className || reportPayload.scope?.className || "A2 Flyers",
              schoolYear: schoolYear || reportPayload.scope?.schoolYear || "2025-2026",
              quarter: quarter || reportPayload.scope?.quarter || "Q2",
            },
          ],
        },
        {
          className: className || reportPayload.scope?.className || "A2 Flyers",
          schoolYear: schoolYear || reportPayload.scope?.schoolYear || "2025-2026",
          quarter: quarter || reportPayload.scope?.quarter || "Q2",
        }
      )
    }

    const html = injectReportCardPreviewRuntimeConfig(
      fs.readFileSync(REPORT_CARD_PREVIEW_HTML_PATH, "utf8"),
      reportPayload,
      requestOrigin,
      initialAuthState,
    )
    sendHtml(response, 200, html, PORTAL_NO_CACHE_HEADERS)
    return true
  }

  if (
    method === "GET" &&
    (pathname === ADMIN_ENROLLMENT_PAGE_PATH ||
      (pathname === ADMIN_PAGE_PATH &&
        resolveAdminPageSlugFromQuery(url.searchParams) === "enrollment"))
  ) {
    if (!fs.existsSync(ADMIN_ENROLLMENT_HTML_PATH)) {
      sendJson(response, 404, { error: "Student enrollment page not found" })
      return true
    }
    const initialAuthState = buildAdminInitialAuthState(await peekAdminSession(request))
    const html = injectEnrollmentRuntimeConfig(
      fs.readFileSync(ADMIN_ENROLLMENT_HTML_PATH, "utf8"),
      requestOrigin,
      initialAuthState,
    )
    sendHtml(response, 200, html, PORTAL_NO_CACHE_HEADERS)
    return true
  }

  if (method === "GET" && pathname === REPORT_EVENT_EMAIL_OPEN_PATH) {
    const reportId = normalizeText(url.searchParams.get("reportId") || "")
    const recipientEmail = normalizeLower(url.searchParams.get("recipient") || "")
    if (reportId && recipientEmail) {
      try {
        const prisma = await getSharedPrismaClient()
        const report = await prisma.parentClassReport.findUnique({
          where: { id: reportId },
          select: { id: true },
        })
        const delivery = report
          ? await prisma.brevoEmailDelivery.findFirst({
              where: {
                reportId,
                recipientEmail: { equals: recipientEmail, mode: "insensitive" },
                sentAt: { not: null },
              },
              select: { id: true },
            })
          : null
        if (delivery) {
          await recordParentClassReportEvent({
            reportId,
            artifactVersion: Number.parseInt(String(url.searchParams.get("artifactVersion") || 0), 10) || 0,
            eventType: "email_opened",
            actorType: "recipient",
            actorId: recipientEmail,
            recipientEmail,
            channel: "email",
            userAgent: normalizeText(request.headers["user-agent"] || ""),
            ip: resolveClientIpAddress(request),
          })
        }
      } catch {
        // Email clients must always receive the tracking asset, even when event storage is unavailable.
      }
    }
    response.writeHead(200, {
      "Content-Type": "image/gif",
      "Content-Length": String(TRANSPARENT_GIF_BUFFER.length),
      "Cache-Control": "no-store",
    })
    response.end(TRANSPARENT_GIF_BUFFER)
    return true
  }

  if (method === "GET" && pathname === "/api/admin/performance-engagement") {
    try {
      const session = await requireAuthenticatedSession(request, response)
      const role = normalizeLower(session?.role)
      if (role !== "admin" && role !== "teacher") {
        const error = new Error("Forbidden")
        error.statusCode = 403
        throw error
      }
      const payload = await listPerformanceEngagementData({
        dateFrom: normalizeText(url.searchParams.get("dateFrom") || ""),
        dateTo: normalizeText(url.searchParams.get("dateTo") || ""),
      })
      sendJson(response, 200, payload)
    } catch (error) {
      withError(response, request, error)
    }
    return true
  }

  const genericReportPdfMatch = pathname.match(GENERIC_REPORT_ACCESS_PDF_PATH_RE)
  if (method === "GET" && genericReportPdfMatch) {
    const reportRoute = parseReportViewerRouteSegment(
      decodeURIComponent(`${genericReportPdfMatch[1]}`)
    )
    if (!reportRoute) {
      sendPortalNotFoundModal(response, PARENT_PORTAL_PAGE_PATH)
      return true
    }
    const requestedReportUrl = `${pathname}${url.search}${url.hash}`
    const parentSession = await peekParentSession(request)
    const studentSession = await peekStudentSession(request)
    let authorizedReport = null
    let viewerRole = ""
    let actorId = ""

    if (parentSession) {
      try {
        authorizedReport = await getAuthorizedReportRecordForViewer(reportRoute.reportId, {
          viewerRole: "parent",
          parentsId: normalizeText(parentSession?.parentsId || parentSession?.username),
          parentAccountId: normalizeText(parentSession?.accountId),
        })
        viewerRole = "parent"
        actorId = normalizeText(parentSession?.parentsId || parentSession?.username)
      } catch (error) {
        if (!isReportAccessMismatchError(error)) throw error
      }
    }
    if (!authorizedReport && studentSession) {
      const studentRefId = await resolveStudentPortalSessionStudentRefId(studentSession)
      if (studentRefId) {
        try {
          authorizedReport = await getAuthorizedReportRecordForViewer(reportRoute.reportId, {
            viewerRole: "student",
            studentRefId,
          })
          viewerRole = "student"
          actorId = normalizeText(studentSession?.eaglesId || studentSession?.username)
        } catch (error) {
          if (!isReportAccessMismatchError(error)) throw error
        }
      }
    }
    if (!authorizedReport) {
      const nextParams = new URLSearchParams()
      nextParams.set("next", requestedReportUrl)
      sendRedirect(response, 302, `${PARENT_PORTAL_PAGE_PATH}?${nextParams.toString()}`)
      return true
    }

    const student = await getStudentByIdWithReportBackfill(normalizeText(authorizedReport.studentRefId))
    const pdfBuffer = await generateStudentReportCardPdf(student, {
      className: normalizeText(authorizedReport.className),
      schoolYear: normalizeText(authorizedReport.schoolYear),
      quarter: normalizeText(authorizedReport.quarter),
      reportId: normalizeText(authorizedReport.id),
    })
    await recordParentClassReportEvent({
      reportId: normalizeText(authorizedReport.id),
      artifactVersion:
        Number.parseInt(
          String(url.searchParams.get("artifactVersion") || authorizedReport.finalArtifactVersion || 0),
          10
        ) || 0,
      eventType: "pdf_downloaded",
      actorType: viewerRole || "recipient",
      actorId,
      recipientEmail: normalizeLower(url.searchParams.get("recipient") || ""),
      channel: "portal",
      userAgent: normalizeText(request.headers["user-agent"] || ""),
      ipAddress: resolveClientIpAddress(request),
      metadata: {
        source: normalizeText(url.searchParams.get("source") || ""),
        button: normalizeText(url.searchParams.get("button") || ""),
      },
    }).catch(() => null)
    const filename = buildReportCardFilename(student, {
      className: normalizeText(authorizedReport.className),
      schoolYear: normalizeText(authorizedReport.schoolYear),
      quarter: normalizeText(authorizedReport.quarter),
    })
    sendPdf(response, filename, pdfBuffer)
    return true
  }

  const genericReportPageMatch = pathname.match(GENERIC_REPORT_ACCESS_PAGE_PATH_RE)
  if (method === "GET" && genericReportPageMatch) {
    const reportRoute = parseReportViewerRouteSegment(decodeURIComponent(genericReportPageMatch[1]))
    if (!reportRoute) {
      sendPortalNotFoundModal(response, PARENT_PORTAL_PAGE_PATH)
      return true
    }
    const nextSuffix = `${pathname}${url.search}${url.hash}`
    const parentSession = await peekParentSession(request)
    if (parentSession) {
      try {
        await getAuthorizedReportRecordForViewer(reportRoute.reportId, {
          viewerRole: "parent",
          parentsId: normalizeText(parentSession?.parentsId || parentSession?.username),
          parentAccountId: normalizeText(parentSession?.accountId),
          source: normalizeText(url.searchParams.get("source") || ""),
          button: normalizeText(url.searchParams.get("button") || ""),
        })
        sendRedirect(
          response,
          302,
          `${PARENT_REPORT_PAGE_PREFIX}/${encodeURIComponent(genericReportPageMatch[1])}${url.search}`
        )
        return true
      } catch (error) {
        if (!isReportAccessMismatchError(error)) throw error
      }
    }
    const studentSession = await peekStudentSession(request)
    if (studentSession) {
      const studentRefId = await resolveStudentPortalSessionStudentRefId(studentSession)
      if (studentRefId) {
        try {
          await getAuthorizedReportRecordForViewer(reportRoute.reportId, {
            viewerRole: "student",
            studentRefId,
            source: normalizeText(url.searchParams.get("source") || ""),
            button: normalizeText(url.searchParams.get("button") || ""),
          })
          sendRedirect(
            response,
            302,
            `${STUDENT_REPORT_PAGE_PREFIX}/${encodeURIComponent(genericReportPageMatch[1])}${url.search}`
          )
          return true
        } catch (error) {
          if (!isReportAccessMismatchError(error)) throw error
        }
      }
    }
    const nextParams = new URLSearchParams()
    nextParams.set("next", nextSuffix)
    sendRedirect(response, 302, `${PARENT_PORTAL_PAGE_PATH}?${nextParams.toString()}`)
    return true
  }

  const parentReportPageMatch = pathname.match(PARENT_REPORT_PAGE_PATH_RE)
  if (method === "GET" && parentReportPageMatch) {
    if (!fs.existsSync(REPORT_CARD_PREVIEW_HTML_PATH)) {
      sendJson(response, 404, { error: "Report card page not found" })
      return true
    }
    const reportRoute = parseReportViewerRouteSegment(decodeURIComponent(parentReportPageMatch[1]))
    if (!reportRoute) {
      sendPortalNotFoundModal(response, PARENT_PORTAL_PAGE_PATH)
      return true
    }
    const requestedReportUrl = `${pathname}${url.search}${url.hash}`
    let session = null
    try {
      session = await requireAuthenticatedParentSession(request, response)
    } catch (error) {
      if (Number(error?.statusCode || error?.status) === 401) {
        const nextParams = new URLSearchParams()
        nextParams.set("next", requestedReportUrl)
        sendRedirect(response, 302, `${PARENT_PORTAL_PAGE_PATH}?${nextParams.toString()}`)
        return true
      }
      throw error
    }
    let payload
    try {
      payload = await buildAuthorizedReportCardPayloadForViewer(reportRoute.reportId, {
        viewerRole: "parent",
        parentsId: normalizeText(session?.parentsId || session?.username),
        parentAccountId: normalizeText(session?.accountId),
        reviewedBy: normalizeText(session?.parentsId || session?.username),
        recipientEmail: normalizeText(url.searchParams.get("recipient") || ""),
        artifactVersion: normalizeText(url.searchParams.get("artifactVersion") || ""),
        userAgent: normalizeText(request.headers["user-agent"] || ""),
        ipAddress: resolveClientIpAddress(request),
        source: normalizeText(url.searchParams.get("source") || ""),
        button: normalizeText(url.searchParams.get("button") || ""),
      })
    } catch (error) {
      if (isReportAccessMismatchError(error)) {
        sendRedirect(
          response,
          302,
          `${PARENT_PORTAL_PAGE_PATH}?reportAccessError=account-mismatch`,
        )
        return true
      }
      if (Number(error?.statusCode || error?.status) === 404) {
        sendPortalNotFoundModal(response, PARENT_PORTAL_PAGE_PATH)
        return true
      }
      throw error
    }
    const html = injectPortalReportCardRuntimeConfig(
      fs.readFileSync(REPORT_CARD_PREVIEW_HTML_PATH, "utf8"),
      payload,
      {
        viewerRole: "parent",
        homePath: PARENT_PORTAL_PAGE_PATH,
      }
    )
    sendHtml(response, 200, html, PORTAL_NO_CACHE_HEADERS)
    return true
  }

  const studentReportPageMatch = pathname.match(STUDENT_REPORT_PAGE_PATH_RE)
  if (method === "GET" && studentReportPageMatch) {
    if (!fs.existsSync(REPORT_CARD_PREVIEW_HTML_PATH)) {
      sendJson(response, 404, { error: "Report card page not found" })
      return true
    }
    const reportRoute = parseReportViewerRouteSegment(decodeURIComponent(studentReportPageMatch[1]))
    if (!reportRoute) {
      sendPortalNotFoundModal(response, STUDENT_PORTAL_PAGE_PATH)
      return true
    }
    const requestedReportUrl = `${pathname}${url.search}${url.hash}`
    let session = null
    try {
      session = await requireAuthenticatedStudentSession(request, response)
    } catch (error) {
      if (Number(error?.statusCode || error?.status) === 401) {
        const nextParams = new URLSearchParams()
        nextParams.set("next", requestedReportUrl)
        sendRedirect(response, 302, `${STUDENT_PORTAL_PAGE_PATH}?${nextParams.toString()}`)
        return true
      }
      throw error
    }
    const studentRefId = await resolveStudentPortalSessionStudentRefId(session)
    if (!studentRefId) {
      const error = new Error("Student portal account is not linked to a student record")
      error.statusCode = 403
      throw error
    }
    let payload
    try {
      payload = await buildAuthorizedReportCardPayloadForViewer(reportRoute.reportId, {
        viewerRole: "student",
        studentRefId,
        reviewedBy: normalizeText(session?.eaglesId || session?.username),
        recipientEmail: normalizeText(url.searchParams.get("recipient") || ""),
        artifactVersion: normalizeText(url.searchParams.get("artifactVersion") || ""),
        userAgent: normalizeText(request.headers["user-agent"] || ""),
        ipAddress: resolveClientIpAddress(request),
        source: normalizeText(url.searchParams.get("source") || ""),
        button: normalizeText(url.searchParams.get("button") || ""),
      })
    } catch (error) {
      if (isReportAccessMismatchError(error)) {
        sendRedirect(
          response,
          302,
          `${STUDENT_PORTAL_PAGE_PATH}?reportAccessError=account-mismatch`,
        )
        return true
      }
      if (Number(error?.statusCode || error?.status) === 404) {
        sendPortalNotFoundModal(response, STUDENT_PORTAL_PAGE_PATH)
        return true
      }
      throw error
    }
    const html = injectPortalReportCardRuntimeConfig(
      fs.readFileSync(REPORT_CARD_PREVIEW_HTML_PATH, "utf8"),
      payload,
      {
        viewerRole: "student",
        homePath: STUDENT_PORTAL_PAGE_PATH,
      }
    )
    sendHtml(response, 200, html, PORTAL_NO_CACHE_HEADERS)
    return true
  }

  const pageSlugFromPath = resolveAdminPageSlug(pathname)
  const pageSlugFromQuery =
    pathname === ADMIN_PAGE_PATH ? resolveAdminPageSlugFromQuery(url.searchParams) : ""
  const pageSlug = pageSlugFromQuery || pageSlugFromPath
  if (method === "GET" && [ADMIN_LIBRARY_PAGE_PATH, ADMIN_LIBRARY_MANAGE_PAGE_PATH, ADMIN_LIBRARY_ENGAGEMENT_PAGE_PATH, ADMIN_LIBRARY_REFERENCES_PAGE_PATH, ADMIN_LIBRARY_DEFINITIONS_PAGE_PATH].includes(pathname)) {
    const session = await peekAdminSession(request)
    if (!session) {
      const next = new URL(ADMIN_PAGE_PATH, requestOrigin)
      const apiOrigin = normalizeText(url.searchParams.get("apiOrigin"))
      if (apiOrigin) next.searchParams.set("apiOrigin", apiOrigin)
      next.searchParams.set("next", `${pathname}${url.search}`)
      sendRedirect(response, 302, `${next.pathname}${next.search}`)
      return true
    }
    const pagePath = pathname === ADMIN_LIBRARY_DEFINITIONS_PAGE_PATH ? ADMIN_LIBRARY_DEFINITIONS_HTML_PATH : ADMIN_LIBRARY_HTML_PATH
    if (!fs.existsSync(pagePath)) {
      sendJson(response, 404, { error: "Admin library page not found" })
      return true
    }
    sendHtml(response, 200, fs.readFileSync(pagePath, "utf8"), PORTAL_NO_CACHE_HEADERS)
    return true
  }
  if (method === "GET" && pageSlugFromPath && pageSlug !== "enrollment") {
    const initialAuthState = buildAdminInitialAuthState(await peekAdminSession(request))
    if (pageSlug === "grades-tabulator") {
      if (!fs.existsSync(ADMIN_GRADES_TABULATOR_HTML_PATH)) {
        sendJson(response, 404, { error: "Grades tabulator page not found" })
        return true
      }
      const html = injectGradesTabulatorRuntimeConfig(
        fs.readFileSync(ADMIN_GRADES_TABULATOR_HTML_PATH, "utf8"),
        requestOrigin,
        initialAuthState,
      )
      sendHtml(response, 200, html, PORTAL_NO_CACHE_HEADERS)
      return true
    }
    if (!fs.existsSync(ADMIN_HTML_PATH)) {
      sendJson(response, 404, { error: "Student admin page not found" })
      return true
    }
    const htmlSource = fs.readFileSync(ADMIN_HTML_PATH, "utf8")
    const html = injectAdminRuntimeConfig(htmlSource, pageSlug, requestOrigin, initialAuthState)
    sendHtml(response, 200, html, PORTAL_NO_CACHE_HEADERS)
    return true
  }

  if (method === "GET" && pathname === ADMIN_POINTS_PAGE_PATH) {
    if (!fs.existsSync(ADMIN_POINTS_HTML_PATH)) {
      sendJson(response, 404, { error: "Student points page not found" })
      return true
    }
    const html = injectAdminPointsRuntimeConfig(fs.readFileSync(ADMIN_POINTS_HTML_PATH, "utf8"), requestOrigin)
    sendHtml(response, 200, html, PORTAL_NO_CACHE_HEADERS)
    return true
  }

  if (method === "GET" && pathname === PARENT_SETTINGS_PAGE_PATH) {
    const parentSession = await peekParentSession(request)
    if (!parentSession) {
      const next = new URL(PARENT_PORTAL_PAGE_PATH, requestOrigin)
      next.searchParams.set("next", PARENT_SETTINGS_PAGE_PATH)
      sendRedirect(response, 302, `${next.pathname}${next.search}`)
      return true
    }
    if (!fs.existsSync(PORTAL_SETTINGS_HTML_PATH)) {
      sendJson(response, 404, { error: "Portal settings page not found" })
      return true
    }
    response.setHeader(
      "Set-Cookie",
      makeParentSessionCookieValue(readParentSessionIdFromRequest(request), PARENT_SESSION_TTL_SECONDS),
    )
    const html = injectPortalSettingsRuntimeConfig(
      fs.readFileSync(PORTAL_SETTINGS_HTML_PATH, "utf8"),
      "vi",
      PARENT_PORTAL_PAGE_PATH,
      { preferencesPath: PARENT_PREFERENCES_PATH, initialAuthState: buildParentInitialAuthState(parentSession) },
    )
    sendHtml(response, 200, html, PORTAL_NO_CACHE_HEADERS)
    return true
  }

  if (method === "GET" && pathname === STUDENT_SETTINGS_PAGE_PATH) {
    const studentSession = await peekStudentSession(request)
    if (!studentSession) {
      const next = new URL(STUDENT_PORTAL_PAGE_PATH, requestOrigin)
      next.searchParams.set("next", STUDENT_SETTINGS_PAGE_PATH)
      sendRedirect(response, 302, `${next.pathname}${next.search}`)
      return true
    }
    if (!fs.existsSync(PORTAL_SETTINGS_HTML_PATH)) {
      sendJson(response, 404, { error: "Portal settings page not found" })
      return true
    }
    response.setHeader(
      "Set-Cookie",
      makeStudentSessionCookieValue(readStudentSessionIdFromRequest(request), STUDENT_SESSION_TTL_SECONDS),
    )
    const html = injectPortalSettingsRuntimeConfig(
      fs.readFileSync(PORTAL_SETTINGS_HTML_PATH, "utf8"),
      "en",
      STUDENT_PORTAL_PAGE_PATH,
      { preferencesPath: STUDENT_PREFERENCES_PATH, initialAuthState: buildStudentInitialAuthState(studentSession) },
    )
    sendHtml(response, 200, html, PORTAL_NO_CACHE_HEADERS)
    return true
  }

  if (method === "GET" && pathname === PARENT_PORTAL_PAGE_PATH) {
    if (!fs.existsSync(PARENT_PORTAL_HTML_PATH)) {
      sendJson(response, 404, { error: "Parent portal page not found" })
      return true
    }
    const initialAuthState = buildParentInitialAuthState(await peekParentSession(request))
    const html = injectParentRuntimeConfig(
      fs.readFileSync(PARENT_PORTAL_HTML_PATH, "utf8"),
      requestOrigin,
      initialAuthState,
    )
    sendHtml(response, 200, html, PORTAL_NO_CACHE_HEADERS)
    return true
  }

  if (method === "GET" && pathname === STUDENT_PORTAL_PAGE_PATH) {
    if (!fs.existsSync(STUDENT_PORTAL_HTML_PATH)) {
      sendJson(response, 404, { error: "Student portal page not found" })
      return true
    }
    const initialAuthState = buildStudentInitialAuthState(await peekStudentSession(request))
    const html = injectStudentPortalRuntimeConfig(
      fs.readFileSync(STUDENT_PORTAL_HTML_PATH, "utf8"),
      requestOrigin,
      initialAuthState,
    )
    sendHtml(response, 200, html, PORTAL_NO_CACHE_HEADERS)
    return true
  }

  if (method === "GET" && pathname === STUDENT_LIBRARY_PAGE_PATH) {
    const session = await peekStudentSession(request)
    if (!session) {
      const next = new URL(STUDENT_PORTAL_PAGE_PATH, requestOrigin)
      next.searchParams.set("next", STUDENT_LIBRARY_PAGE_PATH)
      sendRedirect(response, 302, `${next.pathname}${next.search}`)
      return true
    }
    if (!fs.existsSync(STUDENT_LIBRARY_HTML_PATH)) {
      sendJson(response, 404, { error: "Student library page not found" })
      return true
    }
    const initialAuthState = buildStudentInitialAuthState(session)
    const html = injectStudentPortalRuntimeConfig(
      fs.readFileSync(STUDENT_LIBRARY_HTML_PATH, "utf8"),
      requestOrigin,
      initialAuthState,
    )
    sendHtml(response, 200, html, PORTAL_NO_CACHE_HEADERS)
    return true
  }

  if (isPathWithinPrefix(pathname, PARENT_API_PREFIX)) {
    allowCors(request, response)

    if (method === "OPTIONS") {
      response.writeHead(204)
      response.end()
      return true
    }

    try {
      const handled = await handleParentApiRequest(request, response, pathname, url)
      if (!handled) sendJson(response, 404, { error: "Parent endpoint not found" })
      return true
    } catch (error) {
      withError(response, request, error)
      return true
    }
  }

  if (isPathWithinPrefix(pathname, STUDENT_API_PREFIX)) {
    allowCors(request, response)

    if (method === "OPTIONS") {
      response.writeHead(204)
      response.end()
      return true
    }

    try {
      const handled = await handleStudentApiRequest(request, response, pathname, url)
      if (!handled) sendJson(response, 404, { error: "Student endpoint not found" })
      return true
    } catch (error) {
      withError(response, request, error)
      return true
    }
  }

  if (!isPathWithinPrefix(pathname, ADMIN_API_PREFIX)) return false

  allowCors(request, response)

  if (method === "OPTIONS") {
    response.writeHead(204)
    response.end()
    return true
  }

  try {
    const handled = await handleApiRequest(request, response, pathname, url)
    if (!handled) {
      sendJson(response, 404, { error: "Admin endpoint not found" })
    }
    return true
  } catch (error) {
    withError(response, request, error)
    return true
  }
}
