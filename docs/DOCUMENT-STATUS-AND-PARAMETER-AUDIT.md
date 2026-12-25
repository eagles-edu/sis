# Documentation status and parameter audit

**Audit date:** 2026-12-05

**Scope:** The complete pertinent-document set in `docs/CODE-EDITING-DOCS-INDEX.md`, its supporting-document list and linked controlling plans, plus every parameter and open reconciliation already named in this audit or `docs/CORE-DESIGN-PARAMETERS.md`. Binary teaching/reference materials, captures, logs, backups, and unrelated scratch files are excluded; they are not code-editing authorities. This is a source-and-contract audit, not authenticated browser or mirror-runtime proof.

This audit separates executable current requirements from historical plans, references, and active migration targets. It is the gate for deciding whether a number, color, function, selector, route, or workflow statement may be copied into a code change. When this audit records a gap, preserve the gap and verify the relevant source; do not treat a proposal or snapshot as implementation evidence.

## Status vocabulary

| Status | Meaning | May define current code? |
| --- | --- | --- |
| `CURRENT` | Consistent with the current executable authority and required contract evidence for its stated scope | Yes |
| `CURRENT WITH GAP` | Useful current authority exists, but a specific documented conflict, missing contract, stale snapshot, or unverified surface remains | Yes, only with the gap preserved and checked |
| `TRANSITIONAL` | Active migration target with a named implementation boundary | Only for that migration task; current source wins on implemented behavior |
| `HISTORICAL` | Past implementation, incident, abandoned plan, or superseded requirement | No |
| `REFERENCE` | Example, manual, mapping artifact, or educational material that is not an implementation contract | No; consult the current source and contract |

A document may describe a valid process while still being `CURRENT WITH GAP`; the table names the gap that limits its use. “Current” does not mean that every operational claim was re-proved in every environment during this audit.

## Audit method and authority order

1. Enumerate the code-editing review set and supporting references from `docs/CODE-EDITING-DOCS-INDEX.md`; check each path exists and inspect its stated status, scope, and cross-references.
2. For parameters, compare the audit/core-document claims with `web-asset/shared/portal-theme.css`, generated-asset tooling, owning modules, and named contract tests. Minified assets are generated outputs, not independent authorities.
3. For workflow and environment claims, compare `AGENTS.md`, `docs/sop.md`, `README.md`, `sis.md`, package/runtime declarations, and the owning scripts or route modules.
4. Keep source evidence distinct from browser, deployed-mirror, database, and host evidence. Those claims remain open when their required runtime evidence was not gathered here.
5. After editing this document, the loaded dev API user service was restarted directly without the wrapper's Prisma commands; `/healthz` returned `ok` on Node `v22.22.1`. This verifies only the local dev runtime at that time.

Document routing follows the hierarchy in `docs/CODE-EDITING-DOCS-INDEX.md`: `AGENTS.md`, `docs/sop.md`, `docs/CORE-DESIGN-PARAMETERS.md`, executable shared source, surface contracts and tests, then plans and historical notes. For a claim about behavior, source and the tests that cover that behavior are the evidence; the document hierarchy does not turn an unverified plan into runtime proof. Remote host, database, browser, and mirror claims need their own environment evidence. `sis.md` is a status snapshot, and `docs/history.md` is an append-only record, not a source of current requirements.

## Current executable authorities

