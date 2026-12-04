// test/exercise-mailer.spec.mjs
import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import {
  MOODLE_INTEGRATION_SOURCE,
  MOODLE_REQUEST_HEADER_SIGNATURE,
  MOODLE_REQUEST_HEADER_SOURCE,
  MOODLE_REQUEST_HEADER_TIMESTAMP,
  buildMoodleRequestSignature,
} from "../src/modules/exercises/moodle-sync.mjs"

process.env.NODE_ENV = "test"
// This file injects an in-memory transport, so allow its mock-only notification assertions
// to run even when the enclosing nightly runner blocks all real outbound messages.
delete process.env.SIS_KEEPALIVE_NO_EXTERNAL_MESSAGES
// allow any origin during test, then override in a CORS test
process.env.EXERCISE_MAILER_ORIGIN = "*"
process.env.EXERCISE_STORE_ENABLED = "false"
process.env.EXERCISE_STORE_REQUIRED = "false"
process.env.STUDENT_INTAKE_STORE_ENABLED = "false"
process.env.MOODLE_QUIZ_SYNC_SHARED_SECRET = "test-shared-secret-for-moodle"
// Keep logs quiet for tests
process.env.MAILER_DEBUG = "false"

// build a mock nodemailer-like transporter
function makeMockTransport() {
  const calls = { verify: 0, sendMail: 0, last: null, history: [] }
  return {
    calls,
    verify(cb) {
      calls.verify += 1
      // async-ish
      setImmediate(() => cb(null, true))
    },
    async sendMail(mail) {
      calls.sendMail += 1
      calls.last = mail
      calls.history.push(mail)
      return { messageId: "test-message-id" }
    },
  }
}

// tiny fetch helper against a chosen port
async function fetchLocal(port, path, init = {}) {
  const url = `http://127.0.0.1:${port}${path}`
  const res = await fetch(url, init)
  return res
}

let server
let basePort
let transport

test("start server on a random port (0) with mock transport", async () => {
  // import after env is set
  const { startExerciseMailer } = await import(process.cwd() + "/server/exercise-mailer.mjs")

  transport = makeMockTransport()
  server = await startExerciseMailer({ transporter: transport, port: 0 })

  // wait until bound
  await new Promise((resolve) => server.once("listening", resolve))

  basePort = server.address().port
  assert.ok(Number.isInteger(basePort) && basePort > 0, "server bound to a random port")
})

test("GET /healthz returns ok + endpoint", async () => {
  const res = await fetchLocal(basePort, "/healthz")
  assert.equal(res.status, 200)
  assert.equal(res.headers.get("content-type"), "application/json")
  const body = await res.json()
  assert.equal(body.status, "ok")
  assert.equal(body.endpoint, "/api/exercise-submission")
  assert.equal(body.intakeEndpoint, "/api/student-intake-submission")
  assert.equal(body.studentAdminRuntime?.pagePath, "/admin")
  assert.equal(body.studentAdminRuntime?.apiPrefix, "/api/admin")
  assert.ok(Array.isArray(body.studentAdminRuntime?.pageSections))
  assert.ok(body.studentAdminRuntime.pageSections.includes("overview"))
  assert.ok(["memory", "redis"].includes(body.studentAdminRuntime?.sessionDriver))
  assert.ok(body.studentAdminRuntime?.filterCache)
})

test("POST /api/exercise-submission succeeds (204) and dispatches notifications", async () => {
  const payload = {
    email: "student@example.com",
    eaglesId: "abc123",
    pageTitle: "Test Page",
    completedAt: "2026-03-01T07:34:04.862Z",
    sourceSystem: "test-exercise-page",
    sourceAttemptId: "test-page-attempt-001",
    correctCount: 9,
    pendingCount: 0,
    incorrectCount: 1,
    totalQuestions: 10,
    scorePercent: 90,
    recipients: ["recipient@example.com"],
  }
  const res = await fetchLocal(basePort, "/api/exercise-submission", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  })
  assert.equal(res.status, 204)
  assert.equal(transport.calls.sendMail, 2, "teacher and learner messages were sent")
  assert.equal(transport.calls.history.length, 2)

  const [teacherMail, learnerMail] = transport.calls.history

  assert.ok(teacherMail, "teacher email payload captured")
  assert.equal(teacherMail.to[0], "recipient@example.com")
  assert.equal(teacherMail.subject, "abc123 Bài nộp bài tập — Test Page")
  assert.match(teacherMail.text, /^Thân mến Cha Mẹ:/m)
  assert.match(teacherMail.text, /abc123 vừa hoàn thành Test Page\./)
  assert.match(teacherMail.text, /Mã Eagles: abc123/)
  assert.match(teacherMail.text, /Email học sinh: student@example.com/)
  assert.match(teacherMail.text, /Tóm tắt điểm: 9\/10/)
  assert.match(teacherMail.text, /Tran Thi Kim Thanh, Principal/)
  assert.equal(teacherMail.cc, undefined)

  assert.ok(learnerMail, "learner confirmation payload captured")
  assert.equal(learnerMail.to[0], "student@example.com")
  assert.match(learnerMail.subject, /Xác nhận/)
  assert.match(learnerMail.text, /Test Page/)
  assert.match(learnerMail.text, /Mã Eagles: abc123/)
  assert.match(learnerMail.text, /Tóm tắt điểm: 9\/10/)
})

