import test from "node:test"
import assert from "node:assert/strict"
import crypto from "node:crypto"
import { Readable } from "node:stream"
import * as XLSX from "xlsx"

import {
  decryptMoodleProfilePassword,
  encryptMoodleProfilePassword,
  handleMoodleProvisioningRequest,
  linkMoodleUsersWithClient,
  queueMoodleEnrollmentChange,
  queueStudentProvisioning,
} from "../src/modules/admin/moodle-provisioning.mjs"
import {
  buildMoodleRosterCorrectionExport,
  buildMoodleRosterExport,
} from "../src/modules/admin/moodle-roster-export.mjs"

function makeTransaction(student) {
  const state = { commands: [], link: null }
  return {
    state,
    student: { findUnique: async () => student },
    moodleUserLink: {
      upsert: async (input) => { state.link = input; return input },
      findUnique: async () => state.existingLink || null,
    },
    moodleProvisioningCommand: {
      create: async ({ data }) => {
        const command = { id: `cmd-${state.commands.length + 1}`, sequence: state.commands.length + 1, ...data }
        state.commands.push(command)
        return command
      },
    },
  }
}

const student = { id: "student-1", eaglesId: "eagles001", studentNumber: 1001 }
const profile = { englishName: "Sam", fullName: "Nguyen Van A", studentEmail: "sam@example.edu", currentGrade: "A1 Movers" }

test("new student provisioning creates ordered user, one-time password, Eagles Club and level membership commands", async () => {
  const previous = process.env.MOODLE_SIS_PROVISIONING_SECRET
  process.env.MOODLE_SIS_PROVISIONING_SECRET = "moodle-provisioning-test-secret"
  try {
    const tx = makeTransaction(student)
    const result = await queueStudentProvisioning(tx, { student, profile, password: "NotLogged-9!pass", isNew: true })
    assert.deepEqual(result, { queued: true })
    assert.deepEqual(tx.state.commands.map((command) => command.action), [
      "upsert_user", "set_password", "add_cohort", "promote_student",
    ])
    assert.deepEqual(tx.state.commands[2].payloadJson, {
      cohortIdnumber: "eaglesclub", cohortName: "Eagles Club", eaglesId: "eagles001", studentNumber: 1001,
    })
    assert.equal(tx.state.commands[3].payloadJson.toLevel, "A1 Movers")
    const passwordCommand = tx.state.commands[1]
    assert.equal(passwordCommand.payloadJson.eaglesId, "eagles001")
    assert.equal(passwordCommand.encryptedPayload.includes("NotLogged-9!pass"), false)
    assert.equal(JSON.stringify(passwordCommand).includes("NotLogged-9!pass"), false)
    const packed = Buffer.from(passwordCommand.encryptedPayload, "base64")
    const key = Buffer.from(crypto.hkdfSync("sha256", Buffer.from(process.env.MOODLE_SIS_PROVISIONING_SECRET), Buffer.alloc(0), Buffer.from("eagles-sis-moodle-password-v1"), 32))
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, packed.subarray(0, 12))
    decipher.setAuthTag(packed.subarray(12, 28))
    const decrypted = Buffer.concat([decipher.update(packed.subarray(28)), decipher.final()]).toString("utf8")
    assert.equal(decrypted, "NotLogged-9!pass")
    assert.equal(JSON.stringify(tx.state.commands).includes("NotLogged-9!pass"), false)
  } finally {
    if (previous === undefined) delete process.env.MOODLE_SIS_PROVISIONING_SECRET
    else process.env.MOODLE_SIS_PROVISIONING_SECRET = previous
  }
})

