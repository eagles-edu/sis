import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import test from "node:test"
import vm from "node:vm"

const scriptPath = path.resolve(process.cwd(), "web-asset/shared/portal-preferences.js")
const scriptSource = fs.readFileSync(scriptPath, "utf8")
const routeSource = fs.readFileSync(path.resolve(process.cwd(), "server/student-admin-routes.mjs"), "utf8")

function createSandbox(authState = "unauthenticated", { initialStorage = {}, serverPreferences = {} } = {}) {
  const calls = []
  const store = new Map(Object.entries(initialStorage))
  const storage = {
    getItem: (key) => store.has(key) ? store.get(key) : null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
    key: (index) => [...store.keys()][index] || null,
    get length() { return store.size },
  }
  const sandbox = {
    document: { documentElement: { dataset: { parentAuthState: authState }, style: {} }, getElementById: () => null },
    localStorage: storage,
    sessionStorage: storage,
    window: null,
    __SIS_PARENT_PREFERENCES_PATH: "/api/parent/preferences",
    fetch: async (...args) => {
      calls.push(args)
      return { ok: true, json: async () => ({ preferences: serverPreferences }) }
    },
    SIS_PORTAL_THEME: {
      CONSENT_VERSION: 1,
      CONSENT_STORAGE_KEY: "sis-consent-preferences",
      writeConsentPreferences: (supportChat, analytics) => {
        const saved = {
          version: 1,
          supportChat,
          analytics,
          updatedAt: new Date().toISOString(),
        }
        store.set("sis-consent-preferences", JSON.stringify(saved))
        return saved
      },
      applyConsentPreferences: () => {},
    },
  }
  sandbox.window = sandbox
  vm.runInNewContext(scriptSource, sandbox, { filename: scriptPath })
  return { calls, preferences: sandbox.SIS_PORTAL_PREFERENCES, sandbox, store }
}

test("does not write preferences before parent authentication", async () => {
  const { calls, preferences } = createSandbox()
  const saved = await preferences.save("sis-theme", "dark")

  assert.equal(saved, true)
  assert.equal(calls.length, 0)
  assert.equal(preferences.get("sis-theme"), "dark")
})

test("writes non-theme preferences with POST after authentication", async () => {
  const { calls, preferences } = createSandbox("authenticated")
  const saved = await preferences.save("sis.admin.textZoom", "1.1")

  assert.equal(saved, true)
  assert.equal(calls.length, 1)
  assert.equal(calls[0][0], "/api/parent/preferences")
  assert.equal(calls[0][1].method, "POST")
})

test("removes server-only SIS config from storage and rejects preference saves", async () => {
  const { calls, preferences, store } = createSandbox("authenticated", {
    initialStorage: { "sis.admin.sisConfig": JSON.stringify({ runtime: { databaseUrl: "redacted" } }) },
  })

  const saved = await preferences.save("sis.admin.sisConfig", { runtime: { databaseUrl: "redacted" } })

  assert.equal(saved, false)
  assert.equal(store.has("sis.admin.sisConfig"), false)
  assert.equal(preferences.get("sis.admin.sisConfig"), null)
  assert.equal(calls.length, 0)
})

test("does not hydrate or migrate the server-only SIS config preference", async () => {
  const { calls, preferences, store } = createSandbox("authenticated", {
    serverPreferences: { "sis.admin.sisConfig": { runtime: { databaseUrl: "redacted" } } },
    initialStorage: { "sis.admin.sisConfig": JSON.stringify({ runtime: { databaseUrl: "redacted" } }) },
  })

  await preferences.load()
  await preferences.migrate()

  assert.equal(preferences.get("sis.admin.sisConfig"), null)
  assert.equal(store.has("sis.admin.sisConfig"), false)
  assert.equal(calls.filter((entry) => entry[1]?.method === "POST").length, 0)
})

test("marks a Settings privacy update so the server can create an admin alert for an opt-out", async () => {
  const { calls, preferences } = createSandbox("authenticated")

  await preferences.save("sis-consent-preferences", {
    version: 1,
    supportChat: "denied",
    analytics: "denied",
    updatedAt: new Date().toISOString(),
  }, { privacyPreferenceSource: "settings" })

  const body = JSON.parse(calls[0][1].body)
  assert.equal(body.privacyPreferenceSource, "settings")
})

