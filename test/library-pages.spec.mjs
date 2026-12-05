import assert from "node:assert/strict"
import fs from "node:fs"
import test from "node:test"
import vm from "node:vm"
import { JSDOM } from "jsdom"

const student = fs.readFileSync(new URL("../web-asset/student/library.html", import.meta.url), "utf8")
const admin = fs.readFileSync(new URL("../web-asset/admin/library-admin.html", import.meta.url), "utf8")
const definitions = fs.readFileSync(new URL("../web-asset/admin/library-definitions.html", import.meta.url), "utf8")
const definitionsScript = fs.readFileSync(new URL("../web-asset/admin/library-definitions.js", import.meta.url), "utf8")
const definitionsCss = fs.readFileSync(new URL("../web-asset/admin/library-definitions.css", import.meta.url), "utf8")
const studentPortal = fs.readFileSync(new URL("../web-asset/student/student-portal.html", import.meta.url), "utf8")
const adminPortal = fs.readFileSync(new URL("../web-asset/admin/student-admin.html", import.meta.url), "utf8")
const adminPortalScript = fs.readFileSync(new URL("../web-asset/admin/student-admin.js", import.meta.url), "utf8")
const standaloneAdminNavs = [
  "student-enrollment.html",
  "student-enrollment-IDK.html",
  "grades-tabulator.html",
  "report-card.html",
].map((name) => [name, fs.readFileSync(new URL(`../web-asset/admin/${name}`, import.meta.url), "utf8")])
const routes = fs.readFileSync(new URL("../server/student-admin-routes.mjs", import.meta.url), "utf8")
const libraryCorpus = fs.readFileSync(new URL("../src/modules/admin/library-corpus.mjs", import.meta.url), "utf8")
const portalScript = fs.readFileSync(new URL("../web-asset/student/student-portal.js", import.meta.url), "utf8")
const sharedVocabularyEditor = fs.readFileSync(new URL("../web-asset/shared/vocabulary-esl-editor.js", import.meta.url), "utf8")
const libraryReviewWorkbench = fs.readFileSync(new URL("../web-asset/admin/library-review-workbench.js", import.meta.url), "utf8")
const svgIcon = fs.readFileSync(new URL("../web-asset/icons/web-component/svg-icon.js", import.meta.url), "utf8")
const sharedPortalTheme = fs.readFileSync(new URL("../web-asset/shared/portal-theme.css", import.meta.url), "utf8")
const definitionDocumentation = fs.readFileSync(new URL("../docs/defspace-1.md", import.meta.url), "utf8")
const definitionSpacingSample = fs.readFileSync(new URL("../docs/defspace-1.md", import.meta.url), "utf8").split("==================================================================")[0].replace(/^preferredformat as:\s*/u, "").trim()