test("promotion removes only the prior SIS level and adds the new level while retaining Eagles Club", async () => {
  const previous = process.env.MOODLE_SIS_PROVISIONING_SECRET
  process.env.MOODLE_SIS_PROVISIONING_SECRET = "moodle-provisioning-test-secret"
  try {
    const tx = makeTransaction(student)
    await queueStudentProvisioning(tx, { student, profile: { ...profile, currentGrade: "A2 Flyers" }, previousLevel: "Movers" })
    assert.deepEqual(tx.state.commands.map((command) => command.action), [
      "upsert_user", "add_cohort", "add_cohort", "promote_student",
    ])
    assert.deepEqual(tx.state.commands[1].payloadJson, {
      cohortIdnumber: "eaglesclub", cohortName: "Eagles Club", eaglesId: "eagles001", studentNumber: 1001,
    })
    assert.deepEqual(tx.state.commands[2].payloadJson, {
      cohortIdnumber: "ielts", cohortName: "B2+ IELTS", eaglesId: "eagles001", studentNumber: 1001,
    })
    assert.equal(tx.state.commands[3].payloadJson.fromLevel, "A1 Movers")
    assert.equal(tx.state.commands[3].payloadJson.toLevel, "A2 Flyers")
  } finally {
    if (previous === undefined) delete process.env.MOODLE_SIS_PROVISIONING_SECRET
    else process.env.MOODLE_SIS_PROVISIONING_SECRET = previous
  }
})

test("SIS profile password changes use the encrypted Moodle password command and refresh populated upload fields", async () => {
  const previous = process.env.MOODLE_SIS_PROVISIONING_SECRET
  process.env.MOODLE_SIS_PROVISIONING_SECRET = "moodle-provisioning-test-secret"
  try {
    const tx = makeTransaction(student)
    tx.state.existingLink = { status: "active", moodleUserId: 41 }
    await queueStudentProvisioning(tx, {
      student,
      profile,
      password: "profile-password-fixture",
      previousLevel: "A1 Movers",
    })
    assert.deepEqual(tx.state.commands.map((command) => command.action), ["upsert_user", "set_password", "add_cohort"])
    assert.deepEqual(tx.state.commands[0].payloadJson.moodleProfile, {
      institution: "The Eagles Club",
      city: "TP Ho Chi Minh",
      country: "VN",
      timezone: "Asia/Ho_Chi_Minh",
      lang: "vi",
      mailformat: 1,
      maildisplay: 2,
      maildigest: 1,
      htmleditor: 0,
      autosubscribe: 1,
      emailstop: 0,
    })
    assert.equal(tx.state.commands[1].encryptedPayload.includes("profile-password-fixture"), false)
  } finally {
    if (previous === undefined) delete process.env.MOODLE_SIS_PROVISIONING_SECRET
    else process.env.MOODLE_SIS_PROVISIONING_SECRET = previous
  }
})

test("normal SIS level promotions queue Moodle course, level cohort and IELTS cohort changes", async () => {
  const previousSecret = process.env.MOODLE_SIS_PROVISIONING_SECRET
  const previousEnabled = process.env.MOODLE_SIS_PROVISIONING_ENABLED
  process.env.MOODLE_SIS_PROVISIONING_SECRET = "moodle-provisioning-test-secret"
  delete process.env.MOODLE_SIS_PROVISIONING_ENABLED
  try {
    const tx = makeTransaction(student)
    tx.state.existingLink = { status: "active", moodleUserId: 41 }
    const result = await queueMoodleEnrollmentChange(tx, {
      student,
      action: "promote",
      fromLevel: "Movers",
      toLevel: "A2 Flyers",
    })
    assert.deepEqual(result, { queued: true, actions: ["promote_student", "add_cohort"] })
    assert.equal(tx.state.commands.length, 2)
    assert.equal(tx.state.commands[0].action, "promote_student")
    assert.deepEqual(tx.state.commands[0].payloadJson, {
      fromLevel: "A1 Movers",
      toLevel: "A2 Flyers",
      eaglesId: "eagles001",
      studentNumber: 1001,
    })
    assert.deepEqual(tx.state.commands[1].payloadJson, {
      cohortIdnumber: "ielts",
      cohortName: "B2+ IELTS",
      eaglesId: "eagles001",
      studentNumber: 1001,
    })
  } finally {
    if (previousSecret === undefined) delete process.env.MOODLE_SIS_PROVISIONING_SECRET
    else process.env.MOODLE_SIS_PROVISIONING_SECRET = previousSecret
    if (previousEnabled === undefined) delete process.env.MOODLE_SIS_PROVISIONING_ENABLED
    else process.env.MOODLE_SIS_PROVISIONING_ENABLED = previousEnabled
  }
})

