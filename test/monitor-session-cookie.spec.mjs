import assert from "node:assert/strict"
import test from "node:test"
import { getSessionCookieHeader } from "../tools/monitor-session-cookie.mjs"

test("session monitor selects the live cookie after an expired cookie with the same name", () => {
  const headers = new Headers()
  headers.append("set-cookie", "student_admin_sid=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; HttpOnly")
  headers.append("set-cookie", "student_admin_sid=active-session; Path=/; HttpOnly; SameSite=Lax")

  assert.equal(getSessionCookieHeader({ headers }, "student_admin_sid"), "student_admin_sid=active-session")
})

test("session monitor parses combined set-cookie headers when getSetCookie is unavailable", () => {
  const response = {
    headers: {
      get(name) {
        return name === "set-cookie"
          ? "parent_portal_sid=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/, parent_portal_sid=active-parent; Path=/; HttpOnly"
          : null
      },
    },
  }

  assert.equal(getSessionCookieHeader(response, "parent_portal_sid"), "parent_portal_sid=active-parent")
})

test("session monitor rejects an absent or expired cookie without returning unrelated cookies", () => {
  const response = {
    headers: {
      get: () => "other_session=active; Path=/, student_admin_sid=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/",
    },
  }

  assert.equal(getSessionCookieHeader(response, "student_admin_sid"), "")
  assert.equal(getSessionCookieHeader(response, ""), "")
})