| Concern | Current authority | Verification anchor / limit |
| --- | --- | --- |
| Shared theme tokens and reusable chrome | `web-asset/shared/portal-theme.css` | `tools/build-admin-assets.mjs`; theme, spacing, shell, and component contracts |
| Generated theme assets | `web-asset/shared/portal-theme.min.css` and generated admin subset | `npm run build:admin-assets:check`; never hand-edit generated outputs as source |
| Surface roles and theme geometry | semantic `--portal-*` roles in shared CSS | `test/portal-theme-contract.spec.mjs`, `test/portal-spacing-contract.spec.mjs`; rendered geometry still needs authenticated surface proof |
| Button families and geometry | shared CSS plus `docs/BUTTON-PLAN-1.MD` | `test/portal-button-contract.spec.mjs`; compatibility/outlier inventory remains open |
| Chip states, precedence, and dimensions | resolver modules, shared CSS, `docs/chips.md` | `test/portal-chip-contract.spec.mjs`; older green `SUBMITTED` wording is fenced as historical |
| Environment badge | `.env-badge`, `web-asset/shared/portal-environment.js` | `test/portal-theme-contract.spec.mjs` checks shared selectors, both environment labels, and dark-mode immutability; authenticated dev/test/live mirror proof is not established by that static test |
| Admin/parent/student routes and session role gate | `server/student-admin-routes.mjs` and route handlers | `docs/mapping/admin-route-trace.md` is a map; route-specific contracts are executable evidence. Admin auth uses cookie sessions |
| Definition normalization | `normalizeLibraryDefinition`, `LIBRARY_DEFINITION_MAX_LENGTH = 50000` | `src/modules/admin/library-corpus.mjs`; `test/library-corpus.spec.mjs` |
| Definition rendering | `window.SIS_VOCABULARY_ESL.definitionHtml` / `flatEntryHtml` | `web-asset/shared/vocabulary-esl-editor.js`; Library and spacing tests |
| Student News review/submission state | submission and review modules | `src/modules/admin/student-news-submissions.mjs`, compliance/review modules, Student News tests; do not collapse persisted submission state into display labels |
| Student vocabulary pronunciation/stress and written division | shared server validation; local CMUdict and Merriam-Webster Collegiate-then-Learner's | vocabulary modules and `test/student-news-vocabulary.spec.mjs`; keys/provider responses remain server-only |
| Environment ownership and immutable runtime config | `.env.dev`, `.env.test`, `.env`, deployed `SIS_CONFIG.json` | `AGENTS.md`, `docs/sop.md`, config/sync contracts; never infer one environment's state from another |
| Declared Node version | `.nvmrc`, `package.json` `engines`, README | Repository contract is `22.22.1`; this does not by itself prove the version running on each remote host |
| Mirror sync and generated parity | environment-owned sync scripts and manifests | `docs/sop.md`, sync contracts; source-level checks do not prove a mirror is currently in parity |
| Dev API restart behavior | `tools/restart-dev-runtime.sh` and `sis-dev-api.service` | The wrapper currently invokes Prisma generation and migration deployment despite SOP/README claims that routine restarts do not; do not use it for a docs-only restart until reconciled |
| External grade and Moodle provisioning paths | route/integration source and Moodle plugin | `docs/external-grade-paths.md`, Moodle integration contracts; accepted authenticated writes require their own environment evidence |

## Current parameter ledger

These are normalized shared parameters and durable workflow boundaries, not a dump of every CSS declaration. Local measured exceptions remain local and do not create a global token.

