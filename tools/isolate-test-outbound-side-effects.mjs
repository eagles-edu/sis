import fs from "node:fs"
import pg from "pg"

function readDatabaseUrl(envPath) {
  const raw = fs.readFileSync(envPath, "utf8")
  const line = raw.split(/\r?\n/u).find((entry) => /^DATABASE_URL\s*=/.test(entry.trim()))
  if (!line) throw new Error("Test DATABASE_URL is missing")
  let value = line.slice(line.indexOf("=") + 1).trim()
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1)
  }
  return value
}

const envPath = String(process.env.TEST_DATABASE_ENV_FILE || "").trim()
if (!envPath) throw new Error("TEST_DATABASE_ENV_FILE must point to the isolated test environment file")

const connectionString = readDatabaseUrl(envPath)
const databaseName = new URL(connectionString).pathname.replace(/^\/+/, "")
if (databaseName !== "sis-test") throw new Error(`Refusing outbound isolation for unexpected database: ${databaseName}`)

const client = new pg.Client({ connectionString, statement_timeout: 15000 })
await client.connect()
try {
  await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE")
  const jobs = await client.query(`
    UPDATE public."AsyncSideEffectJob"
    SET status = 'held',
        "completedAt" = NOW(),
        "updatedAt" = NOW(),
        "lockedAt" = NULL,
        "lockedBy" = NULL,
        "lastError" = 'test_restore_outbound_isolation',
        "resultJson" = COALESCE("resultJson", '{}'::jsonb) || jsonb_build_object(
          'status', 'held',
          'reason', 'test_restore_outbound_isolation'
        )
    WHERE status IN ('queued', 'processing')
      AND "jobType" IN ('announcement-email', 'parent-profile-invitation')
    RETURNING id
  `)
  const notifications = await client.query(`
    UPDATE public."AdminNotificationQueue"
    SET status = 'hold',
        "updatedAt" = NOW(),
        "lastError" = COALESCE("lastError", 'test_restore_outbound_isolation')
    WHERE status = 'queued'
    RETURNING id
  `)
  await client.query("COMMIT")
  process.stdout.write(`test_restore_outbound_isolation held_jobs=${jobs.rowCount} held_notifications=${notifications.rowCount}\n`)
} catch (error) {
  await client.query("ROLLBACK").catch(() => {})
  throw error
} finally {
  await client.end()
}
