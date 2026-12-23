// @ts-check

import crypto from "node:crypto"
import { getSharedPrismaClient } from "../../infra/db/prisma-client.mjs"
import { studentMailboxAddress } from "./student-email.mjs"
import { getSisConfigSnapshotSync } from "./sis-config-store.mjs"

const SECRET_ENV = "MAIL_SIS_PROVISIONING_SECRET"
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000
const NONCE_TTL_MS = 10 * 60 * 1000
const SSO_TICKET_TTL_MS = 90 * 1000
const MAX_BODY_BYTES = 256 * 1024
const PASSWORD_CONTEXT = "eagles-sis-mail-password-v1"
const TERMINAL_OUTCOMES = new Set(["applied", "disabled", "rejected"])

function text(value) {
  return value === undefined || value === null ? "" : String(value).trim()
}

function secret() {
  const configured = text(process.env[SECRET_ENV])
  return Buffer.byteLength(configured, "utf8") >= 32 ? configured : ""
}

export function isStudentMailProvisioningEnabled() {
  const configured = secret()
  const enabled = text(process.env.MAIL_SIS_PROVISIONING_ENABLED).toLowerCase()
  return Boolean(configured) && ["true", "1", "yes", "on"].includes(enabled)
}

export function studentMailRuntimeEnvironment(nodeEnv = process.env.NODE_ENV) {
  const environment = text(nodeEnv).toLowerCase()
  if (environment === "production") return "production"
  if (environment === "test") return "test"
  if (environment === "development") return "development"
  return "unknown"
}

export function signedStudentMailResponsePayload(payload, nodeEnv = process.env.NODE_ENV) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new TypeError("Student mail response payload must be an object")
  return { ...payload, environment: studentMailRuntimeEnvironment(nodeEnv) }
}

function derivePasswordKey(sharedSecret) {
  return Buffer.from(crypto.hkdfSync("sha256", Buffer.from(sharedSecret, "utf8"), Buffer.alloc(0), Buffer.from(PASSWORD_CONTEXT), 32))
}

function encryptPassword(password, sharedSecret) {
  if (!sharedSecret) throw new Error("Student mail provisioning secret is not configured")
  const nonce = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv("aes-256-gcm", derivePasswordKey(sharedSecret), nonce)
  const ciphertext = Buffer.concat([cipher.update(String(password), "utf8"), cipher.final()])
  return Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString("base64")
}

export function decryptStudentMailPassword(encryptedPassword, sharedSecret = secret()) {
  const packed = Buffer.from(text(encryptedPassword), "base64")
  if (packed.length < 29 || !sharedSecret) throw new Error("Student mail password payload is invalid")
  const decipher = crypto.createDecipheriv("aes-256-gcm", derivePasswordKey(sharedSecret), packed.subarray(0, 12))
  decipher.setAuthTag(packed.subarray(12, 28))
  return Buffer.concat([decipher.update(packed.subarray(28)), decipher.final()]).toString("utf8")
}

function newIdempotencyKey() {
  return crypto.randomUUID()
}

async function queueCommand(tx, { studentRefId, action, mailboxEmail, password = "", idempotencyKey = newIdempotencyKey() }) {
  const encryptedPayload = password ? encryptPassword(password, secret()) : null
  return tx.studentMailProvisioningCommand.create({
    data: {
      studentRefId: text(studentRefId) || null,
      action,
      idempotencyKey,
      payloadJson: { mailboxEmail: text(mailboxEmail).toLowerCase() },
      encryptedPayload,
    },
  })
}

export async function queueStudentMailboxProvisioning(tx, { student, password = "" } = {}) {
  if (!isStudentMailProvisioningEnabled()) return { queued: false, reason: "disabled" }
  const studentRefId = text(student?.id)
  const eaglesId = text(student?.eaglesId).toLowerCase()
  const mailboxEmail = studentMailboxAddress(eaglesId)
  if (!studentRefId || !eaglesId || !mailboxEmail) throw Object.assign(new Error("Valid student identity is required for mailbox provisioning"), { statusCode: 400 })

  const existing = await tx.studentMailLink.findUnique({ where: { studentRefId } })
  if (existing?.status === "disabled") return { queued: false, reason: "disabled" }

  const status = existing?.status === "active" ? "active" : "pending"
  const link = await tx.studentMailLink.upsert({
    where: { studentRefId },
    update: { eaglesId, mailboxEmail, status, lastErrorCode: null },
    create: { studentRefId, eaglesId, mailboxEmail, status },
  })

  if (status !== "active") {
    const pending = await tx.studentMailProvisioningCommand.findFirst({
      where: { studentRefId, action: "provision", status: { in: ["pending", "retry", "processing"] } },
      select: { id: true },
    })
    if (pending?.id && password) {
      await tx.studentMailProvisioningCommand.update({ where: { id: pending.id }, data: { encryptedPayload: encryptPassword(password, secret()) } })
    } else if (!pending) {
      await queueCommand(tx, { studentRefId, action: "provision", mailboxEmail, password })
    }
    return { queued: true, status: link.status, action: "provision" }
  }

  if (password) {
    await queueCommand(tx, { studentRefId, action: "set_password", mailboxEmail, password })
    return { queued: true, status: link.status, action: "set_password" }
  }
  return { queued: false, reason: "already_active", status: link.status }
}

