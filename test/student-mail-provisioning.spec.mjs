import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import {
  decryptStudentMailPassword,
  handleStudentMailProvisioningRequest,
  isStudentMailProvisioningEnabled,
  queueStudentMailboxProvisioning,
  redeemStudentMailSsoTicket,
  signedStudentMailResponsePayload,
  studentMailRuntimeEnvironment,
  selectStudentMailCommands,
} from "../src/modules/admin/student-mail-provisioning.mjs"
import { studentMailboxAddress, studentNotificationEmail } from "../src/modules/admin/student-email.mjs"

test("student mail addresses stay lowercase and notification email falls back to the Eagles mailbox", () => {
  assert.equal(studentMailboxAddress("STU.18"), "stu.18@eagles.vn")
  assert.equal(studentNotificationEmail({ eaglesId: "Stu.18", email: "" }), "stu.18@eagles.vn")
  assert.equal(studentNotificationEmail({ eaglesId: "Stu.18", email: "PERSONAL@example.com" }), "personal@example.com")
  assert.equal(studentMailboxAddress("invalid id"), "")
})

test("signed mail responses identify only the exact SIS runtime environment", () => {
  assert.equal(studentMailRuntimeEnvironment("development"), "development")
  assert.equal(studentMailRuntimeEnvironment("test"), "test")
  assert.equal(studentMailRuntimeEnvironment("production"), "production")
  assert.equal(studentMailRuntimeEnvironment("staging"), "unknown")
  assert.deepEqual(signedStudentMailResponsePayload({ accepted: true, environment: "production" }, "test"), { accepted: true, environment: "test" })
  assert.throws(() => signedStudentMailResponsePayload([]), /must be an object/u)
})

test("mail provisioning requires a 32-byte shared secret", () => {
  const previousEnabled = process.env.MAIL_SIS_PROVISIONING_ENABLED
  const previousSecret = process.env.MAIL_SIS_PROVISIONING_SECRET
  process.env.MAIL_SIS_PROVISIONING_ENABLED = "true"
  try {
    process.env.MAIL_SIS_PROVISIONING_SECRET = "short-secret"
    assert.equal(isStudentMailProvisioningEnabled(), false)
    process.env.MAIL_SIS_PROVISIONING_SECRET = "x".repeat(32)
    assert.equal(isStudentMailProvisioningEnabled(), true)
  } finally {
    if (previousEnabled === undefined) delete process.env.MAIL_SIS_PROVISIONING_ENABLED
    else process.env.MAIL_SIS_PROVISIONING_ENABLED = previousEnabled
    if (previousSecret === undefined) delete process.env.MAIL_SIS_PROVISIONING_SECRET
    else process.env.MAIL_SIS_PROVISIONING_SECRET = previousSecret
  }
})

test("mail provisioning endpoints reject requests when the explicit enable switch is off", async () => {
  const previousEnabled = process.env.MAIL_SIS_PROVISIONING_ENABLED
  const previousSecret = process.env.MAIL_SIS_PROVISIONING_SECRET
  process.env.MAIL_SIS_PROVISIONING_ENABLED = "false"
  process.env.MAIL_SIS_PROVISIONING_SECRET = "synthetic-mail-secret-with-at-least-32-bytes"
  let responseStatus = 0
  let responseBody = ""
  const response = {
    writeHead(status) {
      responseStatus = status
    },
    end(body) {
      responseBody = String(body)
    },
  }
  const request = {
    method: "POST",
    url: "/api/student-mail/provisioning/poll",
    headers: { host: "localhost" },
    async *[Symbol.asyncIterator]() {
      throw new Error("Disabled provisioning must reject before reading the request body")
    },
  }
  try {
    assert.equal(await handleStudentMailProvisioningRequest(request, response), true)
    assert.equal(responseStatus, 503)
    assert.deepEqual(JSON.parse(responseBody), { error: "Student mail integration is not enabled" })
  } finally {
    if (previousEnabled === undefined) delete process.env.MAIL_SIS_PROVISIONING_ENABLED
    else process.env.MAIL_SIS_PROVISIONING_ENABLED = previousEnabled
    if (previousSecret === undefined) delete process.env.MAIL_SIS_PROVISIONING_SECRET
    else process.env.MAIL_SIS_PROVISIONING_SECRET = previousSecret
  }
})

