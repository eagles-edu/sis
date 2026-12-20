import assert from "node:assert/strict"
import crypto from "node:crypto"
import { randomUUID } from "node:crypto"
import fs from "node:fs"
import test from "node:test"
import "../tools/assert-prisma-environment.mjs"
import { applyKeepaliveTestEnvironment, readKeepaliveTestEnvironment } from "../tools/keepalive-test-environment.mjs"

const COMMAND_PROCESSOR = fs.readFileSync(new URL("../integrations/moodle/enrol/sis/classes/local/command_processor.php", import.meta.url), "utf8")
const MOODLE_SETTINGS = fs.readFileSync(new URL("../integrations/moodle/enrol/sis/settings.php", import.meta.url), "utf8")
const MOODLE_SYNC_TASK = fs.readFileSync(new URL("../integrations/moodle/enrol/sis/classes/task/sync.php", import.meta.url), "utf8")
const MOODLE_ROSTER_IMPORTER = fs.readFileSync(new URL("../integrations/moodle/enrol/sis/classes/local/roster_importer.php", import.meta.url), "utf8")
const MOODLE_ENROLMENT_LANGUAGE = fs.readFileSync(new URL("../integrations/moodle/enrol/sis/lang/en/enrol_sis.php", import.meta.url), "utf8")

test("Moodle command contract binds SIS identities and never hard-deletes a student", () => {
  assert.match(COMMAND_PROCESSOR, /'username'\s*=>\s*\$eaglesid/u)
  assert.match(COMMAND_PROCESSOR, /'idnumber'\s*=>\s*\$studentnumber/u)
  assert.match(COMMAND_PROCESSOR, /'moodleProfile'\s*\]\s*\?\?\s*null/u)
  assert.match(COMMAND_PROCESSOR, /'add_cohort'\s*=>\s*\$this->add_cohort_member\(\$payload\)/u)
  assert.match(COMMAND_PROCESSOR, /'disable_user'\s*=>\s*\$this->disable_user\(\$payload\)/u)
  assert.match(COMMAND_PROCESSOR, /\$user->suspended\s*=\s*1;[\s\S]*?user_update_user\(\$user, false, true\)/u)
  assert.doesNotMatch(COMMAND_PROCESSOR, /\buser_delete_user\s*\(/u)
})

