import assert from "node:assert/strict"
import fs from "node:fs"
import test from "node:test"
import vm from "node:vm"

const source = fs.readFileSync(new URL("../server/student-admin-routes.mjs", import.meta.url), "utf8")
const draftStart = source.indexOf("async function loadParentProfileDraftPayload(")
const draftEnd = source.indexOf("\nasync function withParentProfileSubmissionWriteLock(", draftStart)
const start = source.indexOf("async function saveParentProfileDraftSubmission(")
const end = source.indexOf("\nasync function setParentProfileSubmissionSubmitted(", start)
const submitStart = source.indexOf("async function setParentProfileSubmissionSubmitted(")
const submitEnd = source.indexOf("\nasync function listParentProfileSubmissions(", submitStart)
const listStart = source.indexOf("async function listParentProfileSubmissions(", submitEnd)
const listEnd = source.indexOf("\nasync function getParentProfileSubmissionById(", listStart)
const writeLockStart = source.indexOf("async function withParentProfileSubmissionWriteLock(")
const writeLockEnd = source.indexOf("\nasync function saveParentProfileDraftSubmission(", writeLockStart)
const parentSubmitRouteStart = source.indexOf("  const submitPathMatch = pathname.match(PARENT_CHILD_PROFILE_SUBMIT_PATH_RE)")
const parentSubmitRouteEnd = source.indexOf("\n\n  return false", parentSubmitRouteStart)
const adminReviewRouteStart = source.indexOf("  if (profileSubmissionMatch && method === \"POST\") {")
const adminReviewRouteEnd = source.indexOf("\n\n  if (method === \"POST\" && pathname === ADMIN_NOTIFY_EMAIL_PATH)", adminReviewRouteStart)
const withErrorStart = source.indexOf("function withError(")
const withErrorEnd = source.indexOf("\nasync function handleLogin(", withErrorStart)
assert.ok(draftStart >= 0 && draftEnd > draftStart)
assert.ok(start >= 0 && end > start)
assert.ok(submitStart >= 0 && submitEnd > submitStart)
assert.ok(listStart >= 0 && listEnd > listStart)
assert.ok(writeLockStart >= 0 && writeLockEnd > writeLockStart)
assert.ok(parentSubmitRouteStart >= 0 && parentSubmitRouteEnd > parentSubmitRouteStart)
assert.ok(adminReviewRouteStart >= 0 && adminReviewRouteEnd > adminReviewRouteStart)
assert.ok(withErrorStart >= 0 && withErrorEnd > withErrorStart)

test("parent profile reload reads only the latest draft for the authenticated parent and linked student", async () => {
  let query = null
  const savedDraft = {
    schoolName: "Draft School",
    otherLanguage: "Saved draft language",
    signatureFullName: "Parent Name",
    signatureEmail: "parent@example.test",
    signatureAgreed: ["yes"],
  }
  const context = vm.createContext({
    normalizeText: (value) => String(value ?? "").trim(),
    PARENT_PROFILE_QUEUE_STATUS_DRAFT: "draft",
    PARENT_PORTAL_MEMORY: { submissions: [] },
    runParentPortalDbOperation: (handler) => handler({
      parentProfileSubmissionQueue: {
        findFirst: async (args) => {
          query = args
          return { draftPayloadJson: savedDraft }
        },
      },
    }),
  })
  const loadDraft = vm.runInContext(`(${source.slice(draftStart, draftEnd)})`, context)
  const payload = await loadDraft({ parentAccountId: "parent-1", studentRefId: "student-1" })
  assert.deepEqual(JSON.parse(JSON.stringify(payload)), savedDraft)
  assert.deepEqual(JSON.parse(JSON.stringify(query.where)), {
    parentAccountId: "parent-1",
    studentRefId: "student-1",
    status: "draft",
  })
  assert.deepEqual(JSON.parse(JSON.stringify(query.orderBy)), { updatedAt: "desc" })
})

test("parent profile reload uses the newest matching draft in volatile test storage", async () => {
  const context = vm.createContext({
    normalizeText: (value) => String(value ?? "").trim(),
    PARENT_PROFILE_QUEUE_STATUS_DRAFT: "draft",
    PARENT_PORTAL_MEMORY: {
      submissions: [
        { parentAccountId: "parent-1", studentRefId: "student-1", status: "draft", updatedAt: "2026-01-01T00:00:00.000Z", draftPayloadJson: { schoolName: "Older" } },
        { parentAccountId: "parent-1", studentRefId: "student-1", status: "draft", updatedAt: "2026-01-02T00:00:00.000Z", draftPayloadJson: { schoolName: "Newest", signatureAgreed: ["yes"] } },
        { parentAccountId: "parent-2", studentRefId: "student-1", status: "draft", updatedAt: "2026-01-03T00:00:00.000Z", draftPayloadJson: { schoolName: "Other parent" } },
      ],
    },
    runParentPortalDbOperation: async (_handler, memoryFallback) => memoryFallback(),
  })
  const loadDraft = vm.runInContext(`(${source.slice(draftStart, draftEnd)})`, context)
  const payload = await loadDraft({ parentAccountId: "parent-1", studentRefId: "student-1" })
  assert.deepEqual(JSON.parse(JSON.stringify(payload)), { schoolName: "Newest", signatureAgreed: ["yes"] })
})

