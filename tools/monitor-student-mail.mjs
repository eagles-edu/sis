import fs from "node:fs"
import path from "node:path"
import process from "node:process"

const ENVIRONMENTS = {
  dev: { file: ".env.dev", nodeEnv: "development", database: "sis_dev" },
  test: { file: ".env.test", nodeEnv: "test", database: "sis-test" },
  live: { file: ".env", nodeEnv: "production", database: "" },
}

function argument(name) {
  const index = process.argv.indexOf(name)
  return index >= 0 ? String(process.argv[index + 1] || "").trim() : ""
}

function number(value) {
  const parsed = Number(value || 0)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}

function label(value) {
  return String(value || "unknown").replace(/[^a-z0-9_-]/giu, "_").slice(0, 40)
}

function timestamp(value) {
  if (!value) return 0
  const result = new Date(value).getTime() / 1000
  return Number.isFinite(result) && result > 0 ? result : 0
}

function renderMetrics({ environment, checkedAt, success, failureCode, enabled, links = [], commands = [], oldestDueAge = 0, lastHostRequest = 0 }) {
  const labels = `environment="${environment}"`
  const lines = [
    "# HELP sis_student_mail_monitor_success Whether the read-only SIS student-mail monitor completed.",
    "# TYPE sis_student_mail_monitor_success gauge",
    `sis_student_mail_monitor_success{${labels}} ${success ? 1 : 0}`,
    "# HELP sis_student_mail_monitor_failure_info Bounded failure category for the last student-mail monitoring run.",
    "# TYPE sis_student_mail_monitor_failure_info gauge",
    `sis_student_mail_monitor_failure_info{${labels},code="${failureCode}"} 1`,
    "# HELP sis_student_mail_provisioning_enabled Whether SIS mailbox provisioning is explicitly enabled and has a secret configured.",
    "# TYPE sis_student_mail_provisioning_enabled gauge",
    `sis_student_mail_provisioning_enabled{${labels}} ${enabled ? 1 : 0}`,
    "# HELP sis_student_mail_link_count Mailbox links by provisioning state.",
    "# TYPE sis_student_mail_link_count gauge",
    ...links.map((row) => `sis_student_mail_link_count{${labels},status="${label(row.status)}"} ${number(row.count)}`),
    "# HELP sis_student_mail_command_count Provisioning commands by state and action.",
    "# TYPE sis_student_mail_command_count gauge",
    ...commands.map((row) => `sis_student_mail_command_count{${labels},status="${label(row.status)}",action="${label(row.action)}"} ${number(row.count)}`),
    "# HELP sis_student_mail_oldest_due_command_age_seconds Age of the oldest due, nonterminal mailbox command.",
    "# TYPE sis_student_mail_oldest_due_command_age_seconds gauge",
    `sis_student_mail_oldest_due_command_age_seconds{${labels}} ${number(oldestDueAge).toFixed(3)}`,
    "# HELP sis_student_mail_host_last_request_timestamp_seconds Latest authenticated mail-host request received by SIS.",
    "# TYPE sis_student_mail_host_last_request_timestamp_seconds gauge",
    `sis_student_mail_host_last_request_timestamp_seconds{${labels}} ${number(lastHostRequest).toFixed(3)}`,
    "# HELP sis_student_mail_monitor_last_check_timestamp_seconds Unix timestamp of the last monitor run.",
    "# TYPE sis_student_mail_monitor_last_check_timestamp_seconds gauge",
    `sis_student_mail_monitor_last_check_timestamp_seconds{${labels}} ${number(checkedAt).toFixed(3)}`,
    "",
  ]
  return lines.join("\n")
}

function writeMetrics(contents, environment) {
  const directory = path.resolve("runtime-data/prometheus")
  fs.mkdirSync(directory, { recursive: true, mode: 0o750 })
  const file = path.join(directory, `student-mail-${environment}.prom`)
  const temporary = `${file}.${process.pid}.tmp`
  fs.writeFileSync(temporary, contents, { encoding: "utf8", mode: 0o644, flag: "wx" })
  fs.renameSync(temporary, file)
}

const environment = argument("--environment")
const selected = ENVIRONMENTS[environment]
if (!selected) throw new Error("Use --environment dev, test, or live")
process.env.SIS_ENV_FILE = selected.file
process.env.DOTENV_CONFIG_PATH = selected.file
process.env.NODE_ENV = selected.nodeEnv
const dotenv = await import("dotenv")
const envResult = dotenv.config({ path: path.resolve(process.cwd(), selected.file), override: true })
if (envResult.error) throw new Error("The selected SIS environment file could not be loaded")
process.env.SIS_ENV_FILE = selected.file
process.env.DOTENV_CONFIG_PATH = selected.file
process.env.NODE_ENV = selected.nodeEnv

const { isStudentMailProvisioningEnabled } = await import("../src/modules/admin/student-mail-provisioning.mjs")
const enabled = isStudentMailProvisioningEnabled()
const checkedAt = Date.now() / 1000
let success = false
let failureCode = "unknown"
let links = []
let commands = []
let oldestDueAge = 0
let lastHostRequest = 0
let prisma
try {
  const clientModule = await import("../src/infra/db/prisma-client.mjs")
  prisma = await clientModule.getSharedPrismaClient()
  const database = await prisma.$queryRaw`SELECT current_database() AS name`
  let expectedDatabase = selected.database
  if (environment === "live") {
    const configuredUrl = new URL(process.env.DATABASE_URL || "")
    expectedDatabase = decodeURIComponent(configuredUrl.pathname.replace(/^\//u, ""))
  }
  if (!expectedDatabase || database[0]?.name !== expectedDatabase) throw new Error("database_identity")
  const [linkRows, commandRows, oldestCommand, latestHostRequest] = await Promise.all([
    prisma.studentMailLink.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.studentMailProvisioningCommand.groupBy({ by: ["status", "action"], _count: { _all: true } }),
    prisma.studentMailProvisioningCommand.findFirst({
      where: { status: { in: ["pending", "retry", "processing"] }, nextAttemptAt: { lte: new Date() } },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    }),
    prisma.studentMailProvisioningNonce.findFirst({ where: { source: "mail-host" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
  ])
  links = linkRows.map((row) => ({ status: row.status, count: row._count._all }))
  commands = commandRows.map((row) => ({ status: row.status, action: row.action, count: row._count._all }))
  oldestDueAge = oldestCommand ? Math.max(0, (Date.now() - oldestCommand.createdAt.getTime()) / 1000) : 0
  lastHostRequest = timestamp(latestHostRequest?.createdAt)
  success = true
  failureCode = "none"
} catch (error) {
  failureCode = String(error?.message || "").toLowerCase() === "database_identity" ? "database_identity" : "schema_or_database"
} finally {
  if (prisma) await prisma.$disconnect().catch(() => {})
  writeMetrics(renderMetrics({ environment, checkedAt, success, failureCode, enabled, links, commands, oldestDueAge, lastHostRequest }), environment)
}
process.stdout.write(`student mail monitor environment=${environment} success=${success} provisioning_enabled=${enabled}\n`)
if (!success) process.exitCode = 1
