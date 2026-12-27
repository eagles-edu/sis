function setCookieHeaders(headers) {
  if (typeof headers?.getSetCookie === "function") {
    return headers.getSetCookie()
  }

  const combined = String(headers?.get?.("set-cookie") || "")
  return combined ? combined.split(/,(?=\s*[^;,=\s]+=)/u) : []
}

export function getSessionCookieHeader(response, cookieName) {
  if (!cookieName) return ""

  for (const header of setCookieHeaders(response?.headers)) {
    const pair = String(header).split(";", 1)[0].trim()
    const separator = pair.indexOf("=")
    if (separator < 0 || pair.slice(0, separator).trim() !== cookieName) continue

    const value = pair.slice(separator + 1).trim()
    if (value) return `${cookieName}=${value}`
  }

  return ""
}