test("normal SIS unenrollment queues course removal and level-cohort removal but retains Eagles Club", async () => {
  const previousSecret = process.env.MOODLE_SIS_PROVISIONING_SECRET
  const previousEnabled = process.env.MOODLE_SIS_PROVISIONING_ENABLED
  process.env.MOODLE_SIS_PROVISIONING_SECRET = "moodle-provisioning-test-secret"
  delete process.env.MOODLE_SIS_PROVISIONING_ENABLED
  try {
    const tx = makeTransaction(student)
    tx.state.existingLink = { status: "active", moodleUserId: 41 }
    const result = await queueMoodleEnrollmentChange(tx, {
      student,
      action: "unenroll",
      fromLevel: "A1 Movers",
    })
    assert.deepEqual(result, { queued: true, actions: ["unenrol", "remove_cohort"] })
    assert.deepEqual(tx.state.commands.map((command) => command.action), ["unenrol", "remove_cohort"])
    assert.deepEqual(tx.state.commands.map((command) => command.payloadJson), [
      { level: "A1 Movers", eaglesId: "eagles001", studentNumber: 1001 },
      { cohortIdnumber: "A1 Movers", cohortName: "A1 Movers", eaglesId: "eagles001", studentNumber: 1001 },
    ])
  } finally {
    if (previousSecret === undefined) delete process.env.MOODLE_SIS_PROVISIONING_SECRET
    else process.env.MOODLE_SIS_PROVISIONING_SECRET = previousSecret
    if (previousEnabled === undefined) delete process.env.MOODLE_SIS_PROVISIONING_ENABLED
    else process.env.MOODLE_SIS_PROVISIONING_ENABLED = previousEnabled
  }
})

test("normal SIS enrollment changes do not create Moodle commands for unlinked or disabled students", async () => {
  const previousSecret = process.env.MOODLE_SIS_PROVISIONING_SECRET
  const previousEnabled = process.env.MOODLE_SIS_PROVISIONING_ENABLED
  process.env.MOODLE_SIS_PROVISIONING_SECRET = "moodle-provisioning-test-secret"
  delete process.env.MOODLE_SIS_PROVISIONING_ENABLED
  try {
    for (const link of [null, { status: "disabled", moodleUserId: 41 }]) {
      const tx = makeTransaction(student)
      tx.state.existingLink = link
      const result = await queueMoodleEnrollmentChange(tx, {
        student,
        action: "promote",
        fromLevel: "A1 Movers",
        toLevel: "A2 Flyers",
      })
      assert.deepEqual(result, { queued: false, reason: "not_linked" })
      assert.equal(tx.state.commands.length, 0)
    }
  } finally {
    if (previousSecret === undefined) delete process.env.MOODLE_SIS_PROVISIONING_SECRET
    else process.env.MOODLE_SIS_PROVISIONING_SECRET = previousSecret
    if (previousEnabled === undefined) delete process.env.MOODLE_SIS_PROVISIONING_ENABLED
    else process.env.MOODLE_SIS_PROVISIONING_ENABLED = previousEnabled
  }
})