test("POST /api/exercise-submission normalizes dotted numeric sections in pageTitle", async () => {
  const beforeHistory = transport.calls.history.length
  const payload = {
    email: "section@example.com",
    eaglesId: "sec111",
    pageTitle: "1.1.1 Common Nouns",
    completedAt: "2026-03-01T07:35:04.862Z",
    sourceSystem: "test-exercise-page",
    sourceAttemptId: "common-nouns-attempt-001",
    correctCount: 10,
    pendingCount: 0,
    incorrectCount: 0,
    totalQuestions: 10,
    scorePercent: 100,
    recipients: ["section-recipient@example.com"],
  }
  const res = await fetchLocal(basePort, "/api/exercise-submission", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  })
  assert.equal(res.status, 204)

  const newHistory = transport.calls.history.slice(beforeHistory)
  assert.equal(newHistory.length, 2, "teacher + learner mails captured")
  const [teacherMail, learnerMail] = newHistory
  assert.equal(teacherMail.subject, "sec111 Bài nộp bài tập — 1 1 1 Common Nouns")
  assert.match(teacherMail.text, /vừa hoàn thành 1 1 1 Common Nouns\./)
  assert.match(learnerMail.subject, /1 1 1 Common Nouns/)
  assert.match(learnerMail.text, /1 1 1 Common Nouns/)
})

test("POST /api/exercise-submission suppresses duplicate notifications for same submission", async () => {
  const beforeHistory = transport.calls.history.length
  const payload = {
    email: "once@example.com",
    eaglesId: "once001",
    pageTitle: "Notify Once",
    completedAt: "2026-03-01T07:42:57.670Z",
    sourceSystem: "test-exercise-page",
    sourceAttemptId: "notify-once-attempt-001",
    correctCount: 8,
    pendingCount: 0,
    incorrectCount: 2,
    totalQuestions: 10,
    scorePercent: 80,
    recipients: ["recipient-once@example.com"],
  }

  const first = await fetchLocal(basePort, "/api/exercise-submission", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  })
  const second = await fetchLocal(basePort, "/api/exercise-submission", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  })

  assert.equal(first.status, 204)
  assert.equal(second.status, 204)

  const newHistory = transport.calls.history.slice(beforeHistory)
  assert.equal(newHistory.length, 2, "duplicate submission sends one teacher and one learner email")
  assert.equal(newHistory[0].to[0], "recipient-once@example.com")
  assert.equal(newHistory[1].to[0], "once@example.com")
})

test("POST /api/exercise-submission sends learner-only receipt for browser source", async () => {
  const beforeHistory = transport.calls.history.length
  const payload = {
    email: "learner-only@example.com",
    eaglesId: "browser001",
    pageTitle: "Browser Cloze",
    completedAt: "2026-03-01T07:45:00.000Z",
    sourceSystem: "cloze-web",
    sourceAttemptId: "browser-cloze-attempt-001",
    correctCount: 10,
    pendingCount: 0,
    incorrectCount: 0,
    totalQuestions: 10,
    scorePercent: 100,
    recipients: ["teacher-not-used@example.com"],
    sourceSystem: "cloze-web",
    sourceAttemptId: "browser-cloze-attempt-001",
  }

  const res = await fetchLocal(basePort, "/api/exercise-submission", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  })

  assert.equal(res.status, 204)

  const newHistory = transport.calls.history.slice(beforeHistory)
  assert.equal(newHistory.length, 1, "browser source should send only a learner receipt")

  const [learnerMail] = newHistory
  assert.ok(learnerMail, "learner receipt payload captured")
  assert.equal(learnerMail.to[0], "learner-only@example.com")
  assert.match(learnerMail.subject, /Xác nhận/)
  assert.match(learnerMail.text, /Browser Cloze/)
  assert.match(learnerMail.text, /Mã Eagles: browser001/)
})

test("POST /api/exercise-submission decodes obfuscated recipients", async () => {
  const beforeHistory = transport.calls.history.length
  const payload = {
    email: "student2@example.com",
    eaglesId: "def456",
    pageTitle: "Decode Test",
    completedAt: "2026-03-01T07:59:21.000Z",
    sourceSystem: "test-exercise-page",
    sourceAttemptId: "decode-test-attempt-001",
    correctCount: 7,
    pendingCount: 1,
    incorrectCount: 2,
    totalQuestions: 10,
    scorePercent: 70,
    recipients: [
      { utf8: Buffer.from("teacher2@example.com", "utf8").toString("hex") },
      {
        codepoints: Array.from("admin@example.com").map((char) => char.codePointAt(0)),
      },
    ],
  }

  const res = await fetchLocal(basePort, "/api/exercise-submission", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  })

  assert.equal(res.status, 204)
  const newHistory = transport.calls.history.slice(beforeHistory)
  assert.equal(newHistory.length, 2, "teacher + learner mails captured for obfuscated payload")

  const [teacherMail, learnerMail] = newHistory
  assert.deepEqual(teacherMail.to, ["teacher2@example.com", "admin@example.com"])
  assert.equal(learnerMail.to[0], "student2@example.com")
})