test("repeated parent draft saves preserve earlier fields and replace only edited fields", async () => {
  let row = null
  let transactionTail = Promise.resolve()
  const lockKeys = []
  const prisma = {
    $transaction: async (handler) => {
      const previousTransaction = transactionTail
      let releaseTransaction
      transactionTail = new Promise((resolve) => { releaseTransaction = resolve })
      await previousTransaction
      try {
        return await handler(prisma)
      } finally {
        releaseTransaction()
      }
    },
    $executeRaw: async (strings, ...values) => {
      lockKeys.push({ query: Array.from(strings).join("?"), values })
      return 1
    },
    parentProfileSubmissionQueue: {
      findFirst: async () => row,
      create: async ({ data }) => (row = { id: "draft-1", ...data, createdAt: new Date(), updatedAt: new Date() }),
      update: async ({ data }) => (row = { ...row, ...data, updatedAt: new Date() }),
    },
  }
  const context = vm.createContext({
    Date,
    normalizeText: (value) => String(value ?? "").trim(),
    PARENT_PROFILE_QUEUE_STATUS_DRAFT: "draft",
    runParentPortalDbOperation: (handler) => handler(prisma),
    mapParentProfileSubmissionRecord: (record) => record,
    buildProfileDiffSnapshot: (profile, patch) => ({ changedFields: Object.entries(patch).filter(([key, value]) => JSON.stringify(profile[key] ?? null) !== JSON.stringify(value ?? null)).map(([fieldKey, to]) => ({ fieldKey, to })) }),
  })
  const save = vm.runInContext(`(${source.slice(start, end)})`, context)
  context.withParentProfileSubmissionWriteLock = vm.runInContext(
    `(${source.slice(writeLockStart, writeLockEnd)})`,
    context,
  )
  const common = { parentAccountId: "parent-1", studentRefId: "student-1", currentProfile: { fullName: "Old" } }
  await save({ ...common, draftPayloadJson: { fullName: "New", signatureFullName: "Parent", signatureEmail: "parent@example.test", signatureAgreed: ["yes"] } })
  const saved = await save({ ...common, draftPayloadJson: { fullName: "Newest", motherPhone: "123" } })
  assert.deepEqual(JSON.parse(JSON.stringify(saved.draftPayloadJson)), { fullName: "Newest", signatureFullName: "Parent", signatureEmail: "parent@example.test", signatureAgreed: ["yes"], motherPhone: "123" })
  assert.equal(saved.diffPayloadJson.changedFields.length, 5)

  const repeated = await save({ ...common, draftPayloadJson: { fullName: "Newest", motherPhone: "123" } })
  assert.deepEqual(JSON.parse(JSON.stringify(repeated.draftPayloadJson)), JSON.parse(JSON.stringify(saved.draftPayloadJson)))

  await Promise.all([
    save({ ...common, draftPayloadJson: { motherPhone: "456" } }),
    save({ ...common, draftPayloadJson: { schoolName: "Concurrent School" } }),
  ])
  assert.equal(row.draftPayloadJson.motherPhone, "456")
  assert.equal(row.draftPayloadJson.schoolName, "Concurrent School")
  assert.equal(lockKeys.length, 5)
  assert.ok(lockKeys.every(({ query }) => query.includes("pg_advisory_xact_lock")))
  assert.ok(lockKeys.every(({ values }) => values[0] === "parent-profile:parent-1:student-1"))
})