test("keeps theme local and ignores a deferred server theme", async () => {
  const { calls, preferences, sandbox, store } = createSandbox("authenticated", {
    initialStorage: { "sis-theme": "dark" },
    serverPreferences: { "sis-theme": "light" },
  })
  sandbox.document.documentElement.dataset.theme = "dark"

  await preferences.load()

  assert.equal(calls.length, 1)
  assert.equal(sandbox.document.documentElement.dataset.theme, "dark")
  assert.equal(store.get("sis-theme"), "dark")
})

test("hydrates consent preferences from the Redis-backed portal preference response", async () => {
  const { preferences, sandbox, store } = createSandbox("authenticated", {
    serverPreferences: {
      "sis-consent-preferences": {
        version: 1,
        supportChat: "granted",
        analytics: "denied",
        updatedAt: new Date().toISOString(),
      },
    },
  })

  await preferences.load()

  assert.equal(preferences.get("sis-consent-preferences").supportChat, "granted")
  assert.equal(JSON.parse(store.get("sis-consent-preferences")).analytics, "denied")
})

test("reusing the preference script keeps one shared in-flight hydration request", async () => {
  const { calls, preferences, sandbox } = createSandbox("authenticated")
  const firstLoad = preferences.load()
  vm.runInNewContext(scriptSource, sandbox, { filename: scriptPath })
  await Promise.all([firstLoad, sandbox.SIS_PORTAL_PREFERENCES.load()])

  assert.equal(sandbox.SIS_PORTAL_PREFERENCES, preferences)
  assert.equal(calls.length, 1)
  assert.equal(calls[0][0], "/api/parent/preferences")
})

test("keeps the member notice visible when a prior preference has not acknowledged it", async () => {
  let removed = false
  const { preferences, sandbox } = createSandbox("authenticated", {
    serverPreferences: {
      "sis-consent-preferences": {
        version: 1,
        supportChat: "denied",
        analytics: "denied",
        updatedAt: new Date().toISOString(),
      },
    },
  })
  sandbox.document.getElementById = () => ({ remove: () => { removed = true } })

  await preferences.load()

  assert.equal(removed, false)
})

test("defers server preference hydration during the authentication transition", async () => {
  const { calls, preferences, sandbox } = createSandbox("booting", {
    serverPreferences: { "sis.student.textZoom": "1.1" },
  })

  await preferences.load()
  assert.equal(calls.length, 0)

  sandbox.document.documentElement.dataset.parentAuthState = "authenticated"
  await preferences.migrate()

  assert.equal(calls.length, 1)
  assert.equal(preferences.get("sis.student.textZoom"), "1.1")
})

test("migration never uploads or removes canonical and legacy theme keys", async () => {
  const { calls, preferences, store } = createSandbox("authenticated", {
    initialStorage: { "sis-theme": "dark", "sis-theme-admin": "light", "sis.admin.textZoom": "1.1" },
  })

  await preferences.migrate()

  const post = calls.find((entry) => entry[1]?.method === "POST")
  assert.ok(post)
  const body = JSON.parse(post[1].body)
  assert.deepEqual(Object.keys(body.preferences), ["sis.admin.textZoom"])
  assert.equal(store.get("sis-theme"), "dark")
  assert.equal(store.get("sis-theme-admin"), "light")
  assert.equal(store.has("sis.admin.textZoom"), false)
})

test("preference client does not issue PUT requests", () => {
  assert.doesNotMatch(scriptSource, /method:\s*"PUT"/u)
})

test("admin, parent, and student preference routes accept POST only", () => {
  const routes = [
    ["ADMIN_PREFERENCES_PATH", "if (method === \"GET\" && pathname === ADMIN_LIBRARY_ETYMONLINE_PATH) {"],
    ["PARENT_PREFERENCES_PATH", "if (method === \"GET\" && pathname === PARENT_CHILDREN_PATH) {"],
    ["STUDENT_PREFERENCES_PATH", "if (method === \"GET\" && pathname === STUDENT_DASHBOARD_PATH) {"],
  ]

  for (const [pathConstant, nextRoute] of routes) {
    const start = routeSource.indexOf(`if (pathname === ${pathConstant}) {`)
    assert.notEqual(start, -1, `${pathConstant} route exists`)
    const end = routeSource.indexOf(nextRoute, start)
    assert.ok(end > start, `${pathConstant} handler has a clear boundary`)
    const handler = routeSource.slice(start, end)
    assert.match(handler, /if \(method === "GET"\)/u, `${pathConstant} keeps GET`)
    assert.match(handler, /if \(method === "POST"\)/u, `${pathConstant} accepts POST`)
    assert.doesNotMatch(handler, /method === "PUT"/u, `${pathConstant} rejects PUT`)
  }
})