test("POST /api/exercise-submission accepts signed complete Moodle-origin payloads without sending mail", async () => {
  const beforeCount = transport.calls.sendMail
  const payload = {
    email: "moodle-user-9@example.com",
    eaglesId: "moodle-user-9",
    pageTitle: "Moodle Quiz",
    startedAt: "2026-03-01T07:45:00.000Z",
    completedAt: "2026-03-01T08:10:00.000Z",
    correctCount: 8,
    pendingCount: 1,
    incorrectCount: 1,
    totalQuestions: 10,
    scorePercent: 80,
    recipients: [],
    sourceSystem: MOODLE_INTEGRATION_SOURCE,
    sourceAttemptId: "attempt-9001",
  }
  const rawBody = JSON.stringify(payload)
  const timestamp = String(Math.floor(Date.now() / 1000))
  const signature = buildMoodleRequestSignature(
    timestamp,
    rawBody,
    "test-shared-secret-for-moodle"
  )

  const res = await fetchLocal(basePort, "/api/exercise-submission", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      [MOODLE_REQUEST_HEADER_SOURCE]: MOODLE_INTEGRATION_SOURCE,
      [MOODLE_REQUEST_HEADER_TIMESTAMP]: timestamp,
      [MOODLE_REQUEST_HEADER_SIGNATURE]: signature,
    },
    body: rawBody,
  })

  assert.equal(res.status, 204)
  assert.equal(transport.calls.sendMail, beforeCount)
})

test("test runtime no-external-messages mode suppresses exercise emails", async () => {
  const beforeCount = transport.calls.sendMail
  const previousMode = process.env.SIS_KEEPALIVE_NO_EXTERNAL_MESSAGES
  process.env.SIS_KEEPALIVE_NO_EXTERNAL_MESSAGES = "1"
  try {
    const payload = {
      eaglesId: "test-no-mail-1",
      email: "test-no-mail@example.invalid",
      pageTitle: "No email test exercise",
      completedAt: "2026-03-01T08:10:00.000Z",
      correctCount: 1,
      pendingCount: 0,
      incorrectCount: 0,
      totalQuestions: 1,
      scorePercent: 100,
      recipients: ["teacher@example.invalid"],
      sourceSystem: "comprehension-web",
      sourceAttemptId: "attempt-no-mail-1",
    }
    const res = await fetchLocal(basePort, "/api/exercise-submission", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    })
    assert.equal(res.status, 204)
    assert.equal(transport.calls.sendMail, beforeCount)
  } finally {
    if (previousMode === undefined) delete process.env.SIS_KEEPALIVE_NO_EXTERNAL_MESSAGES
    else process.env.SIS_KEEPALIVE_NO_EXTERNAL_MESSAGES = previousMode
  }
})

test("POST /api/exercise-submission rejects invalid Moodle signatures before Queue Hub handling", async () => {
  const beforeCount = transport.calls.sendMail
  const payload = JSON.stringify({ sourceAttemptId: "attempt-invalid-signature" })
  const timestamp = String(Math.floor(Date.now() / 1000))
  const res = await fetchLocal(basePort, "/api/exercise-submission", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      [MOODLE_REQUEST_HEADER_SOURCE]: MOODLE_INTEGRATION_SOURCE,
      [MOODLE_REQUEST_HEADER_TIMESTAMP]: timestamp,
      [MOODLE_REQUEST_HEADER_SIGNATURE]: "invalid-signature",
    },
    body: payload,
  })

  assert.equal(res.status, 403)
  assert.match((await res.json()).error, /signature is invalid/i)
  assert.equal(transport.calls.sendMail, beforeCount)
})

test("POST /api/exercise-submission rejects unsupported answers field", async () => {
  const bad = {
    eaglesId: "x001",
    email: "x@example.com",
    pageTitle: "Unsupported Answers",
    completedAt: "2026-03-01T08:00:00.000Z",
    correctCount: 1,
    pendingCount: 0,
    incorrectCount: 0,
    totalQuestions: 1,
    scorePercent: 100,
    answers: [],
  }
  const res = await fetchLocal(basePort, "/api/exercise-submission", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(bad),
  })
  assert.equal(res.status, 400)
  const b = await res.json()
  assert.match(b.error, /Unsupported field: answers/i)
})

test("POST /api/exercise-submission rejects unsupported studentId field", async () => {
  const bad = {
    eaglesId: "x002",
    studentId: "legacy-x002",
    email: "x2@example.com",
    pageTitle: "Unsupported StudentId",
    completedAt: "2026-03-01T08:01:00.000Z",
    correctCount: 1,
    pendingCount: 0,
    incorrectCount: 0,
    totalQuestions: 1,
    scorePercent: 100,
  }
  const res = await fetchLocal(basePort, "/api/exercise-submission", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(bad),
  })
  assert.equal(res.status, 400)
  const body = await res.json()
  assert.match(body.error, /Unsupported field: studentId/i)
})

