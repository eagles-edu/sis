import assert from "node:assert/strict"
import crypto from "node:crypto"
import dotenv from "dotenv"
import test from "node:test"

const selectedFile = String(process.env.SIS_ENV_FILE || "")
const selectedNodeEnv = String(process.env.NODE_ENV || "")
const environment = selectedFile === ".env.dev" && selectedNodeEnv === "development"
  ? { database: "sis_dev" }
  : selectedFile === ".env.test" && selectedNodeEnv === "test"
    ? { database: "sis-test" }
    : null

if (!environment || process.env.DOTENV_CONFIG_PATH !== selectedFile) {
  throw new Error("Student-mail database integration requires the exact dev or test environment tuple")
}

dotenv.config({ path: selectedFile, override: false })

test("mail command queue and one-use SSO tickets work in a rolled-back SIS transaction", async () => {
  const previousEnabled = process.env.MAIL_SIS_PROVISIONING_ENABLED
  const previousSecret = process.env.MAIL_SIS_PROVISIONING_SECRET
  process.env.MAIL_SIS_PROVISIONING_ENABLED = "true"
  process.env.MAIL_SIS_PROVISIONING_SECRET = "synthetic-rollback-mail-test-secret-with-32-bytes"

  const { getSharedPrismaClient } = await import("../src/infra/db/prisma-client.mjs")
  const { createStudentMailSsoTicket, queueStudentMailboxProvisioning, redeemStudentMailSsoTicket } = await import("../src/modules/admin/student-mail-provisioning.mjs")
  const prisma = await getSharedPrismaClient()
  const database = await prisma.$queryRaw`SELECT current_database() AS name`
  assert.equal(database[0]?.name, environment.database)

  const eaglesId = `MAILTEST-${crypto.randomBytes(6).toString("hex")}`
  const studentNumber = 900000000 + crypto.randomInt(1, 100000000)
  const rollback = new Error("rollback student-mail database integration")

  try {
    try {
      await prisma.$transaction(async (tx) => {
        const student = await tx.student.create({
          data: { externalKey: `eagles:${eaglesId}`, studentNumber, eaglesId },
        })
        const queued = await queueStudentMailboxProvisioning(tx, {
          student,
          password: "Synthetic-Test-Password-9!",
        })
        assert.equal(queued.queued, true)
        assert.equal(queued.action, "provision")

        const command = await tx.studentMailProvisioningCommand.findFirst({
          where: { studentRefId: student.id },
          orderBy: { sequence: "desc" },
        })
        assert.ok(command?.encryptedPayload)

        const link = await tx.studentMailLink.update({
          where: { studentRefId: student.id },
          data: { status: "active" },
        })
        assert.equal(link.mailboxEmail, `${eaglesId.toLowerCase()}@eagles.vn`)

        const ticket = await createStudentMailSsoTicket(tx, student.id)
        assert.equal((await redeemStudentMailSsoTicket(tx, ticket.ticket)).mailboxEmail, link.mailboxEmail)
        await assert.rejects(() => redeemStudentMailSsoTicket(tx, ticket.ticket), /Expired or used/u)
        throw rollback
      })
    } catch (error) {
      if (error !== rollback) throw error
    }

    assert.equal(await prisma.student.count({ where: { eaglesId } }), 0)
  } finally {
    await prisma.$disconnect()
    if (previousEnabled === undefined) delete process.env.MAIL_SIS_PROVISIONING_ENABLED
    else process.env.MAIL_SIS_PROVISIONING_ENABLED = previousEnabled
    if (previousSecret === undefined) delete process.env.MAIL_SIS_PROVISIONING_SECRET
    else process.env.MAIL_SIS_PROVISIONING_SECRET = previousSecret
  }
})