test("missing provisioning identity fields block commands without writing partial account payloads", async () => {
  const previous = process.env.MOODLE_SIS_PROVISIONING_SECRET
  process.env.MOODLE_SIS_PROVISIONING_SECRET = "moodle-provisioning-test-secret"
  try {
    const tx = makeTransaction(student)
    const result = await queueStudentProvisioning(tx, { student, profile: { ...profile, fullName: "" } })
    assert.equal(result.queued, false)
    assert.deepEqual(result.missing, ["full_name"])
    assert.equal(tx.state.commands.length, 0)
    assert.equal(tx.state.link.update.status, "blocked")
  } finally {
    if (previous === undefined) delete process.env.MOODLE_SIS_PROVISIONING_SECRET
    else process.env.MOODLE_SIS_PROVISIONING_SECRET = previous
  }
})

test("signed provisioning endpoints reject unsigned or invalid requests before database access", async () => {
  const previous = process.env.MOODLE_SIS_PROVISIONING_SECRET
  process.env.MOODLE_SIS_PROVISIONING_SECRET = "moodle-provisioning-test-secret"
  try {
    const raw = JSON.stringify({ limit: 10 })
    const request = Readable.from([raw])
    request.method = "POST"
    request.url = "/api/moodle/provisioning/poll"
    request.headers = {
      host: "localhost",
      "x-sis-source": "moodle",
      "x-sis-timestamp": String(Math.floor(Date.now() / 1000)),
      "x-sis-nonce": "abcdefghijklmnopqrstuvwx",
      "x-sis-signature": "0".repeat(64),
    }
    const response = {
      status: 0,
      headers: {},
      writeHead(status, headers) { this.status = status; this.headers = headers },
      end(body) { this.body = body },
    }
    assert.equal(await handleMoodleProvisioningRequest(request, response), true)
    assert.equal(response.status, 401)
    assert.deepEqual(JSON.parse(response.body), { errorCode: "request_rejected" })
    assert.equal(response.headers["X-SIS-Timestamp"].length > 0, true)
    assert.equal(response.headers["X-SIS-Nonce"].length > 0, true)
    const expected = crypto.createHmac("sha256", process.env.MOODLE_SIS_PROVISIONING_SECRET)
      .update(`${response.headers["X-SIS-Timestamp"]}\n${response.headers["X-SIS-Nonce"]}\n${response.body}`)
      .digest("hex")
    assert.equal(response.headers["X-SIS-Signature"], expected)
  } finally {
    if (previous === undefined) delete process.env.MOODLE_SIS_PROVISIONING_SECRET
    else process.env.MOODLE_SIS_PROVISIONING_SECRET = previous
  }
})

test("Moodle profile passwords are reversibly encrypted for the native import export", () => {
  const previous = process.env.MOODLE_SIS_PROVISIONING_SECRET
  process.env.MOODLE_SIS_PROVISIONING_SECRET = "moodle-provisioning-test-secret"
  try {
    const encrypted = encryptMoodleProfilePassword("fixture-password-value")
    assert.ok(encrypted)
    assert.equal(encrypted.includes("fixture-password-value"), false)
    assert.equal(decryptMoodleProfilePassword(encrypted), "fixture-password-value")
  } finally {
    if (previous === undefined) delete process.env.MOODLE_SIS_PROVISIONING_SECRET
    else process.env.MOODLE_SIS_PROVISIONING_SECRET = previous
  }
})