test("POST /api/exercise-submission routes inconsistent metrics to Queue Hub and fails visibly if queue storage is unavailable", async () => {
  const bad = {
    eaglesId: "x003",
    email: "x3@example.com",
    pageTitle: "Metric mismatch",
    completedAt: "2026-03-01T08:02:00.000Z",
    correctCount: 8,
    pendingCount: 1,
    incorrectCount: 1,
    totalQuestions: 12,
    scorePercent: 80,
  }
  const res = await fetchLocal(basePort, "/api/exercise-submission", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(bad),
  })
  assert.equal(res.status, 503)
  const body = await res.json()
  assert.match(body.error, /Queue Hub storage is unavailable/i)
})

test("POST /api/student-intake-submission accepts intake payload and does not send email", async () => {
  const beforeSendCount = transport.calls.sendMail
  const payload = {
    sourceFormId: "cf3",
    sourceUrl:
      "https://eagles.edu.vn/cac-khoa-hoc/trang-chu-tu-cach-thanh-vien/tham-gia-hinh-thuc-thanh-vien",
    fields: {
      "Full-Name-student": "Jane Student",
      DOB: "2014-10-01",
      "student-email": "parent@example.com",
      Signature: "Parent Name",
      "Mothers-phone": "0900000000",
      "Fathers-phone": "0911000000",
    },
  }

  const res = await fetchLocal(basePort, "/api/student-intake-submission", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  })

  assert.equal(res.status, 204)
  assert.equal(transport.calls.sendMail, beforeSendCount)
})

test("POST /api/student-intake-submission with missing fields returns 400", async () => {
  const res = await fetchLocal(basePort, "/api/student-intake-submission", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sourceFormId: "cf3" }),
  })
  assert.equal(res.status, 400)
  const body = await res.json()
  assert.match(body.error, /Missing intake form fields/i)
})

test("CORS echoes back allowed origin when specific origin is configured", async () => {
  // Spawn a one-off server with a specific origin to test the echo behavior
  const { startExerciseMailer } = await import(process.cwd() + "/server/exercise-mailer.mjs")
  const t2Transport = makeMockTransport()

  // Set a specific origin and start a temp server
  process.env.EXERCISE_MAILER_ORIGIN = "http://example.com"
  const tmp = await startExerciseMailer({ transporter: t2Transport, port: 0 })
  await new Promise((r) => tmp.once("listening", r))
  const tmpPort = tmp.address().port

  // Preflight
  const pre = await fetch(`http://127.0.0.1:${tmpPort}/api/exercise-submission`, {
    method: "OPTIONS",
    headers: {
      Origin: "http://example.com",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "Content-Type",
    },
  })
  assert.equal(pre.status, 204)
  assert.equal(pre.headers.get("access-control-allow-origin"), "http://example.com")

  // Cleanup temp
  await new Promise((res) => tmp.close(res))
  process.env.EXERCISE_MAILER_ORIGIN = "*"
})

test("GET /healthz includes CORS headers for allowed loopback preview origin", async () => {
  const { startExerciseMailer } = await import(process.cwd() + "/server/exercise-mailer.mjs")
  const t3Transport = makeMockTransport()

  process.env.EXERCISE_MAILER_ORIGIN = "http://example.com"
  const tmp = await startExerciseMailer({ transporter: t3Transport, port: 0 })
  await new Promise((r) => tmp.once("listening", r))
  const tmpPort = tmp.address().port

  const res = await fetch(`http://127.0.0.1:${tmpPort}/healthz`, {
    headers: {
      Origin: "http://127.0.0.1:46145",
    },
  })
  assert.equal(res.status, 200)
  assert.equal(res.headers.get("access-control-allow-origin"), "http://127.0.0.1:46145")

  await new Promise((done) => tmp.close(done))
  process.env.EXERCISE_MAILER_ORIGIN = "*"
})

test("CORS allows sibling eagles.edu.vn origin when one eagles domain is configured", async () => {
  const { startExerciseMailer } = await import(process.cwd() + "/server/exercise-mailer.mjs")
  const transport = makeMockTransport()
  process.env.EXERCISE_MAILER_ORIGIN = "https://ielts.eagles.edu.vn"

  const tmp = await startExerciseMailer({ transporter: transport, port: 0, host: "127.0.0.1" })
  await new Promise((r) => tmp.once("listening", r))
  const tmpPort = tmp.address().port

  try {
    const allowed = await fetch(`http://127.0.0.1:${tmpPort}/api/exercise-submission`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://eagles.edu.vn",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type",
      },
    })
    assert.equal(allowed.status, 204)
    assert.equal(allowed.headers.get("access-control-allow-origin"), "https://eagles.edu.vn")

    const denied = await fetch(`http://127.0.0.1:${tmpPort}/api/exercise-submission`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://example.com",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type",
      },
    })
    assert.equal(denied.status, 204)
    assert.equal(denied.headers.get("access-control-allow-origin"), "null")
  } finally {
    await new Promise((done) => tmp.close(done))
    process.env.EXERCISE_MAILER_ORIGIN = "*"
  }
})

