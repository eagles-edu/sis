#!/usr/bin/env node
import path from "node:path"
import process from "node:process"

const args = process.argv.slice(2)
const environmentIndex = args.indexOf("--environment")
const environment = environmentIndex >= 0 ? args[environmentIndex + 1] : "dev"
const enqueue = args.includes("--enqueue")
const runtimes = {
  dev: { envFile: ".env.dev", nodeEnv: "development" },
  test: { envFile: ".env.test", nodeEnv: "test" },
  live: { envFile: ".env", nodeEnv: "production" },
}
if (!runtimes[environment]) throw new Error("--environment must be dev, test, or live")
if (environmentIndex >= 0 && !args[environmentIndex + 1]) throw new Error("--environment requires dev, test, or live")

const { envFile, nodeEnv } = runtimes[environment]
process.env.SIS_ENV_FILE = envFile
process.env.DOTENV_CONFIG_PATH = envFile
process.env.NODE_ENV = nodeEnv
const dotenv = await import("dotenv")
dotenv.config({ path: path.resolve(process.cwd(), envFile), override: true })

const { ensureSisConfigLoaded, getSisConfigSnapshotSync } = await import("../../src/modules/admin/sis-config-store.mjs")
const { getSharedPrismaClient, closeSharedPrismaClient } = await import("../../src/infra/db/prisma-client.mjs")
const { queueExistingStudentMailboxes } = await import("../../src/modules/admin/student-mail-provisioning.mjs")
await ensureSisConfigLoaded()
const schoolYear = String(getSisConfigSnapshotSync()?.uiSettings?.schoolSetup?.schoolYear || "").trim()
if (!schoolYear) throw new Error("The selected SIS environment has no configured current school year")
const prisma = await getSharedPrismaClient()
try {
  const where = { enrollmentPeriods: { some: { schoolYear, status: "active", endedAt: null } } }
  const students = await prisma.student.findMany({ where, select: { id: true, eaglesId: true }, orderBy: { eaglesId: "asc" } })
  const existingLinks = await prisma.studentMailLink.findMany({ where: { studentRefId: { in: students.map((student) => student.id) } }, select: { studentRefId: true, mailboxEmail: true, status: true } })
  const linkedByStatus = existingLinks.reduce((counts, link) => {
    counts[link.status] = (counts[link.status] || 0) + 1
    return counts
  }, {})
  process.stdout.write(`${JSON.stringify({ environment, schoolYear, dryRun: !enqueue, eligible: students.length, alreadyLinked: existingLinks.length, linkedByStatus }, null, 2)}\n`)
  if (enqueue) {
    const result = await queueExistingStudentMailboxes(prisma, { take: Math.max(1, students.length) })
    process.stdout.write(`${JSON.stringify({ environment, queued: result.queued, eligible: result.eligible })}\n`)
  }
} finally {
  await closeSharedPrismaClient()
}