test("mail provisioning stores encrypted password commands and reuses a pending create", async () => {
  const previousEnabled = process.env.MAIL_SIS_PROVISIONING_ENABLED
  const previousSecret = process.env.MAIL_SIS_PROVISIONING_SECRET
  process.env.MAIL_SIS_PROVISIONING_ENABLED = "true"
  process.env.MAIL_SIS_PROVISIONING_SECRET = "synthetic-test-secret-with-at-least-32-bytes"
  const commands = []
  let pending = null
  let updatePending = null
  const tx = {
    studentMailLink: {
      findUnique: async () => null,
      upsert: async ({ create }) => ({ ...create, status: "pending" }),
    },
    studentMailProvisioningCommand: {
      findFirst: async () => pending,
      create: async ({ data }) => { const row = { ...data, id: "command-1" }; commands.push(row); pending = { id: row.id }; return row },
      update: async ({ data }) => { updatePending = data.encryptedPayload; return data },
    },
  }
  try {
    const first = await queueStudentMailboxProvisioning(tx, { student: { id: "student-1", eaglesId: "STU1" }, password: "StudentPassword123!" })
    const encrypted = commands[0].encryptedPayload
    assert.equal(first.action, "provision")
    assert.ok(encrypted)
    assert.equal(decryptStudentMailPassword(encrypted), "StudentPassword123!")
    await queueStudentMailboxProvisioning(tx, { student: { id: "student-1", eaglesId: "STU1" } })
    assert.equal(commands.length, 1)
    await queueStudentMailboxProvisioning(tx, { student: { id: "student-1", eaglesId: "STU1" }, password: "UpdatedStudentPass456!" })
    assert.equal(decryptStudentMailPassword(updatePending), "UpdatedStudentPass456!")
  } finally {
    if (previousEnabled === undefined) delete process.env.MAIL_SIS_PROVISIONING_ENABLED
    else process.env.MAIL_SIS_PROVISIONING_ENABLED = previousEnabled
    if (previousSecret === undefined) delete process.env.MAIL_SIS_PROVISIONING_SECRET
    else process.env.MAIL_SIS_PROVISIONING_SECRET = previousSecret
  }
})

test("mail command retries preserve per-student sequence without blocking other students", () => {
  const now = Date.now()
  const commands = [
    { id: "a1", studentRefId: "student-a", nextAttemptAt: new Date(now - 1000) },
    { id: "a2", studentRefId: "student-a", nextAttemptAt: new Date(now - 1000) },
    { id: "b1", studentRefId: "student-b", nextAttemptAt: new Date(now - 1000) },
    { id: "c1", studentRefId: "student-c", nextAttemptAt: new Date(now + 1000) },
    { id: "c2", studentRefId: "student-c", nextAttemptAt: new Date(now - 1000) },
  ]
  assert.deepEqual(selectStudentMailCommands(commands, now).map((command) => command.id), ["a1", "b1"])
})

test("SnappyMail SSO tickets are consumed once and require an active linked mailbox", async () => {
  let consumedAt = null
  const ticket = "a".repeat(48)
  const prisma = {
    studentMailSsoTicket: {
      updateMany: async ({ where, data }) => {
        assert.ok(where.expiresAt.gt instanceof Date)
        if (where.consumedAt !== null || consumedAt) return { count: 0 }
        consumedAt = data.consumedAt
        return { count: 1 }
      },
      findUnique: async () => ({ student: { studentMailLink: { mailboxEmail: "stu1@eagles.vn", status: "active" } } }),
    },
  }
  assert.deepEqual(await redeemStudentMailSsoTicket(prisma, ticket), { mailboxEmail: "stu1@eagles.vn" })
  await assert.rejects(() => redeemStudentMailSsoTicket(prisma, ticket), /Expired or used/u)
})

test("SnappyMail SSO rejects expired tickets and mailboxes that are not active", async () => {
  const ticket = "b".repeat(48)
  const expiredPrisma = {
    studentMailSsoTicket: {
      updateMany: async ({ where }) => {
        assert.ok(where.expiresAt.gt instanceof Date)
        return { count: 0 }
      },
      findUnique: async () => { throw new Error("Expired ticket must not be loaded") },
    },
  }
  await assert.rejects(() => redeemStudentMailSsoTicket(expiredPrisma, ticket), /Expired or used/u)

  const inactivePrisma = {
    studentMailSsoTicket: {
      updateMany: async () => ({ count: 1 }),
      findUnique: async () => ({ student: { studentMailLink: { mailboxEmail: "stu1@eagles.vn", status: "pending" } } }),
    },
  }
  await assert.rejects(
    () => redeemStudentMailSsoTicket(inactivePrisma, ticket),
    (error) => error?.statusCode === 403 && /not ready/u.test(error.message),
  )
})

