function normalizeCookieDomain(value) {
  const domain = String(value || "").trim().replace(/^\./u, "").toLowerCase()
  if (!domain) return ""
  if (
    domain.length > 253 ||
    !domain.includes(".") ||
    !domain.split(".").every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u.test(label))
  ) {
    throw new TypeError("Session cookie domain is invalid")
  }
  return domain
}

function normalizeSameSite(value) {
  const normalized = String(value || "").trim().toLowerCase()
  if (normalized === "lax") return "Lax"
  if (normalized === "none") return "None"
  return "Strict"
}

function serializeCookie({ cookieName, sessionId, maxAgeSeconds, path, sameSite, secure, domain }) {
  const parts = [
    `${cookieName}=${encodeURIComponent(sessionId)}`,
    `Path=${path}`,
    "HttpOnly",
    `SameSite=${normalizeSameSite(sameSite)}`,
  ]

  if (domain) parts.push(`Domain=${domain}`)
  if (secure) parts.push("Secure")
  if (Number.isInteger(maxAgeSeconds)) {
    const maxAge = Math.max(0, maxAgeSeconds)
    parts.push(`Max-Age=${maxAge}`)
    parts.push(`Expires=${new Date(Date.now() + maxAge * 1000).toUTCString()}`)
  }

  return parts.join("; ")
}

export function buildSessionCookieHeaders({
  cookieName,
  sessionId,
  maxAgeSeconds,
  path = "/",
  sameSite = "Strict",
  secure = false,
  domain = "",
} = {}) {
  const normalizedName = String(cookieName || "").trim()
  const normalizedPath = String(path || "/").trim()
  const normalizedDomain = normalizeCookieDomain(domain)
  if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/u.test(normalizedName)) {
    throw new TypeError("Session cookie name is invalid")
  }
  if (!normalizedPath.startsWith("/") || /[;\r\n]/u.test(normalizedPath)) {
    throw new TypeError("Session cookie path is invalid")
  }

  const shared = {
    cookieName: normalizedName,
    sessionId: String(sessionId || ""),
    path: normalizedPath,
    sameSite,
    secure: Boolean(secure),
  }
  const headers = []

  if (normalizedDomain) {
    headers.push(serializeCookie({ ...shared, sessionId: "", maxAgeSeconds: 0, domain: "" }))
  }

  headers.push(serializeCookie({ ...shared, maxAgeSeconds, domain: normalizedDomain }))
  return headers
}