test("runtime self-heal stays disabled unless explicitly enabled", async () => {
  const { startExerciseMailer } = await import(process.cwd() + "/server/exercise-mailer.mjs")
  const prevEnabled = process.env.SIS_RUNTIME_SELF_HEAL_ENABLED
  const prevSourceRoot = process.env.SIS_RUNTIME_SELF_HEAL_SOURCE_ROOT
  const prevRuntimeRoot = process.env.SIS_RUNTIME_SELF_HEAL_RUNTIME_ROOT
  const prevInterval = process.env.SIS_RUNTIME_SELF_HEAL_INTERVAL_MS

  delete process.env.SIS_RUNTIME_SELF_HEAL_ENABLED
  delete process.env.SIS_RUNTIME_SELF_HEAL_SOURCE_ROOT
  delete process.env.SIS_RUNTIME_SELF_HEAL_RUNTIME_ROOT
  delete process.env.SIS_RUNTIME_SELF_HEAL_INTERVAL_MS

  let tmp = null
  try {
    tmp = await startExerciseMailer({ transporter: makeMockTransport(), port: 0, host: "127.0.0.1" })
    await new Promise((r) => tmp.once("listening", r))

    const tmpPort = tmp.address().port
    const res = await fetch(`http://127.0.0.1:${tmpPort}/healthz`)
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.runtimeSelfHeal?.enabled, false)
    assert.equal(body.runtimeSelfHeal?.lastResult, "disabled-by-env")
  } finally {
    if (tmp) await new Promise((done) => tmp.close(done))

    if (prevEnabled === undefined) delete process.env.SIS_RUNTIME_SELF_HEAL_ENABLED
    else process.env.SIS_RUNTIME_SELF_HEAL_ENABLED = prevEnabled

    if (prevSourceRoot === undefined) delete process.env.SIS_RUNTIME_SELF_HEAL_SOURCE_ROOT
    else process.env.SIS_RUNTIME_SELF_HEAL_SOURCE_ROOT = prevSourceRoot

    if (prevRuntimeRoot === undefined) delete process.env.SIS_RUNTIME_SELF_HEAL_RUNTIME_ROOT
    else process.env.SIS_RUNTIME_SELF_HEAL_RUNTIME_ROOT = prevRuntimeRoot

    if (prevInterval === undefined) delete process.env.SIS_RUNTIME_SELF_HEAL_INTERVAL_MS
    else process.env.SIS_RUNTIME_SELF_HEAL_INTERVAL_MS = prevInterval
  }
})

test("runtime self-heal supports same-root SIS check mode when explicitly enabled", async () => {
  const { startExerciseMailer } = await import(process.cwd() + "/server/exercise-mailer.mjs")
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sis-self-heal-same-root-"))
  const htmlPath = path.join(root, "web-asset", "admin", "student-admin.html")
  fs.mkdirSync(path.dirname(htmlPath), { recursive: true })
  fs.writeFileSync(htmlPath, "<html>same-root</html>\n")

  const prevEnabled = process.env.SIS_RUNTIME_SELF_HEAL_ENABLED
  const prevSourceRoot = process.env.SIS_RUNTIME_SELF_HEAL_SOURCE_ROOT
  const prevRuntimeRoot = process.env.SIS_RUNTIME_SELF_HEAL_RUNTIME_ROOT
  const prevInterval = process.env.SIS_RUNTIME_SELF_HEAL_INTERVAL_MS
  const prevNodeEnv = process.env.NODE_ENV

  process.env.SIS_RUNTIME_SELF_HEAL_ENABLED = "true"
  process.env.SIS_RUNTIME_SELF_HEAL_SOURCE_ROOT = root
  process.env.SIS_RUNTIME_SELF_HEAL_RUNTIME_ROOT = root
  process.env.SIS_RUNTIME_SELF_HEAL_INTERVAL_MS = "1000"
  process.env.NODE_ENV = "development"

  let tmp = null
  try {
    tmp = await startExerciseMailer({ transporter: makeMockTransport(), port: 0, host: "127.0.0.1" })
    await new Promise((r) => tmp.once("listening", r))

    const tmpPort = tmp.address().port
    const res = await fetch(`http://127.0.0.1:${tmpPort}/healthz`)
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.runtimeSelfHeal?.enabled, true)
    assert.equal(body.runtimeSelfHeal?.lastResult, "in-sync")
    assert.equal(Number(body.runtimeSelfHeal?.syncCount), 0)
  } finally {
    if (tmp) await new Promise((done) => tmp.close(done))

    if (prevEnabled === undefined) delete process.env.SIS_RUNTIME_SELF_HEAL_ENABLED
    else process.env.SIS_RUNTIME_SELF_HEAL_ENABLED = prevEnabled

    if (prevSourceRoot === undefined) delete process.env.SIS_RUNTIME_SELF_HEAL_SOURCE_ROOT
    else process.env.SIS_RUNTIME_SELF_HEAL_SOURCE_ROOT = prevSourceRoot

    if (prevRuntimeRoot === undefined) delete process.env.SIS_RUNTIME_SELF_HEAL_RUNTIME_ROOT
    else process.env.SIS_RUNTIME_SELF_HEAL_RUNTIME_ROOT = prevRuntimeRoot

    if (prevInterval === undefined) delete process.env.SIS_RUNTIME_SELF_HEAL_INTERVAL_MS
    else process.env.SIS_RUNTIME_SELF_HEAL_INTERVAL_MS = prevInterval

    if (prevNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = prevNodeEnv
  }
})