test("Moodle provisioning and roster import default to fail-closed dry run", () => {
  assert.match(MOODLE_SETTINGS, /admin_setting_configcheckbox\(\s*'enrol_sis\/dryrun'[\s\S]*?\n\s*1\s*\n\s*\)/u)
  assert.match(MOODLE_SYNC_TASK, /if \(\(bool\)get_config\('enrol_sis', 'dryrun'\)\)\s*\{\s*mtrace\('SIS provisioning dry run is enabled; commands were not polled or applied\.'\);\s*return;/u)
  assert.match(MOODLE_ROSTER_IMPORTER, /\(bool\)get_config\('enrol_sis', 'dryrun'\)/u)
  assert.doesNotMatch(MOODLE_ROSTER_IMPORTER, /progresshtml|get_stats\(/u)
})

test("Moodle provisioning assigns existing cohorts and never creates cohort records", () => {
  assert.doesNotMatch(COMMAND_PROCESSOR, /cohort_add_cohort\s*\(/u)
  assert.match(COMMAND_PROCESSOR, /\$newidentity\s*=\s*cohort_mapping::for_level\(\$tolevel\);\s*\$oldcohort\s*=[\s\S]*?\$newcohort\s*=\s*\$this->resolve_cohort\(\$newidentity\['idnumber'\],\s*\$newidentity\['name'\]\);\s*if\s*\(!\$newcohort\)\s*\{\s*throw new \\coding_exception\('cohort_not_found'\);/u)
  assert.match(COMMAND_PROCESSOR, /\$cohort\s*=\s*\$this->resolve_cohort\(\$idnumber,\s*\$name\);\s*if\s*\(!\$cohort\)\s*\{\s*throw new \\coding_exception\('cohort_not_found'\);/u)
  assert.match(MOODLE_ROSTER_IMPORTER, /\$identity\s*=\s*cohort_mapping::for_level\(\$row\['level'\]\);\s*\$this->validate_cohort\(\$contextid,\s*\$identity\['idnumber'\],\s*\$identity\['name'\]\);\s*\$this->validate_cohort\(\$contextid,\s*'eaglesclub',\s*'Eagles Club'\);/u)
  assert.match(MOODLE_ROSTER_IMPORTER, /if\s*\(!\$cohorts\)\s*\{\s*throw new \\moodle_exception\('rostermissingcohort',\s*'enrol_sis'/u)
  assert.match(MOODLE_ENROLMENT_LANGUAGE, /\$string\['rostermissingcohort'\]\s*=\s*'[^']*No roster accounts were changed\.'/u)
})

const RUNTIME = readKeepaliveTestEnvironment()
const TEST_SECRET = "KA106-local-signed-outbox-test-secret"
const TEST_PASSWORD = "KA106-Synthetic-Portal-Password!"

test("Moodle outbox is student-scoped and accepts only signed, replay-protected commands and receipts", { skip: !RUNTIME }, async (t) => {
  const previousEnvironment = Object.fromEntries([
    "MOODLE_SIS_PROVISIONING_ENABLED",
    "MOODLE_SIS_PROVISIONING_SECRET",
  ].map((key) => [key, process.env[key]]))
  applyKeepaliveTestEnvironment(RUNTIME, {
    SIS_ENV_FILE: RUNTIME.envFile,
    DOTENV_CONFIG_PATH: RUNTIME.envFile,
    NODE_ENV: RUNTIME.nodeEnv,
    MOODLE_SIS_PROVISIONING_ENABLED: "true",
    MOODLE_SIS_PROVISIONING_SECRET: TEST_SECRET,
  })
  const { getSharedPrismaClient } = await import("../src/infra/db/prisma-client.mjs")
  const { hashScryptPassword } = await import("../src/modules/admin/users.mjs")
  const { queueMoodleEnrollmentChange, queueStudentProvisioning } = await import("../src/modules/admin/moodle-provisioning.mjs")
  const { deleteStudent } = await import("../src/modules/admin/student-write-import.mjs")
  const { startExerciseMailer } = await import("../server/exercise-mailer.mjs")
  const { closeStudentAdminRuntimeResources } = await import("../server/student-admin-routes.mjs")
  const prisma = await getSharedPrismaClient()
  const database = await prisma.$queryRaw`SELECT current_database() AS name`
  assert.equal(database[0]?.name, RUNTIME.databaseName, "synthetic Moodle provisioning must stay in the selected non-production database")
  if (RUNTIME.noExternalMessagesEnforced) {
    assert.equal(Boolean(process.env.BREVO_API_KEY), false, "test no-send isolation must not retain the Brevo credential")
    assert.equal(Boolean(process.env.SMTP_PASS), false, "test no-send isolation must not retain the SMTP credential")
  }
  const outstandingBefore = await prisma.moodleProvisioningCommand.count({ where: { status: { in: ["pending", "retry", "processing"] } } })
  assert.equal(outstandingBefore, 0, "the test poll must not encounter unrelated Moodle outbox commands")

  const stamp = randomUUID()
  const compactStamp = stamp.replaceAll("-", "")
  const eaglesId = `ka106-${compactStamp.slice(0, 20)}`
  const studentNumber = 500000 + (Number.parseInt(compactStamp.slice(0, 8), 16) % 400000)
  const externalKey = `ka106-moodle-${compactStamp}`
  const studentEmail = `ka106-${compactStamp}@example.invalid`
  const moodleUserId = 910000 + (Number.parseInt(compactStamp.slice(8, 14), 16) % 80000)
  const usedNonces = []
  let studentRefId = ""
  let server = null
  let emailTransportCalls = 0
  const cleanupErrors = []
  const attempt = async (operation) => {
    try { await operation() } catch (error) { cleanupErrors.push(error) }
  }

  t.after(async () => {
    if (!studentRefId) {
      const studentRow = await prisma.student.findUnique({ where: { eaglesId }, select: { id: true } }).catch((error) => {
        cleanupErrors.push(error)
        return null
      })
      studentRefId = studentRow?.id || ""
    }
    if (studentRefId) {
      const commands = await prisma.moodleProvisioningCommand.findMany({ where: { studentRefId }, select: { id: true } }).catch((error) => {
        cleanupErrors.push(error)
        return []
      })
      const commandIds = commands.map((command) => command.id)
      if (commandIds.length) {
        await attempt(() => prisma.moodleProvisioningReceipt.deleteMany({ where: { commandId: { in: commandIds } } }))
        await attempt(() => prisma.moodleProvisioningCommand.deleteMany({ where: { id: { in: commandIds } } }))
      }
      await attempt(() => prisma.moodleUserLink.deleteMany({ where: { studentRefId } }))
      await attempt(() => prisma.studentEnrollmentPeriod.deleteMany({ where: { studentRefId } }))
      await attempt(() => prisma.studentProfile.deleteMany({ where: { studentRefId } }))
      await attempt(() => prisma.student.deleteMany({ where: { id: studentRefId } }))
    }
    if (usedNonces.length) {
      await attempt(() => prisma.moodleProvisioningNonce.deleteMany({ where: { source: "moodle", nonce: { in: usedNonces } } }))
    }
    const remaining = await Promise.all([
      prisma.student.count({ where: { eaglesId } }),
      studentRefId ? prisma.studentProfile.count({ where: { studentRefId } }) : 0,
      studentRefId ? prisma.studentEnrollmentPeriod.count({ where: { studentRefId } }) : 0,
      studentRefId ? prisma.moodleUserLink.count({ where: { studentRefId } }) : 0,
      studentRefId ? prisma.moodleProvisioningCommand.count({ where: { studentRefId } }) : 0,
      usedNonces.length ? prisma.moodleProvisioningNonce.count({ where: { source: "moodle", nonce: { in: usedNonces } } }) : 0,
    ]).catch((error) => {
      cleanupErrors.push(error)
      return [1, 1, 1, 1, 1, 1]
    })
    if (server?.listening) {
      await attempt(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())))
    }
    await attempt(() => closeStudentAdminRuntimeResources())
    await attempt(() => prisma.$disconnect())
    for (const [key, value] of Object.entries(previousEnvironment)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    assert.deepEqual(remaining, [0, 0, 0, 0, 0, 0], "all synthetic Moodle outbox, link, and nonce records must be removed")
    assert.equal(emailTransportCalls, 0, "Moodle provisioning must not send email")
    if (cleanupErrors.length) throw new AggregateError(cleanupErrors, "Synthetic Moodle provisioning cleanup failed")
  })

  const student = await prisma.student.create({ data: {
    externalKey,
    studentNumber,
    eaglesId,
    email: studentEmail,
  }, select: { id: true, studentNumber: true, eaglesId: true, email: true } })
  studentRefId = student.id
  const profile = {
    englishName: `Synthetic ${compactStamp.slice(0, 6)}`,
    fullName: `Synthetic KA 106 ${compactStamp.slice(0, 10)}`,
    studentEmail,
    currentGrade: "A1 Movers",
  }
  await prisma.studentProfile.create({ data: {
    studentRefId,
    sourceFormId: externalKey,
    ...profile,
    genderSelections: [],
    languagesAtHome: [],
    learningDisorders: [],
    covidShotHistory: [],
    feverMedicineAllowed: [],
  } })
  await prisma.studentEnrollmentPeriod.create({ data: {
    studentRefId,
    schoolYear: "2026-2027",
    level: "A1 Movers",
    status: "active",
    startedAt: new Date("2026-08-22T00:00:00.000Z"),
  } })

  await prisma.$transaction((tx) => queueStudentProvisioning(tx, {
    student,
    profile,
    password: TEST_PASSWORD,
    isNew: true,
  }))
  const initialCommands = await prisma.moodleProvisioningCommand.findMany({ where: { studentRefId }, orderBy: { sequence: "asc" } })
  assert.deepEqual(initialCommands.map((command) => command.action), ["upsert_user", "set_password", "add_cohort", "promote_student"])
  assert.deepEqual(initialCommands.find((command) => command.action === "add_cohort")?.payloadJson, {
    cohortIdnumber: "eaglesclub",
    cohortName: "Eagles Club",
    eaglesId,
    studentNumber,
  })
  assert.ok(initialCommands.every((command) => command.studentRefId === studentRefId))
  const passwordCommand = initialCommands.find((command) => command.action === "set_password")
  assert.ok(passwordCommand?.encryptedPayload)
  assert.equal(passwordCommand?.encryptedPayload.includes(TEST_PASSWORD), false)
  assert.equal(JSON.stringify({ payloadJson: passwordCommand?.payloadJson, encryptedPayload: passwordCommand?.encryptedPayload }).includes(TEST_PASSWORD), false)
  assert.equal((await prisma.moodleUserLink.findUnique({ where: { studentRefId } }))?.status, "pending")

  server = await startExerciseMailer({
    transporter: {
      verify(callback) { setImmediate(() => callback(null, true)) },
      async sendMail() { emailTransportCalls += 1; throw new Error("Moodle provisioning test must not send email") },
    },
    port: 0,
  })
  await new Promise((resolve, reject) => {
    server.once("listening", resolve)
    server.once("error", reject)
  })
  const origin = `http://127.0.0.1:${server.address().port}`
  const signedHeaders = (body) => {
    const timestamp = String(Math.floor(Date.now() / 1000))
    const nonce = crypto.randomBytes(18).toString("base64url")
    usedNonces.push(nonce)
    const signature = crypto.createHmac("sha256", TEST_SECRET).update(`${timestamp}\n${nonce}\n${body}`, "utf8").digest("hex")
    return {
      "content-type": "application/json",
      "x-sis-source": "moodle",
      "x-sis-timestamp": timestamp,
      "x-sis-nonce": nonce,
      "x-sis-signature": signature,
    }
  }
  const verifySignedResponse = async (response) => {
    const body = await response.text()
    const timestamp = response.headers.get("x-sis-timestamp") || ""
    const nonce = response.headers.get("x-sis-nonce") || ""
    const supplied = response.headers.get("x-sis-signature") || ""
    const expected = crypto.createHmac("sha256", TEST_SECRET).update(`${timestamp}\n${nonce}\n${body}`, "utf8").digest("hex")
    assert.equal(supplied, expected, "SIS must sign every response body")
    assert.ok(nonce)
    return JSON.parse(body)
  }
  const postSigned = async (pathname, payload, headers = null) => {
    const body = JSON.stringify(payload)
    return fetch(`${origin}${pathname}`, { method: "POST", headers: headers || signedHeaders(body), body })
  }

  const linkPayload = { links: [{ eaglesId, studentNumber, moodleUserId }] }
  const linkResponse = await postSigned("/api/moodle/provisioning/link", linkPayload)
  assert.equal(linkResponse.status, 200)
  assert.deepEqual(await verifySignedResponse(linkResponse), { linked: 1 })
  const link = await prisma.moodleUserLink.findUnique({ where: { studentRefId } })
  assert.equal(link?.moodleUserId, moodleUserId)
  assert.equal(link?.status, "active")
  await assert.rejects(deleteStudent(studentRefId), (error) => {
    assert.equal(error.statusCode, 409)
    assert.match(error.message, /Moodle account link exists/u)
    return true
  })
  assert.equal(await prisma.student.count({ where: { id: studentRefId } }), 1, "a linked SIS student must remain intact")
  assert.equal((await prisma.moodleUserLink.findUnique({ where: { studentRefId } }))?.status, "active")

  const levelChange = await prisma.$transaction((tx) => queueMoodleEnrollmentChange(tx, {
    student,
    action: "promote",
    fromLevel: "Movers",
    toLevel: "A2 Flyers",
  }))
  assert.deepEqual(levelChange, { queued: true, actions: ["promote_student", "add_cohort"] })
  const enrollmentCommand = await prisma.moodleProvisioningCommand.findFirst({
    where: { studentRefId, action: "promote_student" },
    orderBy: { sequence: "desc" },
  })
  assert.equal(enrollmentCommand?.payloadJson?.fromLevel, "A1 Movers")
  assert.equal(enrollmentCommand?.payloadJson?.toLevel, "A2 Flyers")

  const pollBody = JSON.stringify({ limit: 20 })
  const pollHeaders = signedHeaders(pollBody)
  const pollResponse = await fetch(`${origin}/api/moodle/provisioning/poll`, { method: "POST", headers: pollHeaders, body: pollBody })
  assert.equal(pollResponse.status, 200)
  const pollResult = await verifySignedResponse(pollResponse)
  assert.deepEqual(pollResult.commands.map((command) => command.action), [
    "upsert_user", "set_password", "add_cohort", "promote_student", "promote_student", "add_cohort",
  ])
  assert.ok(pollResult.commands.every((command) => command.payload.eaglesId === eaglesId && command.payload.studentNumber === studentNumber))
  assert.equal(JSON.stringify(pollResult).includes(TEST_PASSWORD), false)
  const replayResponse = await fetch(`${origin}/api/moodle/provisioning/poll`, { method: "POST", headers: pollHeaders, body: pollBody })
  assert.equal(replayResponse.status, 409, "a signed poll nonce must be one-use")
  assert.deepEqual(await verifySignedResponse(replayResponse), { errorCode: "request_rejected" })

  const userCommand = pollResult.commands.find((command) => command.action === "upsert_user")
  const receiptResponse = await postSigned("/api/moodle/provisioning/receipt", {
    commandId: userCommand.id,
    outcome: "applied",
    result: { moodleUserId },
  })
  assert.equal(receiptResponse.status, 200)
  assert.equal((await verifySignedResponse(receiptResponse)).outcome, "applied")
  const passwordReceipt = await postSigned("/api/moodle/provisioning/receipt", {
    commandId: passwordCommand.id,
    outcome: "applied",
    result: { moodleUserId },
  })
  assert.equal(passwordReceipt.status, 200)
  await verifySignedResponse(passwordReceipt)
  const disposedPassword = await prisma.moodleProvisioningCommand.findUnique({ where: { id: passwordCommand.id } })
  assert.equal(disposedPassword?.encryptedPayload, null)
  assert.equal(disposedPassword?.payloadJson, null)
  assert.equal(disposedPassword?.status, "applied")
  assert.equal(await prisma.parentPortalAccount.count({ where: { parentsId: { startsWith: "KA106" } } }), 0)
  assert.equal(await prisma.adminUser.count({ where: { username: { startsWith: "KA106" } } }), 0)
  assert.equal(emailTransportCalls, 0)
})
