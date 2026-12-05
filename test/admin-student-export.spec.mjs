import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { parse as parseDotenv } from "dotenv"
import { chromium } from "playwright"
import "../tools/assert-prisma-environment.mjs"
import { resolvePortalTestOrigin } from "./helpers/portal-test-origin.mjs"
import { applyKeepaliveTestEnvironment, readKeepaliveTestEnvironment } from "../tools/keepalive-test-environment.mjs"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const HTML = fs.readFileSync(path.join(ROOT, "web-asset/admin/student-admin.html"), "utf8")
const JS = fs.readFileSync(path.join(ROOT, "web-asset/admin/student-admin.js"), "utf8")
const ROUTES = fs.readFileSync(path.join(ROOT, "server/student-admin-routes.mjs"), "utf8")
const ENV_FILE = String(process.env.SIS_ENV_FILE || "").trim()
const ENV_VALUES = fs.existsSync(ENV_FILE) ? parseDotenv(fs.readFileSync(ENV_FILE)) : {}
const RUNTIME = readKeepaliveTestEnvironment()
const ORIGIN = RUNTIME ? resolvePortalTestOrigin() : ""
const EXECUTABLE_PATH = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || "/usr/bin/google-chrome-stable"
const ADMIN_USER = String(ENV_VALUES.STUDENT_ADMIN_USER || "").trim()
const ADMIN_PASS = String(ENV_VALUES.STUDENT_ADMIN_PASS || "").trim()
const BROWSER_SKIP_REASON = !RUNTIME
  ? "Authenticated Admin export proof requires the explicit dev or test environment"
  : !fs.existsSync(EXECUTABLE_PATH)
    ? `${EXECUTABLE_PATH} is required`
    : !ADMIN_USER || !ADMIN_PASS
      ? `admin credentials are required from ${ENV_FILE}`
      : false

test("Admin Students directory exports the visible roster through the protected XLSX endpoint", () => {
  assert.match(HTML, /id="studentListPanel"[\s\S]*?id="adminStudentExportXlsxBtn"[\s\S]*?id="studentRows"/)
  assert.match(JS, /async function exportStudentDirectoryToXlsx\(\)[\s\S]*?if \(!canManageUsers\(\)\) throw new Error\("Only admin role can export the Students directory\."\)/)
  assert.match(JS, /const visibleStudents = state\.students\.filter\(\(student\) => !searchTerm \|\| studentSearchText\(student\)\.includes\(searchTerm\)\)/)
  for (const field of ["eaglesId", "fullName", "englishName", "level", "school"]) {
    assert.match(JS, new RegExp(`key: "${field}"`))
  }
  assert.match(JS, /fetch\(resolveApiUrl\("\/api\/admin\/exports\/xlsx"\)/)
  assert.match(JS, /bindById\("adminStudentExportXlsxBtn", "click", \(\) => exportStudentDirectoryToXlsx\(\)\.catch\(handleError\)\)/)
  assert.match(JS, /"adminStudentExportXlsxBtn"/)
  assert.match(ROUTES, /function isTeacherAdminOnlyRoute\(method, pathname\)[\s\S]*?method === "POST" && pathname === ADMIN_EXPORT_XLSX_PATH/)
})

test("authenticated Admin downloads the Students directory XLSX on desktop and mobile", { skip: BROWSER_SKIP_REASON }, async (t) => {
  applyKeepaliveTestEnvironment(RUNTIME)
  let browser
  t.after(async () => { if (browser) await browser.close() })
  browser = await chromium.launch({ executablePath: EXECUTABLE_PATH, headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })
  const page = await context.newPage()
  const loginResponse = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/admin/auth/login", { timeout: 30000 })
  await page.goto(`${ORIGIN}/admin?apiOrigin=${encodeURIComponent(ORIGIN)}`, { waitUntil: "domcontentloaded" })
  await page.locator("#loginUser").fill(ADMIN_USER)
  await page.locator("#loginPass").fill(ADMIN_PASS)
  await page.locator('#loginForm button[type="submit"], #loginBtn').first().click()
  assert.equal((await loginResponse).status(), 200, "visible admin login succeeds")
  await page.locator("#app").waitFor({ state: "visible", timeout: 30000 })
  await page.goto(`${ORIGIN}/admin/student-admin?apiOrigin=${encodeURIComponent(ORIGIN)}`, { waitUntil: "domcontentloaded" })
  await page.locator("#app").waitFor({ state: "visible", timeout: 30000 })
  await page.locator("#studentListPanel").waitFor({ state: "visible", timeout: 30000 })
  await page.locator("#studentRows tr").first().waitFor({ state: "visible", timeout: 30000 })
  const rowCount = await page.locator("#studentRows tr").count()
  assert.ok(rowCount > 0, "the Students directory has visible rows to export")
  const button = page.locator("#adminStudentExportXlsxBtn")
  assert.equal(await button.isEnabled(), true, "the Admin export control is enabled for admin role")
  const requestPromise = page.waitForRequest((request) => request.method() === "POST" && new URL(request.url()).pathname === "/api/admin/exports/xlsx", { timeout: 30000 })
  const responsePromise = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/admin/exports/xlsx", { timeout: 30000 })
  const downloadPromise = page.waitForEvent("download", { timeout: 30000 })
  await button.click()
  const [request, response, download] = await Promise.all([requestPromise, responsePromise, downloadPromise])
  assert.equal(response.status(), 200, "XLSX export endpoint succeeds")
  assert.match(response.headers()["content-type"] || "", /spreadsheetml\.sheet/u)
  assert.match(download.suggestedFilename(), /^students-\d{4}-\d{2}-\d{2}\.xlsx$/u)
  const payload = request.postDataJSON()
  assert.deepEqual(payload.columns.map((column) => column.label), ["Eagles ID", "Full Name", "English Name", "Level", "School"])
  assert.equal(payload.rows.length, rowCount, "export contains the same visible Students directory rows")
  assert.deepEqual(Object.keys(payload.rows[0]).sort(), ["eaglesId", "englishName", "fullName", "level", "school"])
  const desktopBounds = await button.boundingBox()
  assert.ok(desktopBounds && desktopBounds.x >= 0 && desktopBounds.x + desktopBounds.width <= 1440, "desktop export control remains inside the viewport")
  await page.setViewportSize({ width: 390, height: 844 })
  const mobileBounds = await button.boundingBox()
  assert.ok(mobileBounds && mobileBounds.x >= 0 && mobileBounds.x + mobileBounds.width <= 390, "mobile export control remains inside the viewport")
  await context.close()
})