test("runtime mismatch monitoring never syncs admin html automatically", async () => {
  const { startExerciseMailer } = await import(process.cwd() + "/server/exercise-mailer.mjs")
  const sourceRoot = fs.mkdtempSync(path.join(os.tmpdir(), "sis-self-heal-src-"))
  const runtimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), "sis-self-heal-runtime-"))
  const sourceHtmlPath = path.join(sourceRoot, "web-asset", "admin", "student-admin.html")
  const runtimeHtmlPath = path.join(runtimeRoot, "web-asset", "admin", "student-admin.html")
  fs.mkdirSync(path.dirname(sourceHtmlPath), { recursive: true })
  fs.mkdirSync(path.dirname(runtimeHtmlPath), { recursive: true })
  fs.writeFileSync(sourceHtmlPath, "<html>source-v2</html>\n")
  fs.writeFileSync(runtimeHtmlPath, "<html>runtime-v1</html>\n")

  const prevEnabled = process.env.SIS_RUNTIME_SELF_HEAL_ENABLED
  const prevSourceRoot = process.env.SIS_RUNTIME_SELF_HEAL_SOURCE_ROOT
  const prevRuntimeRoot = process.env.SIS_RUNTIME_SELF_HEAL_RUNTIME_ROOT
  const prevInterval = process.env.SIS_RUNTIME_SELF_HEAL_INTERVAL_MS
  const prevNodeEnv = process.env.NODE_ENV

  process.env.SIS_RUNTIME_SELF_HEAL_ENABLED = "true"
  process.env.SIS_RUNTIME_SELF_HEAL_SOURCE_ROOT = sourceRoot
  process.env.SIS_RUNTIME_SELF_HEAL_RUNTIME_ROOT = runtimeRoot
  process.env.SIS_RUNTIME_SELF_HEAL_INTERVAL_MS = "1000"
  process.env.NODE_ENV = "development"

  let tmp = null
  try {
    tmp = await startExerciseMailer({ transporter: makeMockTransport(), port: 0, host: "127.0.0.1" })
    await new Promise((r) => tmp.once("listening", r))

    await new Promise((resolve) => setTimeout(resolve, 1100))
    assert.equal(fs.readFileSync(runtimeHtmlPath, "utf8"), "<html>runtime-v1</html>\n")

    const tmpPort = tmp.address().port
    const res = await fetch(`http://127.0.0.1:${tmpPort}/healthz`)
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.runtimeSelfHeal?.enabled, true)
    assert.equal(body.runtimeSelfHeal?.lastResult, "mismatch")
    assert.ok(body.runtimeSelfHeal?.lastMismatchAt)
    assert.equal(body.runtimeSelfHeal?.lastSyncAt, null)
    assert.equal(Number(body.runtimeSelfHeal?.syncCount), 0)
  } finally {
    if (tmp) await new Promise((done) => tmp.close(done))
    fs.rmSync(sourceRoot, { recursive: true, force: true })
    fs.rmSync(runtimeRoot, { recursive: true, force: true })

    if (prevEnabled === undefined) delete process.env.SIS_RUNTIME_SELF_HEAL_ENABLED
    else process.env.SIS_RUNTIME_SELF_HEAL_ENABLED = prevEnabled

    if (prevSourceRoot === undefined) delete process.env.SIS_RUNTIME_SELF_HEAL_SOURCE_ROOT
    else process.env.SIS_RUNTIME_SELF_HEAL_SOURCE_ROOT = prevSourceRoot

    if (prevRuntimeRoot === undefined) delete process.env.SIS_RUNTIME_SELF_HEAL_RUNTIME_ROOT
    else process.env.SIS_RUNTIME_SELF_HEAL_RUNTIME_ROOT = prevRuntimeRoot

    if (prevInterval === undefined) delete process.env.SIS_RUNTIME_SELF_HEAL_INTERVAL_MS
    else process.env.SIS_RUNTIME_SELF_HEAL_INTERVAL_MS = prevInterval

    if (prevNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = prevNodeEnv
  }
})