test("parent submission enters the review queue without changing the official profile", async () => {
  const originalOfficialProfile = { fullName: "Synthetic Learner", schoolName: "Official School" }
  const officialProfile = structuredClone(originalOfficialProfile)
  let row = {
    id: "synthetic-parent-profile-submission-019",
    parentAccountId: "synthetic-parent-019",
    studentRefId: "synthetic-student-019",
    status: "draft",
    draftPayloadJson: {
      fullName: "Updated Synthetic Learner",
      schoolName: "Requested School",
      signatureFullName: "Synthetic Parent",
      signatureEmail: "parent@example.invalid",
      signatureAgreed: ["yes"],
    },
    comment: null,
    submittedAt: null,
    reviewedAt: null,
    createdAt: new Date("2026-11-17T00:00:00.000Z"),
    updatedAt: new Date("2026-11-17T00:00:00.000Z"),
  }
  let officialProfileWrites = 0
  const prisma = {
    $transaction: async (handler) => handler(prisma),
    $executeRaw: async () => 1,
    parentProfileSubmissionQueue: {
      findFirst: async ({ where }) => row.parentAccountId === where.parentAccountId
        && row.studentRefId === where.studentRefId
        && row.status === where.status
        ? row
        : null,
      update: async ({ data }) => {
        row = { ...row, ...data, updatedAt: new Date("2026-11-17T00:01:00.000Z") }
        return row
      },
      findMany: async ({ where }) => {
        if (where.parentAccountId && row.parentAccountId !== where.parentAccountId) return []
        if (where.status?.in?.length && !where.status.in.includes(row.status)) return []
        return [row]
      },
    },
    studentProfile: {
      update: async () => { officialProfileWrites += 1 },
      create: async () => { officialProfileWrites += 1 },
    },
  }
  const context = vm.createContext({
    Date,
    normalizeText: (value) => String(value ?? "").trim(),
    normalizeLower: (value) => String(value ?? "").trim().toLowerCase(),
    resolveBoolean: (value, fallback = false) => value === true || String(value).toLowerCase() === "true" || (value === undefined ? fallback : false),
    PARENT_PROFILE_QUEUE_STATUS_DRAFT: "draft",
    PARENT_PROFILE_QUEUE_STATUS_SUBMITTED: "submitted",
    PARENT_PROFILE_QUEUE_ALLOWED_STATUSES: new Set(["draft", "submitted", "approved", "rejected"]),
    runParentPortalDbOperation: (handler) => handler(prisma),
    mapParentProfileSubmissionRecord: (record) => record,
    PARENT_PORTAL_MEMORY: { submissions: [] },
  })
  context.withParentProfileSubmissionWriteLock = vm.runInContext(
    `(${source.slice(writeLockStart, writeLockEnd)})`,
    context,
  )
  const submit = vm.runInContext(`(${source.slice(submitStart, submitEnd)})`, context)
  const list = vm.runInContext(`(${source.slice(listStart, listEnd)})`, context)
  const submitted = await submit({
    parentAccountId: "synthetic-parent-019",
    studentRefId: "synthetic-student-019",
    comment: "Synthetic review request",
  })
  const repeatedSubmission = await submit({
    parentAccountId: "synthetic-parent-019",
    studentRefId: "synthetic-student-019",
    comment: "Synthetic review request",
  })
  const queued = await list({ statuses: ["submitted"], parentAccountId: "synthetic-parent-019" })

  assert.equal(submitted.status, "submitted")
  assert.ok(submitted.submittedAt)
  assert.equal(repeatedSubmission, null)
  assert.equal(row.status, "submitted")
  assert.equal(queued.length, 1)
  assert.equal(queued[0].id, "synthetic-parent-profile-submission-019")
  assert.deepEqual(JSON.parse(JSON.stringify(queued[0].draftPayloadJson)), {
    fullName: "Updated Synthetic Learner",
    schoolName: "Requested School",
    signatureFullName: "Synthetic Parent",
    signatureEmail: "parent@example.invalid",
    signatureAgreed: ["yes"],
  })
  assert.deepEqual(officialProfile, originalOfficialProfile)
  assert.equal(officialProfileWrites, 0)

  const route = source.slice(parentSubmitRouteStart, parentSubmitRouteEnd)
  assert.match(route, /setParentProfileSubmissionSubmitted\(/)
  assert.doesNotMatch(route, /studentProfile\.(?:create|update)\(/)
})

test("parent submission approval updates only its linked official profile and retains signature evidence", async () => {
  const submission = {
    id: "synthetic-approval-submission-021",
    studentRefId: "synthetic-approval-student-021",
    status: "submitted",
    draftPayloadJson: {
      fullName: "Updated Synthetic Learner",
      studentEmail: "  Learner.Email@Example.Invalid  ",
      signatureFullName: "Synthetic Parent",
      signatureEmail: "parent@example.invalid",
      signatureAgreed: ["yes"],
      eaglesId: "attempted-id-change",
      studentNumber: 999999,
      adminOnlyValue: "discard this field",
    },
    adminEditedPayloadJson: null,
    diffPayloadJson: {},
  }
  const existingProfile = {
    studentRefId: "synthetic-approval-student-021",
    fullName: "Original Synthetic Learner",
    normalizedFormPayload: { existingNormalized: "keep" },
    rawFormPayload: { existingRaw: "keep" },
  }
  let profileLookupWhere = null
  let profileUpdateCall = null
  let profileCreateCall = null
  let studentUpdateCall = null
  let moodleProvisioningCall = null
  let queueUpdate = null
  let responsePayload = null
  const prisma = {
    studentProfile: {
      findUnique: async ({ where }) => {
        profileLookupWhere = where
        return existingProfile
      },
      update: async (args) => {
        profileUpdateCall = args
        return { ...existingProfile, ...args.data }
      },
      create: async (args) => {
        profileCreateCall = args
        return args.data
      },
    },
    student: {
      update: async (args) => {
        studentUpdateCall = args
        return { id: args.where.id, eaglesId: "SYNTHETIC-021", studentNumber: 21021, email: args.data.email }
      },
    },
    $transaction: async (handler) => handler(prisma),
  }
  const context = vm.createContext({
    Date,
    Error,
    PARENT_PROFILE_IMMUTABLE_FIELDS: new Set(["eaglesId", "studentNumber"]),
    PARENT_PROFILE_EDITABLE_FIELDS: new Set(["fullName", "studentEmail", "signatureFullName", "signatureEmail", "signatureAgreed", "eaglesId", "studentNumber"]),
    PARENT_PROFILE_QUEUE_STATUS_APPROVED: "approved",
    normalizeText: (value) => String(value ?? "").trim(),
    normalizeLower: (value) => String(value ?? "").trim().toLowerCase(),
    isMoodleProvisioningEnabled: () => true,
    queueStudentProvisioning: async (_tx, payload) => { moodleProvisioningCall = payload },
    normalizeParentProfilePatch: (patch) => ({ ...patch }),
    listParentProfileFieldLocks: async () => [],
    getParentProfileSubmissionById: async (id) => id === submission.id ? submission : null,
    getSharedPrismaClient: async () => prisma,
    buildProfileDiffSnapshot: (profile, patch) => ({
      changedFields: Object.entries(patch)
        .filter(([key, value]) => JSON.stringify(profile?.[key] ?? null) !== JSON.stringify(value ?? null))
        .map(([fieldKey, to]) => ({ fieldKey, from: profile?.[fieldKey] ?? null, to })),
    }),
    updateParentProfileSubmissionById: async (id, patch) => {
      assert.equal(id, submission.id)
      queueUpdate = patch
      return { ...submission, ...patch }
    },
    assertCanManageUsers: () => {},
    nowIso: () => "2026-11-17T08:30:00.000Z",
    parseBody: async () => ({ action: "approve" }),
    sendJson: (_response, status, payload) => {
      responsePayload = { status, payload }
    },
    decodeURIComponent,
    PARENT_PROFILE_QUEUE_STATUS_SUBMITTED: "submitted",
    profileSubmissionMatch: ["/api/admin/profile-submissions/synthetic-approval-submission-021", submission.id],
    method: "POST",
    pathname: `/api/admin/profile-submissions/${submission.id}`,
    rolePolicy: { canManageUsers: true },
    session: { username: "synthetic-admin-021" },
    request: {},
    response: {},
  })
  const handleReview = vm.runInContext(
    `(async () => { ${source.slice(adminReviewRouteStart, adminReviewRouteEnd)} })`,
    context,
  )
  const handled = await handleReview()

  assert.equal(handled, true)
  assert.deepEqual(JSON.parse(JSON.stringify(profileLookupWhere)), {
    studentRefId: "synthetic-approval-student-021",
  })
  assert.equal(profileUpdateCall.where.studentRefId, "synthetic-approval-student-021")
  assert.equal(profileCreateCall, null)
  assert.equal(profileUpdateCall.data.fullName, "Updated Synthetic Learner")
  assert.equal(profileUpdateCall.data.studentEmail, "learner.email@example.invalid")
  assert.deepEqual(JSON.parse(JSON.stringify(studentUpdateCall)), {
    where: { id: "synthetic-approval-student-021" },
    data: { email: "learner.email@example.invalid" },
  })
  assert.equal(moodleProvisioningCall.student.email, "learner.email@example.invalid")
  assert.equal(moodleProvisioningCall.profile.studentEmail, "learner.email@example.invalid")
  assert.equal(profileUpdateCall.data.signatureFullName, "Synthetic Parent")
  assert.equal(profileUpdateCall.data.signatureEmail, "parent@example.invalid")
  assert.equal(Object.hasOwn(profileUpdateCall.data, "signatureAgreed"), false)
  assert.equal(profileUpdateCall.data.normalizedFormPayload.existingNormalized, "keep")
  assert.equal(profileUpdateCall.data.rawFormPayload.existingRaw, "keep")
  for (const payload of [profileUpdateCall.data.normalizedFormPayload, profileUpdateCall.data.rawFormPayload]) {
    assert.equal(payload.signatureFullName, "Synthetic Parent")
    assert.equal(payload.signatureEmail, "parent@example.invalid")
    assert.deepEqual(JSON.parse(JSON.stringify(payload.signatureAgreed)), ["yes"])
  }
  assert.equal(Object.hasOwn(profileUpdateCall.data, "eaglesId"), false)
  assert.equal(Object.hasOwn(profileUpdateCall.data, "studentNumber"), false)
  assert.equal(Object.hasOwn(profileUpdateCall.data, "adminOnlyValue"), false)
  assert.equal(queueUpdate.status, "approved")
  assert.equal(queueUpdate.reviewedByUsername, "synthetic-admin-021")
  assert.ok(queueUpdate.diffPayloadJson.changedFields.some((field) => field.fieldKey === "fullName"))
  assert.equal(responsePayload.status, 200)
  assert.equal(responsePayload.payload.action, "approve")
  assert.equal(responsePayload.payload.item.status, "approved")
})

test("parent submission is restricted to the authenticated parent's linked child", async () => {
  const parentContext = {
    parentsId: "synthetic-parent-id-022",
    parentAccountId: "synthetic-parent-account-022",
  }
  let submissionArgs = null
  let completedStudentRefId = ""
  let parentScope = null
  let responsePayload = null
  let requestedEaglesId = "synthetic-linked-child-022"
  let availableChildren = [{
    eaglesId: "synthetic-linked-child-022",
    studentRefId: "synthetic-linked-student-022",
  }]
  const context = vm.createContext({
    Error,
    PARENT_CHILD_PROFILE_SUBMIT_PATH_RE: /^\/api\/parent\/children\/([^/]+)\/profile-submit$/,
    PARENT_PROFILE_QUEUE_STATUS_SUBMITTED: "submitted",
    normalizeText: (value) => String(value ?? "").trim(),
    normalizeLower: (value) => String(value ?? "").trim().toLowerCase(),
    decodeURIComponent,
    parseBody: async () => ({ comment: "synthetic parent submission" }),
    listParentLinkedStudents: async (scope) => {
      parentScope = scope
      return availableChildren
    },
    setParentProfileSubmissionSubmitted: async (args) => {
      submissionArgs = args
      return { id: "synthetic-submission-022" }
    },
    markParentProfileInvitationCompleted: async ({ studentRefId }) => {
      completedStudentRefId = studentRefId
    },
    sendJson: (_response, status, payload) => {
      responsePayload = { status, payload }
    },
    pathname: `/api/parent/children/${requestedEaglesId}/profile-submit`,
    method: "POST",
    parentContext,
    request: {},
    response: {},
  })
  const submitRoute = vm.runInContext(
    `(async () => { ${source.slice(parentSubmitRouteStart, parentSubmitRouteEnd)} })`,
    context,
  )

  assert.equal(await submitRoute(), true)
  assert.deepEqual(JSON.parse(JSON.stringify(parentScope)), {
    parentsId: "synthetic-parent-id-022",
    parentAccountId: "synthetic-parent-account-022",
  })
  assert.deepEqual(JSON.parse(JSON.stringify(submissionArgs)), {
    parentAccountId: "synthetic-parent-account-022",
    studentRefId: "synthetic-linked-student-022",
    comment: "synthetic parent submission",
  })
  assert.equal(completedStudentRefId, "synthetic-linked-student-022")
  assert.equal(responsePayload.status, 200)
  assert.equal(responsePayload.payload.status, "submitted")

  availableChildren = [{ eaglesId: "somebody-elses-child", studentRefId: "synthetic-other-student-022" }]
  requestedEaglesId = "synthetic-unlinked-child-022"
  context.pathname = `/api/parent/children/${requestedEaglesId}/profile-submit`
  submissionArgs = null
  let accessError = null
  try {
    await submitRoute()
  } catch (error) {
    accessError = error
  }
  assert.equal(accessError?.statusCode, 403)
  assert.match(accessError?.message || "", /not linked to this parent account/i)
  assert.equal(submissionArgs, null)
  assert.equal(completedStudentRefId, "synthetic-linked-student-022")
})

test("parent profile approval refuses locked fields before writing the official profile", async () => {
  const submission = {
    id: "synthetic-locked-submission-022",
    studentRefId: "synthetic-locked-student-022",
    status: "submitted",
    draftPayloadJson: { fullName: "Blocked Synthetic Name" },
    adminEditedPayloadJson: null,
  }
  let lockLookupStudentRefId = ""
  let queueFailureUpdate = null
  let profileWrites = 0
  let responsePayload = null
  const context = vm.createContext({
    Error,
    PARENT_PROFILE_IMMUTABLE_FIELDS: new Set(["eaglesId", "studentNumber"]),
    PARENT_PROFILE_EDITABLE_FIELDS: new Set(["fullName"]),
    PARENT_PROFILE_QUEUE_STATUS_APPROVED: "approved",
    normalizeText: (value) => String(value ?? "").trim(),
    normalizeLower: (value) => String(value ?? "").trim().toLowerCase(),
    normalizeParentProfilePatch: (patch) => ({ ...patch }),
    listParentProfileFieldLocks: async (studentRefId) => {
      lockLookupStudentRefId = studentRefId
      return ["fullName"]
    },
    getParentProfileSubmissionById: async (id) => id === submission.id ? submission : null,
    updateParentProfileSubmissionById: async (_id, patch) => {
      queueFailureUpdate = patch
      return { ...submission, ...patch }
    },
    getSharedPrismaClient: async () => {
      profileWrites += 1
      throw new Error("Official profile access must not happen for a locked field")
    },
    assertCanManageUsers: () => {},
    nowIso: () => "2026-11-17T09:00:00.000Z",
    parseBody: async () => ({ action: "approve" }),
    sendJson: (_response, status, payload) => {
      responsePayload = { status, payload }
    },
    decodeURIComponent,
    PARENT_PROFILE_QUEUE_STATUS_SUBMITTED: "submitted",
    profileSubmissionMatch: ["/api/admin/profile-submissions/synthetic-locked-submission-022", submission.id],
    method: "POST",
    pathname: `/api/admin/profile-submissions/${submission.id}`,
    rolePolicy: { canManageUsers: true },
    session: { username: "synthetic-admin-022" },
    request: {},
    response: {},
  })
  const approveRoute = vm.runInContext(
    `(async () => { ${source.slice(adminReviewRouteStart, adminReviewRouteEnd)} })`,
    context,
  )

  assert.equal(await approveRoute(), true)
  assert.equal(lockLookupStudentRefId, "synthetic-locked-student-022")
  assert.equal(profileWrites, 0)
  assert.equal(queueFailureUpdate.failurePoint, "lock-conflict")
  assert.match(queueFailureUpdate.rejectionReason, /fullName/)
  assert.equal(queueFailureUpdate.status, undefined)
  assert.equal(responsePayload.status, 409)
  assert.equal(responsePayload.payload.ok, false)
  assert.match(responsePayload.payload.error, /locked fields/i)
})

test("parent profile rejection requires and records an auditable reason without changing the official profile", async () => {
  const submission = {
    id: "synthetic-rejection-submission-023",
    studentRefId: "synthetic-rejection-student-023",
    status: "submitted",
    draftPayloadJson: { fullName: "Unchanged Synthetic Learner" },
  }
  let requestPayload = { action: "reject" }
  let queueUpdate = null
  let queueUpdateCalls = 0
  let profileTouches = 0
  let responsePayload = null
  const context = vm.createContext({
    Error,
    PARENT_PROFILE_QUEUE_STATUS_REJECTED: "rejected",
    normalizeText: (value) => String(value ?? "").trim(),
    normalizeLower: (value) => String(value ?? "").trim().toLowerCase(),
    getParentProfileSubmissionById: async (id) => id === submission.id ? submission : null,
    updateParentProfileSubmissionById: async (_id, patch) => {
      queueUpdate = patch
      queueUpdateCalls += 1
      Object.assign(submission, patch)
      return { ...submission }
    },
    getSharedPrismaClient: async () => {
      profileTouches += 1
      throw new Error("Rejection must not load or write an official profile")
    },
    assertCanManageUsers: () => {},
    nowIso: () => "2026-11-17T10:00:00.000Z",
    parseBody: async () => requestPayload,
    sendJson: (_response, status, payload) => {
      responsePayload = { status, payload }
    },
    decodeURIComponent,
    PARENT_PROFILE_QUEUE_STATUS_SUBMITTED: "submitted",
    profileSubmissionMatch: ["/api/admin/profile-submissions/synthetic-rejection-submission-023", submission.id],
    method: "POST",
    pathname: `/api/admin/profile-submissions/${submission.id}`,
    rolePolicy: { canManageUsers: true },
    session: { username: "synthetic-admin-023" },
    request: {},
    response: {},
  })
  const rejectRoute = vm.runInContext(
    `(async () => { ${source.slice(adminReviewRouteStart, adminReviewRouteEnd)} })`,
    context,
  )

  let missingReasonError = null
  try {
    await rejectRoute()
  } catch (error) {
    missingReasonError = error
  }
  assert.equal(missingReasonError?.statusCode, 400)
  assert.match(missingReasonError?.message || "", /rejection reason is required/i)
  assert.equal(queueUpdate, null)
  assert.equal(profileTouches, 0)

  requestPayload = { action: "reject", rejectionReason: "Please verify the submitted name." }
  assert.equal(await rejectRoute(), true)
  assert.deepEqual(JSON.parse(JSON.stringify(queueUpdate)), {
    status: "rejected",
    rejectionReason: "Please verify the submitted name.",
    reviewedByUsername: "synthetic-admin-023",
    reviewedAt: "2026-11-17T10:00:00.000Z",
  })
  assert.equal(profileTouches, 0)
  assert.equal(responsePayload.status, 200)
  assert.equal(responsePayload.payload.action, "reject")
  assert.equal(responsePayload.payload.item.status, "rejected")
  assert.equal(responsePayload.payload.item.rejectionReason, "Please verify the submitted name.")
  assert.equal(queueUpdateCalls, 1)

  assert.equal(await rejectRoute(), true)
  assert.equal(queueUpdateCalls, 1)
  assert.equal(responsePayload.payload.alreadyReviewed, true)
  assert.equal(profileTouches, 0)
})

test("parent profile review retries are idempotent and conflicting repeat decisions are rejected", async () => {
  const submission = {
    id: "synthetic-review-retry-submission-026",
    studentRefId: "synthetic-review-retry-student-026",
    status: "submitted",
    draftPayloadJson: { fullName: "Updated Synthetic Learner" },
  }
  let payload = { action: "approve" }
  let profileWrites = 0
  let queueWrites = 0
  let responsePayload = null
  const profile = { studentRefId: submission.studentRefId, fullName: "Original Synthetic Learner" }
  const context = vm.createContext({
    Error,
    PARENT_PROFILE_IMMUTABLE_FIELDS: new Set(["eaglesId", "studentNumber"]),
    PARENT_PROFILE_EDITABLE_FIELDS: new Set(["fullName"]),
    PARENT_PROFILE_QUEUE_STATUS_APPROVED: "approved",
    PARENT_PROFILE_QUEUE_STATUS_REJECTED: "rejected",
    normalizeText: (value) => String(value ?? "").trim(),
    normalizeLower: (value) => String(value ?? "").trim().toLowerCase(),
    normalizeParentProfilePatch: (patch) => ({ ...patch }),
    listParentProfileFieldLocks: async () => [],
    getParentProfileSubmissionById: async (id) => id === submission.id ? submission : null,
    getSharedPrismaClient: async () => ({
      studentProfile: {
        findUnique: async () => profile,
        update: async ({ data }) => {
          profileWrites += 1
          Object.assign(profile, data)
          return profile
        },
        create: async () => assert.fail("Expected an existing synthetic profile"),
      },
    }),
    buildProfileDiffSnapshot: () => ({ changedFields: [] }),
    updateParentProfileSubmissionById: async (_id, patch) => {
      queueWrites += 1
      Object.assign(submission, patch)
      return { ...submission }
    },
    assertCanManageUsers: () => {},
    nowIso: () => "2026-11-17T12:00:00.000Z",
    parseBody: async () => payload,
    sendJson: (_response, status, body) => {
      responsePayload = { status, body }
    },
    decodeURIComponent,
    PARENT_PROFILE_QUEUE_STATUS_SUBMITTED: "submitted",
    profileSubmissionMatch: ["/api/admin/profile-submissions/synthetic-review-retry-submission-026", submission.id],
    method: "POST",
    pathname: `/api/admin/profile-submissions/${submission.id}`,
    rolePolicy: { canManageUsers: true },
    session: { username: "synthetic-admin-026" },
    request: {},
    response: {},
  })
  const reviewRoute = vm.runInContext(
    `(async () => { ${source.slice(adminReviewRouteStart, adminReviewRouteEnd)} })`,
    context,
  )

  assert.equal(await reviewRoute(), true)
  assert.equal(responsePayload.status, 200)
  assert.equal(submission.status, "approved")
  assert.equal(profileWrites, 1)
  assert.equal(queueWrites, 1)

  assert.equal(await reviewRoute(), true)
  assert.equal(responsePayload.body.alreadyReviewed, true)
  assert.equal(responsePayload.body.item.status, "approved")
  assert.equal(profileWrites, 1)
  assert.equal(queueWrites, 1)

  payload = { action: "reject", rejectionReason: "Synthetic conflicting decision" }
  assert.equal(await reviewRoute(), true)
  assert.equal(responsePayload.status, 409)
  assert.equal(responsePayload.body.ok, false)
  assert.equal(responsePayload.body.item.status, "approved")
  assert.equal(profileWrites, 1)
  assert.equal(queueWrites, 1)
})

test("failed parent profile approval reports persistence failure and keeps the submission unapproved", async () => {
  const submission = {
    id: "synthetic-failed-approval-submission-024",
    studentRefId: "synthetic-failed-approval-student-024",
    status: "submitted",
    draftPayloadJson: { fullName: "Updated Synthetic Learner" },
  }
  const row = { ...submission }
  const queueUpdates = []
  let profileUpdateAttempts = 0
  let responsePayload = null
  const context = vm.createContext({
    Date,
    Error,
    PARENT_PROFILE_IMMUTABLE_FIELDS: new Set(["eaglesId", "studentNumber"]),
    PARENT_PROFILE_EDITABLE_FIELDS: new Set(["fullName"]),
    PARENT_PROFILE_QUEUE_STATUS_APPROVED: "approved",
    normalizeText: (value) => String(value ?? "").trim(),
    normalizeLower: (value) => String(value ?? "").trim().toLowerCase(),
    normalizeParentProfilePatch: (patch) => ({ ...patch }),
    listParentProfileFieldLocks: async () => [],
    getParentProfileSubmissionById: async (id) => id === row.id ? row : null,
    getSharedPrismaClient: async () => ({
      studentProfile: {
        findUnique: async () => ({
          studentRefId: submission.studentRefId,
          fullName: "Original Synthetic Learner",
        }),
        update: async () => {
          profileUpdateAttempts += 1
          const error = new Error("Synthetic student profile write failed")
          error.statusCode = 503
          throw error
        },
        create: async () => {
          throw new Error("Existing synthetic profile must use update")
        },
      },
    }),
    buildProfileDiffSnapshot: () => ({ changedFields: [] }),
    updateParentProfileSubmissionById: async (id, patch) => {
      assert.equal(id, row.id)
      queueUpdates.push(patch)
      Object.assign(row, patch)
      return { ...row }
    },
    assertCanManageUsers: () => {},
    nowIso: () => "2026-11-17T11:00:00.000Z",
    parseBody: async () => ({ action: "approve" }),
    sendJson: (_response, status, payload) => {
      responsePayload = { status, payload }
    },
    allowCors: () => {},
    decodeURIComponent,
    PARENT_PROFILE_QUEUE_STATUS_SUBMITTED: "submitted",
    profileSubmissionMatch: ["/api/admin/profile-submissions/synthetic-failed-approval-submission-024", row.id],
    method: "POST",
    pathname: `/api/admin/profile-submissions/${row.id}`,
    rolePolicy: { canManageUsers: true },
    session: { username: "synthetic-admin-024" },
    request: {},
    response: {},
  })
  const approveRoute = vm.runInContext(
    `(async () => { ${source.slice(adminReviewRouteStart, adminReviewRouteEnd)} })`,
    context,
  )
  const reportError = vm.runInContext(`(${source.slice(withErrorStart, withErrorEnd)})`, context)

  let approvalError = null
  try {
    await approveRoute()
  } catch (error) {
    approvalError = error
  }
  assert.equal(approvalError?.statusCode, 503)
  assert.match(approvalError?.message || "", /synthetic student profile write failed/i)
  reportError(context.response, context.request, approvalError)

  assert.equal(profileUpdateAttempts, 1)
  assert.equal(queueUpdates.length, 1)
  assert.deepEqual(JSON.parse(JSON.stringify(queueUpdates[0])), {
    failurePoint: "merge-write",
    rejectionReason: "Synthetic student profile write failed",
    reviewedByUsername: "synthetic-admin-024",
    reviewedAt: "2026-11-17T11:00:00.000Z",
  })
  assert.equal(row.status, "submitted")
  assert.equal(row.failurePoint, "merge-write")
  assert.equal(responsePayload.status, 503)
  assert.equal(responsePayload.payload.error, "Synthetic student profile write failed")
  assert.equal(Object.hasOwn(responsePayload.payload, "action"), false)
  assert.equal(Object.hasOwn(responsePayload.payload, "item"), false)
})

test("parent approval queue-write failure reports partial profile persistence without marking approval complete", async () => {
  const submission = {
    id: "synthetic-partial-approval-submission-026",
    studentRefId: "synthetic-partial-approval-student-026",
    status: "submitted",
    draftPayloadJson: { fullName: "Updated Synthetic Learner" },
  }
  const row = { ...submission }
  const profile = { studentRefId: submission.studentRefId, fullName: "Original Synthetic Learner" }
  const queueUpdates = []
  let profileWrites = 0
  let responsePayload = null
  const context = vm.createContext({
    Error,
    PARENT_PROFILE_IMMUTABLE_FIELDS: new Set(["eaglesId", "studentNumber"]),
    PARENT_PROFILE_EDITABLE_FIELDS: new Set(["fullName"]),
    PARENT_PROFILE_QUEUE_STATUS_APPROVED: "approved",
    normalizeText: (value) => String(value ?? "").trim(),
    normalizeLower: (value) => String(value ?? "").trim().toLowerCase(),
    normalizeParentProfilePatch: (patch) => ({ ...patch }),
    listParentProfileFieldLocks: async () => [],
    getParentProfileSubmissionById: async (id) => id === row.id ? row : null,
    getSharedPrismaClient: async () => ({
      studentProfile: {
        findUnique: async () => profile,
        update: async ({ data }) => {
          profileWrites += 1
          Object.assign(profile, data)
          return profile
        },
        create: async () => assert.fail("Expected an existing synthetic profile"),
      },
    }),
    buildProfileDiffSnapshot: () => ({ changedFields: [{ fieldKey: "fullName" }] }),
    updateParentProfileSubmissionById: async (id, patch) => {
      assert.equal(id, row.id)
      queueUpdates.push(patch)
      if (queueUpdates.length === 1) {
        const error = new Error("Synthetic approval queue write failed")
        error.statusCode = 503
        throw error
      }
      Object.assign(row, patch)
      return { ...row }
    },
    assertCanManageUsers: () => {},
    nowIso: () => "2026-11-17T13:00:00.000Z",
    parseBody: async () => ({ action: "approve" }),
    sendJson: (_response, status, payload) => {
      responsePayload = { status, payload }
    },
    allowCors: () => {},
    decodeURIComponent,
    PARENT_PROFILE_QUEUE_STATUS_SUBMITTED: "submitted",
    profileSubmissionMatch: ["/api/admin/profile-submissions/synthetic-partial-approval-submission-026", row.id],
    method: "POST",
    pathname: `/api/admin/profile-submissions/${row.id}`,
    rolePolicy: { canManageUsers: true },
    session: { username: "synthetic-admin-026" },
    request: {},
    response: {},
  })
  const reviewRoute = vm.runInContext(
    `(async () => { ${source.slice(adminReviewRouteStart, adminReviewRouteEnd)} })`,
    context,
  )
  const reportError = vm.runInContext(`(${source.slice(withErrorStart, withErrorEnd)})`, context)

  let approvalError = null
  try {
    await reviewRoute()
  } catch (error) {
    approvalError = error
  }
  reportError(context.response, context.request, approvalError)

  assert.equal(profileWrites, 1)
  assert.equal(profile.fullName, "Updated Synthetic Learner")
  assert.equal(queueUpdates.length, 2)
  assert.equal(queueUpdates[0].status, "approved")
  assert.equal(queueUpdates[1].failurePoint, "merge-write")
  assert.equal(row.status, "submitted")
  assert.equal(row.failurePoint, "merge-write")
  assert.equal(row.rejectionReason, "Synthetic approval queue write failed")
  assert.equal(responsePayload.status, 503)
  assert.equal(responsePayload.payload.error, "Synthetic approval queue write failed")
  assert.equal(Object.hasOwn(responsePayload.payload, "action"), false)
})
