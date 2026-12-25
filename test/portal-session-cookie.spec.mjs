import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"

import { buildSessionCookieHeaders } from "../src/modules/portal/session-cookie.mjs"

const routeSource = fs.readFileSync(new URL("../server/student-admin-routes.mjs", import.meta.url), "utf8")

test("shared portal session cookies clear host-only cookies and cover both aliases", () => {
  const headers = buildSessionCookieHeaders({
    cookieName: "parent_portal_sid",
    sessionId: "session-alias-test",
    maxAgeSeconds: 3600,
    path: "/",
    sameSite: "Strict",
    secure: true,
    domain: ".admin.eagles.edu.vn",
  })

  assert.equal(headers.length, 2)
  assert.match(headers[0], /^parent_portal_sid=; Path=\/; HttpOnly; SameSite=Strict; Secure; Max-Age=0/u)
  assert.match(headers[0], /Max-Age=0/u)
  assert.doesNotMatch(headers[0], /Domain=/u)
  assert.match(headers[1], /^parent_portal_sid=session-alias-test; Path=\/; HttpOnly; SameSite=Strict; Domain=admin\.eagles\.edu\.vn; Secure;/u)
  assert.match(headers[1], /Max-Age=3600/u)
})

test("portal alias cookie scope is applied to admin, parent, and student sessions", () => {
  assert.match(routeSource, /function makeSessionCookieValue\(sessionId, maxAgeSeconds\)\s*\{[\s\S]*?domain: PORTAL_SESSION_COOKIE_DOMAIN/u)
  assert.match(routeSource, /function makeParentSessionCookieValue\(sessionId, maxAgeSeconds, \{ sameSite = PARENT_SESSION_COOKIE_SAME_SITE \} = \{\}\)\s*\{[\s\S]*?domain: PORTAL_SESSION_COOKIE_DOMAIN/u)
  assert.match(routeSource, /function makeStudentSessionCookieValue\(sessionId, maxAgeSeconds\)\s*\{[\s\S]*?domain: PORTAL_SESSION_COOKIE_DOMAIN/u)
})

test("local portal sessions remain host-only when no shared domain is configured", () => {
  const headers = buildSessionCookieHeaders({
    cookieName: "student_portal_sid",
    sessionId: "session-local-test",
    maxAgeSeconds: 3600,
    secure: false,
  })

  assert.equal(headers.length, 1)
  assert.match(headers[0], /^student_portal_sid=session-local-test; Path=\/; HttpOnly; SameSite=Strict;/u)
  assert.doesNotMatch(headers[0], /Domain=/u)
})

test("invalid session cookie domains fail closed", () => {
  assert.throws(
    () => buildSessionCookieHeaders({ cookieName: "student_portal_sid", sessionId: "x", domain: "admin.eagles.edu.vn; Secure" }),
    /Session cookie domain is invalid/u,
  )
})