test("student EagleMail button opens a separate tab through the authenticated SIS launch route", () => {
  const studentHtml = fs.readFileSync(path.resolve("web-asset/student/student-portal.html"), "utf8")
  const parentHtml = fs.readFileSync(path.resolve("web-asset/parent/parent-portal.html"), "utf8")
  const studentJs = fs.readFileSync(path.resolve("web-asset/student/student-portal.js"), "utf8")
  assert.match(studentHtml, /id="studentOverviewName"[^>]*>[\s\S]*?<\/span>\s*<span class="identity-mail-bar">\s*<strong>EagleMail<\/strong>\s*<span aria-hidden="true">\|<\/span>\s*<button id="studentMailButton"[^>]*class="portal-button portal-button-primary portal-button-mail"/u)
  assert.match(parentHtml, /id="parentOverviewName"[^>]*>[\s\S]*?<\/span>\s*<span class="identity-mail-bar">\s*<strong>EagleMail<\/strong>\s*<span aria-hidden="true">\|<\/span>\s*<button id="parentStudentMailButton"[^>]*class="portal-button portal-button-primary portal-button-mail"/u)
  assert.doesNotMatch(studentHtml, /id="studentMailPanel"|id="studentMailStatus"|id="studentMailAddress"/u)
  assert.doesNotMatch(parentHtml, /id="parentStudentMailAddress"|id="parentStudentMailStatus"/u)
  assert.match(studentJs, /mailButton\.textContent = mailbox\.email/u)
  assert.match(studentJs, /window\.open\(mailButton\.dataset\.launchHref, "_blank", "noopener,noreferrer"\)/u)
  const sharedTheme = fs.readFileSync(path.resolve("web-asset/shared/portal-theme.css"), "utf8")
  assert.match(sharedTheme, /\.portal-button\.portal-button-mail\s*\{[^}]*height:\s*36px;[^}]*min-height:\s*36px;/u)
  assert.match(sharedTheme, /\.portal-button\.portal-button-mail\s*\{[^}]*inline-size:\s*fit-content;[^}]*max-inline-size:\s*100%;[^}]*overflow-wrap:\s*anywhere;[^}]*white-space:\s*normal;/u)
  assert.match(sharedTheme, /\.portal-overview-namebar\s*\{[^}]*display:\s*flex;[^}]*flex-wrap:\s*wrap;[^}]*justify-content:\s*space-between;/u)
  assert.match(sharedTheme, /\.portal-overview-namebar \.identity-mail-bar\s*\{[^}]*flex:\s*0 0 auto;[^}]*flex-wrap:\s*nowrap;[^}]*max-inline-size:\s*100%;/u)
  assert.match(sharedTheme, /@media \(max-width:\s*380px\)\s*\{\s*body:is\(\.student-portal-page, \.parent-portal-page\) \.portal-overview-namebar \.identity-mail-bar\s*\{[^}]*display:\s*grid;[^}]*flex:\s*1 1 100%;/u)
})

test("parent EagleMail button opens the selected linked child's mailbox in a separate tab", () => {
  const js = fs.readFileSync(path.resolve("web-asset/parent/parent-portal.js"), "utf8")
  assert.match(js, /parentMailButton\.dataset\.launchHref = `\$\{PARENT_CHILDREN_PATH\}\/\$\{encodeURIComponent\(displayEaglesId\)\}\/mail\/launch`/u)
  assert.ok(js.includes("`${PARENT_CHILDREN_PATH}/${encodeURIComponent(displayEaglesId)}/mail/launch`"))
  assert.ok(js.includes("parentMailButton.disabled = mailboxStatus !== \"active\""))
  assert.ok(js.includes("parentMailButton.textContent = normalizeText(mailbox.email)"))
  assert.ok(js.includes('window.open(parentMailButton.dataset.launchHref, "_blank", "noopener,noreferrer")'))
})