test("Moodle roster export contains the single-sheet 62-column SIS cutover CSV", () => {
  const previous = process.env.MOODLE_SIS_PROVISIONING_SECRET
  process.env.MOODLE_SIS_PROVISIONING_SECRET = "moodle-provisioning-test-secret"
  try {
    const result = buildMoodleRosterExport([{
      eaglesId: "eagles001",
      studentNumber: 1001,
      email: "student@example.edu",
      profile: {
        englishName: "Sam",
        fullName: "Nguyen Van A",
        currentGrade: "Movers",
        moodlePasswordEncrypted: encryptMoodleProfilePassword("fixture-password-value"),
      },
      currentEnrollment: { level: "A1 Movers", status: "active" },
    }])
  const workbook = XLSX.read(result.workbook, { type: "buffer" })
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets["Upload users"], { header: 1, raw: false, defval: "" })
  const nativeCsv = XLSX.read(result.csv, { type: "buffer", raw: false })
  const csvRows = XLSX.utils.sheet_to_json(nativeCsv.Sheets[nativeCsv.SheetNames[0]], { header: 1, raw: false, defval: "" })
  assert.equal(result.rowCount, 1)
  assert.equal(rows[0].length, 62)
  assert.deepEqual(rows[0].slice(0, 7), ["username", "firstname", "lastname", "email", "password", "auth", "idnumber"])
    assert.deepEqual(rows[1].slice(0, 5), ["eagles001", "Sam", "Nguyen Van A", "student@example.edu", "fixture-password-value"])
    assert.equal(rows[1][6], "1001")
    assert.equal(rows[1][7], "The Eagles Club")
    assert.equal(rows[1][9], "TP Ho Chi Minh")
    assert.equal(rows[1][38], "movers")
    assert.equal(rows[1][39], "eaglesclub")
    assert.equal(csvRows.length, 2)
    assert.deepEqual(csvRows, rows)
    assert.deepEqual(workbook.SheetNames, ["Upload users"])
  } finally {
    if (previous === undefined) delete process.env.MOODLE_SIS_PROVISIONING_SECRET
    else process.env.MOODLE_SIS_PROVISIONING_SECRET = previous
  }
})

test("Moodle roster export applies a transient fallback only to students without a saved password", () => {
  const previous = process.env.MOODLE_SIS_PROVISIONING_SECRET
  process.env.MOODLE_SIS_PROVISIONING_SECRET = "moodle-provisioning-test-secret"
  try {
    const result = buildMoodleRosterExport([
      {
        eaglesId: "eagles001",
        studentNumber: 1001,
        email: "one@example.edu",
        profile: { englishName: "Sam", fullName: "Nguyen Van A", currentGrade: "Movers" },
        currentEnrollment: { level: "A1 Movers", status: "active" },
      },
      {
        eaglesId: "eagles002",
        studentNumber: 1002,
        email: "two@example.edu",
        profile: {
          englishName: "Lee",
          fullName: "Nguyen Van B",
          currentGrade: "Movers",
          moodlePasswordEncrypted: encryptMoodleProfilePassword("saved-password-value"),
        },
        currentEnrollment: { level: "A1 Movers", status: "active" },
      },
      {
        eaglesId: "eagles003",
        studentNumber: 1003,
        email: "",
        profile: { englishName: "Minh", fullName: "", studentEmail: "", currentGrade: "Movers" },
        currentEnrollment: { level: "A1 Movers", status: "active" },
      },
    ], { fallbackPassword: "Temporary!Pass2026" })
    const workbook = XLSX.read(result.workbook, { type: "buffer" })
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets["Upload users"], { header: 1, raw: false })
    assert.equal(rows[1][3], "one@example.edu")
    assert.equal(rows[1][4], "Temporary!Pass2026")
    assert.equal(rows[2][3], "two@example.edu")
    assert.equal(rows[2][4], "saved-password-value")
    assert.equal(rows[3][3], "eagles003@eagles.vn")
    assert.equal(rows[3][2], "họ và tên")
    assert.equal(result.diagnostics.incompleteRows, 0)
  } finally {
    if (previous === undefined) delete process.env.MOODLE_SIS_PROVISIONING_SECRET
    else process.env.MOODLE_SIS_PROVISIONING_SECRET = previous
  }
})

test("Moodle roster export fills a blank fullName with the requested Vietnamese label", () => {
  const previous = process.env.MOODLE_SIS_PROVISIONING_SECRET
  process.env.MOODLE_SIS_PROVISIONING_SECRET = "moodle-provisioning-test-secret"
  try {
    const result = buildMoodleRosterExport([{
      eaglesId: "eagles003",
      studentNumber: 1003,
      email: "three@example.edu",
      profile: { englishName: "Minh", fullName: "", currentGrade: "Movers" },
      currentEnrollment: { level: "A1 Movers", status: "active" },
    }], { fallbackPassword: "Temporary!Pass2026" })
    const workbook = XLSX.read(result.workbook, { type: "buffer" })
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets["Upload users"], { header: 1, raw: false })
    assert.equal(rows[1][2], "họ và tên")
    assert.equal(result.diagnostics.incompleteRows, 0)
  } finally {
    if (previous === undefined) delete process.env.MOODLE_SIS_PROVISIONING_SECRET
    else process.env.MOODLE_SIS_PROVISIONING_SECRET = previous
  }
})

