// @ts-check
import * as XLSX from "xlsx"
import { canonicalizeLevel } from "./level-catalog.mjs"
import { decryptMoodleProfilePassword } from "./moodle-provisioning.mjs"

const MOODLE_HEADERS = Object.freeze([
  "username", "firstname", "lastname", "email", "password", "auth", "idnumber", "institution", "department",
  "city", "country", "timezone", "lang", "mailformat", "maildisplay", "maildigest", "htmleditor",
  "autosubscribe", "emailstop", "interests", "theme", "icq", "msn", "aim", "yahoo", "phone1", "phone2",
  "address", "url", "description", "descriptionformat", "oldusername", "deleted", "suspended", "alternatename",
  "lastnamephonetic", "firstnamephonetic", "middlename", "cohort1", "cohort2", "cohort3", "course1", "type1",
  "role1", "group1", "enroltimestart1", "enrolperiod1", "enrolstatus1", "course2", "type2", "role2", "group2",
  "enroltimestart2", "enrolperiod2", "enrolstatus2", "sysrole1", "sysrole2", "sysrole3", "categoryrole1",
  "category1", "category2", "mnethostid",
])
const CORRECTION_HEADERS = Object.freeze([
  "eaglesId",
  "studentNumber",
  "englishName",
  "fullName",
  "studentEmail",
  "gender",
  "currentGrade",
  "missingFields",
])

function text(value) {
  return value === undefined || value === null ? "" : String(value).trim().replace(/\s+/gu, " ")
}