| Parameter / contract | Current value or rule | Conflicting or former statement | Disposition and evidence |
| --- | --- | --- | --- |
| Light content role | `#FBFFFF` (`--portal-neutral-content-light`) | `#FFFFFF` used as a generalized content value in older notes | Use the semantic token. `#FFFFFF` remains valid for separately defined roles such as dark link hover; it is not globally banned. |
| Dark data/support surface | `#525252` (`--portal-dark-surface-soft`) | `#5D5D5D` in the historical palette note | `#5D5D5D` is not current. `docs/01-gray-palette-darkmode.md` and shared CSS agree. |
| Neutral surface ladder | Light page/content/panel/card/support: `#E8EEF4` / `#FBFFFF` / `#E3E9F0` / `#FCFDFF` / `#F1F4F8`; dark: `#000000` / `#2D2D2D` / `#3B3C3E` / `#4C4C4C` / `#525252` | Older palette variants and shorthand values | Use semantic roles from shared CSS; no page-local ladder. |
| Page stack/content gaps | `12px` (`--portal-page-stack-gap`, `--portal-content-gap`) | Universal ad hoc `8px`/`10px` group rule | No global 8/10px cluster parameter. Use shared gap or a documented surface exception. |
| Definition spacing | `12px` flow; inner gap = flow / χ, χ=`1.61803398875` (about `7.416px`) | Repeated `1.` flattening or unrelated fixed list gap | Shared formatter and spacing tests govern; compatible numbered entries stay one ordered list. |
| Portal body block padding | `24px` | `0` in the rejected async critical-CSS experiment | `24px` is in shared CSS. The zero-padding experiment is historical, not a current layout value. |
| Header / footer geometry | Header bar desktop max `40px`, mobile `64px`; brand `58px` desktop / `110px` mobile with `44px` row; footer `52px`; prefooter `30px` | Values in older page-local experiments | Shared token values in CSS; page-specific rendered overrides require the owning surface contract. |
| Button inline size | `min(100%, 160px)` shared responsive default | Universal full-width/`100%` base behavior | Reuse shared semantic sizing; explicit chrome and named narrow-control exceptions remain exceptions. |
| Button minimum block size | `48px` shared default | Smaller page-specific values treated as universal | Scoped component overrides exist; do not promote them to global defaults. |
| Button horizontal padding / radius | `14px` shared horizontal-padding token; `var(--radius-3)` | Ad hoc page-local sizing | Shared default only; explicit component-specific overrides must be reviewed in context. |
| Button semantic families | `primary`, `affirm`, `info`, `alt`, `warning`, `danger`, refresh, and immutable chrome | Choosing action meaning from color alone or treating chips as buttons | Intent selects the existing family; chips keep the separate chip contract. |
| Chip inline size / minimum block size | `120px` / `32px`; `10px` inline padding; `var(--radius-2)` | Button-sized chips; legacy compact `30px` `.chip` rule | `.portal-chip` is normalized contract. Legacy selectors do not define new chip requirements. |
| Shared typography | Shared portal typography in `portal-theme.css`; admin-only B612 Mono for documented definition surfaces; formatted definitions `line-height: 1.45` | Page-local font/letter-spacing fixes for shared geometry | Follow `docs/font-hosting.md` and current surface source; do not use typography to mask spacing drift. |
| Portal chrome order | Contact/header bar; owned floating navigation; separate `.content.topbar`; `.topbar-head`; page content sibling; prefooter; footer | Merged topbar/content surfaces or copied fragment assumed current without comparison | Canonical portal HTML and header tests govern; `docs/HEADER-PROPER.HTML` remains a reference fragment. |
| Shared menu state | `.menu-group.expanded` paired with `aria-expanded` | `.menu-group.open` as alternate state | Initialize and toggle the class and ARIA state together. |
| Environment badge | Green action tokens, unchanged across light/dark and development/production labels | Treating badge green as a general status-chip color | Immutable badge semantics; test covers CSS states, while deployed mirror proof remains open. |
| Admin week-set action label | `pending-X` under the current chip surface contract | Source compatibility path emits `unapproved-X` and maps to turquoise | `CURRENT WITH GAP`: preserve and contain compatibility behavior; do not copy it into new paths. See reconciliation 3. |
| Student News `SUBMITTED` chip | Amber; `WAITING` / `REVISE` purple; `APPROVED` green | Green `SUBMITTED` in the old approved-action note | The old note is explicitly `HISTORICAL`; current `docs/chips.md`, resolver, and tests govern. |
| Definition maximum | `50000` characters | Older lower per-path clamps | Shared server normalizer is authoritative; test asserts the cap. |
| Definition list structure | Compatible numbered items remain one ordered list; paragraphs, lists, sections, examples, and related fields retain semantic grouping | Repeated `1.` text flattening | Shared formatter and Library tests govern actual output; old flattened output is historical bug evidence. |
| Student vocabulary authority | CMUdict for pronunciation syllable count/primary stress; Merriam-Webster Collegiate first for written division, Learner's after confirmed Collegiate miss | Provider output or client guard treated as final authority | Server validation is authoritative. Temporary provider failures are unverified warnings; authoritative mismatches block. |
| Runtime environment selection | `.env.dev`/`development`; `.env.test`/`test`; `.env`/`production`; Prisma requires matching `SIS_ENV_FILE` and `DOTENV_CONFIG_PATH` | Bare command, implicit `.env`, cross-environment fallback | Hard fail-closed contract. A helper that defaults to `.env` is not authorization to use it. |
| Runtime config reconciliation | Select newest valid file/database copy by the documented mtime vs database `updatedAt` comparison, then repair the older copy within the active environment | Fixed file-wins or database-wins rule | No fixed winner; each environment is isolated. See SOP and config contracts. |
| Route version boundary | Live admin `v1.0`; dev/test `v2.0` | Promotion of dev/test assumptions into live | No live promotion absent an explicit live migration request. |
| Node version | Repository declaration `22.22.1` | `docs/sop.md` says SIS currently runs `20.19.4` | The SOP host-version statement conflicts with `.nvmrc`, `package.json`, README, and `sis.md`. Remote host runtime is not proven here; reconcile the statement against host evidence before relying on it. |