export async function queueStudentMailboxPassword(tx, { student, password = "" } = {}) {
  if (!password || !isStudentMailProvisioningEnabled()) return { queued: false, reason: "disabled" }
  return queueStudentMailboxProvisioning(tx, { student, password })
}

export async function queueExistingStudentMailboxes(client, { take = 5000 } = {}) {
  if (!isStudentMailProvisioningEnabled()) throw Object.assign(new Error("Student mail provisioning is not configured"), { statusCode: 503 })
  const schoolYear = text(getSisConfigSnapshotSync()?.uiSettings?.schoolSetup?.schoolYear)
  if (!schoolYear) throw Object.assign(new Error("Current school year is not configured"), { statusCode: 503 })
  const students = await client.student.findMany({
    where: { enrollmentPeriods: { some: { schoolYear, status: "active", endedAt: null } } },
    select: { id: true, eaglesId: true },
    orderBy: { eaglesId: "asc" },
    take: Math.max(1, Math.min(5000, Number(take) || 5000)),
  })
  let queued = 0
  for (const student of students) {
    const result = await client.$transaction((tx) => queueStudentMailboxProvisioning(tx, { student }))
    if (result.queued) queued += 1
  }
  return { eligible: students.length, queued }
}

function ticketHash(ticket) {
  return crypto.createHash("sha256").update(text(ticket), "utf8").digest("hex")
}

export async function createStudentMailSsoTicket(prisma, studentRefId) {
  const id = text(studentRefId)
  if (!id) throw Object.assign(new Error("Student record is required"), { statusCode: 403 })
  if (!isStudentMailProvisioningEnabled()) throw Object.assign(new Error("Student mail is not available"), { statusCode: 503 })
  const link = await prisma.studentMailLink.findUnique({ where: { studentRefId: id }, select: { mailboxEmail: true, status: true } })
  if (!link || link.status !== "active") throw Object.assign(new Error("Student mailbox is not ready"), { statusCode: 409 })
  const ticket = crypto.randomBytes(32).toString("base64url")
  const expiresAt = new Date(Date.now() + SSO_TICKET_TTL_MS)
  await prisma.studentMailSsoTicket.create({ data: { tokenHash: ticketHash(ticket), studentRefId: id, expiresAt } })
  await prisma.studentMailSsoTicket.deleteMany({ where: { expiresAt: { lt: new Date() } } })
  return { ticket, mailboxEmail: link.mailboxEmail, expiresAt }
}

export async function redeemStudentMailSsoTicket(prisma, ticket) {
  const token = text(ticket)
  if (!/^[A-Za-z0-9_-]{40,60}$/u.test(token)) throw Object.assign(new Error("Invalid mail sign-in ticket"), { statusCode: 401 })
  const now = new Date()
  const result = await prisma.studentMailSsoTicket.updateMany({
    where: { tokenHash: ticketHash(token), consumedAt: null, expiresAt: { gt: now } },
    data: { consumedAt: now },
  })
  if (result.count !== 1) throw Object.assign(new Error("Expired or used mail sign-in ticket"), { statusCode: 401 })
  const row = await prisma.studentMailSsoTicket.findUnique({
    where: { tokenHash: ticketHash(token) },
    select: { student: { select: { studentMailLink: { select: { mailboxEmail: true, status: true } } } } },
  })
  const link = row?.student?.studentMailLink
  if (!link || link.status !== "active" || !text(link.mailboxEmail)) throw Object.assign(new Error("Student mailbox is not ready"), { statusCode: 403 })
  return { mailboxEmail: link.mailboxEmail }
}