test("student Library is a protected physical page with shared chrome and student chat", () => {
  assert.match(student, /body class="student-portal-page"/)
  assert.match(student, /portal-theme\.min\.css/)
  assert.match(student, /student-portal\.min\.css/)
  assert.match(student, /import svgIcon from "\/web-asset\/icons\/web-component\/svg-icon\.js"/)
  assert.match(student, /<svg-icon name="theme-moon"[^>]*id="studentThemeToggleIcon"/)
  assert.match(student, /themeIcon\.setAttribute\("name", isDark \? "theme-sun" : "theme-moon"\)/)
  assert.match(student, /class="content topbar"/)
  assert.match(student, /<footer class="hub-footer portal-login-footer"/)
  assert.match(student, /initPrivacyConsent\?\.\(\{ locale: "vi", portal: "student" \}\)/)
  assert.match(studentPortal, /href="\/student\/library\.html"[^>]*>Library/)
  assert.match(routes, /const STUDENT_LIBRARY_PAGE_PATH = `\$\{STUDENT_PORTAL_PAGE_PATH\}\/library\.html`/)
  assert.match(student, /id="libraryFilters"/)
  assert.match(student, /id="libraryMyWords"[^>]*type="checkbox"/)
  assert.match(student, /id="studentLibraryAddOneBtn"[^>]*>Add Word<\/button>/)
  assert.match(student, /id="studentLibraryAddFiveBtn"[^>]*>Add Five<\/button>/)
  assert.match(student, /studentNewWordsApi[\s\S]*PUT/)
  assert.match(student, /id="studentLibrarySavedNewWords"[^>]*class="library-results"/)
  assert.match(student, /data-student-library-saved-word/)
  assert.match(student, /data-student-library-review-state/)
  assert.match(student, /data-student-library-edit-word/)
  assert.match(student, /function renderStudentLibrarySavedNewWords\(\)/)
  assert.match(student, /function studentLibraryReviewStateLabel\(status\)/)
  assert.match(student, /studentLibrarySavedNewWordsStatus\.textContent = message;[\s\S]*throw error;/)
  assert.doesNotMatch(student, /editorRowHtml\([^)]*includeDictionaryBuilder:\s*true/)
  assert.doesNotMatch(student, /editorRowHtml\([^)]*includeOriginAnalysis:\s*true/)
  assert.doesNotMatch(student, /editorRowHtml\([^)]*includeTransitivityTools:\s*true/)
  assert.match(student, /studentLibrarySubmitWordsBtn[\s\S]*libraryApi\}\/submissions/)
  assert.match(student, /myWords: document\.getElementById\("libraryMyWords"\)\.checked \? "true" : ""/)
  assert.match(student, /libraryFilters.*addEventListener\("submit"/s)
  assert.match(student, /class="library-results"/)
  assert.match(student, /id="libraryPage">1 of 1</)
  assert.match(student, /flatEntryHtml\(entry, \{ accordion: true, editLabel:/)
  assert.match(student, /libraryPageSize/)
  assert.match(student, /Math\.ceil\(libraryTotal \/ libraryPageSize\)/)
  assert.match(sharedVocabularyEditor, /accordion = false/)
  assert.match(sharedVocabularyEditor, /<details class="library-entry-accordion"/)
  assert.doesNotMatch(student, /<style>/)
  assert.match(student, /createdByName/)
  assert.match(student, /__SIS_STUDENT_API_PREFIX/)
  assert.match(routes, /const STUDENT_LIBRARY_API_PATH = `\$\{STUDENT_API_PREFIX\}\/library`/)
})

test("student and Library pages bust stale caches for shared vocabulary validation", () => {
  const studentEditorVersion = "20261116.2"
  const studentPortalScriptVersion = "20261120.1"
  const versionedEditor = new RegExp(`vocabulary-esl-editor\\.js\\?v=${studentEditorVersion}`, "u")
  assert.match(student, versionedEditor)
  assert.match(portalScript, versionedEditor)
  assert.match(studentPortal, new RegExp(`student-portal\\.min\\.js\\?v=${studentPortalScriptVersion}`, "u"))
})

test("New Words and News vocabulary use the same full ESL row payload without student MW fill", () => {
  for (const token of ["VOCABULARY_ESL_FIELDS", "verbInfinitive", "verbV5", "grammarClassification", "readVocabularyRows", "syncVocabularyEslRow", "SIS_VOCABULARY_ESL"]) assert.match(portalScript, new RegExp(token))
  assert.doesNotMatch(portalScript, /data-vocabulary-mw-preview|mw-preview/)
  for (const token of ["countable", "uncountable", "countable_and_uncountable", "physicalQuality", "grammaticalNumber", "primaryClassification", "materialUsage", "properNounVariantShift", "dualCountabilityUsage", "1. Countability", "2. Quality", "3. Number", "4. Classification", "Common", "Proper", "Concrete", "Abstract", "Material", "Collective", "Compound", "Possessive", "primary", "modal", "action", "intransitive", "transitive", "monotransitive", "ditransitive", "ambitransitive", "Types of transitivity", "optional", "Etymology", "Origin path", "vocabulary-verb-forms", "hydrate", "name=\"vocabularyPartOfSpeech-", "flatEntryHtml", "definitionHtml", "<strong>", "<em>", "<u>"]) assert.match(sharedVocabularyEditor, new RegExp(token))
  assert.match(sharedVocabularyEditor, /function nounState/)
  assert.match(portalScript, /VOCABULARY_ESL_FIELDS = \[[^\]]*physicalQuality[^\]]*dualCountabilityUsage/)
  for (const surface of ["newWordsRows", "newsVocabularyRows", "newsWeekSetModalVocabularyRows"]) assert.match(studentPortal, new RegExp(surface))
  assert.match(sharedVocabularyEditor, /const renderList = \(start, indentation\) =>/)
  assert.match(sharedVocabularyEditor, /const alphabetic = line\.match/)
  assert.match(sharedVocabularyEditor, /indent nested items/)
  for (const label of ["LD", "OA", "OB", "BR", "MW", "ET", "WK", "CA", "TH", "WH", "GT"]) assert.match(sharedVocabularyEditor, new RegExp(`\\\"${label}\\\"`))
  assert.match(sharedVocabularyEditor, /includeMwFill = false/)
  assert.match(sharedVocabularyEditor, /\"CA\"/)
  assert.doesNotMatch(sharedVocabularyEditor, /\"GL\"/)
  assert.match(sharedVocabularyEditor, /lookupButtons = null/)
  assert.match(sharedVocabularyEditor, /\["LD", "OA", "OB", "BR", "MW", "AP", "ET", "WK", "CA", "TH", "WH", "GT"\]/)
  assert.match(sharedVocabularyEditor, /portal-button-blue-action/)
  assert.match(portalScript, /lookupButtons: \["LD", "OA", "OB", "BR", "MW", "AP", "ET", "WK", "CA", "TH", "WH", "GT"\]/)
  assert.match(sharedVocabularyEditor, /Cambridge English Dictionary/)
  assert.match(sharedVocabularyEditor, /Oxford Learner's Dictionaries British English/)
  assert.match(sharedVocabularyEditor, /Merriam-Webster API verb forms/)
  assert.doesNotMatch(sharedVocabularyEditor, /<strong>(?:First known use|Etymology):<\/strong>/)
  assert.doesNotMatch(libraryCorpus, /`\*\*(?:First known use|Etymology):\*\*`/)
  assert.doesNotMatch(studentPortal, /data-vocabulary-origin-analysis|origin-analysis/)
  assert.match(sharedVocabularyEditor, /const output = \[`<\$\{listType\}\$\{typeAttribute\}>`\]/)
  assert.match(routes, /const STUDENT_LIBRARY_MW_PREVIEW_PATH = `\$\{STUDENT_LIBRARY_API_PATH\}\/mw-preview`/)
  assert.match(routes, /method === "POST" && pathname === STUDENT_LIBRARY_MW_PREVIEW_PATH[\s\S]*previewMerriamWebsterLibraryEntry\(entry\)/)
  assert.doesNotMatch(routes, /STUDENT_LIBRARY_API_PATH\}\/mw-apply/)
  assert.match(sharedVocabularyEditor, /window\.__SIS_STUDENT_API_PREFIX[\s\S]*library\/mw-preview/)
  assert.match(sharedVocabularyEditor, /\/api\/admin\/library\/entries\/\$\{encodeURIComponent\(sourceId\)\}\/mw-preview/)
  assert.match(student, /vocabulary-esl-editor\.js/)
  assert.match(student, /entry\.isContribution === true \|\| entry\.studentCanEdit === true/)
  assert.match(student, /entry\.isContribution === true[\s\S]*?contributionId: entry\.contributionId/)
  assert.match(libraryCorpus, /isStudentLibraryContributionEditable/)
  assert.match(libraryCorpus, /Students may edit only their own Library contribution/)
  assert.match(studentPortal, /id="newWordsRefreshBtn"/)
  assert.match(portalScript, /function refreshNewWords\(/)
})

test("SVG icon rendering cancels stale transports before replacing animated markup", () => {
  assert.match(svgIcon, /this\.abortController\.abort\(\)/)
  assert.match(svgIcon, /this\.fetchSvg\(src, controller\.signal\)/)
  assert.match(svgIcon, /fetch\(src, \{signal\}\)/)
  assert.match(svgIcon, /this\.abortController !== controller/)
  assert.match(svgIcon, /this\.shadowRoot\.replaceChildren\(style, svg\)/)
  assert.match(svgIcon, /\.catch\(\(error\) => \{[\s\S]*controller\.signal\.aborted[\s\S]*AbortError/)
})

test("rendered Library audio controls restart the animated speaker SVG when played", async () => {
  const dom = new JSDOM(`<!doctype html><body class="student-portal-page"><article data-vocabulary-flat-entry><a class="library-audio-play" data-library-audio-trigger="us" data-library-audio-key="headword:us" href="/api/admin/library/media/media-1"><img src="/web-asset/icons/svg/speaker-red-usa.svg" alt="headword speaker"></a><audio preload="none" hidden data-library-preview-audio="headword:us" src="/api/admin/library/media/media-1"></audio></article></body>`, { url: "http://127.0.0.1/student/library.html" })
  const audio = dom.window.document.querySelector("audio")
  let playCalls = 0
  audio.play = () => { playCalls += 1; return Promise.resolve() }
  const context = { window: dom.window, document: dom.window.document }
  vm.runInNewContext(sharedVocabularyEditor, context)
  const button = dom.window.document.querySelector("[data-library-audio-trigger]")
  const image = button.querySelector("img")
  const initialSrc = image.getAttribute("src")
  button.dispatchEvent(new dom.window.MouseEvent("mouseover", { bubbles: true, cancelable: true, relatedTarget: null }))
  assert.match(image.getAttribute("src"), /speaker-red-usa\.svg\?animation=\d+/u)
  const hoverSrc = image.getAttribute("src")
  button.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true, cancelable: true }))
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(playCalls, 1)
  assert.equal(button.dataset.audioBound, "true")
  assert.equal(button.classList.contains("is-playing"), true)
  assert.match(image.getAttribute("src"), /speaker-red-usa\.svg\?animation=\d+/u)
  assert.notEqual(hoverSrc, initialSrc)
  assert.notEqual(image.getAttribute("src"), hoverSrc)
  audio.dispatchEvent(new dom.window.Event("ended"))
  await new Promise((resolve) => setTimeout(resolve, 300))
  assert.equal(button.classList.contains("is-playing"), false)
  dom.window.close()
})

test("Dictionary Builder keeps origin metadata and selections on retry while preferring every datum source", () => {
  assert.match(libraryReviewWorkbench, /input\.dataset\.vocabularyOriginField/)
  assert.doesNotMatch(libraryReviewWorkbench, /worksCited: \["etymonline"\]/)
  assert.match(libraryReviewWorkbench, /datum !== "originPath" \|\| preferred\.includes\(source\.provider\)/)
  assert.match(libraryReviewWorkbench, /const currentSelections = dialog\.open \? dialog\.dictionaryBuilderSelections \|\| previousSelections : previousSelections/u)
  assert.match(libraryReviewWorkbench, /applyMode === "replace_all" \? " selected"/u, "Replace all is the default Dictionary Builder mode")
  assert.match(libraryReviewWorkbench, /sourceUrlForProvider = \(provider, sourceUrl, word\) => provider === "oxford_ame"\s+\? initialSourceUrl\(provider, word\)/u, "OA always targets the American English path")
  assert.match(libraryReviewWorkbench, /navigateProviderTab\(existing, sourceUrl\)/u, "reused source tabs navigate to the current preview URL")
  assert.match(libraryReviewWorkbench, /retryPreferred\.textContent = "Retry preferred"/)
  assert.match(libraryReviewWorkbench, /retryPreferred\.setAttribute\("aria-label", `Retry preferred sources for \$\{datum\}`\)/)
  assert.match(libraryReviewWorkbench, /const INITIAL_SOURCE_GROUP_SIZE = 7/u)
  assert.match(libraryReviewWorkbench, /const INITIAL_SOURCE_PROVIDER_ORDER = \["britannica", "ldoce", "wordhelp", "etymonline", "merriam_webster_thesaurus", "oxford_ame", "google_translate"\]/u)
  assert.match(libraryReviewWorkbench, /google_translate: `https:\/\/translate\.google\.com\/\?sl=en&tl=vi&text=\$\{encoded\}&op=translate`/u)
  assert.match(libraryReviewWorkbench, /data-dictionary-builder-open-sources[^>]+title="Open the initial source group: BR \/ LD \/ WH \/ ET \/ TH \/ OA \/ GT\. AP is API-only and remains closed\.[^>]+>Open sources</)
  assert.match(libraryReviewWorkbench, /openSourceProbeTimers\.has\(snapshot\.id\)/, "open source polling is idempotent per preview")
  assert.match(libraryReviewWorkbench, /providerRetryInFlight\.add\(retryKey\)/, "manual and automatic retries do not overlap for one provider")
  assert.match(libraryReviewWorkbench, /setSourceLedStatus\(candidate\.provider, sourceStatusForSnapshot\(candidate\.provider, snapshot\), snapshot, ledContainer\)/, "a failed manual probe preserves the LED backed by the current snapshot")
  assert.match(libraryReviewWorkbench, /setSourceLedStatus\(provider, sourceStatusForSnapshot\(provider, latestSnapshot\), latestSnapshot, ledContainer\)/, "a failed polling probe preserves the LED backed by the latest snapshot")
  assert.match(libraryReviewWorkbench, /Complete the \$\{INITIAL_SOURCE_LED_LABELS\[provider\] \|\| provider\} robot check in the opened tab\. Leave it open; SIS retries this preview automatically\./u)
  assert.match(libraryReviewWorkbench, /openTrackedSourceTab\(candidate\.provider, candidate\.sourceUrl, datum\)/u)
  assert.doesNotMatch(libraryReviewWorkbench, /close that tab|robotHandoffTabs|robotHandoffTimers/u)
  assert.doesNotMatch(libraryReviewWorkbench, /enter the verified value here/u)
  assert.match(libraryReviewWorkbench, /Retrying \/ manual review \(purple\)/u)
  assert.match(libraryReviewWorkbench, /sourceLegend\?\.querySelectorAll\('\[data-led-legend="not-found"\], \[data-led-legend="opening"\]'\)/u)
  assert.match(libraryReviewWorkbench, /dictionaryBuilderVerbOnlyDatums/)
  assert.match(libraryReviewWorkbench, /visibleDictionaryBuilderFields/)
  assert.match(libraryReviewWorkbench, /visibleDictionaryBuilderDatums/)
  assert.match(libraryReviewWorkbench, /if \(!isVerbEntry && dictionaryBuilderVerbOnlyDatums\.has\(datum\)\) return/)
})

test("Dictionary Builder binds dynamically added Library rows and sends preview requests", async () => {
  const dom = new JSDOM("<!doctype html><body><div id=libraryAdminNewWordsRows></div></body>", { url: "http://127.0.0.1/admin/library" })
  const fetchCalls = []
  const context = {
    window: dom.window,
    document: dom.window.document,
    location: dom.window.location,
    Event: dom.window.Event,
    HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
    MutationObserver: dom.window.MutationObserver,
    fetch: async (url, options) => {
      fetchCalls.push({ url, options })
      return { ok: false, json: async () => ({ error: "preview fixture rejected" }) }
    },
    setTimeout,
  }
  context.window.fetch = context.fetch
  context.window.setTimeout = setTimeout
  context.window.clearTimeout = clearTimeout
  vm.runInNewContext(sharedVocabularyEditor, context)
  vm.runInNewContext(libraryReviewWorkbench, context)

  const rows = dom.window.document.querySelector("#libraryAdminNewWordsRows")
  rows.insertAdjacentHTML("beforeend", context.window.SIS_VOCABULARY_ESL.editorRowHtml("library-new-1", { includeDictionaryBuilder: true }))
  await new Promise((resolve) => setTimeout(resolve, 0))
  const row = rows.querySelector("[data-news-vocabulary-row]")
  row.querySelector('[data-vocabulary-field="english"]').value = "commend"
  row.querySelector('[data-vocabulary-field="partOfSpeech"]').value = "verb"
  row.querySelector("[data-vocabulary-dictionary-builder]").click()
  await new Promise((resolve) => setTimeout(resolve, 0))

  assert.equal(fetchCalls.length, 1)
  assert.match(fetchCalls[0].url, /\/api\/admin\/library\/entries\/new-canonical\/dictionary-builder\/preview$/u)
  assert.equal(JSON.parse(fetchCalls[0].options.body).entry.english, "commend")
  assert.equal(row.querySelector("[data-vocabulary-dictionary-builder-message]").textContent, "preview fixture rejected")
  dom.window.close()
})

test("Student Library saves the complete shared editor payload without dropping legacy fields", () => {
  const dom = new JSDOM("<!doctype html><body></body>")
  const context = { window: dom.window, document: dom.window.document, Event: dom.window.Event, HTMLTextAreaElement: dom.window.HTMLTextAreaElement }
  vm.runInNewContext(sharedVocabularyEditor, context)
  const row = dom.window.document.createElement("div")
  row.innerHTML = context.window.SIS_VOCABULARY_ESL.editorRowHtml("library-save")
  const existing = {
    partOfSpeech: "noun", english: "apple", vietnamese: "quả táo", syllabication: "AP-ple", definition: "A round fruit.",
    nounType: "common", nounNumber: "singular", countability: "countable", physicalQuality: "concrete", grammaticalNumber: "singular", primaryClassification: "common",
    etymologyType: "borrowed", etymology: "From Old English.", originPath: "Old English → English", originReferences: [{ source: "Etymonline", url: "https://www.etymonline.com/word/apple" }],
  }
  context.window.SIS_VOCABULARY_ESL.hydrate(row, existing)
  row.querySelector('[data-vocabulary-field="vietnamese"]').value = "táo"
  const payload = context.window.SIS_VOCABULARY_ESL.readEditorEntry(row, existing)
  assert.equal(payload.vietnamese, "táo")
  assert.equal(payload.nounType, "common")
  assert.equal(payload.nounNumber, "singular")
  assert.equal(payload.etymology, "From Old English.")
  assert.equal(payload.originPath, "Old English → English")
  assert.deepEqual(JSON.parse(JSON.stringify(payload.originReferences)), existing.originReferences)
  assert.match(student, /readEditorEntry\(row, entry\)/)
  dom.window.close()
})

test("Etymonline lookup never overwrites editor fields before a modal datum is selected", async () => {
  const dom = new JSDOM("<!doctype html><body></body>")
  const context = {
    window: dom.window,
    document: dom.window.document,
    Event: dom.window.Event,
    HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
    fetch: async () => ({ ok: true, json: async () => ({ ok: true, paragraph: "ET prose", originPath: "Latin → English", citation: "ET citation", reference: { url: "https://www.etymonline.com/word/test" } }) }),
  }
  dom.window.fetch = context.fetch
  dom.window.open = () => ({})
  vm.runInNewContext(sharedVocabularyEditor, context)
  const row = dom.window.document.createElement("div")
  row.innerHTML = context.window.SIS_VOCABULARY_ESL.editorRowHtml("et-read-only", { lookupButtons: ["ET"], originLookupPath: "/api/admin/library/etymonline" })
  row.querySelector('[data-vocabulary-field="english"]').value = "test"
  row.querySelector('[data-vocabulary-field="definition"]').value = "Existing definition"
  row.querySelector('[data-vocabulary-origin-field="originPath"]').value = "Selected path"
  context.window.SIS_VOCABULARY_ESL.bindLookupButtons(row)
  row.querySelector('[data-vocabulary-lookup="ET"]').click()
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(row.querySelector('[data-vocabulary-field="definition"]').value, "Existing definition")
  assert.equal(row.querySelector('[data-vocabulary-esl-field="etymology"]').value, "")
  assert.equal(row.querySelector('[data-vocabulary-origin-field="originPath"]').value, "Selected path")
  assert.equal(row.querySelector('[data-vocabulary-origin-field="originReferences"]').value, "")
  dom.window.close()
})

test("AP preview dialog closes without results and stays closed when an in-flight result arrives", async () => {
  const dom = new JSDOM("<!doctype html><body></body>", { url: "http://127.0.0.1/student/library.html" })
  let resolvePreview
  const previewResponse = new Promise((resolve) => { resolvePreview = resolve })
  const context = {
    window: dom.window,
    document: dom.window.document,
    Event: dom.window.Event,
    HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
    fetch: () => previewResponse,
  }
  dom.window.fetch = context.fetch
  vm.runInNewContext(sharedVocabularyEditor, context)

  const emptyRow = dom.window.document.createElement("div")
  emptyRow.innerHTML = context.window.SIS_VOCABULARY_ESL.editorRowHtml("ap-empty", { lookupButtons: ["AP"] })
  context.window.SIS_VOCABULARY_ESL.bindLookupButtons(emptyRow)
  emptyRow.querySelector('[data-vocabulary-lookup="AP"]').click()
  let dialog = dom.window.document.getElementById("vocabularyMerriamWebsterApiDialog")
  assert.equal(dialog.open, true)
  assert.equal(dialog.querySelector("[data-vocabulary-api-close]").type, "submit")
  assert.match(dialog.querySelector("[data-vocabulary-api-message]").textContent, /Enter an English word/u)
  dialog.querySelector("[data-vocabulary-api-close]").click()
  assert.equal(dialog.open, false)

  const pendingRow = dom.window.document.createElement("div")
  pendingRow.innerHTML = context.window.SIS_VOCABULARY_ESL.editorRowHtml("ap-pending", { lookupButtons: ["AP"] })
  pendingRow.querySelector('[data-vocabulary-field="english"]').value = "apple"
  context.window.SIS_VOCABULARY_ESL.bindLookupButtons(pendingRow)
  pendingRow.querySelector('[data-vocabulary-lookup="AP"]').click()
  dialog = dom.window.document.getElementById("vocabularyMerriamWebsterApiDialog")
  assert.equal(dialog.open, true)
  dialog.querySelector("[data-vocabulary-api-close]").click()
  assert.equal(dialog.open, false)
  resolvePreview({ ok: true, json: async () => ({ ok: true, fields: { english: "apple" } }) })
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(dialog.open, false)
  dom.window.close()
})

test("AP preview dialog keeps result and status text comfortably readable", () => {
  const selector = /body:is\(\.student-portal-page, \.admin-portal-page\) #vocabularyMerriamWebsterApiDialog/u
  assert.match(sharedPortalTheme, new RegExp(`${selector.source}[\\s\\S]*?font-size: 1\\.125rem;[\\s\\S]*?padding: 24px;`, "u"))
  assert.match(sharedPortalTheme, new RegExp(`${selector.source} \\[data-vocabulary-api-message\\][\\s\\S]*?font-size: 1\\.25rem;`, "u"))
  assert.match(sharedPortalTheme, new RegExp(`${selector.source} \\[data-vocabulary-api-result\\][\\s\\S]*?font-size: 1\\.125rem;[\\s\\S]*?overflow-wrap: anywhere;[\\s\\S]*?white-space: pre-wrap;`, "u"))
  assert.match(sharedPortalTheme, /#vocabularyMerriamWebsterApiDialog:not\(\[open\]\)\s*\{\s*display: none;/u)
})

test("Dictionary Builder preload keeps unresolved LEDs purple until the provider snapshot resolves", async () => {
  const dom = new JSDOM("<!doctype html><body><div id=libraryApprovedEditor><div data-vocabulary-editor data-review-source-id=entry-1><input data-vocabulary-field=english value=commend><p data-vocabulary-dictionary-builder-message></p><button type=button data-vocabulary-dictionary-builder>Definition</button><button type=button data-dictionary-builder-open-sources>Open sources</button><div data-dictionary-builder-source-leds></div></div></div></body>", { url: "http://127.0.0.1/admin/library" })
  let resolvePreview
  let fetchCalls = 0
  let openCalls = 0
  const previewResponse = new Promise((resolve) => { resolvePreview = resolve })
  const context = {
    window: dom.window,
    document: dom.window.document,
    location: dom.window.location,
    Event: dom.window.Event,
    HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
    MutationObserver: dom.window.MutationObserver,
    fetch: async () => { fetchCalls += 1; return previewResponse },
    setTimeout,
  }
  context.window.SIS_VOCABULARY_ESL = { grammarFields: [] }
  context.window.fetch = context.fetch
  context.window.setTimeout = (callback, delay = 0) => delay > 1200 ? 0 : setTimeout(callback, delay)
  context.window.clearTimeout = clearTimeout
  context.window.open = () => { openCalls += 1; return { closed: false, location: {} } }
  vm.runInNewContext(libraryReviewWorkbench, context)

  const pane = dom.window.document.querySelector("[data-vocabulary-editor]")
  const startup = pane.querySelector("[data-dictionary-builder-open-sources]")
  const leds = () => [...pane.querySelectorAll(".dictionary-builder-source-led")].map((led) => led.dataset.sourceStatus)
  startup.click()
  assert.deepEqual(leds(), ["popup-blocking", "popup-blocking", "popup-blocking", "popup-blocking", "popup-blocking", "popup-blocking", "popup-blocking"])
  resolvePreview({
    ok: true,
    json: async () => ({
      ok: true,
      sources: [
        { provider: "britannica", status: "unavailable", fields: { definition: "to praise" }, datumStatus: { definition: { status: "available" } } },
        { provider: "ldoce", status: "waiting_for_input" },
        { provider: "wordhelp", status: "not_found" },
        { provider: "etymonline", status: "unavailable" },
        { provider: "merriam_webster_thesaurus", status: "robot_blocked" },
        { provider: "oxford_ame", status: "available", fields: { definition: "to praise" }, datumStatus: { definition: { status: "available" } } },
        { provider: "google_translate", status: "available", fields: { vietnamese: "khen ngợi" }, datumStatus: { vietnamese: { status: "available" } } },
      ],
    }),
  })
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.deepEqual(leds(), ["success", "popup-blocking", "popup-blocking", "popup-blocking", "popup-blocking", "success", "success"])
  assert.equal(pane.querySelector('[data-source-provider="britannica"]').getAttribute("aria-label"), "BR status: ready")
  assert.equal(pane.querySelector('[data-source-provider="etymonline"]').getAttribute("aria-label"), "ET status: retrying or manual review needed")
  assert.equal(pane.querySelector('[data-source-provider="merriam_webster_thesaurus"]').getAttribute("aria-label"), "TH status: retrying or manual review needed")
  await new Promise((resolve) => setTimeout(resolve, 1250))
  assert.deepEqual(leds(), ["success", "popup-blocking", "popup-blocking", "popup-blocking", "popup-blocking", "success", "success"])
  assert.equal(startup.disabled, false)
  assert.equal(startup.getAttribute("aria-busy"), null)
  startup.click()
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(fetchCalls, 1)
  assert.equal(openCalls, 7)
  assert.deepEqual(leds(), ["success", "popup-blocking", "popup-blocking", "popup-blocking", "popup-blocking", "success", "success"])
  dom.window.close()
})

test("Dictionary Builder opens, retries, and applies syllables from an unsaved Library draft", async () => {
  const dom = new JSDOM("<!doctype html><body><div id=libraryApprovedEditor><div data-vocabulary-editor><input data-vocabulary-field=english value=commend><input data-vocabulary-field=partOfSpeech value=noun><input data-vocabulary-field=syllabication value=><input data-vocabulary-field=syllableCount value=><p data-vocabulary-dictionary-builder-message></p><button type=button data-vocabulary-dictionary-builder>Definition</button><button type=button data-dictionary-builder-open-sources>Open sources</button><div data-dictionary-builder-source-leds></div></div></div></body>", { url: "http://127.0.0.1/admin/library" })
  const timerCallbacks = new Map()
  const requests = []
  const apiPreviewCalls = []
  let timerId = 0
  const snapshot = (googleStatus) => ({
    ok: true,
    id: "draft-provider-preview",
    sources: [
      { provider: "britannica", status: "available", fields: { definition: "to praise" }, datumStatus: { definition: { status: "available" } } },
      { provider: "ldoce", status: "waiting_for_input" },
      { provider: "wordhelp", status: "available", fields: { syllabication: "COM-mend", syllableCount: 2 }, datumStatus: { syllabication: { status: "available" }, syllableCount: { status: "available" } } },
      { provider: "etymonline", status: "unavailable" },
      { provider: "merriam_webster_thesaurus", status: "robot_blocked" },
      { provider: "oxford_ame", status: "available" },
      { provider: "google_translate", status: googleStatus, fields: googleStatus === "available" ? { vietnamese: "praise" } : {}, datumStatus: { vietnamese: { status: googleStatus } } },
    ],
    datumSourceOrder: { vietnamese: ["google_translate"], syllabication: ["wordhelp"], syllableCount: ["wordhelp"] },
    warnings: [],
    acquisitionLog: "",
  })
  const context = {
    window: dom.window,
    document: dom.window.document,
    location: dom.window.location,
    Event: dom.window.Event,
    HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
    MutationObserver: dom.window.MutationObserver,
    structuredClone,
    fetch: async (url) => {
      requests.push(String(url))
      return { ok: true, json: async () => snapshot(String(url).endsWith("/retry") ? "available" : "unavailable") }
    },
    setTimeout,
  }
  context.window.SIS_VOCABULARY_ESL = {
    grammarFields: [],
    showApiPreview: async (pane, word) => { apiPreviewCalls.push({ pane, word }) },
    hydrate: (pane, data) => {
      for (const field of ["syllabication", "syllableCount"]) {
        const input = pane.querySelector(`[data-vocabulary-field="${field}"]`)
        if (input && Object.hasOwn(data, field)) input.value = data[field] ?? ""
      }
    },
  }
  context.window.fetch = context.fetch
  context.window.setTimeout = (callback, delay = 0) => {
    if (delay > 1200) {
      const id = ++timerId
      timerCallbacks.set(id, { callback, delay })
      return id
    }
    return setTimeout(callback, delay)
  }
  context.window.clearTimeout = (id) => timerCallbacks.delete(id)
  context.window.clearInterval = context.window.clearTimeout
  context.window.open = () => ({ closed: false, location: {}, focus() {} })
  vm.runInNewContext(libraryReviewWorkbench, context)

  const pane = dom.window.document.querySelector("[data-vocabulary-editor]")
  pane.querySelector("[data-vocabulary-dictionary-builder]").click()
  await new Promise((resolve) => setTimeout(resolve, 0))
  const dialog = dom.window.document.querySelector("#libraryDictionaryBuilderDialog")
  assert.ok(dialog?.hasAttribute("open"))
  assert.match(dialog.querySelector("[data-dictionary-builder-message]").textContent, /Draft mode: Apply updates the editable review form/u)
  assert.match(requests[0], /\/entries\/new-canonical\/dictionary-builder\/preview$/u)
  const ap = dialog.querySelector('button[data-dictionary-builder-source-link="AP"]')
  assert.ok(ap)
  ap.click()
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.deepEqual(apiPreviewCalls, [{ pane, word: "commend" }])

  pane.querySelector("[data-dictionary-builder-open-sources]").click()
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.match(requests[1], /\/entries\/new-canonical\/dictionary-builder\/preview$/u)

  const retryButton = dialog.querySelector("#dictionary-builder-panel-vietnamese > button")
  retryButton.click()
  const pendingRetry = [...timerCallbacks.entries()].filter(([, timer]) => timer.delay === 5000).at(-1)
  assert.ok(pendingRetry, "draft retries wait for the source tabs to load")
  timerCallbacks.delete(pendingRetry[0])
  pendingRetry[1].callback()
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.match(requests[2], /\/entries\/new-canonical\/dictionary-builder\/previews\/draft-provider-preview\/retry$/u)
  assert.match(dialog.querySelector("[data-dictionary-builder-message]").textContent, /GT is ready/u)
  dialog.querySelector('[data-dictionary-builder-tab="syllabication"]').click()
  dialog.querySelector("[data-dictionary-builder-apply]").click()
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(pane.querySelector('[data-vocabulary-field="syllabication"]').value, "COM-mend")
  assert.equal(pane.querySelector('[data-vocabulary-field="syllableCount"]').value, "2")
  assert.deepEqual(JSON.parse(pane.dataset.dictionaryBuilderPending).forceReplaceFields, ["syllabication", "syllableCount"])
  dom.window.close()
})

test("Dictionary Builder applies Definition Proper to the enclosing saved Library entry", async () => {
  const dom = new JSDOM("<!doctype html><body><div id=libraryApprovedEditor><div data-vocabulary-editor data-approved-entry-id=entry-1><div data-news-vocabulary-row=0><input data-vocabulary-field=english value=commend><input data-vocabulary-field=partOfSpeech value=verb><input data-vocabulary-field=grammarFamily value=modal><textarea data-vocabulary-field=definition>Existing definition.</textarea><p data-vocabulary-dictionary-builder-message></p><button type=button data-vocabulary-dictionary-builder>Definition</button><button type=button data-dictionary-builder-open-sources>Open sources</button><div data-dictionary-builder-source-leds></div></div></div></div></body>", { url: "http://127.0.0.1/admin/library" })
  const requests = []
  const requestBodies = []
  const snapshot = {
    ok: true,
    id: "saved-entry-preview",
    sources: [{ provider: "britannica", status: "available", fields: { definition: "A source-verified definition." }, datumStatus: { definition: { status: "available" } } }],
    datumSourceOrder: { definition: ["britannica"] },
    warnings: [],
    acquisitionLog: "",
  }
  const context = {
    window: dom.window,
    document: dom.window.document,
    location: dom.window.location,
    Event: dom.window.Event,
    HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
    MutationObserver: dom.window.MutationObserver,
    structuredClone,
    fetch: async (url, options = {}) => {
      requests.push(String(url))
      if (options.body) requestBodies.push(JSON.parse(options.body))
      return requests.length === 1
        ? { ok: true, status: 200, json: async () => snapshot }
        : { ok: true, status: 200, json: async () => ({ ok: true, appliedFields: ["definition"], entry: { definition: "A source-verified definition.", grammarClassification: { grammarFamily: "modal" } } }) }
    },
    setTimeout,
  }
  context.window.fetch = context.fetch
  context.window.setTimeout = setTimeout
  context.window.clearTimeout = clearTimeout
  context.window.SIS_VOCABULARY_ESL = {
    grammarFields: [],
    hydrate: (pane, entry) => {
      Object.entries(entry).forEach(([field, value]) => {
        const input = pane.querySelector(`[data-vocabulary-field="${field}"]`)
        if (input) input.value = value
      })
      if (entry.grammarClassification?.grammarFamily) pane.querySelector('[data-vocabulary-field="grammarFamily"]').value = entry.grammarClassification.grammarFamily
    },
  }
  context.window.open = () => ({ closed: false, location: {}, focus() {} })
  vm.runInNewContext(libraryReviewWorkbench, context)

  const editor = dom.window.document.querySelector("[data-vocabulary-editor]")
  editor.querySelector("[data-vocabulary-dictionary-builder]").click()
  await new Promise((resolve) => setTimeout(resolve, 0))

  const dialog = dom.window.document.querySelector("#libraryDictionaryBuilderDialog")
  assert.doesNotMatch(dialog.querySelector("[data-dictionary-builder-message]").textContent, /Draft mode/u)
  assert.match(requests[0], /\/entries\/entry-1\/dictionary-builder\/preview$/u)
  dialog.querySelector('[data-dictionary-builder-tab="definition"]').click()
  dialog.querySelector('[data-dictionary-builder-candidate-value="definition"]').focus()
  dialog.querySelector('[data-dictionary-builder-apply]').click()
  await new Promise((resolve) => setTimeout(resolve, 0))

  assert.match(requests[1], /\/entries\/entry-1\/dictionary-builder\/previews\/saved-entry-preview\/apply$/u)
  assert.deepEqual(requestBodies.at(-1).forceReplaceFields, ["definition"])
  assert.equal(editor.querySelector('[data-vocabulary-field="definition"]').value, "A source-verified definition.")
  assert.equal(editor.querySelector('[data-vocabulary-field="grammarFamily"]').value, "modal")
  assert.match(dialog.querySelector("[data-dictionary-builder-message]").textContent, /Applied definition/u)
  dom.window.close()
})

test("Dictionary Builder retries pending providers server-side and updates their status", async () => {
  const dom = new JSDOM("<!doctype html><body><div id=libraryApprovedEditor><div data-vocabulary-editor data-review-source-id=entry-2><input data-vocabulary-field=english value=commend><input data-vocabulary-field=partOfSpeech value=verb><p data-vocabulary-dictionary-builder-message></p><button type=button data-vocabulary-dictionary-builder>Definition</button><button type=button data-dictionary-builder-open-sources>Open sources</button><div data-dictionary-builder-source-leds></div></div></div></body>", { url: "http://127.0.0.1/admin/library" })
  const timerCallbacks = new Map()
  const retryCalls = []
  let timerId = 0
  let failGoogleRetry = false
  const providerStatuses = {
    britannica: "unavailable",
    ldoce: "robot_blocked",
    wordhelp: "manual",
    etymonline: "robot_blocked",
    merriam_webster_thesaurus: "available",
    oxford_ame: "unavailable",
    google_translate: "unavailable",
  }
  const scrapeDataReturned = { etymonline: false, merriam_webster_thesaurus: false }
  let britannicaProbeCount = 0
  let etymonlineProbeCount = 0
  const snapshot = () => ({
    ok: true,
    id: "provider-poll-preview",
    sources: [
      { provider: "britannica", status: providerStatuses.britannica, fields: providerStatuses.britannica === "available" ? { definition: "to praise" } : {}, datumStatus: { definition: { status: providerStatuses.britannica } } },
      { provider: "ldoce", status: providerStatuses.ldoce, fields: providerStatuses.ldoce === "available" ? { definition: "to praise" } : {}, datumStatus: { definition: { status: providerStatuses.ldoce } } },
      { provider: "wordhelp", status: providerStatuses.wordhelp, fields: providerStatuses.wordhelp === "available" ? { syllabication: "COM-MEND" } : {}, datumStatus: { syllabication: { status: providerStatuses.wordhelp } } },
      { provider: "etymonline", status: providerStatuses.etymonline, fields: scrapeDataReturned.etymonline ? { etymology: "from Old French via Latin" } : {}, datumStatus: { etymology: { status: scrapeDataReturned.etymonline ? "available" : "not_provided" } } },
      { provider: "merriam_webster_thesaurus", status: providerStatuses.merriam_webster_thesaurus, fields: scrapeDataReturned.merriam_webster_thesaurus ? { definition: "scraped thesaurus entry", synonymsAntonyms: "Synonyms:\npraise\ncommend" } : { definition: "scraped thesaurus entry" }, datumStatus: { synonymsAntonyms: { status: scrapeDataReturned.merriam_webster_thesaurus ? "available" : "not_provided" } } },
      { provider: "oxford_ame", status: providerStatuses.oxford_ame, fields: providerStatuses.oxford_ame === "available" ? { definition: "to praise" } : {}, datumStatus: { definition: { status: providerStatuses.oxford_ame } } },
      { provider: "google_translate", status: providerStatuses.google_translate, fields: providerStatuses.google_translate === "available" ? { vietnamese: "khen ngợi" } : {}, datumStatus: { vietnamese: { status: providerStatuses.google_translate } } },
    ],
    datumSourceOrder: {},
    warnings: [],
    acquisitionLog: "",
  })
  const context = {
    window: dom.window,
    document: dom.window.document,
    location: dom.window.location,
    Event: dom.window.Event,
    HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
    MutationObserver: dom.window.MutationObserver,
    structuredClone,
    fetch: async (url, options = {}) => {
      if (String(url).endsWith("/preview")) return { ok: true, json: async () => snapshot() }
      const body = JSON.parse(options.body)
      retryCalls.push(body.provider)
      if (body.provider === "britannica") {
        britannicaProbeCount += 1
        if (britannicaProbeCount === 1) return { ok: true, json: async () => snapshot() }
      }
      if (body.provider === "google_translate") {
        if (failGoogleRetry) {
          failGoogleRetry = false
          return { ok: false, json: async () => ({ ok: false, error: "provider retry rejected" }) }
        }
      }
      providerStatuses[body.provider] = "available"
      if (body.provider === "etymonline") {
        etymonlineProbeCount += 1
        if (etymonlineProbeCount >= 2) scrapeDataReturned.etymonline = true
      } else if (body.provider in scrapeDataReturned) scrapeDataReturned[body.provider] = true
      return { ok: true, json: async () => snapshot() }
    },
    setTimeout,
  }
  context.window.SIS_VOCABULARY_ESL = { grammarFields: [] }
  context.window.fetch = context.fetch
  context.window.setTimeout = (callback, delay = 0) => {
    if (delay > 1200) {
      const id = ++timerId
      timerCallbacks.set(id, { callback, delay })
      return id
    }
    return setTimeout(callback, delay)
  }
  context.window.clearTimeout = (id) => timerCallbacks.delete(id)
  context.window.clearInterval = context.window.clearTimeout
  context.window.open = () => ({ closed: false, location: {}, focus() {} })
  vm.runInNewContext(libraryReviewWorkbench, context)

  const pane = dom.window.document.querySelector("[data-vocabulary-editor]")
  pane.querySelector("[data-vocabulary-dictionary-builder]").click()
  await new Promise((resolve) => setTimeout(resolve, 0))

  const dialog = dom.window.document.querySelector("#libraryDictionaryBuilderDialog")
  const pollTimers = () => [...timerCallbacks.entries()].filter(([, timer]) => timer.callback.toString().includes("providerRetryInFlight"))
  const applyMode = dialog.querySelector("[data-dictionary-builder-mode]")
  assert.equal(applyMode.value, "replace_all", "Replace all is the default apply mode")
  applyMode.value = "replace_selected"
  assert.doesNotMatch(dialog.querySelector(".dictionary-builder-source-led-legend").textContent, /red|opening/iu, "the visible source legend offers only green success or purple retry/manual-review states")
  assert.equal(dialog.querySelector('[data-source-provider="britannica"]').dataset.sourceStatus, "popup-blocking", "a failed provider probe remains purple before the server retry")
  assert.equal(dialog.querySelector('[data-source-provider="ldoce"]').dataset.sourceStatus, "popup-blocking", "a challenge is purple and waits for user action")
  assert.equal(dialog.querySelector('[data-source-provider="wordhelp"]').dataset.sourceStatus, "popup-blocking", "a manual source remains purple rather than a failed scrape")
  assert.equal(dialog.querySelector('[data-source-provider="etymonline"]').dataset.sourceStatus, "popup-blocking", "ET challenge status stays purple until its scrape succeeds")
  assert.equal(dialog.querySelector('[data-source-provider="merriam_webster_thesaurus"]').dataset.sourceStatus, "popup-blocking", "TH remains purple until its synonym scrape data arrives")
  assert.equal(pollTimers().length, 1, "the server retry loop starts without opening a source tab")

  const [pollId, poll] = pollTimers()[0]
  timerCallbacks.delete(pollId)
  await poll.callback()
  assert.deepEqual(retryCalls, ["britannica"])
  assert.equal(dialog.querySelector('[data-source-provider="britannica"]').dataset.sourceStatus, "popup-blocking", "a failed server retry remains purple and queued without requiring a source tab")
  assert.equal(pollTimers().length, 1, "the next probe is scheduled only after the current probe completes")

  const runNextProviderPoll = async (provider, expectedStatus = "success") => {
    const [pollId, poll] = pollTimers()[0]
    timerCallbacks.delete(pollId)
    await poll.callback()
    assert.equal(retryCalls.at(-1), provider)
    assert.equal(dialog.querySelector(`[data-source-provider="${provider}"]`).dataset.sourceStatus, expectedStatus, `${provider} reports ${expectedStatus} after its latest scrape`)
  }
  await runNextProviderPoll("ldoce")
  assert.equal(dialog.querySelector("[data-dictionary-builder-mode]").value, "replace_selected", "an asynchronous provider refresh preserves the selected apply mode")
  await runNextProviderPoll("etymonline", "popup-blocking")
  assert.match(dialog.querySelector("[data-dictionary-builder-message]").textContent, /ET is challenged\. Complete the check in its open source tab and leave it open/u)
  await runNextProviderPoll("merriam_webster_thesaurus", "success")
  assert.equal(snapshot().sources.find((source) => source.provider === "merriam_webster_thesaurus").datumStatus.synonymsAntonyms.status, "available")
  assert.equal(snapshot().sources.find((source) => source.provider === "merriam_webster_thesaurus").fields.synonymsAntonyms, "Synonyms:\npraise\ncommend")
  assert.equal(dialog.dictionaryBuilderSelections.synonymsAntonyms?.provider, "merriam_webster_thesaurus", "TH scrape data reaches the Builder selection")
  dialog.querySelector('[data-dictionary-builder-tab="synonymsAntonyms"]').click()
  assert.deepEqual([...dialog.querySelectorAll('[data-dictionary-builder-relation][data-dictionary-builder-provider="merriam_webster_thesaurus"]')].map((field) => field.value), ["praise\ncommend", ""], "TH scrape data is returned to the Builder")
  assert.match(dialog.querySelector("[data-dictionary-builder-message]").textContent, /TH is ready/u)
  await runNextProviderPoll("oxford_ame", "success")
  dialog.querySelector('[data-dictionary-builder-tab="definition"]').click()
  const selectedDefinitionRadio = dialog.querySelector('input[type="radio"][value="oxford_ame"]')
  assert.ok(selectedDefinitionRadio, "the available OA definition can be selected")
  selectedDefinitionRadio.click()
  assert.equal(dialog.dictionaryBuilderSelections.definition?.provider, "oxford_ame")
  await runNextProviderPoll("google_translate", "success")
  dialog.querySelector('[data-dictionary-builder-tab="definition"]').click()
  assert.equal(dialog.querySelector('input[type="radio"][value="oxford_ame"]').checked, true, "a later provider refresh preserves the selected OA definition source")
  assert.equal(dialog.querySelector("[data-dictionary-builder-mode]").value, "replace_selected", "later provider refreshes preserve the selected apply mode")
  await runNextProviderPoll("britannica", "success")
  assert.match(dialog.querySelector("[data-dictionary-builder-message]").textContent, /BR is ready/u)
  await runNextProviderPoll("etymonline", "success")
  dialog.querySelector('[data-dictionary-builder-tab="etymology"]').click()
  assert.equal(dialog.querySelector('[data-dictionary-builder-candidate-value="etymology"][data-dictionary-builder-provider="etymonline"]').value, "from Old French via Latin", "ET scrape data is returned to the Builder")
  assert.match(dialog.querySelector("[data-dictionary-builder-message]").textContent, /ET is ready/u)
  assert.deepEqual(retryCalls, ["britannica", "ldoce", "etymonline", "merriam_webster_thesaurus", "oxford_ame", "google_translate", "britannica", "etymonline"])
  assert.ok([...dialog.querySelectorAll("[data-source-provider]")].every((led) => ["success", "popup-blocking"].includes(led.dataset.sourceStatus)), "successful scrapes are green and provider challenges are purple; no source is red")

  dialog.querySelector('[data-dictionary-builder-tab="vietnamese"]').click()
  const runPreferredRetry = async () => {
    const retryButton = dialog.querySelector("#dictionary-builder-panel-vietnamese > button")
    assert.ok(retryButton)
    retryButton.click()
    const pendingWaits = [...timerCallbacks.entries()].filter(([, timer]) => timer.delay === 5000)
    const [waitId, wait] = pendingWaits.at(-1)
    assert.ok(wait, "the preferred retry waits before probing")
    timerCallbacks.delete(waitId)
    wait.callback()
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  await runPreferredRetry()
  assert.equal(retryCalls.at(-1), "google_translate")
  assert.equal(dialog.querySelector('[data-source-provider="google_translate"]').dataset.sourceStatus, "success")
  assert.match(dialog.querySelector("[data-dictionary-builder-message]").textContent, /GT is ready/u)

  failGoogleRetry = true
  await runPreferredRetry()
  assert.equal(dialog.querySelector('[data-source-provider="google_translate"]').dataset.sourceStatus, "success", "a rejected later retry does not turn a previously successful scrape red")
  assert.match(dialog.querySelector("[data-dictionary-builder-message]").textContent, /provider retry rejected/u)

  dialog.dispatchEvent(new dom.window.Event("close"))
  assert.equal(pollTimers().length, 0, "closing the modal stops provider polling")
  dom.window.close()
})

test("admin Library is a protected physical page under Administration without chat", () => {
  assert.match(admin, /body class="admin-portal-page page library-admin-page"/)
  assert.match(admin, /<button id="floatingMenuBtn"[\s\S]*?<div id="menuBackdrop"[\s\S]*?<div class="wrap">[\s\S]*?<aside class="panel app-sidebar"[\s\S]*?<\/aside>[\s\S]*?<div class="header-bar portal-login-header"[\s\S]*?<main id="appMain"/)
  assert.match(admin, /<main id="appMain"[\s\S]*?<\/main>\s*<section class="content portal-prefooter"[\s\S]*?<footer class="hub-footer"/)
  assert.doesNotMatch(admin, /<div class="app-shell">/)
  assert.match(sharedPortalTheme, /body\.admin-portal-page\.library-admin-page \.wrap\s*\{[\s\S]*?display:\s*grid;[\s\S]*?padding:\s*18px;[\s\S]*?width:\s*min\(100%, 1440px\)/)
  assert.match(admin, /portal-theme\.min\.css/)
  assert.doesNotMatch(admin, /admin-portal-theme\.min\.css/)
  assert.match(admin, /import svgIcon from "\/web-asset\/icons\/web-component\/svg-icon\.js"/)
  assert.match(admin, /<svg-icon name="theme-moon"[^>]*id="adminThemeToggleIcon"/)
  assert.match(admin, /themeIcon\.setAttribute\("name", isDark \? "theme-sun" : "theme-moon"\)/)
  assert.match(admin, /class="content topbar"/)
  assert.match(admin, /<footer class="hub-footer"/)
  assert.doesNotMatch(admin, /initPrivacyConsent|conversation-widget/i)
  assert.match(admin, /Library assignment engagement|Brevo queue/)
  assert.match(admin, /data-library-section="library"/)
  assert.match(admin, /href="\/admin\/library\/manage"/)
  assert.match(admin, /href="\/admin\/library\/engagement"/)
  assert.match(admin, /<option value="awaiting_legacy_canonical">Awaiting legacy canonical<\/option>/)
  assert.match(admin, /function showQueueItem\(item\)[\s\S]*?item\.status === "awaiting_legacy_canonical"[\s\S]*?Waiting for legacy canonical review[\s\S]*?Choose Legacy pending[\s\S]*?renderWorkspace\(item\)/)
  assert.match(admin, /let queueItems = \[\]; let selectedQueueItem = null; let scrollLock = true; let queueLoadSequence = 0;[\s\S]*?async function loadQueue\(\{ selectFirst = true \} = \{\}\)[\s\S]*?if \(requestId !== queueLoadSequence\) return;/)
  assert.match(admin, /isManagePage = location\.pathname[\s\S]*?async function loadQueue\(\) \{ if \(isManagePage\) return;/)
  assert.match(admin, /if \(!isManagePage\) \["libraryQueueStatus"\]/)
  assert.match(admin, /Promise\.all\(\[loadStudents\(\), isManagePage \? Promise\.resolve\(\) : loadQueue\(\), loadEngagement\(\)\]\)/)
  assert.match(admin, /async function loadQueue\(\{ selectFirst = true \} = \{\}\)[\s\S]*?document\.getElementById\("libraryQueueStatus"\)\?\.addEventListener\("input", \(\) => loadQueue\(\)/)
  assert.match(admin, />Preflight<|>Cutover<|>Assign<|>Email</)
  assert.match(adminPortal, /data-menu-group="library"[\s\S]*href="\/admin\/library"[\s\S]*href="\/admin\/library\/manage"[\s\S]*href="\/admin\/library\/engagement"/)
  assert.match(adminPortal, /data-library-nav="library"[\s\S]*data-library-nav="manage"[\s\S]*data-library-nav="engagement"/)
  assert.match(adminPortalScript, /\[data-page-link\]:not\(\.hidden\), \[data-library-nav\]:not\(\.hidden\)/)
  assert.match(routes, /const ADMIN_LIBRARY_PAGE_PATH = `\$\{ADMIN_PAGE_PATH\}\/library`/)
  assert.match(routes, /const ADMIN_LIBRARY_MANAGE_PAGE_PATH = `\$\{ADMIN_LIBRARY_PAGE_PATH\}\/manage`/)
  assert.match(routes, /const ADMIN_LIBRARY_ENGAGEMENT_PAGE_PATH = `\$\{ADMIN_LIBRARY_PAGE_PATH\}\/engagement`/)
  assert.doesNotMatch(routes, /LEGACY_ADMIN_LIBRARY_(PAGE|MANAGE_PAGE|ENGAGEMENT_PAGE)_PATH/)
  assert.doesNotMatch(admin, /library-(admin|manage|engagement)\.html/)
  assert.doesNotMatch(routes, /cleanQuery\.delete\("apiOrigin"\)/)
  assert.doesNotMatch(routes, /removeApiOrigin/)
  assert.match(routes, /if \(apiOrigin\) next\.searchParams\.set\("apiOrigin", apiOrigin\)/)
  assert.match(routes, /next\.searchParams\.set\("next", `\$\{pathname\}\$\{url\.search\}`\)/)
  assert.match(admin, /id="libraryAdminFilters"/)
  assert.match(admin, /id="libraryAdminPagination"/)
  assert.match(admin, /id="libraryAdminAddOneBtn"[^>]*>Add Word<\/button>/)
  assert.match(admin, /id="libraryAdminAddFiveBtn"[^>]*>Add Five<\/button>/)
  assert.match(admin, /libraryAdminNewWordsRows/)
  assert.match(admin, /function addLibraryNewWords\(count = 1\)/)
  assert.match(admin, /function submitLibraryNewWords\(\)/)
  assert.match(admin, /let entries = new Map\(\); let approvedPage = 1/)
  assert.match(admin, /page: String\(approvedPage\), pageSize: "100"/)
  assert.match(admin, /function renderApprovedPagination\(total, pageSize\)/)
  assert.match(admin, /let repairingLegacyRender = false/)
  assert.match(admin, /firstEntry && !firstEntry\.dataset\.libraryEntryId/)
  assert.match(admin, /summary\.textContent = window\.SIS_VOCABULARY_ESL\.flatEntrySummaryText\(entry\)/)
  assert.match(admin, /shared\/vocabulary-esl-editor\.js/)
  assert.match(admin, /class="panel library-review-workspace"[\s\S]*data-surface-role="panel"/)
  assert.match(admin, /data-surface-role="card" data-vocabulary-editor/)
  assert.match(admin, /editorRowHtml\(`review-\$\{slot\}`, \{ includeDictionaryBuilder: true, includeTransitivityTools: true, includeOriginAnalysis: true, originLookupPath:/)
  assert.match(admin, /const SHARED_FIELDS = new Set\(\["english"[\s\S]*"definition"[\s\S]*"etymologyType", "etymology"/)
  assert.match(admin, /data-review-sidebar-toggle/)
  assert.match(admin, /editorRowHtml\(`library-\$\{entry\.id\}`/)
  assert.match(admin, /library-review-advanced-fields/)
  assert.match(admin, /const fields = \["english", "americanEnglish", "britishEnglish", "partOfSpeech", "phraseType", "vietnamese", "syllabication", "syllableCount", "definition", "etymologyType", "etymology"\]/)
  assert.match(admin, /data-vocabulary-field=\"partOfSpeech\".*window\.SIS_VOCABULARY_ESL\.sync\(row\)/s)
  assert.match(admin, /flatEntryHtml\(entry, \{ editClass: "library-admin-flat-edit"/)
  assert.match(admin, /function renderAccordionEntry\(accordion\)[\s\S]*?accordion\.addEventListener\("toggle", \(\) => renderAccordionEntry\(accordion\)\)/)
  assert.match(admin, /accordions\.every\(\(accordion\) => accordion\.dataset\.libraryEntryId\)/)
  assert.match(admin, /let entries = new Map\(\);[\s\S]*?const flatHtml = \(entry\) => window\.SIS_VOCABULARY_ESL\.flatEntryHtml[\s\S]*?function enhanceAccordions\(\) \{[\s\S]*?async function loadApproved\(\)/)
  assert.match(admin, /data-library-entry-id=/)
  assert.match(admin, /data-approved-edit=/)
  assert.match(admin, /Saving here updates this entry as the approved canonical version immediately/)
  assert.match(admin, /json\(`\/entries\/\$\{encodeURIComponent\(entry\.id\)\}`, \{ method: "PUT"/)
  assert.match(admin, /message\.textContent = saved\.canonicalizedContributions \?[\s\S]*?"Canonical Library entry saved\."/)
  assert.match(admin, /saved\.canonicalizedContributions/)
  assert.match(libraryCorpus, /selectContributionsForCanonicalEntry/)
  assert.match(libraryCorpus, /canonicalized_by_admin_edit/)
  assert.match(libraryCorpus, /canonicalEntryForContribution\(tx, submitted, actor, \{ allowIncomplete: true \}\)/)
  assert.match(libraryCorpus, /const sourceEntryIds = new Set\(\[contribution\.entryId, canonicalContribution\.entryId\]/)
  assert.match(admin, /selectedQueueItem = null; await loadQueue\(\{ selectFirst: false \}\); renderSavedCanonical\(savedEntry/)
  assert.match(admin, /json\(`\/entries\/\$\{encodeURIComponent\(entry\.id\)\}`, \{ method: "PUT"/)
  assert.doesNotMatch(admin, /window\.location\.assign\(`\$\{location\.origin\}\/admin\/library\/manage/)
  assert.match(admin, /editAttributes: `data-approved-edit="\$\{esc\(entry\.id\)\}"`/)
  assert.doesNotMatch(sharedVocabularyEditor, /model\.legacyPending \? ""/)
  assert.match(admin, /function groupFor\(item\) \{ const group = item\?\.duplicateGroup\?\.length \? \[item, \.\.\.item\.duplicateGroup\.filter/)
  assert.doesNotMatch(admin, /Provisional edit submitted to the approval queue/)
  assert.match(admin, /aria-controls="appSidebarNav"/)
  assert.match(admin, /body\.classList\.toggle\("menu-open", open\)/)
  assert.match(admin, /data-vocabulary-field="partOfSpeech"/)
  assert.match(admin, /item\.status === "awaiting_legacy_canonical" \? " · waiting for legacy canonical" : item\.legacyReview \? " <span class=\\"chip chip-warn\\">Legacy<\/span>"/)
  assert.match(sharedPortalTheme, /body\.admin-portal-page \.chip\s*\{[\s\S]*?background:\s*#e2edff/)
  assert.match(sharedPortalTheme, /body\.admin-portal-page \.chip-warn\s*\{[\s\S]*?background:\s*#ffe9c7/)
  assert.doesNotMatch(admin, /Ed Adjective|Ing Adjective/)
  assert.doesNotMatch(admin, /AWL:|awlFamilyHeadword|awlSublist/)
  assert.doesNotMatch(student, /Academic sublist|libraryAwl|AWL family/)
  assert.match(sharedPortalTheme, /body\.admin-portal-page \.library-review-field select,[\s\S]*width: auto/)
  assert.match(sharedPortalTheme, /body\.admin-portal-page \.vocabulary-pos-control select,[\s\S]*max-inline-size: 27\.5ch/)
  assert.match(sharedPortalTheme, /body\.admin-portal-page \.wrap > \.portal-login-header[\s\S]*inline-size: calc\(100% - 32px\)/)
  assert.match(sharedPortalTheme, /body\.student-portal-page \.wrap > \.portal-login-header[\s\S]*inline-size: calc\(100% - 32px\)/)
  assert.match(sharedPortalTheme, /body\.parent-portal-page \.wrap > \.portal-login-header[\s\S]*inline-size: calc\(100% - 32px\)/)
  assert.match(sharedPortalTheme, /body\.admin-portal-page \.wrap > \.portal-login-header,[\s\S]*body\.student-portal-page \.wrap > \.portal-login-header,[\s\S]*body\.parent-portal-page \.wrap > \.portal-login-header[\s\S]*inline-size: 100%/)
  for (const token of ["data-entry-review-docs", "AGENTS.md", "docs/sop.md", "docs/history.md", "History (HX)"]) assert.match(libraryReviewWorkbench, new RegExp(token.replace(/[().]/g, "\\$&")))
  assert.match(libraryReviewWorkbench, /button\.closest\("\[data-vocabulary-flat-entry\], \[data-review-pane\], \[data-vocabulary-editor\], \[data-approved-editor\]"\)/)
  assert.match(admin, /Run legacy preflight/)
  assert.doesNotMatch(admin, /Open duplicate cases/)
  assert.match(admin, /data-mw-preview/)
  assert.match(routes, /getLibraryEntry\(decodeURIComponent\(mwPreviewMatch\[1\]\)\)/)
  assert.match(routes, /previewMerriamWebsterLibraryEntry\(entry\)/)
  assert.match(admin, /library-review-workbench\.js/)
  assert.doesNotMatch(admin, /classList\.toggle\("open"/)
  assert.match(admin, /parentElement\?\.classList\.toggle\("expanded", expanded\)/)
  for (const token of ["Full flattened review", "Largest dupe", "Legacy source", "open_review", "New canonical", "Horizontal split", "Vertical split", "Lock pane scroll", "Save canonical", "Assign merge", "data-review-field", "data-vocabulary-field", "data-canonical-select", "dictionaryBuilderPending", "snapshotEntryId", "local Library media"]) assert.match(admin, new RegExp(token))
  assert.match(admin, /library-review-compare\$\{comparison \? " is-vertical" : " is-single"\}/)
  assert.match(admin, /const builderSourceId = item\?\.entryId \|\| \(editable && item\?\.id !== "new-canonical" \? "new-canonical" : item\?\.id \|\| ""\)/)
  assert.match(admin, /data-review-source-id="\$\{esc\(builderSourceId\)\}"/)
  assert.match(sharedVocabularyEditor, /<span class="chip chip-warn">Legacy<\/span>/)
  assert.match(admin, /selectedQueueItem = refreshed \|\| \(selectFirst \? queueItems\[0\] : null\) \|\| null/)
  assert.match(libraryReviewWorkbench, /is-sidebar-collapsed/)
  assert.match(libraryReviewWorkbench, /MW returned no etymology section for this part of speech/)
  assert.match(libraryReviewWorkbench, /Supported dropdown choices/)
  assert.doesNotMatch(admin, /data-review-pane-collapse/)
  assert.match(libraryReviewWorkbench, /data-review-sidebar-toggle/)
  assert.match(admin, /library-review-sidebar-body/)
  assert.match(sharedPortalTheme, /library-review-shell\.is-sidebar-collapsed/)
  assert.match(sharedPortalTheme, /\.library-admin-entry summary\s*\{[\s\S]*?background:\s*#CDE0FF/)
  assert.match(sharedPortalTheme, /\.library-admin-entry summary\s*\{[\s\S]*?font-weight:\s*800/)
  assert.match(sharedPortalTheme, /library-admin-entry summary > \.library-entry-word[\s\S]*?color:\s*#F4C45F[\s\S]*?font-weight:\s*800/)
  assert.match(sharedPortalTheme, /library-entry-accordion-summary > \.library-entry-word[\s\S]*?color:\s*#F4C45F[\s\S]*?font-weight:\s*800/)
  assert.match(sharedPortalTheme, /html:not\(\[data-theme="dark"\]\) body\.admin-portal-page\.library-admin-page \.library-admin-entry summary > \.library-entry-word[\s\S]*?color:\s*#000000/)
  assert.match(sharedPortalTheme, /html:not\(\[data-theme="dark"\]\) body:is\(\.student-portal-page, \.admin-portal-page\) \.library-entry-accordion-summary > \.library-entry-word[\s\S]*?color:\s*#000000/)
  assert.match(sharedPortalTheme, /library-admin-entry summary > \.library-entry-pos[\s\S]*?font-weight:\s*800/)
  assert.match(sharedPortalTheme, /library-entry-accordion-summary > \.library-entry-pos[\s\S]*?font-weight:\s*800/)
  assert.match(sharedPortalTheme, /html\[data-theme="dark"\] body\.admin-portal-page\.library-admin-page :is\([\s\S]*?\.section-head > h1[\s\S]*?\.library-review-sidebar-heading > h3[\s\S]*?color:\s*#F4C45F !important[\s\S]*?font-weight:\s*800/)
  assert.match(sharedPortalTheme, /html:not\(\[data-theme="dark"\]\) body\.admin-portal-page\.library-admin-page :is\([\s\S]*?\.section-head > h1[\s\S]*?\.library-review-sidebar-heading > h3[\s\S]*?color:\s*#000000 !important/)
  assert.match(sharedPortalTheme, /html\[data-theme="dark"\] body:is\(\.student-portal-page, \.admin-portal-page\) \.new-word-entry-definition > section > strong[\s\S]*?color:\s*#F4C45F !important/)
  assert.match(sharedPortalTheme, /html:not\(\[data-theme="dark"\]\) body:is\(\.student-portal-page, \.admin-portal-page\) \.new-word-entry-definition > section > strong[\s\S]*?color:\s*#000000 !important/)
  assert.match(sharedPortalTheme, /:where\(body\.student-portal-page, body\.admin-portal-page, body\.parent-portal-page\) \.new-word-entry-head\s*\{[\s\S]*?display:\s*flow-root;[\s\S]*?margin-bottom:\s*1rem;/)
  assert.match(sharedPortalTheme, /\.new-word-entry-head > :not\(\.new-word-edit, \.library-admin-flat-edit\)\s*\{[\s\S]*?display:\s*inline;[\s\S]*?vertical-align:\s*text-bottom;/)
  assert.match(sharedPortalTheme, /\.new-word-entry-head strong\s*\{[\s\S]*?font-size:\s*calc\(1\.38rem \+ 2px\);[\s\S]*?overflow-wrap:\s*normal;[\s\S]*?white-space:\s*nowrap;[\s\S]*?word-break:\s*normal;/)
  assert.match(sharedPortalTheme, /\.new-word-entry-head :is\(\.new-word-edit, \.library-admin-flat-edit\)\s*\{[\s\S]*?block-size:\s*36px;[\s\S]*?float:\s*right;[\s\S]*?vertical-align:\s*text-bottom;/)
  assert.match(sharedVocabularyEditor, /function flatEntrySummaryHtml\(entry = \{\}\)/)
  assert.match(sharedVocabularyEditor, /class="library-entry-word"/)
  assert.match(sharedVocabularyEditor, /class="library-entry-pos"/)
  assert.match(sharedPortalTheme, /html\[data-theme="dark"\] \.library-admin-entry summary\s*\{[\s\S]*?background:\s*#212121/)
  assert.match(sharedPortalTheme, /\.library-review-list\s*\{[\s\S]*?background:\s*var\(--portal-surface-panel\)/)
  assert.match(sharedPortalTheme, /\.library-review-item\s*\{[\s\S]*?background:\s*#CDE0FF !important[\s\S]*?color:\s*#173962 !important/)
  assert.match(sharedPortalTheme, /html\[data-theme="dark"\] \.library-review-item\s*\{[\s\S]*?background:\s*#212121 !important[\s\S]*?color:\s*var\(--portal-text\) !important/)
  assert.doesNotMatch(sharedPortalTheme, /\.library-admin-entry summary,\s*\.library-review-list\s*\{[\s\S]*?background:/)
  assert.match(admin, /portal-button-blue-action[\s\S]*data-mw-preview/)
  assert.match(admin, /portal-button-blue-action[\s\S]*data-library-assign/)
  assert.match(admin, /portal-button-blue-action[\s\S]*data-review-assign-merge/)
  assert.match(sharedVocabularyEditor, /portal-button-blue-action vocabulary-mw-fill/)
  assert.match(sharedVocabularyEditor, /portal-button-blue-action portal-button-compact" data-vocabulary-transitivity-check/)
  assert.match(sharedVocabularyEditor, /portal-button-blue-action portal-button-compact" data-vocabulary-transitivity-autofill/)
  assert.doesNotMatch(admin, /portal-button-alt/)
  assert.doesNotMatch(libraryReviewWorkbench, /portal-button-alt/)
  assert.match(libraryReviewWorkbench, /is-different/)
  assert.match(libraryReviewWorkbench, /MutationObserver/)
  assert.match(routes, /const ADMIN_LIBRARY_API_PATH = `\$\{ADMIN_API_PREFIX\}\/library`/)
  assert.match(routes, /checkLibraryEntryVerbTransitivity\(payload\)/)
  assert.match(sharedVocabularyEditor, /data-vocabulary-transitivity-check/)
  assert.match(sharedVocabularyEditor, /data-vocabulary-transitivity-autofill/)
  assert.match(routes, /autoFillLibraryEntryVerbTransitivity\(payload\)/)
  assert.match(libraryReviewWorkbench, /\["verb", pane\.querySelector\('\[data-vocabulary-field="english"\]'\)\?\.value \|\| ""\]/)
  assert.match(libraryReviewWorkbench, /transitivity-autofill/)
  assert.match(libraryReviewWorkbench, /Merriam-Webster complete data/)
  assert.match(admin, /function bindSharedEditorRow\(pane\)/)
  assert.match(admin, /sharedEditorBound === "true"/)
  assert.match(admin, /window\.SIS_VOCABULARY_ESL\?\.sync\(row\)/)
  assert.match(admin, /window\.SIS_VOCABULARY_ESL\?\.bindLookupButtons\(pane\)/)
  assert.match(admin, /window\.SIS_VOCABULARY_ESL\?\.bindDefinitionAutosize\(pane\)/)
  assert.match(sharedVocabularyEditor, /data-vocabulary-mw-details/)
  assert.match(sharedVocabularyEditor, /data-vocabulary-mw-message/)
  assert.match(sharedVocabularyEditor, /preserveSyllabication = false/)
  assert.match(sharedVocabularyEditor, /lookupBound === "true"/)
  assert.match(sharedVocabularyEditor, /const POS = \[[\s\S]*"proper noun"[\s\S]*"numeral"/)
  assert.match(sharedVocabularyEditor, /const hasTools = Boolean\(surface\.querySelector\(/)
  assert.match(libraryReviewWorkbench, /preserveSyllabication: true/)
  assert.match(libraryReviewWorkbench, /const mwEtymology = \(data = \{\}\)/)
  assert.match(libraryReviewWorkbench, /\.\.\.current, \.\.\.nonEmptyMwFields, \.\.\.\(etymology \? \{ etymology \} : \{\}\)/)
  assert.match(libraryReviewWorkbench, /window\.SIS_VOCABULARY_ESL\?\.hydrate\(pane, merged, \{ preserveSyllabication: true \}\)/)
  assert.match(libraryReviewWorkbench, /window\.SIS_VOCABULARY_ESL\?\.hydrate\(pane, data\.entry, \{ preserveSyllabication: true \}\)/)
  assert.match(libraryReviewWorkbench, /data-vocabulary-audio-editor=.{0,20}CSS\.escape\(slot\)/u)
  assert.doesNotMatch(libraryReviewWorkbench, /data-library-applied-audio/)
  assert.match(libraryReviewWorkbench, /input\.dataset\.dictionaryBuilderRelation = key/u)
  assert.match(libraryReviewWorkbench, /relationValue = \(fields\) =>/)
  assert.match(sharedPortalTheme, /dictionary-builder-relation-fields[\s\S]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)/)
  assert.match(admin, /payload\.dictionaryMetadata = \{\s*\.\.\.[\s\S]*audioInputs/u)
  assert.match(admin, /data-vocabulary-audio-field\$="\.path"/u)
  assert.match(libraryReviewWorkbench, /button\.dataset\.libraryAudioKey = controlKey/)
  assert.match(libraryReviewWorkbench, /candidate\.dataset\.libraryPreviewAudio === controlKey/)
  assert.match(libraryReviewWorkbench, /AUDIO_END_ANIMATION_GRACE_MS = 250/)
  assert.match(libraryReviewWorkbench, /window\.setInterval\(\(\) => restartSpeakerAnimation\(image\), ICON_ANIMATION_CYCLE_MS\)/)
  assert.match(libraryReviewWorkbench, /animationEndTimer = window\.setTimeout\(stopAnimationLoop, AUDIO_END_ANIMATION_GRACE_MS\)/)
  assert.match(libraryReviewWorkbench, /reserveInitialSourceTabs\(word\)/)
  assert.match(libraryReviewWorkbench, /sis-dictionary-builder-\$\{provider\}/)
  assert.match(libraryReviewWorkbench, /DICTIONARY_BUILDER_PREVIEW_TIMEOUT_MS|waiting_for_input/u)
  assert.match(sharedVocabularyEditor, /data-vocabulary-definition-audio[\s\S]*audioEditorHtml\("headword"[\s\S]*data-vocabulary-field="definition"/)
  assert.doesNotMatch(sharedVocabularyEditor, /includeAudioFields \? audioEditorHtml\("headword"/)
  assert.match(sharedVocabularyEditor, /data-vocabulary-verb-forms[\s\S]*verbInfinitive[\s\S]*verbV1[\s\S]*verbV2[\s\S]*verbV3[\s\S]*verbV4[\s\S]*verbV5/)
  assert.match(sharedVocabularyEditor, /data-vocabulary-verb-form-layout="INF\|V1\|V2\|V3\|V4\|V5"/)
  assert.match(sharedVocabularyEditor, /data-vocabulary-verb-form-heading="\$\{field\}"[\s\S]*placeholder\.startsWith\("Infinitive"\) \? "INF"/)
  assert.match(sharedVocabularyEditor, /maxlength="50000"/)
  assert.match(sharedVocabularyEditor, /function normalizeSyllabication\(value\)[\s\S]*replace\(\/\\p\{Z\}\+\/gu, " "\)[\s\S]*input\.value = normalizeSyllabication\(input\.value\)/)
  assert.match(sharedVocabularyEditor, /function canonicalizeSyllabication\(value\)[\s\S]*syllabicationVowels/)
  assert.match(adminPortal, /id="newsReviewVocabularySyllabication"[^>]*data-vocabulary-field="syllabication"/)
  assert.match(sharedPortalTheme, /body\.admin-portal-page \.news-vocabulary-row \{[\s\S]*display: grid/)
  assert.match(sharedPortalTheme, /data-vocabulary-lookup="MW"|news-vocabulary-lookup\[data-vocabulary-lookup="MW"\]/)
  assert.match(sharedPortalTheme, /#newsWeekSetModal \.portal-modal-dialog[\s\S]*min\(1080px/)
  assert.match(sharedPortalTheme, /#newsReviewViewerModal \.queue-modal-card[\s\S]*min\(1180px/)
  assert.match(routes, /submitLibraryContribution\(null, normalizeText\(session\?\.username\), payload\)/)
})

test("admin Library Definitions uses the complete shared header", () => {
  assert.match(definitions, /<svg-icon name="theme-moon"[^>]*id="adminThemeToggleIcon"/)
  assert.match(definitions, /class="text-zoom-controls" role="toolbar" aria-label="Global text size controls"/)
  assert.match(definitions, /id="adminTextZoomDownBtn"/)
  assert.match(definitions, /id="adminTextZoomUpBtn"/)
  assert.match(definitions, /id="adminTextZoomResetBtn"/)
  assert.match(definitionsScript, /themeIcon\?\.setAttribute\("name", dark \? "theme-sun" : "theme-moon"\)/)
  assert.match(definitionsScript, /adminTextZoomDownBtn/)
  assert.match(definitionsScript, /adminTextZoomUpBtn/)
  assert.match(definitionsScript, /adminTextZoomResetBtn/)
  assert.match(definitions, /class="panel definitions-toolbar"/)
  assert.match(definitionsCss, /\.definitions-toolbar \{[^}]*position: sticky;[^}]*z-index: 12;/s)
  assert.match(definitionsCss, /\.definitions-toolbar \{[^}]*inset-block-start: 0;/s)
})

test("admin Library editor uses the shared New Words row renderer", () => {
  assert.match(portalScript, /vocabularyEsl\?\.editorRowHtml\(rowUid/)
  assert.match(sharedVocabularyEditor, /function editorRowHtml\(rowUid/)
  for (const token of ["news-vocabulary-row", "news-vocabulary-lookups", "vocabularyDefinition-", "includeMwFill", "includeTransitivityTools", "includeOriginAnalysis", "vocabulary-source-actions", "portal-button-amber-info", "data-vocabulary-origin-analysis", "data-vocabulary-field"]) assert.match(sharedVocabularyEditor, new RegExp(token))
  assert.match(sharedVocabularyEditor, /data-vocabulary-lookup="\$\{key\}"/)
  assert.match(sharedVocabularyEditor, /const sourceMessages = `<div class="vocabulary-source-messages">[\s\S]*?data-vocabulary-dictionary-builder-message/)
  assert.match(sharedVocabularyEditor, /const dictionaryBuilderSourceSession = includeDictionaryBuilder[\s\S]*?data-dictionary-builder-open-sources/)
  assert.match(sharedVocabularyEditor, /const sourceActionButtons = `\$\{dictionaryBuilder\}[\s\S]*?\$\{includeDictionaryBuilder \? transitivityTools : ""\}`/)
  assert.match(sharedVocabularyEditor, /const sourceActions = [\s\S]*?\? `\$\{sourceMessages\}<div class="vocabulary-source-control-layout"><div class="vocabulary-source-actions">\$\{sourceActionButtons\}<\/div>\$\{dictionaryBuilderSourceSession\}/)
  assert.match(sharedVocabularyEditor, /const standaloneTransitivityTools = includeDictionaryBuilder \? "" : transitivityTools/)
  assert.match(sharedPortalTheme, /\.vocabulary-source-control-layout\s*\{[\s\S]*?grid-template-columns:\s*minmax\(280px, 326px\) minmax\(120px, 138px\) minmax\(0, 1fr\)/)
  assert.match(sharedPortalTheme, /\.vocabulary-source-control-layout \.dictionary-builder-source-startup-row\s*\{[\s\S]*?display:\s*contents/)
  assert.match(sharedPortalTheme, /\.vocabulary-source-control-layout \.vocabulary-source-actions \.vocabulary-transitivity-check\s*\{[\s\S]*?display:\s*contents/)
  assert.match(sharedPortalTheme, /\.dictionary-builder-source-leds\s*\{[\s\S]*?border:\s*1px solid var\(--portal-border\)[\s\S]*?min-height:\s*52px/)
  assert.match(sharedPortalTheme, /\.dictionary-builder-source-leds\s*\{[^}]*flex-wrap:\s*wrap[^}]*min-height:\s*52px[^}]*overflow:\s*hidden/)
  assert.doesNotMatch(sharedPortalTheme, /\.dictionary-builder-source-leds\s*\{[^}]*overflow-x:\s*auto/)
  assert.match(sharedPortalTheme, /\.dictionary-builder-source-led\s*\{[\s\S]*?flex:\s*0 0 48px[\s\S]*?height:\s*48px[\s\S]*?width:\s*48px/)
  assert.match(sharedPortalTheme, /\.dictionary-builder-source-led-legend\s*\{[\s\S]*?font-size:\s*\.82rem/)
  assert.match(sharedVocabularyEditor, /data-vocabulary-dictionary-builder/)
  assert.match(sharedVocabularyEditor, /data-vocabulary-dictionary-builder title="Build one availability-aware, source-attributed Dictionary preview before applying selected data\." aria-label="Open Dictionary Builder definition preview">Definition<\/button>/)
  assert.match(sharedVocabularyEditor, /\["LD", "OA", "OB", "BR", "MW", "AP", "ET", "WK", "CA", "TH", "WH", "GT"\]/)
  assert.doesNotMatch(sharedVocabularyEditor, /data-dictionary-builder-source-matrix/)
  assert.doesNotMatch(admin, /lookupButtons: \[\]/)
  assert.match(sharedVocabularyEditor, /Britannica Dictionary/)
  assert.match(routes, /ADMIN_LIBRARY_ORIGIN_ANALYSIS_PATH_RE/)
  assert.match(libraryReviewWorkbench, /Origin review is ready\. No entry fields were changed\./)
  assert.match(sharedPortalTheme, /body\.admin-portal-page \.vocabulary-source-actions\s*\{[\s\S]*display:\s*flex[\s\S]*gap:\s*var\(--portal-button-gap\)/)
  assert.match(sharedPortalTheme, /body\.admin-portal-page \.vocabulary-transitivity-check\s*\{[\s\S]*display:\s*flex[\s\S]*gap:\s*var\(--portal-button-gap\)/)
  assert.match(sharedVocabularyEditor, /data-vocabulary-transitivity-check[\s\S]*data-vocabulary-transitivity-autofill[\s\S]*data-vocabulary-transitivity-message/)
  for (const [label, radius] of [["LD", "var\\(--radius-2\\) 0 0 0"], ["OB", "0 var\\(--radius-2\\) 0 0"], ["TH", "0 0 0 var\\(--radius-2\\)"], ["GT", "0 0 var\\(--radius-2\\) 0"]]) {
    assert.match(sharedPortalTheme, new RegExp(`data-vocabulary-lookup="${label}"\\]\\s*\\{[\\s\\S]*?border-radius:\\s*${radius}`))
  }
})

test("admin verb editor keeps headword audio on row two and six exact verb-form columns", () => {
  assert.match(sharedVocabularyEditor, /data-vocabulary-definition-audio[\s\S]*audioEditorHtml\("headword", "Headword", uid\)/)
  assert.match(sharedVocabularyEditor, /data-vocabulary-definition-audio[\s\S]*data-vocabulary-field="definition"/)
  assert.match(sharedVocabularyEditor, /data-vocabulary-verb-form-layout="INF\|V1\|V2\|V3\|V4\|V5"/)
  assert.match(sharedVocabularyEditor, /data-vocabulary-verb-form-heading="\$\{field\}"/)
  assert.match(sharedVocabularyEditor, /vocabulary-verb-form-editor[\s\S]*vocabulary-audio-editor/)
  assert.match(sharedPortalTheme, /\.news-vocabulary-definition-row > \.vocabulary-definition-audio[\s\S]*grid-column: 2/)
  assert.match(sharedPortalTheme, /body\.admin-portal-page \.vocabulary-audio-editor[\s\S]*grid-template-columns: minmax\(0, 1fr\) max-content/u)
  assert.match(sharedPortalTheme, /a\.library-audio-play[\s\S]*background: transparent[\s\S]*border: 0[\s\S]*inline-size: 48px/u)
  assert.match(sharedPortalTheme, /\.vocabulary-verb-forms\.has-audio-fields\s*\{[\s\S]*grid-template-columns: repeat\(6, minmax\(0, 1fr\)/)
  assert.doesNotMatch(sharedPortalTheme, /\.vocabulary-verb-form-editor \.vocabulary-audio-editor\s*\{[^}]*display: contents/)
})

test("every shared vocabulary editor preserves typed stress case until save", () => {
  const listeners = []
  const context = { window: {}, document: { addEventListener: (type, handler) => listeners.push([type, handler]) } }
  vm.runInNewContext(sharedVocabularyEditor, context)
  const input = {
    value: "de-VO-ted",
    matches(selector) {
      return selector === '[data-vocabulary-field="syllabication"]'
    },
  }
  listeners.find(([type]) => type === "input")[1]({ target: input })
  assert.equal(input.value, "de-VO-ted")
  assert.equal(context.window.SIS_VOCABULARY_ESL.normalizeSyllabication("com-MEND-ed"), "com-MEND-ed")
  assert.equal(context.window.SIS_VOCABULARY_ESL.normalizeSyllabication("con-GRÉS-sion-al"), "con-GRÉS-sion-al")
  assert.equal(context.window.SIS_VOCABULARY_ESL.canonicalizeSyllabication("com-MEND-ed"), "com-ménd-ed")
  assert.equal(context.window.SIS_VOCABULARY_ESL.canonicalizeSyllabication("con-GRÉS-sion-al"), "con-GRÉS-sion-al")
  assert.match(adminPortal, /newsReviewVocabularySyllabication[\s\S]*data-vocabulary-field="syllabication"/)
})

test("noun subtype guards keep the shared editor matrix valid", () => {
  const dom = new JSDOM("<!doctype html><body></body>")
  const context = { window: dom.window, document: dom.window.document, console }
  vm.runInNewContext(sharedVocabularyEditor, context)
  const row = dom.window.document.createElement("div")
  row.innerHTML = context.window.SIS_VOCABULARY_ESL.editorRowHtml("noun-guard")
  dom.window.document.body.append(row.firstElementChild)
  const editor = dom.window.document.body.firstElementChild
  const field = (name) => editor.querySelector(`[data-vocabulary-esl-field="${name}"]`)
  const set = (name, value) => {
    const input = field(name)
    input.value = value
    context.window.SIS_VOCABULARY_ESL.sync(editor)
  }
  const optionFor = (name, value) => [...field(name).options].find((option) => option.value === value)

  editor.querySelector('[data-vocabulary-field="partOfSpeech"]').value = "noun"
  context.window.SIS_VOCABULARY_ESL.sync(editor)
  set("countability", "uncountable")
  assert.equal(field("grammaticalNumber").value, "singular")
  assert.equal(optionFor("grammaticalNumber", "plural").disabled, true)
  assert.equal(optionFor("grammaticalNumber", "singular_and_plural").disabled, true)
  assert.equal(optionFor("primaryClassification", "proper").disabled, true)
  assert.equal(optionFor("primaryClassification", "collective").disabled, true)

  set("countability", "countable")
  set("physicalQuality", "abstract")
  assert.equal(optionFor("primaryClassification", "proper").disabled, true)
  assert.equal(optionFor("primaryClassification", "collective").disabled, true)
  assert.equal(optionFor("primaryClassification", "compound").disabled, false)

  set("physicalQuality", "material")
  assert.equal(field("materialUsage").value, "mass")
  assert.equal(field("countability").value, "uncountable")
  assert.equal(optionFor("grammaticalNumber", "plural").disabled, true)
  assert.equal(optionFor("primaryClassification", "compound").disabled, true)
  set("materialUsage", "variety")
  assert.equal(field("countability").value, "countable")
  assert.equal(field("grammaticalNumber").value, "plural")

  set("physicalQuality", "concrete")
  set("primaryClassification", "proper")
  assert.equal(field("grammaticalNumber").value, "singular")
  assert.equal(optionFor("grammaticalNumber", "plural").disabled, true)
  field("properNounVariantShift").checked = true
  context.window.SIS_VOCABULARY_ESL.sync(editor)
  assert.equal(optionFor("grammaticalNumber", "plural").disabled, false)

  set("countability", "countable_and_uncountable")
  assert.equal(field("grammaticalNumber").value, "singular_and_plural")
  assert.equal(optionFor("grammaticalNumber", "singular").disabled, false)
  assert.equal(optionFor("grammaticalNumber", "plural").disabled, true)
  assert.ok(field("dualCountabilityUsage"))
})

test("all Library and vocabulary editor surfaces resync every shared POS field", () => {
  const currentSelector = /\[data-vocabulary-field="partOfSpeech"\], \[data-vocabulary-esl-field\]/g
  for (const [name, source] of [["student Library", student], ["admin Library", admin], ["student portal script", portalScript]]) {
    assert.ok((source.match(currentSelector) || []).length > 0, `${name} must resync shared fields`)
    assert.doesNotMatch(source, /\[data-vocabulary-field="partOfSpeech"\], \[data-vocabulary-esl-field="grammarFamily"\], \[data-vocabulary-esl-field="grammarSubtype"\]/, `${name} retains the narrow POS-only resync guard`)
  }
  assert.doesNotMatch(studentPortal, /\[data-vocabulary-field="partOfSpeech"\], \[data-vocabulary-esl-field="grammarFamily"\], \[data-vocabulary-esl-field="grammarSubtype"\]/)
  for (const field of ["physicalQuality", "grammaticalNumber", "primaryClassification", "materialUsage", "properNounVariantShift", "dualCountabilityUsage"]) {
    assert.match(admin, new RegExp(`\\"${field}\\"`), `admin Library must keep ${field} in the shared editor`)
  }
})

test("admin Library edits remain approved and use the approved-edit revision action", () => {
  assert.match(libraryCorpus, /data: \{ \.\.\.data, reviewStatus: "approved", lastEditedByName: clamp\(actor\.name\) \}/)
  assert.match(libraryCorpus, /writeRevision\(tx, updated, "approved_edit", actor\.name, actor\.role \|\| "admin"\)/)
  assert.match(libraryCorpus, /export function selectReviewQueueRepresentatives\(rows = \[\]\)/)
  assert.match(libraryCorpus, /const queueContributions = selectReviewQueueRepresentatives\(contributions\)/)
})

test("Library saves canonicalize stress after the editor preserves typed capitalization", () => {
  assert.match(libraryCorpus, /import \{[^}]*normalizeVocabularySyllabication[^}]*vocabularyEnglishCapitalizationError[^}]*\} from "\.\/vocabulary-syllabication\.mjs"/)
  assert.match(libraryCorpus, /syllabication: normalizeVocabularySyllabication\(value\.syllabication\)/)
  assert.match(libraryCorpus, /syllabication: normalizeVocabularySyllabication\(rawEntry\.syllabication\)/)
  assert.match(admin, /field === "syllabication"\) value = window\.SIS_VOCABULARY_ESL\.canonicalizeSyllabication\(value\)/)
  assert.match(student, /readEditorEntry\(row, entry\)/)
  assert.match(sharedVocabularyEditor, /syllabication: canonicalizeSyllabication\(fieldValue\("syllabication"\)\?\.value \|\| ""\)/)
})

test("all standalone admin navigation shells expose the Library child menu", () => {
  for (const [name, html] of standaloneAdminNavs) {
    assert.match(html, /data-menu-group="admin"[\s\S]*data-menu-group="library"/i, name)
    assert.match(html, /data-library-nav="library"[\s\S]*data-library-nav="manage"[\s\S]*data-library-nav="engagement"/i, name)
    assert.match(html, /href="\/admin\/library"/i, name)
    assert.match(html, /href="\/admin\/library\/manage"/i, name)
    assert.match(html, /href="\/admin\/library\/engagement"/i, name)
  }
})

test("flattened vocabulary preserves New Words geometry and formats safe definition markup", () => {
  const context = { window: {}, document: {} }
  vm.runInNewContext(sharedVocabularyEditor, context)
  const html = context.window.SIS_VOCABULARY_ESL.flatEntryHtml({
    english: "sample",
    partOfSpeech: "noun",
    syllabication: "sam-ple",
    vietnamese: "mẫu",
    definition: "A **bold** line\n\n1. *First*\n2. [u]Second[/u]\n- Third",
  })
  assert.match(html, /class="[^"]*\bnew-word-entry\b/)
  assert.match(html, /class="new-word-entry-definition"/)
  assert.match(html, /A <strong>bold<\/strong> line/)
  assert.match(html, /<ol><li><em>First<\/em><\/li><li><u>Second<\/u><\/li><\/ol>/)
  assert.match(html, /<ul><li>Third<\/li><\/ul>/)
  const flattenedChairDefinitions = context.window.SIS_VOCABULARY_ESL.definitionHtml(
    "1. to preside as chairperson of chaired a commission\n\n1. to install in office\n\n1. to carry on the shoulders in acclaim We chaired you through the market-place …",
  )
  assert.equal((flattenedChairDefinitions.match(/<ol>/gu) || []).length, 1)
  assert.equal((flattenedChairDefinitions.match(/<li>/gu) || []).length, 3)
  assert.match(flattenedChairDefinitions, /to preside as chairperson[\s\S]*to install in office[\s\S]*to carry on the shoulders/)
  const compositeNumberingHtml = context.window.SIS_VOCABULARY_ESL.definitionHtml(
    "2b. *[+ object], [more exhausted; most exhausted], [more exhausting; most exhausting]* — to try all of (something)\n\n- They've exhausted (all) the possibilities. [=they've tried everything they can]\n\n1. *[+ object], [more exhausted; most exhausted], [more exhausting; most exhausting]* — to consider or talk about (a subject) thoroughly or completely\n    - He can talk about baseball for hours and still feel that he hasn't exhausted the subject/topic.\n\n1) *[more exhausted; most exhausted]*\n    - The children were exhausted after their day at the beach.",
  )
  assert.match(compositeNumberingHtml, /<ol><li data-definition-marker="2b\."[\s\S]*to try all of \(something\)/)
  assert.match(compositeNumberingHtml, /<ol><li>.*to consider or talk about \(a subject\)[\s\S]*<\/ol><ol><li data-definition-marker="1\."/)
  assert.doesNotMatch(compositeNumberingHtml, /<p>2b\./)
  assert.equal(context.window.SIS_VOCABULARY_ESL.definitionHtml("A\nB"), "<p>A<br>B</p>")
  const synonymsAntonymsTable = context.window.SIS_VOCABULARY_ESL.definitionHtml("| **Synonyms** | **Antonyms** |\n|--------------|--------------|\n| praise | criticize |\n| applaud |  |")
  assert.equal(synonymsAntonymsTable, '<div class="definition-markdown-table-wrap"><table class="definition-markdown-table"><thead><tr><th><strong>Synonyms</strong></th><th><strong>Antonyms</strong></th></tr></thead><tbody><tr><td>praise</td><td>criticize</td></tr><tr><td>applaud</td><td></td></tr></tbody></table></div>')
  assert.equal(
    context.window.SIS_VOCABULARY_ESL.definitionHtml("**First known use:** 12th century\n\n**Etymology:** mid-12c., a wondrous work of God"),
    "<p><strong>First known use</strong><br>12th century</p><p><strong>Etymology</strong><br>mid-12c., a wondrous work of God</p>",
  )
  assert.equal(context.window.SIS_VOCABULARY_ESL.normalizeDefinitionText("A\r\n\r\nB\n"), "A\n\nB\n")
  assert.equal(context.window.SIS_VOCABULARY_ESL.definitionHtml("A\n\n- B"), "<p>A</p><ul><li>B</li></ul>")
  const nestedExampleHtml = context.window.SIS_VOCABULARY_ESL.definitionHtml(
    "1. a group or set of 10\n    - It isn't to be done in a day of course, nor yet in a century, nor in a decade of centuries.\n\nsuch as",
  )
  assert.match(nestedExampleHtml, /<ol><li>a group or set of 10<ul><li>It isn&#39;t to be done in a day of course, nor yet in a century, nor in a decade of centuries\.<\/li><\/ul><\/li><\/ol><p>such as<\/p>/)
  const ldoceDictionaryHtml = context.window.SIS_VOCABULARY_ESL.definitionHtml(
    "1. *transitive*, CHAIR — to preside over a meeting\n    - She chaired the meeting.\n2. *intransitive*, CHAIR — to act as chairperson\n    - He agreed to chair.",
  )
  assert.match(ldoceDictionaryHtml, /<ol><li><em>transitive<\/em>, CHAIR — to preside over a meeting<ul><li>She chaired the meeting\.<\/li><\/ul><\/li><li><em>intransitive<\/em>, CHAIR — to act as chairperson<ul><li>He agreed to chair\.<\/li><\/ul><\/li><\/ol>/)
  const preferredHtml = context.window.SIS_VOCABULARY_ESL.definitionHtml(definitionSpacingSample)
  assert.match(preferredHtml, /<ol><li>to resound with echoes<\/li><li>to produce an echo<ol type="a">/)
  assert.match(preferredHtml, /<ol type="a"><li>repeat, imitate<ul><li>children echoing their teacher&#39;s words<\/li><\/ul>/)
  assert.match(preferredHtml, /<strong>Etymology<\/strong>/)
  assert.match(context.window.SIS_VOCABULARY_ESL.flatEntryHtml({ partOfSpeech: "noun", definition: "**Etymology**\nFrom Latin\n\n**Works Cited**\n- Source" }), /new-word-entry-etymology/)
  assert.match(
    context.window.SIS_VOCABULARY_ESL.flatEntryHtml({ partOfSpeech: "noun", etymologyType: "borrowed", etymology: "1530s, from Latin exhaurire" }),
    /<section class="new-word-entry-etymology"><strong>Etymology<\/strong><div><p><em>borrowed\/loanword<\/em>; 1530s, from Latin exhaurire<\/p><\/div><\/section>/,
  )
  assert.match(
    context.window.SIS_VOCABULARY_ESL.flatEntryHtml({ partOfSpeech: "noun", definition: "**First known use:** 12th century\n\n**Etymology:** From Latin" }),
    /<section class="new-word-entry-first-use"><strong>First known use<\/strong><div><p>12th century<\/p><\/div><\/section><section class="new-word-entry-etymology"><strong>Etymology<\/strong><div><p>From Latin<\/p><\/div><\/section>/,
  )
  const preferredEntryHtml = context.window.SIS_VOCABULARY_ESL.flatEntryHtml({
    partOfSpeech: "verb",
    definition: definitionSpacingSample,
    originReferences: [{ citation: "Online Etymology Dictionary. (n.d.). *echo*. Retrieved 2026-08-15, from https://www.etymonline.com/search?q=echo" }],
  })
  assert.equal((preferredEntryHtml.match(/<li>Online Etymology Dictionary/g) || []).length, 1)
  assert.match(sharedVocabularyEditor, /Ctrl\+B bold.*Ctrl\+I italic.*Ctrl\+U underline/)
  assert.match(definitionDocumentation, /Press Shift\+Enter to make a plain line break without automatic list continuation/)
  assert.match(definitionDocumentation, /type `- ` .*unordered list/)
  assert.match(sharedPortalTheme, /\.new-word-entry-definition \{[\s\S]*display: flow-root;[\s\S]*white-space: normal;/)
  assert.match(sharedPortalTheme, /\.new-word-entry-definition li \{[\s\S]*margin-block: var\(--portal-definition-item-gap\);/)
  assert.match(sharedPortalTheme, /\.new-word-entry-definition > section > strong \{[\s\S]*margin-block-end: var\(--portal-definition-item-gap\);/)
  assert.doesNotMatch(html, /<script|onerror=|javascript:/i)
})

test("definition keyboard rules preserve new lines and support ordered and unordered lists", () => {
  const dom = new JSDOM("<!doctype html><body></body>")
  const context = {
    window: dom.window,
    document: dom.window.document,
    console,
    Event: dom.window.Event,
    HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
  }
  vm.runInNewContext(sharedVocabularyEditor, context)
  const textarea = dom.window.document.createElement("textarea")
  textarea.setAttribute("data-vocabulary-field", "definition")
  dom.window.document.body.append(textarea)

  textarea.value = "1. first"
  textarea.selectionStart = textarea.selectionEnd = textarea.value.length
  const orderedEnter = new dom.window.KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Enter" })
  textarea.dispatchEvent(orderedEnter)
  assert.equal(orderedEnter.defaultPrevented, true)
  assert.equal(textarea.value, "1. first\n2. ")

  textarea.value = "inline text"
  textarea.selectionStart = textarea.selectionEnd = textarea.value.length
  const shiftEnter = new dom.window.KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Enter", shiftKey: true })
  textarea.dispatchEvent(shiftEnter)
  assert.equal(shiftEnter.defaultPrevented, false)
  assert.match(context.window.SIS_VOCABULARY_ESL.definitionHtml("inline text\n- list item"), /<p>inline text<\/p><ul><li>list item<\/li><\/ul>/)
  assert.equal(context.window.SIS_VOCABULARY_ESL.normalizeDefinitionText("inline\r\n\nlist\n"), "inline\n\nlist\n")
})

test("definition paste preserves clipboard emphasis, lists, indentation, and paragraph breaks", () => {
  const dom = new JSDOM("<!doctype html><body></body>")
  const context = {
    window: dom.window,
    document: dom.window.document,
    console,
    Event: dom.window.Event,
    HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
  }
  vm.runInNewContext(sharedVocabularyEditor, context)
  const textarea = dom.window.document.createElement("textarea")
  textarea.setAttribute("data-vocabulary-field", "definition")
  dom.window.document.body.append(textarea)
  textarea.value = "Existing\n"
  textarea.selectionStart = textarea.selectionEnd = textarea.value.length
  const paste = new dom.window.Event("paste", { bubbles: true, cancelable: true })
  Object.defineProperty(paste, "clipboardData", {
    value: {
      getData(type) {
        if (type === "text/html") return "<p><strong>bold</strong> and <em>italic</em></p><p>next</p><ul><li>one<ul><li><u>nested</u></li></ul></li></ul><ol><li>first</li><li>second</li></ol>"
        if (type === "text/plain") return "bold and italic\nnext\none\n  nested\nfirst\nsecond"
        return ""
      },
    },
  })
  textarea.dispatchEvent(paste)
  assert.equal(paste.defaultPrevented, true)
  assert.equal(textarea.value, "Existing\n**bold** and *italic*\n\nnext\n\n- one\n    - [u]nested[/u]\n\n1. first\n2. second")
  assert.equal(
    context.window.SIS_VOCABULARY_ESL.htmlToDefinitionText('<p><span style="font-weight:700">styled</span></p><ol type="a"><li>alpha</li><li>beta</li></ol>'),
    "**styled**\n\na. alpha\nb. beta",
  )
  assert.equal(context.window.SIS_VOCABULARY_ESL.htmlToDefinitionText("", "A\r\n\r\nB\n"), "A\n\nB\n")
})

test("student New Words definition paste survives propagation stops and keeps formatting", () => {
  const dom = new JSDOM("<!doctype html><body></body>")
  dom.window.document.addEventListener("paste", (event) => event.stopImmediatePropagation(), true)
  const context = {
    window: dom.window,
    document: dom.window.document,
    console,
    Event: dom.window.Event,
    HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
  }
  vm.runInNewContext(sharedVocabularyEditor, context)
  const row = dom.window.document.createElement("div")
  row.innerHTML = context.window.SIS_VOCABULARY_ESL.editorRowHtml("student-new-word-0", { index: 0, removable: true })
  dom.window.document.body.append(row)
  const textareas = [...row.querySelectorAll('[data-vocabulary-field="definition"]')]
  assert.equal(textareas.length, 1, "the student New Words editor row includes its definition field")

  for (const textarea of textareas) {
    textarea.addEventListener("paste", (event) => event.stopPropagation())
    const paste = new dom.window.Event("paste", { bubbles: true, cancelable: true })
    Object.defineProperty(paste, "clipboardData", {
      value: {
        getData(type) {
          if (type === "text/html") return "<p>A <strong>bold</strong> and <em>italic</em> definition.</p>"
          if (type === "text/plain") return "A bold and italic definition."
          return ""
        },
      },
    })
    textarea.dispatchEvent(paste)

    assert.equal(paste.defaultPrevented, true)
    assert.equal(textarea.value, "A **bold** and *italic* definition.")
    assert.match(context.window.SIS_VOCABULARY_ESL.definitionHtml(textarea.value), /<strong>bold<\/strong> and <em>italic<\/em>/u)
  }
})

test("unheaded Etymonline prose after Stems is restored to the documented section order", () => {
  const context = { window: {}, document: {} }
  vm.runInNewContext(sharedVocabularyEditor, context)
  const html = context.window.SIS_VOCABULARY_ESL.flatEntryHtml({
    english: "wildfire",
    partOfSpeech: "noun",
    definition: "**First known use:** 12th century\n\n**Stems:**\n- wildfire\n- wildfires\n\nlate Old English *wilde fyr* \"destructive fire, raging conflagration\" (perhaps originally one caused by lightning); also \"erysipelas, spreading skin disease;\" see wild (adj.) + fire (n.).",
  })
  const order = ["new-word-entry-stems", "new-word-entry-first-use", "new-word-entry-etymology"].map((className) => html.indexOf(`class="${className}"`))
  assert.ok(order.every((index) => index >= 0), "all restored definition sections must render")
  assert.ok(order[0] < order[1] && order[1] < order[2], "Stems must precede First known use, then Etymology")
  assert.match(html, /<section class="new-word-entry-etymology">[\s\S]*late Old English <em>wilde fyr<\/em>[\s\S]*<\/section>/)
  assert.doesNotMatch(html, /new-word-entry-stems[\s\S]*late Old English \*wilde fyr\*/)
  const inserted = context.window.SIS_VOCABULARY_ESL.insertEtymologyDeterministically(
    "**First known use:** 12th century\n\n**Stems:**\n- wildfire\n- wildfires\n\nlate Old English *wilde fyr*",
    "from Old French via Latin",
  )
  assert.ok(inserted.indexOf("**First known use**") < inserted.indexOf("**Etymology**"))
  assert.ok(inserted.indexOf("**Etymology**") < inserted.indexOf("**Stems:**"))
  assert.doesNotMatch(inserted, /\*\*(?:First known use|Etymology):\*\*/)
  const insertedBeforeWorksCited = context.window.SIS_VOCABULARY_ESL.insertEtymologyDeterministically(
    "A definition paragraph.\n\n**Works Cited:**\n- Source",
    "from Middle English",
  )
  assert.match(insertedBeforeWorksCited, /\*\*Etymology\*\*\nfrom Middle English/)
  assert.ok(insertedBeforeWorksCited.indexOf("**Etymology**") < insertedBeforeWorksCited.indexOf("**Works Cited:**"))
  const insertedIntoBlankDefinition = context.window.SIS_VOCABULARY_ESL.insertEtymologyDeterministically(
    "",
    "from Middle English",
  )
  assert.equal(insertedIntoBlankDefinition, "**Etymology**\nfrom Middle English")
  const insertedIntoPlainDefinition = context.window.SIS_VOCABULARY_ESL.insertEtymologyDeterministically(
    "A definition paragraph.",
    "from Middle English",
  )
  assert.match(insertedIntoPlainDefinition, /A definition paragraph\.\n\n\*\*Etymology\*\*\nfrom Middle English/)
  const existingUnheadedEtymology = context.window.SIS_VOCABULARY_ESL.insertEtymologyDeterministically(
    "A definition from Middle English",
    "from Middle English",
  )
  assert.equal((existingUnheadedEtymology.match(/\*\*Etymology\*\*/gu) || []).length, 1)
  const verbHtml = context.window.SIS_VOCABULARY_ESL.flatEntryHtml({
    english: "threaten",
    partOfSpeech: "verb",
    definition: "**First known use:** 13th century\n\n**Etymology:** from Old French\n\n**Stems:**\n- threaten\n\n**Works Cited:**\n- Source",
    verbInfinitive: "to threaten",
    verbV1: "threaten",
    verbV2: "threatened",
    verbV3: "threatened",
    verbV4: "threatening",
    verbV5: "threatens",
  })
  const verbOrder = ["vocabulary-verb-forms-display", "new-word-entry-stems", "new-word-entry-first-use", "new-word-entry-etymology", "vocabulary-origin-references"].map((className) => verbHtml.indexOf(`class="${className}"`))
  assert.ok(verbOrder.every((index) => index >= 0), "verb entry sections must render")
  assert.ok(verbOrder.every((index, position) => position === 0 || verbOrder[position - 1] < index), "verb entry sections must follow the documented order")
})

test("flattened vocabulary keeps the established header format for every POS", () => {
  const context = { window: {}, document: {} }
  vm.runInNewContext(sharedVocabularyEditor, context)
  const cases = [
    [{ english: "threaten", partOfSpeech: "verb", syllabication: "thréat-en", vietnamese: "hăm dọa", displayVerbForm: "v1", verbRegularity: "regular", grammarFamily: "action", verbTransitivity: "ambitransitive" }, "threaten.*?thréat-en.*?verb.*?V1.*?\\|.*?vi: hăm dọa.*?\\|.*?regular, action, ambitransitive"],
    [{ english: "decade", partOfSpeech: "noun", syllabication: "déc-ade", vietnamese: "thập kỷ", countability: "countable", physicalQuality: "abstract", grammaticalNumber: "singular", primaryClassification: "common" }, "decade.*?déc-ade.*?noun.*?countable.*?\\|.*?vi: thập kỷ.*?\\|.*?abstract, singular, common"],
    [{ english: "language", partOfSpeech: "noun", syllabication: "lán-guage", vietnamese: "ngôn ngữ", countability: "countable", nounNumber: "singular", nounType: "common" }, "language.*?lán-guage.*?noun.*?countable.*?\\|.*?vi: ngôn ngữ.*?\\|.*?singular, common"],
    [{ english: "funny", partOfSpeech: "adjective", syllabication: "fún-ny", vietnamese: "buồn cười" }, "funny.*?fún-ny.*?adjective.*?\\|.*?vi: buồn cười.*?\\|"],
    [{ english: "however", partOfSpeech: "conjunction", syllabication: "how-év-er", vietnamese: "nhung", grammarSubtype: "subordinate" }, "however.*?how-év-er.*?conjunction.*?subordinate.*?\\|.*?vi: nhung.*?\\|"],
    [{ english: "quickly", partOfSpeech: "adverb", syllabication: "quick-ly", vietnamese: "nhanh", grammarSubtype: "manner", grammarNumber: "singular" }, "quickly.*?quick-ly.*?adverb.*?manner.*?\\|.*?vi: nhanh.*?\\|.*?singular"],
    [{ english: "under", partOfSpeech: "preposition", syllabication: "un-der", vietnamese: "dưới", grammarSubtype: "simple" }, "under.*?un-der.*?preposition.*?simple.*?\\|.*?vi: dưới.*?\\|"],
    [{ english: "the", partOfSpeech: "determiner", syllabication: "the", vietnamese: "cái", grammarFamily: "articles", grammarNumber: "singular" }, "the.*?the.*?determiner.*?articles.*?\\|.*?vi: cái.*?\\|.*?singular"],
    [{ english: "she", partOfSpeech: "pronoun", syllabication: "she", vietnamese: "cô ấy", grammarFamily: "personal", grammarSubtype: "subject", grammarNumber: "singular" }, "she.*?she.*?pronoun.*?personal.*?\\|.*?vi: cô ấy.*?\\|.*?subject, singular"],
    [{ english: "wow", partOfSpeech: "interjection", syllabication: "wow", vietnamese: "ồ", grammarSubtype: "emphatic" }, "wow.*?wow.*?interjection.*?emphatic.*?\\|.*?vi: ồ.*?\\|"],
    [{ english: "three", partOfSpeech: "numeral", syllabication: "three", vietnamese: "ba" }, "three.*?three.*?numeral.*?\\|.*?vi: ba.*?\\|"],
    [{ english: "break down", partOfSpeech: "phrase", syllabication: "break-down", vietnamese: "suy sụp", grammarFamily: "verbal phrases", grammarSubtype: "phrasal" }, "break down.*?break-down.*?phrase.*?verbal phrases.*?\\|.*?vi: suy sụp.*?\\|.*?phrasal"],
    [{ english: "break a leg", partOfSpeech: "idiom", syllabication: "break-a-leg", vietnamese: "chúc may mắn", grammarSubtype: "pure idioms" }, "break a leg.*?break-a-leg.*?idiom.*?pure idioms.*?\\|.*?vi: chúc may mắn.*?\\|"],
    [{ english: "because", partOfSpeech: "clause", syllabication: "be-cause", vietnamese: "bởi vì", grammarSubtype: "dependent" }, "because.*?be-cause.*?clause.*?dependent.*?\\|.*?vi: bởi vì.*?\\|"],
    [{ english: "London", partOfSpeech: "proper noun", syllabication: "Lon-don", vietnamese: "Luân Đôn", countability: "countable", physicalQuality: "concrete", grammaticalNumber: "singular", primaryClassification: "proper" }, "London.*?Lon-don.*?proper noun.*?countable.*?\\|.*?vi: Luân Đôn.*?\\|.*?concrete, singular, proper"],
  ]
  for (const [entry, pattern] of cases) {
    const html = context.window.SIS_VOCABULARY_ESL.flatEntryHtml(entry)
    assert.match(html, new RegExp(pattern, "s"), entry.partOfSpeech)
    assert.match(context.window.SIS_VOCABULARY_ESL.flatEntrySummaryText(entry), new RegExp(pattern, "s"), `${entry.partOfSpeech} summary`)
    const summaryHtml = context.window.SIS_VOCABULARY_ESL.flatEntrySummaryHtml(entry)
    assert.match(summaryHtml, /class="library-entry-word"/)
    assert.match(summaryHtml, /class="library-entry-pos"/)
    assert.match(summaryHtml, new RegExp(`${entry.english}[\\s\\S]*${entry.partOfSpeech}`), `${entry.partOfSpeech} summary HTML`)
    assert.equal((html.match(/class="vocabulary-flat-entry-separator"/g) || []).length, 2, entry.partOfSpeech)
  }
})

test("rendered verb forms retain saved local audio controls idempotently", () => {
  const context = { window: {}, document: {} }
  vm.runInNewContext(sharedVocabularyEditor, context)
  const entry = {
    english: "go",
    partOfSpeech: "verb",
    definition: "to move\n\n**Verb Forms**\nINF: to go\nV1: go\nV2: went\nV3: gone\nV4: going\nV5: goes",
    verbInfinitive: "to go",
    verbV1: "go",
    verbV2: "went",
    verbV3: "gone",
    verbV4: "going",
    verbV5: "goes",
    dictionaryMetadata: { audioInputs: { verbV2: { path: "/api/admin/library/media/media-v2" } } },
  }
  const html = context.window.SIS_VOCABULARY_ESL.flatEntryHtml(entry)
  assert.match(html, /V2<\/strong>: went <a class="library-audio-play"[\s\S]*data-library-audio-key="verbV2:us"[\s\S]*\/api\/admin\/library\/media\/media-v2/u)
  assert.equal((html.match(/data-library-audio-key="verbV2:us"/gu) || []).length, 1)
  assert.equal(context.window.SIS_VOCABULARY_ESL.flatEntryHtml(entry), html)
})

test("rendered entries repair marked heading, spacing, and etymology formatting", () => {
  const context = { window: {}, document: {} }
  vm.runInNewContext(sharedVocabularyEditor, context)
  const entry = {
    english: "retreat",
    partOfSpeech: "verb",
    definition: "to move back\n\n**Stems**\n- retreat\n\n*Examples of retreat in a Sentence**\n- The forces are now in (full) retreat.\n\n**First known use**\n15th century\n\n**Origin path**\nOld French → Latin → English\n\n**Etymology**\n<hr>\n\nFrom Old French via Latin.\n\nFrom Old French via Latin.",
    etymology: "From Old French via Latin.",
    verbInfinitive: "to retreat",
  }
  const html = context.window.SIS_VOCABULARY_ESL.flatEntryHtml(entry)
  assert.match(html, /<section class="new-word-entry-examples"><strong>Examples of retreat in a Sentence<\/strong>/u)
  assert.match(html, /new-word-entry-examples[\s\S]*<ul><li>The forces are now in \(full\) retreat\.<\/li><\/ul>/u)
  const etymologySection = html.match(/<section class="new-word-entry-etymology">[\s\S]*?<\/section>/u)?.[0] || ""
  assert.equal((etymologySection.match(/From Old French via Latin\./gu) || []).length, 1)
  assert.doesNotMatch(html, /new-word-entry-etymology"><strong>Etymology<\/strong><div><hr/u)
  assert.equal(context.window.SIS_VOCABULARY_ESL.flatEntryHtml(entry), html)
})

test("flattened headers ignore object metadata and keep noun traits together", () => {
  const context = { window: {}, document: {} }
  vm.runInNewContext(sharedVocabularyEditor, context)
  const html = context.window.SIS_VOCABULARY_ESL.flatEntryHtml({
    english: "Accountable.",
    partOfSpeech: "noun",
    syllabication: "ac-COUNT-a-ble",
    vietnamese: "chịu trách nhiệm",
    primaryClassification: {},
    physicalQuality: "abstract",
    grammaticalNumber: "singular",
    countability: "countable",
  })
  assert.doesNotMatch(html, /\[object Object\]/)
  assert.match(html, /abstract, singular/)
  assert.match(sharedPortalTheme, /\.new-word-entry-pos-details \{[\s\S]*white-space: normal;/)
  assert.doesNotMatch(sharedPortalTheme, /@media \(min-width: 901px\)[^{}]*\{[^{}]*\.new-word-entry-head\s*\{[^{}]*flex-wrap:\s*nowrap;/)
  assert.doesNotMatch(sharedPortalTheme, /:where\(body\.student-portal-page, body\.admin-portal-page, body\.parent-portal-page\) \.new-word-entry-head\s*\{[^{}]*overflow-x:\s*auto;/)
})

test("Library entry headers stay contiguous, naturally wrapping, and bottom-aligned", () => {
  assert.match(sharedPortalTheme, /:where\(body\.student-portal-page, body\.admin-portal-page, body\.parent-portal-page\) \.new-word-entry-head\s*\{[\s\S]*?display:\s*flow-root;/)
  assert.match(sharedPortalTheme, /\.new-word-entry-head > :not\(\.new-word-edit, \.library-admin-flat-edit\)\s*\{[\s\S]*?display:\s*inline;[\s\S]*?vertical-align:\s*text-bottom;/)
  assert.match(sharedPortalTheme, /\.new-word-entry-head strong\s*\{[\s\S]*?font-size:\s*calc\(1\.38rem \+ 2px\);[\s\S]*?overflow-wrap:\s*normal;[\s\S]*?white-space:\s*nowrap;[\s\S]*?word-break:\s*normal;/)
  assert.match(sharedPortalTheme, /\.new-word-entry-head > strong\.new-word-entry-part-of-speech\s*\{[\s\S]*?font-size:\s*calc\(1\.28rem \+ 2px\)!important;/)
  assert.match(sharedPortalTheme, /\.new-word-entry-head :is\(\.new-word-edit, \.library-admin-flat-edit\)\s*\{[\s\S]*?block-size:\s*36px;[\s\S]*?float:\s*right;/)
  assert.match(sharedPortalTheme, /\.new-word-entry-pos-details\s*\{[\s\S]*?white-space:\s*normal;/)
  assert.doesNotMatch(sharedPortalTheme, /@media \(min-width: 901px\)[^{}]*\{[^{}]*\.new-word-entry-head\s*\{[^{}]*flex-wrap:\s*nowrap;/)
})