test("runtime self-heal is blocked for live-root paths in development", async () => {
  const { startExerciseMailer } = await import(process.cwd() + "/server/exercise-mailer.mjs")
  const liveRoot = fs.mkdtempSync(path.join(os.tmpdir(), "sis-live-root-"))
  const runtimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), "sis-runtime-root-"))
  const sourceHtmlPath = path.join(liveRoot, "web-asset", "admin", "student-admin.html")
  const runtimeHtmlPath = path.join(runtimeRoot, "web-asset", "admin", "student-admin.html")
  fs.mkdirSync(path.dirname(sourceHtmlPath), { recursive: true })
  fs.mkdirSync(path.dirname(runtimeHtmlPath), { recursive: true })
  fs.writeFileSync(sourceHtmlPath, "<html>live-source</html>\n")
  fs.writeFileSync(runtimeHtmlPath, "<html>runtime-before</html>\n")

  const prevNodeEnv = process.env.NODE_ENV
  const prevLiveRoot = process.env.SIS_LIVE_ROOT
  const prevEnabled = process.env.SIS_RUNTIME_SELF_HEAL_ENABLED
  const prevSourceRoot = process.env.SIS_RUNTIME_SELF_HEAL_SOURCE_ROOT
  const prevRuntimeRoot = process.env.SIS_RUNTIME_SELF_HEAL_RUNTIME_ROOT
  const prevInterval = process.env.SIS_RUNTIME_SELF_HEAL_INTERVAL_MS
  const prevAllowLiveOverride = process.env.SIS_ALLOW_DEV_SELF_HEAL_LIVE_ROOT

  process.env.NODE_ENV = "development"
  process.env.SIS_LIVE_ROOT = liveRoot
  process.env.SIS_RUNTIME_SELF_HEAL_ENABLED = "true"
  process.env.SIS_RUNTIME_SELF_HEAL_SOURCE_ROOT = liveRoot
  process.env.SIS_RUNTIME_SELF_HEAL_RUNTIME_ROOT = runtimeRoot
  process.env.SIS_RUNTIME_SELF_HEAL_INTERVAL_MS = "1000"
  delete process.env.SIS_ALLOW_DEV_SELF_HEAL_LIVE_ROOT

  let tmp = null
  try {
    tmp = await startExerciseMailer({ transporter: makeMockTransport(), port: 0, host: "127.0.0.1" })
    await new Promise((r) => tmp.once("listening", r))

    const stillRuntimeBefore = fs.readFileSync(runtimeHtmlPath, "utf8")
    assert.equal(stillRuntimeBefore, "<html>runtime-before</html>\n")

    const tmpPort = tmp.address().port
    const res = await fetch(`http://127.0.0.1:${tmpPort}/healthz`)
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.runtimeSelfHeal?.enabled, false)
    assert.equal(body.runtimeSelfHeal?.lastResult, "blocked-live-root-in-dev")
  } finally {
    if (tmp) await new Promise((done) => tmp.close(done))

    if (prevNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = prevNodeEnv

    if (prevLiveRoot === undefined) delete process.env.SIS_LIVE_ROOT
    else process.env.SIS_LIVE_ROOT = prevLiveRoot

    if (prevEnabled === undefined) delete process.env.SIS_RUNTIME_SELF_HEAL_ENABLED
    else process.env.SIS_RUNTIME_SELF_HEAL_ENABLED = prevEnabled

    if (prevSourceRoot === undefined) delete process.env.SIS_RUNTIME_SELF_HEAL_SOURCE_ROOT
    else process.env.SIS_RUNTIME_SELF_HEAL_SOURCE_ROOT = prevSourceRoot

    if (prevRuntimeRoot === undefined) delete process.env.SIS_RUNTIME_SELF_HEAL_RUNTIME_ROOT
    else process.env.SIS_RUNTIME_SELF_HEAL_RUNTIME_ROOT = prevRuntimeRoot

    if (prevInterval === undefined) delete process.env.SIS_RUNTIME_SELF_HEAL_INTERVAL_MS
    else process.env.SIS_RUNTIME_SELF_HEAL_INTERVAL_MS = prevInterval

    if (prevAllowLiveOverride === undefined) delete process.env.SIS_ALLOW_DEV_SELF_HEAL_LIVE_ROOT
    else process.env.SIS_ALLOW_DEV_SELF_HEAL_LIVE_ROOT = prevAllowLiveOverride
  }
})

test("development runtime is blocked when current directory matches configured live root", async () => {
  const { startExerciseMailer } = await import(process.cwd() + "/server/exercise-mailer.mjs")
  const prevNodeEnv = process.env.NODE_ENV
  const prevLiveRoot = process.env.SIS_LIVE_ROOT
  const prevAllowDevOnLiveRoot = process.env.SIS_ALLOW_DEV_ON_LIVE_ROOT

  process.env.NODE_ENV = "development"
  process.env.SIS_LIVE_ROOT = process.cwd()
  delete process.env.SIS_ALLOW_DEV_ON_LIVE_ROOT

  try {
    assert.throws(
      () => startExerciseMailer({ transporter: makeMockTransport(), port: 0, host: "127.0.0.1" }),
      /Refusing to start development runtime inside live root/i
    )
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = prevNodeEnv

    if (prevLiveRoot === undefined) delete process.env.SIS_LIVE_ROOT
    else process.env.SIS_LIVE_ROOT = prevLiveRoot

    if (prevAllowDevOnLiveRoot === undefined) delete process.env.SIS_ALLOW_DEV_ON_LIVE_ROOT
    else process.env.SIS_ALLOW_DEV_ON_LIVE_ROOT = prevAllowDevOnLiveRoot
  }
})