async function readBody(request) {
  const chunks = []
  let bytes = 0
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    bytes += buffer.length
    if (bytes > MAX_BODY_BYTES) throw Object.assign(new Error("Request body too large"), { statusCode: 413 })
    chunks.push(buffer)
  }
  const raw = Buffer.concat(chunks).toString("utf8")
  let payload
  try {
    payload = JSON.parse(raw)
  } catch {
    throw Object.assign(new Error("Invalid JSON body"), { statusCode: 400 })
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw Object.assign(new Error("JSON object required"), { statusCode: 400 })
  return { raw, payload }
}

function signature(sharedSecret, timestamp, nonce, raw) {
  return crypto.createHmac("sha256", sharedSecret).update(`${timestamp}\n${nonce}\n${raw}`, "utf8").digest("hex")
}

function safeEqualHex(left, right) {
  if (!/^[a-f0-9]{64}$/iu.test(left) || !/^[a-f0-9]{64}$/iu.test(right)) return false
  return crypto.timingSafeEqual(Buffer.from(left, "hex"), Buffer.from(right, "hex"))
}

function sendSigned(response, status, sharedSecret, payload, extraHeaders = {}) {
  const raw = JSON.stringify(signedStudentMailResponsePayload(payload))
  const timestamp = String(Math.floor(Date.now() / 1000))
  const nonce = crypto.randomBytes(18).toString("base64url")
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-SIS-Timestamp": timestamp,
    "X-SIS-Nonce": nonce,
    "X-SIS-Signature": signature(sharedSecret, timestamp, nonce, raw),
    ...extraHeaders,
  })
  response.end(raw)
}

async function authenticate(request, raw, payload, sharedSecret) {
  const headers = request.headers
  const source = text(headers["x-sis-source"]).toLowerCase()
  const timestamp = text(headers["x-sis-timestamp"])
  const nonce = text(headers["x-sis-nonce"])
  const supplied = text(headers["x-sis-signature"]).toLowerCase()
  const seconds = Number(timestamp)
  if (source !== "mail-host" || !Number.isInteger(seconds) || Math.abs(Date.now() - seconds * 1000) > MAX_CLOCK_SKEW_MS || !/^[A-Za-z0-9_-]{20,100}$/u.test(nonce)) {
    throw Object.assign(new Error("Invalid signed request"), { statusCode: 401 })
  }
  if (!safeEqualHex(signature(sharedSecret, timestamp, nonce, raw), supplied)) throw Object.assign(new Error("Invalid signed request"), { statusCode: 401 })
  const prisma = await getSharedPrismaClient()
  try {
    await prisma.studentMailProvisioningNonce.create({ data: { source, nonce, expiresAt: new Date(Date.now() + NONCE_TTL_MS) } })
  } catch (error) {
    if (/** @type {{ code?: string }} */ (error)?.code === "P2002") throw Object.assign(new Error("Replayed request"), { statusCode: 409 })
    throw error
  }
  await prisma.studentMailProvisioningNonce.deleteMany({ where: { expiresAt: { lt: new Date() } } })
  return { prisma, payload }
}

async function pollCommands(prisma, payload) {
  if (Object.keys(payload).some((key) => key !== "limit")) throw Object.assign(new Error("Unexpected poll fields"), { statusCode: 400 })
  const limit = Math.max(1, Math.min(100, Number(payload.limit) || 50))
  const commands = await prisma.studentMailProvisioningCommand.findMany({
    where: { status: { in: ["pending", "retry", "processing"] } },
    orderBy: { sequence: "asc" },
    take: limit,
  })
  const eligible = selectStudentMailCommands(commands, Date.now())
  for (const command of eligible) {
    await prisma.studentMailProvisioningCommand.update({ where: { id: command.id }, data: { status: "processing", attemptCount: { increment: 1 } } })
  }
  return eligible.map((command) => ({ id: command.id, sequence: command.sequence.toString(), action: command.action, idempotencyKey: command.idempotencyKey, payload: command.payloadJson, encryptedPayload: command.encryptedPayload }))
}

export function selectStudentMailCommands(commands, now = Date.now()) {
  const selected = []
  const blockedStudents = new Set()
  for (const command of commands) {
    const studentRefId = text(command.studentRefId)
    const key = studentRefId || `command:${text(command.id)}`
    if (blockedStudents.has(key)) continue
    blockedStudents.add(key)
    if (command.nextAttemptAt.valueOf() <= now) selected.push(command)
  }
  return selected
}

