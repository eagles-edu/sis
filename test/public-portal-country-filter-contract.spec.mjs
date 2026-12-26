import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const mapConfig = fs.readFileSync(path.join(rootDir, "config/nginx/public-portal-country-filter.map.conf"), "utf8")
const serverConfig = fs.readFileSync(path.join(rootDir, "config/nginx/public-portal-country-filter.server.conf"), "utf8")
const httpRedirects = fs.readFileSync(path.join(rootDir, "config/nginx/public-portal-http-redirects.location.conf"), "utf8")

test("only public parent and student portal routes bypass the country filter", () => {
  assert.match(mapConfig, /map "\$host\|\$uri\|\$http_referer" \$eagles_public_portal_country_exempt/u)
  assert.ok(mapConfig.includes(String.raw`admin\.eagles\.edu\.vn|www\.admin\.eagles\.edu\.vn|test\.eagles\.edu\.vn|www\.test\.eagles\.edu\.vn`))
  assert.ok(mapConfig.includes(String.raw`\|/(?:parent|student)(?:/|\|) 1;`))
  assert.ok(mapConfig.includes(String.raw`\|/api/(?:parent|student)(?:/|\|) 1;`))
  assert.ok(mapConfig.includes(String.raw`/(?:web-asset/.*|favicon\.ico)\|https?://`))
  assert.ok(mapConfig.includes(String.raw`/(?:parent|student)(?:/|\?|$) 1;`))
  assert.match(mapConfig, /map "\$block_country\|\$eagles_public_portal_country_exempt" \$eagles_public_portal_country_block/u)
  assert.match(mapConfig, /"1\|0" 1;/u)
  assert.doesNotMatch(mapConfig, /default\s+1\s*;/u)
})

test("country-denied requests still receive the existing GeoIP 403 response", () => {
  assert.match(serverConfig, /if \(\$eagles_public_portal_country_block = 1\)/u)
  assert.match(serverConfig, /return 403 "Access Denied - GeoIP Blocked";/u)
  assert.doesNotMatch(serverConfig, /allow all/u)
})

test("HTTP parent and student routes redirect publicly to HTTPS", () => {
  for (const path of ["/parent", "/parent/", "/student", "/student/", "/api/parent", "/api/parent/", "/api/student", "/api/student/"]) {
    assert.ok(httpRedirects.includes(`location = ${path} {`) || httpRedirects.includes(`location ^~ ${path} {`), `${path} has an HTTP redirect location`)
  }
  assert.equal((httpRedirects.match(/allow all;/gu) || []).length, 8)
  assert.equal((httpRedirects.match(/return 308 https:\/\/\$host\$request_uri;/gu) || []).length, 8)
})
