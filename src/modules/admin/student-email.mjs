const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u
const EAGLES_MAIL_DOMAIN = "eagles.vn"

export function normalizeStudentEmail(value) {
  const email = value === undefined || value === null ? "" : String(value).trim().toLowerCase()
  return EMAIL_PATTERN.test(email) ? email : ""
}

export function studentMailboxAddress(eaglesId) {
  const localPart = eaglesId === undefined || eaglesId === null ? "" : String(eaglesId).trim().toLowerCase()
  if (!/^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?$/u.test(localPart)) return ""
  return `${localPart}@${EAGLES_MAIL_DOMAIN}`
}

export function studentNotificationEmail(student = {}) {
  const storedEmail = normalizeStudentEmail(student?.email)
  if (storedEmail) return storedEmail
  return studentMailboxAddress(student?.eaglesId)
}

export function canonicalStudentEmail(student = {}) {
  return normalizeStudentEmail(student?.email)
}