## Document disposition matrix

The matrix covers the code-editing index's complete review set and supporting-document list, plus controlling plans referenced by those documents. An item absent from this matrix is not promoted to code authority by mere presence under `docs/`.

### Current normative or operational documents

| Document | Status | Responsibility / boundary |
| --- | --- | --- |
| `AGENTS.md` | `CURRENT` | Hard operating, environment, UI, semantic-lock, and safety constraints |
| `docs/sop.md` | `CURRENT WITH GAP` | Operational procedure and environment boundary; stale Node host-version and restart claims must be reconciled |
| `README.md` | `CURRENT WITH GAP` | Paths, commands, entrypoints, and Node declaration; its restart description conflicts with the current restart wrapper |
| `sis.md` | `CURRENT WITH GAP` | Current project/status snapshot; test-status narrative is dated and should be refreshed before using as live operational proof |
| `docs/CODE-EDITING-DOCS-INDEX.md` | `CURRENT` | Review routing and source hierarchy |
| `docs/CORE-DESIGN-PARAMETERS.md` | `CURRENT WITH GAP` | Normalized design contract; its open-gap list is stale in two places and Library rendered geometry remains unverified |
| `docs/# Hub-First Palette SSOT Migration.md` | `CURRENT WITH GAP` | Cross-portal theme architecture; active surface-centralization gaps remain |
| `docs/01-gray-palette-darkmode.md` | `CURRENT` | Dark neutral ladder; shared CSS is executable authority |
| `docs/chips.md` | `CURRENT WITH GAP` | Chip states, precedence, dimensions, and surface mapping; older conflict is fenced historical, but parity with the workbook companion was not re-audited here |
| `docs/BUTTON-PLAN-1.MD` | `CURRENT WITH GAP` | Button families and observed inventory; pending-label compatibility and unclassified controls remain |
| `docs/admin-performance-contract.md` | `CURRENT` | Protected admin performance markers and verification boundaries; source/tests govern implementation |
| `docs/validation.md` | `CURRENT` | Student News validation intent; current handlers/tests govern persistence and response details |
| `docs/Shared Vocabulary Library Corpus.md` | `CURRENT WITH GAP` | Library workflow/data intent; geometry and authenticated rendering need current surface proof |
| `docs/authenticated-portal-performance-sop.md` | `CURRENT` | Required authenticated portal performance evidence and limits of clean-profile Lighthouse |
| `docs/security-and-backup-policy.md` | `CURRENT` | Protected data, backup, restore, authentication, and mirror boundaries |
| `docs/moodle-staging.md` | `CURRENT` | Staging isolation and release workflow; environment state must be rechecked for each operation |
| `docs/external-grade-paths.md` | `CURRENT` | External grade/exercise inventory, reviewed 2026-12-03; accepted writes require recorded authenticated synthetic evidence |
| `docs/mapping/admin-route-trace.md` | `CURRENT WITH GAP` | Route map derived from source; verify the live handler and tests before treating a row as current |
| `docs/mapping/README.md` | `CURRENT` | Mapping toolchain and regeneration workflow |
| `docs/monitoring.md` | `CURRENT WITH GAP` | Monitoring architecture and current pared profile; runtime/host state is time-sensitive |
| `docs/test-mirror-monitoring.md` | `CURRENT WITH GAP` | Test-mirror monitoring inventory; current state must be rechecked on the mirror |
| `docs/db-backup-failsafe.md` | `CURRENT` | Backup/restore runbook; commands require environment ownership and fresh artifact verification |
| `docs/test-redis-note.md` | `CURRENT WITH GAP` | Redis test helper note; its “Default: `.env`” conflicts with fixed environment ownership and must not be followed as a fallback |
| `docs/font-hosting.md` | `CURRENT WITH GAP` | Font-loading reference; shared font ownership is in the core contract, and actual page use must be checked against source/CSP |
| `docs/admin-staff-user-manual.md` | `REFERENCE` | User-facing workflow explanations, not API or authorization authority |
| `docs/parent-student-user-manual.vi.md` | `REFERENCE` | User-facing workflow explanations, not API or authorization authority |
| `docs/sis-admin-wiring-map.ascii.txt` | `REFERENCE` | DOM-to-handler aid; source and tests decide current wiring |
| `docs/HEADER-PROPER.HTML` | `CURRENT WITH GAP` | Header reference fragment; compare against canonical portal HTML and tests before reuse |
| `docs/defspace-1.md` | `REFERENCE` | Definition formatting example; current formatter and tests own output behavior |
| `docs/subsystem-audit-checklist.md` | `CURRENT WITH GAP` | Explicitly in progress; unchecked lifecycle, monitor, and evidence items remain open |
| `docs/plan-upgrade-0426.md` | `CURRENT WITH GAP` | Incremental architecture plan; verify each status claim against current source before acting |