function csvField(value) {
  const field = text(value)
  return /[",\r\n]/u.test(field) ? `"${field.replace(/"/gu, '""')}"` : field
}

const LEVEL_COHORTS = Object.freeze({
  "Eggs & Chicks": "eggschicks",
  "Pre-A1 Starters": "starters",
  "A1 Movers": "movers",
  "A2 Flyers": "flyers",
  "A2 KET": "ket",
  "B1 PET": "pet",
})

const IELTS_LEVELS = new Set(["A2 Flyers", "A2 KET", "B1 PET"])

function moodleRosterRow({ eaglesId, studentNumber, englishName, fullName, email, password, level }) {
  const fields = Object.fromEntries(MOODLE_HEADERS.map((header) => [header, ""]))
  Object.assign(fields, {
    username: eaglesId,
    firstname: englishName,
    lastname: fullName,
    email,
    password,
    idnumber: studentNumber,
    institution: "The Eagles Club",
    city: "TP Ho Chi Minh",
    country: "VN",
    timezone: "Asia/Ho_Chi_Minh",
    lang: "vi",
    mailformat: "1",
    maildisplay: "2",
    maildigest: "1",
    htmleditor: "0",
    autosubscribe: "1",
    emailstop: "0",
    cohort1: LEVEL_COHORTS[level],
    cohort2: "eaglesclub",
    cohort3: IELTS_LEVELS.has(level) ? "ielts" : "",
  })
  return MOODLE_HEADERS.map((header) => fields[header])
}

/**
 * Build the one-sheet Moodle upload file used by the Moodle SIS roster importer.
 * @param {Array<Record<string, any>>} students
 */
export function buildMoodleRosterExport(students = [], { allowIncomplete = false, fallbackPassword = "" } = {}) {
  if (!Array.isArray(students) || !students.length) {
    throw Object.assign(new Error("No current students are available for Moodle export"), { statusCode: 409 })
  }

  const errors = []
  const moodleRows = []
  const fallback = typeof fallbackPassword === "string" ? fallbackPassword : ""
  const seenEaglesIds = new Set()
  const seenStudentNumbers = new Set()
  for (let index = 0; index < students.length; index += 1) {
    const student = students[index] || {}
    const profile = student.profile && typeof student.profile === "object" ? student.profile : {}
    const eaglesId = text(student.eaglesId)
    const normalizedEaglesId = eaglesId.toLowerCase()
    const studentNumber = text(student.studentNumber)
    const englishName = text(profile.englishName)
    const fullName = text(profile.fullName) || "họ và tên"
    const recordedEmail = text(profile.studentEmail || student.email).toLowerCase()
    const email = recordedEmail || (normalizedEaglesId ? `${normalizedEaglesId}@eagles.vn` : "")
    let password = ""
    try {
      password = profile.moodlePasswordEncrypted ? text(decryptMoodleProfilePassword(profile.moodlePasswordEncrypted)) : ""
    } catch {
      password = ""
    }
    if (!password && fallback.length) password = fallback
    const level = canonicalizeLevel(student.currentEnrollment?.level || profile.currentGrade)
    const missing = []
    if (!eaglesId || eaglesId !== eaglesId.toLowerCase()) missing.push("lowercase eaglesId")
    if (!/^\d+$/u.test(studentNumber)) missing.push("numeric studentNumber")
    if (!englishName) missing.push("englishName")
    if (!fullName) missing.push("fullName")
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)) missing.push("valid student email")
    if (!password) missing.push("student profile password")
    if (!level) missing.push("current SIS level")
    if (!LEVEL_COHORTS[level]) missing.push("Moodle cohort mapping")

    if (normalizedEaglesId && seenEaglesIds.has(normalizedEaglesId)) missing.push("unique eaglesId")
    if (studentNumber && seenStudentNumbers.has(studentNumber)) missing.push("unique studentNumber")
    if (missing.length) {
      errors.push({ rowNumber: index + 2, eaglesId: eaglesId || "(blank)", missing })
    }

    if (normalizedEaglesId) seenEaglesIds.add(normalizedEaglesId)
    if (studentNumber) seenStudentNumbers.add(studentNumber)
    if (missing.length && !allowIncomplete) continue
    moodleRows.push(moodleRosterRow({ eaglesId, studentNumber, englishName, fullName, email, password, level }))
  }

  const issueCounts = new Map()
  for (const row of errors) {
    for (const field of row.missing) issueCounts.set(field, (issueCounts.get(field) || 0) + 1)
  }
  const diagnostics = {
    incompleteRows: errors.length,
    issueCounts: Object.fromEntries([...issueCounts.entries()].sort(([left], [right]) => left.localeCompare(right))),
  }

  if (!moodleRows.length) {
    const issueSummary = [...issueCounts.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([field, count]) => `${count} ${field}`)
      .join(", ")
    const affectedLabel = errors.length === 1 ? "current student needs" : "current students need"
    throw Object.assign(new Error(`Moodle roster export has no importable students: ${errors.length} ${affectedLabel} correction (${issueSummary})`), {
      statusCode: 409,
      details: errors,
    })
  }

  const moodleSheet = XLSX.utils.aoa_to_sheet([MOODLE_HEADERS, ...moodleRows])
  const workbook = XLSX.utils.book_new()
  const csv = `${[MOODLE_HEADERS, ...moodleRows].map((row) => row.map(csvField).join(",")).join("\r\n")}\r\n`
  XLSX.utils.book_append_sheet(workbook, moodleSheet, "Upload users")
  return {
    workbook: XLSX.write(workbook, { bookType: "xlsx", type: "buffer" }),
    csv: Buffer.from(csv, "utf8"),
    rowCount: moodleRows.length,
    diagnostics,
  }
}

/**
 * Build an SIS Student Admin import workbook for authoritative correction of
 * active students who prevent a complete Moodle cut-over export.
 * @param {Array<Record<string, any>>} students
 */
export function buildMoodleRosterCorrectionExport(students = []) {
  if (!Array.isArray(students) || !students.length) {
    throw Object.assign(new Error("No current students are available for Moodle correction export"), { statusCode: 409 })
  }

  const corrections = []
  const seenEaglesIds = new Set()
  const seenStudentNumbers = new Set()

  for (const student of students) {
    const profile = student?.profile && typeof student.profile === "object" ? student.profile : {}
    const eaglesId = text(student?.eaglesId)
    const normalizedEaglesId = eaglesId.toLowerCase()
    const studentNumber = text(student?.studentNumber)
    const englishName = text(profile.englishName)
    const fullName = text(profile.fullName)
    const recordedEmail = text(profile.studentEmail || student?.email).toLowerCase()
    const studentEmail = recordedEmail || (normalizedEaglesId ? `${normalizedEaglesId}@eagles.vn` : "")
    const gender = Array.isArray(profile.genderSelections) ? profile.genderSelections.map(text).join("|") : text(profile.genderSelections)
    const currentGrade = canonicalizeLevel(student?.currentEnrollment?.level || profile.currentGrade)
    const missing = []

    if (!eaglesId || eaglesId !== eaglesId.toLowerCase()) missing.push("lowercase eaglesId")
    if (!/^\d+$/u.test(studentNumber)) missing.push("numeric studentNumber")
    if (!englishName) missing.push("englishName")
    if (!fullName) missing.push("fullName")
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(studentEmail)) missing.push("valid student email")
    if (!currentGrade) missing.push("current SIS level")

    if (normalizedEaglesId && seenEaglesIds.has(normalizedEaglesId)) missing.push("unique eaglesId")
    if (studentNumber && seenStudentNumbers.has(studentNumber)) missing.push("unique studentNumber")
    if (normalizedEaglesId) seenEaglesIds.add(normalizedEaglesId)
    if (studentNumber) seenStudentNumbers.add(studentNumber)
    if (!missing.length) continue

    corrections.push([
      eaglesId,
      studentNumber,
      englishName,
      fullName,
      studentEmail,
      gender,
      currentGrade,
      missing.join(", "),
    ])
  }

  if (!corrections.length) {
    throw Object.assign(new Error("No current students need Moodle data correction"), { statusCode: 409 })
  }

  const correctionSheet = XLSX.utils.aoa_to_sheet([CORRECTION_HEADERS, ...corrections])
  const instructionsSheet = XLSX.utils.aoa_to_sheet([
    ["Moodle student data corrections"],
    ["Use authoritative SIS records to correct student names or invalid populated email values shown in missingFields."],
    ["A blank student email is filled as eaglesId@eagles.vn; this value can be imported to persist it in SIS."],
    ["Do not substitute a parent or guardian email for a student email."],
    ["Keep eaglesId and studentNumber unchanged. The other populated identity fields are included to preserve existing values during SIS import."],
    ["Save this workbook and upload it in Student Admin > Import File. The SIS importer updates matching students and preserves existing nonblank profile fields."],
    ["After correction, download Moodle Excel again. The full roster export will remain blocked until every current student passes validation."],
  ])
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, correctionSheet, "Student Import")
  XLSX.utils.book_append_sheet(workbook, instructionsSheet, "Instructions")
  return {
    workbook: XLSX.write(workbook, { bookType: "xlsx", type: "buffer" }),
    rowCount: corrections.length,
  }
}