async function receiveReceipt(prisma, payload) {
  if (Object.keys(payload).some((key) => !["commandId", "outcome", "result", "errorCode", "retryAfterSeconds"].includes(key))) throw Object.assign(new Error("Unexpected receipt fields"), { statusCode: 400 })
  const commandId = text(payload.commandId)
  const outcome = text(payload.outcome)
  if (!commandId || ![...TERMINAL_OUTCOMES, "retry"].includes(outcome)) throw Object.assign(new Error("Invalid receipt"), { statusCode: 400 })
  const command = await prisma.studentMailProvisioningCommand.findUnique({ where: { id: commandId } })
  if (!command) throw Object.assign(new Error("Unknown command"), { statusCode: 404 })
  if (command.terminalAt) return { accepted: true, duplicate: true, status: command.status }
  if (outcome === "retry") {
    const delay = Math.max(30, Math.min(3600, Number(payload.retryAfterSeconds) || 60))
    await prisma.studentMailProvisioningCommand.update({ where: { id: commandId }, data: { status: "retry", nextAttemptAt: new Date(Date.now() + delay * 1000), lastErrorCode: text(payload.errorCode).slice(0, 80) || "transient_error" } })
    return { accepted: true, retry: true }
  }
  if (outcome === "disabled" && command.action !== "disable") throw Object.assign(new Error("Receipt outcome does not match command"), { statusCode: 400 })
  if (outcome === "applied" && command.action === "disable") throw Object.assign(new Error("Receipt outcome does not match command"), { statusCode: 400 })
  const resultJson = payload.result && typeof payload.result === "object" && !Array.isArray(payload.result) ? payload.result : null
  await prisma.$transaction(async (tx) => {
    await tx.studentMailProvisioningReceipt.create({ data: { commandId, outcome, resultJson } })
    await tx.studentMailProvisioningCommand.update({ where: { id: commandId }, data: { status: outcome, terminalAt: new Date(), encryptedPayload: null, payloadJson: command.action === "set_password" ? null : command.payloadJson, lastErrorCode: outcome === "rejected" ? text(payload.errorCode).slice(0, 80) || "command_rejected" : null } })
    if (command.studentRefId) {
      const status = outcome === "applied" || (outcome === "rejected" && command.action === "set_password") ? "active" : outcome === "disabled" ? "disabled" : "blocked"
      await tx.studentMailLink.updateMany({ where: { studentRefId: command.studentRefId }, data: { status, lastSyncedAt: outcome === "applied" ? new Date() : undefined, lastErrorCode: outcome === "rejected" ? text(payload.errorCode).slice(0, 80) || "command_rejected" : null } })
    }
  })
  return { accepted: true, terminal: true, outcome }
}

async function redeemTicket(prisma, payload, response, sharedSecret) {
  if (Object.keys(payload).some((key) => key !== "ticket")) throw Object.assign(new Error("Unexpected ticket fields"), { statusCode: 400 })
  const result = await redeemStudentMailSsoTicket(prisma, payload.ticket)
  sendSigned(response, 200, sharedSecret, result)
}

export async function handleStudentMailProvisioningRequest(request, response) {
  const url = new URL(request.url || "", `http://${request.headers.host || "localhost"}`)
  const path = url.pathname
  if (!path.startsWith("/api/student-mail/provisioning/") && path !== "/api/student-mail/sso/redeem") return false
  const sharedSecret = secret()
  if (!sharedSecret || !isStudentMailProvisioningEnabled()) {
    response.writeHead(503, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" })
    response.end(JSON.stringify({ error: "Student mail integration is not enabled" }))
    return true
  }
  try {
    const allowed = ["/api/student-mail/provisioning/poll", "/api/student-mail/provisioning/receipt", "/api/student-mail/sso/redeem"]
    if (request.method !== "POST" || !allowed.includes(path)) throw Object.assign(new Error("Not found"), { statusCode: 404 })
    const { raw, payload } = await readBody(request)
    const { prisma } = await authenticate(request, raw, payload, sharedSecret)
    if (path.endsWith("/poll")) {
      const result = { commands: await pollCommands(prisma, payload) }
      sendSigned(response, 200, sharedSecret, result)
    } else if (path.endsWith("/receipt")) {
      sendSigned(response, 200, sharedSecret, await receiveReceipt(prisma, payload))
    } else {
      await redeemTicket(prisma, payload, response, sharedSecret)
    }
  } catch (error) {
    const status = Number.isInteger(error?.statusCode) ? error.statusCode : 500
    response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" })
    response.end(JSON.stringify({ error: status >= 500 ? "Student mail request failed" : text(error?.message) || "Student mail request rejected" }))
  }
  return true
}