### Transitional documents

| Document | Status | Boundary |
| --- | --- | --- |
| `docs/PROMULGATE-LIBRARY-PLAN.md` | `TRANSITIONAL` | Library canonicalization/cutover; implemented source and tests win |
| `docs/# Layered Student-News Validator Superch.MD` | `TRANSITIONAL` | Consolidated validator implementation target; current persisted state/API/rendering still comes from source and tests |
| `docs/PERFECT_DIC_PLAN_V1.5.md` | `CURRENT WITH GAP` | Controlling Dictionary Builder workflow plan; provider behavior and source matrix must remain verified against current implementation |
| `docs/SCORING-PLAN.md` | `CURRENT WITH GAP` | Controlling suitability-scoring/provider-control plan; verify selectors and exports against current Dictionary Builder source |
| `docs/Perfect-dictionary-system.md` | `CURRENT WITH GAP` | Narrow Definition Proper content-order contract; current formatter and tests win, and each content rule must remain source-compatible |

### Historical documents and evidence archives

| Document / set | Status | Why it cannot define current requirements |
| --- | --- | --- |
| `docs/PLAN.md` | `HISTORICAL` | Abandoned separate `portal-tokens.css` architecture proposal |
| `docs/UPDATED-PLAN.md` | `HISTORICAL` | Superseded rewrite and stale palette proposal |
| `docs/cleaner architecture.md` | `HISTORICAL` | Abandoned token/component split proposal |
| `docs/01-gray-palette-darkmode.TXT` | `HISTORICAL` | Older palette values, including `#5D5D5D`; current `.md` and shared CSS govern |
| `docs/APPROVED ACTION chips.md` | `HISTORICAL` | Older chip labels/colors/API proposal; `SUBMITTED=green` is not current |
| `docs/Student News Draft + MMR Check Flow.md` | `HISTORICAL` | Consolidated historical workflow; current validator plan, persisted state, handlers, and tests govern |
| `docs/Normalize Shared Theme Then Rebase.md` | `HISTORICAL` | Migration rationale, not the current theme implementation contract |
| `docs/history.md` | `HISTORICAL` | Append-only milestones and incident evidence; not current runtime state |
| `docs/chat.md`, `docs/logs/**`, screenshots, exports, backups, and scratch captures | `HISTORICAL` or `REFERENCE` | Evidence/source material only; never implementation authority |