test("Moodle roster export fails closed for incomplete current-student identities", () => {
  let error
  try {
    buildMoodleRosterExport([{
      eaglesId: "eagles002",
      studentNumber: 1002,
      email: "",
      profile: { englishName: "Sam", fullName: "" },
      currentEnrollment: { level: "A1 Movers", status: "active" },
    }])
  } catch (caught) {
    error = caught
  }
  assert.ok(error instanceof Error)
  assert.match(error.message, /Moodle roster export has no importable students/u)
  assert.match(error.message, /1 current student needs correction/u)
  assert.doesNotMatch(error.message, /valid student email/u)
  assert.match(error.message, /student profile password/u)
})

test("Moodle correction workbook contains only blocked students in the SIS import format", () => {
  const result = buildMoodleRosterCorrectionExport([
    {
      eaglesId: "eagles001",
      studentNumber: 1001,
      email: "",
      profile: { englishName: "Sam", fullName: "", studentEmail: "", genderSelections: ["female"] },
      currentEnrollment: { level: "Movers", status: "active" },
    },
    {
      eaglesId: "eagles002",
      studentNumber: 1002,
      email: "ready@example.edu",
      profile: { englishName: "Lee", fullName: "Nguyen Van B" },
      currentEnrollment: { level: "A1 Movers", status: "active" },
    },
  ])
  const workbook = XLSX.read(result.workbook, { type: "buffer" })
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets["Student Import"], { header: 1, raw: false })

  assert.equal(result.rowCount, 1)
  assert.deepEqual(rows[0], [
    "eaglesId", "studentNumber", "englishName", "fullName", "studentEmail", "gender", "currentGrade", "missingFields",
  ])
  assert.deepEqual(rows[1], [
    "eagles001", "1001", "Sam", "", "eagles001@eagles.vn", "female", "A1 Movers", "fullName",
  ])
  assert.deepEqual(workbook.SheetNames, ["Student Import", "Instructions"])
})

test("signed Moodle roster links bind each numeric Moodle user ID to matching SIS identity", async () => {
  const savedLinks = new Map()
  const client = {
    $transaction: async (handler) => handler(client),
    student: {
      findUnique: async ({ where }) => where.eaglesId === "eagles001" ? student : null,
    },
    moodleUserLink: {
      findUnique: async ({ where }) => savedLinks.get(where.studentRefId) || null,
      findFirst: async ({ where }) => [...savedLinks.values()].find((link) => link.moodleUserId === where.moodleUserId && link.studentRefId !== where.studentRefId) || null,
      upsert: async ({ where, create, update }) => {
        const link = savedLinks.get(where.studentRefId) ? { ...savedLinks.get(where.studentRefId), ...update } : { ...create }
        savedLinks.set(where.studentRefId, link)
        return link
      },
    },
  }
  assert.deepEqual(await linkMoodleUsersWithClient(client, [{ eaglesId: "eagles001", studentNumber: 1001, moodleUserId: 41 }]), { linked: 1 })
  assert.equal(savedLinks.get("student-1").moodleUserId, 41)
  assert.equal(savedLinks.get("student-1").status, "active")
  await assert.rejects(
    () => linkMoodleUsersWithClient(client, [{ eaglesId: "eagles001", studentNumber: 9999, moodleUserId: 42 }]),
    /does not match SIS/u,
  )
  assert.equal(savedLinks.get("student-1").moodleUserId, 41)
})