test("development runtime override allows start inside configured live root", async () => {
  const { startExerciseMailer } = await import(process.cwd() + "/server/exercise-mailer.mjs")
  const prevNodeEnv = process.env.NODE_ENV
  const prevLiveRoot = process.env.SIS_LIVE_ROOT
  const prevAllowDevOnLiveRoot = process.env.SIS_ALLOW_DEV_ON_LIVE_ROOT

  process.env.NODE_ENV = "development"
  process.env.SIS_LIVE_ROOT = process.cwd()
  process.env.SIS_ALLOW_DEV_ON_LIVE_ROOT = "true"

  let tmp = null
  try {
    tmp = await startExerciseMailer({ transporter: makeMockTransport(), port: 0, host: "127.0.0.1" })
    await new Promise((resolve) => tmp.once("listening", resolve))
    assert.ok(tmp.address().port > 0)
  } finally {
    if (tmp) await new Promise((done) => tmp.close(done))

    if (prevNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = prevNodeEnv

    if (prevLiveRoot === undefined) delete process.env.SIS_LIVE_ROOT
    else process.env.SIS_LIVE_ROOT = prevLiveRoot

    if (prevAllowDevOnLiveRoot === undefined) delete process.env.SIS_ALLOW_DEV_ON_LIVE_ROOT
    else process.env.SIS_ALLOW_DEV_ON_LIVE_ROOT = prevAllowDevOnLiveRoot
  }
})

test("development runtime rejects live-port EXERCISE_MAILER_PORT wiring", async () => {
  const { startExerciseMailer } = await import(process.cwd() + "/server/exercise-mailer.mjs")
  const prevNodeEnv = process.env.NODE_ENV
  const prevMailerPort = process.env.EXERCISE_MAILER_PORT
  const prevLiveRoot = process.env.SIS_LIVE_ROOT
  const prevAllowDevOnLiveRoot = process.env.SIS_ALLOW_DEV_ON_LIVE_ROOT

  process.env.NODE_ENV = "development"
  process.env.EXERCISE_MAILER_PORT = "8787"
  process.env.SIS_LIVE_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "sis-live-root-"))
  delete process.env.SIS_ALLOW_DEV_ON_LIVE_ROOT

  try {
    assert.throws(
      () => startExerciseMailer({ transporter: makeMockTransport() }),
      /Refusing to start development runtime on EXERCISE_MAILER_PORT=8787; expected 8788/i
    )
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = prevNodeEnv

    if (prevMailerPort === undefined) delete process.env.EXERCISE_MAILER_PORT
    else process.env.EXERCISE_MAILER_PORT = prevMailerPort

    if (prevLiveRoot === undefined) delete process.env.SIS_LIVE_ROOT
    else process.env.SIS_LIVE_ROOT = prevLiveRoot

    if (prevAllowDevOnLiveRoot === undefined) delete process.env.SIS_ALLOW_DEV_ON_LIVE_ROOT
    else process.env.SIS_ALLOW_DEV_ON_LIVE_ROOT = prevAllowDevOnLiveRoot
  }
})

test("live runtime is blocked when current directory matches configured dev root", async () => {
  const { startExerciseMailer } = await import(process.cwd() + "/server/exercise-mailer.mjs")
  const prevNodeEnv = process.env.NODE_ENV
  const prevDevRoot = process.env.SIS_DEV_ROOT
  const prevAllowLiveOnDevRoot = process.env.SIS_ALLOW_LIVE_ON_DEV_ROOT

  process.env.NODE_ENV = "production"
  process.env.SIS_DEV_ROOT = process.cwd()
  delete process.env.SIS_ALLOW_LIVE_ON_DEV_ROOT

  try {
    assert.throws(
      () => startExerciseMailer({ transporter: makeMockTransport(), port: 0, host: "127.0.0.1" }),
      /Refusing to start live runtime inside dev root/i
    )
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = prevNodeEnv

    if (prevDevRoot === undefined) delete process.env.SIS_DEV_ROOT
    else process.env.SIS_DEV_ROOT = prevDevRoot

    if (prevAllowLiveOnDevRoot === undefined) delete process.env.SIS_ALLOW_LIVE_ON_DEV_ROOT
    else process.env.SIS_ALLOW_LIVE_ON_DEV_ROOT = prevAllowLiveOnDevRoot
  }
})

test("live runtime override allows start inside configured dev root", async () => {
  const { startExerciseMailer } = await import(process.cwd() + "/server/exercise-mailer.mjs")
  const prevNodeEnv = process.env.NODE_ENV
  const prevDevRoot = process.env.SIS_DEV_ROOT
  const prevAllowLiveOnDevRoot = process.env.SIS_ALLOW_LIVE_ON_DEV_ROOT

  process.env.NODE_ENV = "production"
  process.env.SIS_DEV_ROOT = process.cwd()
  process.env.SIS_ALLOW_LIVE_ON_DEV_ROOT = "true"

  let tmp = null
  try {
    tmp = await startExerciseMailer({ transporter: makeMockTransport(), port: 0, host: "127.0.0.1" })
    await new Promise((resolve) => tmp.once("listening", resolve))
    assert.ok(tmp.address().port > 0)
  } finally {
    if (tmp) await new Promise((done) => tmp.close(done))

    if (prevNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = prevNodeEnv

    if (prevDevRoot === undefined) delete process.env.SIS_DEV_ROOT
    else process.env.SIS_DEV_ROOT = prevDevRoot

    if (prevAllowLiveOnDevRoot === undefined) delete process.env.SIS_ALLOW_LIVE_ON_DEV_ROOT
    else process.env.SIS_ALLOW_LIVE_ON_DEV_ROOT = prevAllowLiveOnDevRoot
  }
})

test("shutdown", async () => {
  await new Promise((res) => server.close(res))
})