Historical documents that contain superseded design parameters must keep a visible status banner near the title, name the current authority, and state that the old value is not current. Preserve historical evidence instead of silently rewriting it. The superseded theme and chip plans listed above have such fences; the old Student News flow is labeled historical and does not define a current visual parameter.

## Open reconciliations

1. **Core gap register is stale in two entries.** `docs/CORE-DESIGN-PARAMETERS.md` still lists the old chip-note `SUBMITTED` disagreement as unresolved even though the old note carries an explicit `HISTORICAL` banner and the current docs/resolver/tests agree on amber. It also describes the `.env-badge` contract as missing across theme states, while `test/portal-theme-contract.spec.mjs` already checks the shared, environment-label, and dark-theme CSS rules. Narrow that remaining gap to authenticated runtime parity across mirrors when that document is next edited; no color change is authorized by this audit.
2. **Button inventory.** `docs/BUTTON-PLAN-1.MD` still records out-of-semantics controls and observed drift. Classify each remaining control as a shared family or named structural exception before changing its skin.
3. **Admin `pending-X` compatibility.** The chip contract specifies `pending-X`; current source still has `unapproved-X`/turquoise compatibility paths. Keep the gap contained and resolve it in a separately scoped route/client/test change.
4. **Environment badge runtime proof.** Static tests cover shared CSS, light/dark selectors, and development/production label selectors. No dedicated authenticated parity proof across dev, test, and live mirrors was established in this audit.
5. **Library geometry.** The Library corpus plan contains UX measurements, but this audit did not compare every measurement against authenticated rendered student/admin Library surfaces at desktop and mobile. Treat those plan numbers as unverified until that proof exists.
6. **Redis environment fallback.** `docs/test-redis-note.md` says `.env` is the default and `tools/test-redis.mjs` currently implements that default. This conflicts with the fixed ownership rule; only explicit environment-owned invocations are safe. Correct the helper/note in a separately scoped change before treating the bare command as safe.
7. **Dev restart contract.** `tools/restart-dev-runtime.sh` calls `refresh_runtime_prisma_client`, which runs `db:generate` and `db:migrate:deploy`; this contradicts `docs/sop.md` and README's statement that routine restarts do not run migrations. Do not use the wrapper until implementation and docs are reconciled. The audit restarted no service through this wrapper.
8. **Node host-version statement.** `docs/sop.md` names Node `20.19.4`, while repository declarations specify `22.22.1`. The actual remote host versions were not inspected as part of this documentation audit. Verify host versions and update the SOP with environment-specific evidence.
9. **Status freshness.** `sis.md` contains a detailed test/runtime snapshot with evidence dated through 2026-12-03 and earlier. Recheck environment state before using that snapshot as present-tense operational proof.
10. **Rendered header reference.** `docs/HEADER-PROPER.HTML` is a fragment, not a generated or executable source. Recompare its sibling order and controls with the relevant portal HTML/tests whenever it is reused.
11. **Mirror and authenticated proof.** No authenticated browser session, current mirror hash comparison, remote host inspection, or production operation was part of this audit. Any corresponding status claim remains unverified here.

## Audit disposition

The current shared theme, component sizes, definition cap, chip semantics, environment ownership, and repository Node declaration above are source-backed. The `CURRENT WITH GAP` and `TRANSITIONAL` items remain usable only within their stated boundaries. Close each open reconciliation with source/test/runtime evidence and update this audit and `docs/CORE-DESIGN-PARAMETERS.md` together when a durable parameter or gap changes.
