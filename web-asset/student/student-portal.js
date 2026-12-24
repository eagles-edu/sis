(() => {
      const STUDENT_AUTH_PREFIX = window.__SIS_STUDENT_AUTH_PREFIX || "/api/student/auth";
      const STUDENT_DASHBOARD_PATH = window.__SIS_STUDENT_DASHBOARD_PATH || "/api/student/dashboard";
      const STUDENT_NEWS_REPORTS_PATH = window.__SIS_STUDENT_NEWS_REPORTS_PATH || "/api/student/news-reports";
      const STUDENT_NEWS_REPORTS_CHECK_PATH = window.__SIS_STUDENT_NEWS_REPORTS_CHECK_PATH || "/api/student/news-reports/check";
      const STUDENT_NEWS_VOCABULARY_HELP_PATH = `${STUDENT_NEWS_REPORTS_PATH}/vocabulary-help`;
      const STUDENT_NEWS_CALENDAR_PATH = window.__SIS_STUDENT_NEWS_CALENDAR_PATH || "/api/student/news-reports/calendar";
      const STUDENT_NEW_WORDS_PATH = window.__SIS_STUDENT_NEW_WORDS_PATH || "/api/student/new-words";
      const STUDENT_API_PREFIX = window.__SIS_STUDENT_API_PREFIX || "/api/student";
      const RUNTIME_ENV = (window.__SIS_RUNTIME_ENV || "").toLowerCase() || "development";
      const PORTAL_TIME_ZONE = "Asia/Ho_Chi_Minh";
      const STUDENT_API_ORIGIN = resolveStudentApiOrigin();
      const TEXT_ZOOM_KEY = "sis.studentPortal.textZoomPct";
      const TEXT_ZOOM_DEFAULT = 100;
      const TEXT_ZOOM_MIN = 80;
      const TEXT_ZOOM_MAX = 140;
      const TEXT_ZOOM_STEP = 5;
      const NEWS_LOCAL_DRAFT_PREFIX = "sis.student.newsDraft.v1:";
      const state = {
        window: null,
        dashboard: null,
        overdueHomeworkRows: [],
        pastDueModalOpen: false,
        reportAccessModalOpen: false,
        newsWeekSetModalOpen: false,
        newWordsLightboxOpen: false,
        newWordsLightboxReturnFocus: null,
        calendarRows: [],
        newsItems: [],
        calendarAlertDates: new Set(),
        calendarStatusByDate: new Map(),
        studentCalendar: null,
        calendarHasMounted: false,
        activeView: "home",
        activePage: "home",
        newsWeekSets: [],
        newsWeekSetViewerWeekSetId: "",
        newsWeekSetViewerItems: [],
        newsWeekSetViewerIndex: -1,
        newsWeekSetViewerPending: false,
        newsWeekSetViewerPendingAction: "",
        newsOpenReport: null,
        detailCalendar: null,
        detailCalendarHasMounted: false,
        textZoomPct: TEXT_ZOOM_DEFAULT,
        newsFieldErrors: {},
        newsRevisionTasks: [],
        newsWarningFields: {},
        newsWarningTasks: [],
        newsCurrentMmrPassed: false,
        newsFormDirty: false,
        newsAutoSaveBusy: false,
        newsGrammarCheckBusy: false,
        newsVocabularyMinimumWords: 5,
        newWords: [],
        newWordsLoaded: false,
        newWordsSort: "date-desc",
        newWordsPageSize: "10",
        newWordsPage: 1,
        newsSubmissionState: "",
        newsDateSatisfied: false,
        newsReportDateLocked: false,
        newsReportId: "",
        newsReportSequence: 0,
        newsComplianceModalOpen: false,
        newsVocabularyHelpSubmissionKey: "",
        newNewsFormConfirmModalOpen: false,
        newsComplianceSummary: "",
        submitSuccessModalOpen: false,
        submitSuccessConfettiBuilt: false,
        detailGradeTable: null,
        studentEaglesId: "",
        dashboardLoaded: false,
        calendarLoaded: false,
      };
      let dashboardLoadPromise = null;
      let calendarLoadPromise = null;
      let newWordsLoadPromise = null;
      let vocabularyEslLoadPromise = null;
      let studentPostPaintHydrationScheduled = false;
      const portalAssetPromises = new Map();
      const portalAssetUrls = {
        fullcalendar: "/web-asset/vendor/fullcalendar/index.global.min.js",
        tabulator: "/web-asset/vendor/tabulatorz/tabulator.min.js",
        tabulatorCss: "/web-asset/vendor/tabulatorz/tabulator.min.css",
        vocabularyEsl: "/web-asset/shared/vocabulary-esl-editor.js?v=20261116.2",
      };
      function loadPortalAsset(name) {
        if (name === "fullcalendar" && window.FullCalendar?.Calendar) return Promise.resolve();
        if (name === "tabulator" && typeof window.Tabulator === "function") return Promise.resolve();
        if (name === "tabulatorCss" && document.querySelector('link[data-portal-asset="tabulatorCss"]')) return Promise.resolve();
        if (portalAssetPromises.has(name)) return portalAssetPromises.get(name);
        const promise = new Promise((resolve, reject) => {
          if (name === "tabulatorCss") {
            const link = document.createElement("link");
            link.rel = "stylesheet";
            link.href = portalAssetUrls[name];
            link.dataset.portalAsset = name;
            link.onload = () => resolve();
            link.onerror = () => reject(new Error("Quarter grade table styles could not be loaded."));
            document.head.append(link);
            return;
          }
          const script = document.createElement("script");
          script.src = portalAssetUrls[name];
          script.async = false;
          script.dataset.portalAsset = name;
          script.onload = () => resolve();
          script.onerror = () => reject(new Error(
            name === "tabulator" ? "Quarter grade table assets could not be loaded." :
              name === "vocabularyEsl" ? "Vocabulary editor could not be loaded." :
                "FullCalendar could not be loaded.",
          ));
          document.head.append(script);
        });
        portalAssetPromises.set(name, promise);
        return promise;
      }
      function loadTabulatorAssets() {
        return Promise.all([loadPortalAsset("tabulator"), loadPortalAsset("tabulatorCss")]);
      }

      function loadVocabularyEslEditor() {
        if (window.SIS_VOCABULARY_ESL) return Promise.resolve();
        if (vocabularyEslLoadPromise) return vocabularyEslLoadPromise;
        vocabularyEslLoadPromise = loadPortalAsset("vocabularyEsl").finally(() => {
          vocabularyEslLoadPromise = null;
        });
        return vocabularyEslLoadPromise;
      }
      const INITIAL_AUTH_STATE = window.__SIS_STUDENT_INITIAL_AUTH__;

      function scheduleStudentPrivacyConsent() {
        const show = () => window.SIS_PORTAL_THEME?.showPrivacyConsent?.({
          locale: "vi",
          portal: "student",
          deferIntegrations: true,
        });
        const release = () => window.SIS_PORTAL_THEME?.releaseDeferredIntegrations?.();
        const scheduleRelease = () => {
          window.setTimeout(() => {
            if (typeof window.requestIdleCallback === "function") {
              window.requestIdleCallback(release, { timeout: 3000 });
              return;
            }
            release();
          }, 2000);
        };
        if (typeof window.requestAnimationFrame === "function") {
          window.requestAnimationFrame(() => window.requestAnimationFrame(show));
        } else {
          window.setTimeout(show, 0);
        }
        if (document.readyState === "complete") {
          scheduleRelease();
        } else {
          window.addEventListener("load", scheduleRelease, { once: true });
        }
      }

      function scheduleStudentPostPaintHydration() {
        if (studentPostPaintHydrationScheduled) return;
        studentPostPaintHydrationScheduled = true;
        const hydrate = () => {
          loadDashboard()
            .then(() => loadCalendar({ deferNewWords: true }))
            .catch(handleError);
        };
        window.setTimeout(hydrate, 500);
      }

      function setBrevoStudentIdentity(eaglesId) {
        state.studentEaglesId = t(eaglesId);
        window.SIS_PORTAL_THEME?.setBrevoIdentity({ eaglesId });
      }

      function updateEnvBadge() {
        const badge = document.getElementById("envBadge");
        if (!badge) return;
        const envLabel = RUNTIME_ENV === "development" ? "DEV" : "LIVE";
        badge.dataset.env = RUNTIME_ENV === "development" ? "development" : "production";
        badge.textContent = `${envLabel} • ${STUDENT_API_ORIGIN || "(missing apiOrigin)"}`;
      }
      const STUDENT_PORTAL_PAGES = new Set([
        "home",
        "current-homework",
        "past-due-homework",
        "attendance-calendar",
        "performance-reports",
        "grades-ytd",
        "recommendations",
      ]);

      function t(v) {
        return String(v == null ? "" : v).trim();
      }

      function definitionText(v) {
        return String(v == null ? "" : v).replace(/\r\n?/gu, "\n");
      }
      function gradeLabel(v) {
        const raw = t(v);
        if (!raw) return "";
        const key = raw.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (key === "eggchicks") return "Eggs & Chicks";
        return raw;
      }
      const NEWS_FORM_FIELD_IDS = [
        "sourceLink",
        "articleTitle",
        "byline",
        "articleDateline",
        "leadSynopsis",
        "actionActor",
        "actionAffected",
        "actionWhere",
        "actionWhat",
        "actionWhy",
        "biasAssessment",
        "vocabulary",
      ];
      const NEWS_VOCABULARY_PARTS_OF_SPEECH = [
        "adjective", "noun", "verb", "adverb", "conjunction", "preposition",
        "determiner", "pronoun", "interjection", "phrase", "idiom", "clause",
      ];
      const VOCABULARY_ESL_FIELDS = ["phraseType", "countability", "nounType", "nounNumber", "physicalQuality", "grammaticalNumber", "primaryClassification", "materialUsage", "properNounVariantShift", "dualCountabilityUsage", "verbRegularity", "verbTransitivity", "verbInfinitive", "verbV1", "verbV2", "verbV3", "verbV4", "verbV5", "displayVerbForm", "edAdjective", "ingAdjective", "etymologyType", "etymology", "grammarClassification"];
      const NEWS_GENERIC_COMPLIANCE_FIELD_ID = "__compliance";
      const NEWS_COMPLIANCE_NOTE_START = "[[SIS-COMPLIANCE-V1]]";
      const NEWS_COMPLIANCE_NOTE_END = "[[/SIS-COMPLIANCE-V1]]";
      const NEWS_AWAITING_RE_REVIEW_MARKER = "[[SIS-AWAITING-RE-REVIEW]]";
      const NEWS_VIEWER_MODAL_FIELD_IDS = {
        sourceLink: "newsViewerSourceLink",
        articleTitle: "newsViewerArticleTitle",
        byline: "newsViewerByline",
        articleDateline: "newsViewerArticleDateline",
        leadSynopsis: "newsViewerLeadSynopsis",
        actionActor: "newsViewerActionActor",
        actionAffected: "newsViewerActionAffected",
        actionWhere: "newsViewerActionWhere",
        actionWhat: "newsViewerActionWhat",
        actionWhy: "newsViewerActionWhy",
        biasAssessment: "newsViewerBiasAssessment",
      };
      const NEWS_FIELD_DEFAULT_FAILURE_MESSAGES = {
        sourceLink: "Source URL could not be validated from the fetched article.",
        articleTitle: "Article title does not closely match source title.",
        byline: "Byline must match fetched author or source organization.",
        articleDateline: "Dateline must reflect visible publish/updated time and timezone requirements.",
        leadSynopsis: "Lead synopsis must align with the first paragraph of the source article.",
        actionActor: "Action actor must include a noun or noun phrase.",
        actionAffected: "Action affected must include a noun or noun phrase.",
        actionWhere: "Action location must include a place (city/country/location phrase).",
        actionWhat: "Action description must be at least one sentence.",
        actionWhy: "Action reason must be at least one sentence.",
        biasAssessment: "Bias assessment must be at least one sentence.",
      };
      const NEWS_STUDENT_FIELD_LABELS = {
        sourceLink: "Source link",
        articleTitle: "Title",
        byline: "Author / byline",
        articleDateline: "Publish date line",
        leadSynopsis: "Lead summary",
        actionActor: "Who did the action",
        actionAffected: "Who was affected",
        actionWhere: "Place",
        actionWhat: "Main action",
        actionWhy: "Reason",
        biasAssessment: "Bias / point of view",
      };

      function newsFormFieldElement(fieldId = "") {
        const id = t(fieldId);
        if (!id) return null;
        return document.getElementById(id);
      }

      function newsFormFieldContainer(fieldId = "") {
        if (t(fieldId) === "vocabulary") return document.getElementById("newsVocabularyField");
        return newsFormFieldElement(fieldId)?.closest(".field") || null;
      }

      function normalizeFailedFieldMap(value = {}) {
        if (Array.isArray(value)) return {};
        const source = value && typeof value === "object" ? value : {};
        const map = {};
        Object.keys(source).forEach((fieldKey) => {
          const normalizedKey = t(fieldKey);
          if (!normalizedKey) return;
          const entry =
            source[fieldKey] && typeof source[fieldKey] === "object" ?
            source[fieldKey] :
            {};
        map[normalizedKey] = {
          message: t(entry.message),
          score: Number.isFinite(Number(entry.score)) ? Number(entry.score) : null,
          threshold: Number.isFinite(Number(entry.threshold)) ?
            Number(entry.threshold) :
            null,
          rowErrors: Array.isArray(entry.rowErrors) ? entry.rowErrors.map((row) => ({
            index: Number.isInteger(Number(row?.index)) ? Number(row.index) : -1,
            english: t(row?.english),
            message: t(row?.message),
            fields: Array.isArray(row?.fields) ? row.fields.map((field) => t(field)).filter(Boolean) : [],
          })).filter((row) => row.index >= 0 && row.message) : [],
          rowWarnings: Array.isArray(entry.rowWarnings) ? entry.rowWarnings.map((row) => ({
            index: Number.isInteger(Number(row?.index)) ? Number(row.index) : -1,
            english: t(row?.english),
              message: t(row?.message),
              fields: Array.isArray(row?.fields) ? row.fields.map((field) => t(field)).filter(Boolean) : [],
          })).filter((row) => row.index >= 0 && row.message) : [],
          ruleIds: [...new Set([
            ...(Array.isArray(entry.ruleIds) ? entry.ruleIds.map((ruleId) => t(ruleId)) : []),
          ].filter(Boolean))],
          sentenceType: t(entry.sentenceType),
          sentenceIssues: Array.isArray(entry.sentenceIssues) ? entry.sentenceIssues.map((issue) => ({
            ruleId: t(issue?.ruleId),
            start: Math.max(0, Number.parseInt(String(issue?.start), 10) || 0),
            length: Math.max(1, Number.parseInt(String(issue?.length), 10) || 1),
            message: t(issue?.message),
            replacements: Array.isArray(issue?.replacements) ? issue.replacements.map((value) => t(value)).filter(Boolean) : [],
            blocking: issue?.blocking !== false,
          })).filter((issue) => issue.ruleId && issue.message) : [],
        };
        });
        return map;
      }

      function pendingFailedFieldsFromIssues(issueMap = {}) {
        const source = issueMap && typeof issueMap === "object" ? issueMap : {};
        const failed = {};
        Object.keys(source).forEach((fieldKey) => {
          const entry =
            source[fieldKey] && typeof source[fieldKey] === "object" ?
            source[fieldKey] :
            {};
          if (normalizeLower(entry.status) === "fixed") return;
          failed[fieldKey] = {
            message: t(entry.message) || "This field still needs revision.",
            score: Number.isFinite(Number(entry.score)) ? Number(entry.score) : null,
            threshold: Number.isFinite(Number(entry.threshold)) ?
              Number(entry.threshold) :
              null,
            ruleIds: Array.isArray(entry.ruleIds) ? entry.ruleIds : [],
            sentenceIssues: Array.isArray(entry.sentenceIssues) ? entry.sentenceIssues : [],
          };
        });
        return failed;
      }

      function extractValidationDetailsObject(payloadBody = {}) {
        const validation =
          payloadBody && typeof payloadBody === "object" && payloadBody.validation && typeof payloadBody.validation === "object" ?
          payloadBody.validation :
          {};
        if (validation.details && typeof validation.details === "object") {
          return validation.details;
        }
        return validation;
      }

      function deriveFailedFieldMapFromValidationDetails(details = {}) {
        const source = details && typeof details === "object" ? details : {};
        const failed = {};
        NEWS_FORM_FIELD_IDS.forEach((fieldId) => {
          const detail =
            source[fieldId] && typeof source[fieldId] === "object" ?
            source[fieldId] :
            {};
          const score = Number(detail.score);
          const threshold = Number(detail.threshold);
          const hasScore = Number.isFinite(score) && Number.isFinite(threshold);
          const scoreFailed = hasScore && score < threshold;
          const sourceBlocked =
            fieldId === "sourceLink" && detail.sourceAllowed === false;
          if (!scoreFailed && !sourceBlocked) return;
          failed[fieldId] = {
            message: t(detail.message) ||
              NEWS_FIELD_DEFAULT_FAILURE_MESSAGES[fieldId] ||
              "This field still needs revision.",
            score: hasScore ? score : null,
            threshold: hasScore ? threshold : null,
          };
        });
        const metadata =
          source.metadata && typeof source.metadata === "object" ?
          source.metadata :
          {};
        if (!failed.sourceLink && metadata.ok === false) {
          failed.sourceLink = {
            message: t(metadata.error) ||
              NEWS_FIELD_DEFAULT_FAILURE_MESSAGES.sourceLink,
            score: 0,
            threshold: 1,
          };
        }
        return failed;
      }

      function failedFieldMapFromFieldKeys(fieldKeys = []) {
        const source = Array.isArray(fieldKeys) ? fieldKeys : [];
        const failed = {};
        source.forEach((fieldKey) => {
          const id = t(fieldKey);
          if (!id || failed[id]) return;
          failed[id] = {
            message: NEWS_FIELD_DEFAULT_FAILURE_MESSAGES[id] ||
              "This field still needs revision.",
            score: null,
            threshold: null,
          };
        });
        return failed;
      }

      function revisionTasksFromIssueMap(issueMap = {}) {
        const source =
          issueMap && typeof issueMap === "object" && !Array.isArray(issueMap) ?
          issueMap :
          {};
        const tasks = [];
        Object.keys(source).forEach((fieldKey) => {
          const field = t(fieldKey);
          if (!field) return;
          const issue =
            source[fieldKey] && typeof source[fieldKey] === "object" ?
            source[fieldKey] :
            {};
          const steps = Array.isArray(issue.steps) ?
            issue.steps.map((step) => t(step)).filter(Boolean) :
            [];
          tasks.push({
            field,
            label: t(issue.label),
            criterion: t(issue.criterion),
            steps,
          });
        });
        return tasks;
      }

      function resolveFailedFieldMapFromCompliancePayload(payloadBody = {}) {
        const direct = normalizeFailedFieldMap(
          payloadBody?.failedFields || payloadBody?.mmrFailedFields || payloadBody?.item?.failedFields || payloadBody?.item?.mmrFailedFields || {},
        );
        if (Object.keys(direct).length) return direct;
        const compliance = normalizeFailedFieldMap(payloadBody?.complianceFailedFields || {});
        if (Object.keys(compliance).length) return compliance;
        if (
          (payloadBody?.mmrPassed === true && payloadBody?.complianceFailed !== true) ||
          (payloadBody?.item?.currentMmrPassed === true && payloadBody?.item?.complianceFailed !== true)
        ) return {};
        const failedArray = failedFieldMapFromFieldKeys(payloadBody?.failedFields);
        if (Object.keys(failedArray).length) return failedArray;
        const validationDetails = extractValidationDetailsObject(payloadBody);
        const fromValidation = deriveFailedFieldMapFromValidationDetails(validationDetails);
        if (Object.keys(fromValidation).length) return fromValidation;
        const fromItemIssues = pendingFailedFieldsFromIssues(
          payloadBody?.item?.validationIssuesJson,
        );
        if (Object.keys(fromItemIssues).length) return fromItemIssues;
        const fromItemFailedArray = failedFieldMapFromFieldKeys(
          payloadBody?.item?.failedFields,
        );
        if (Object.keys(fromItemFailedArray).length) return fromItemFailedArray;
        const taskFields = failedFieldMapFromFieldKeys(
          (Array.isArray(payloadBody?.revisionTasks) ? payloadBody.revisionTasks : [])
          .map((task) => task?.field),
        );
        if (Object.keys(taskFields).length) return taskFields;
        return {
          [NEWS_GENERIC_COMPLIANCE_FIELD_ID]: {
            message: "Saved and marked for revision, but field-level details were not returned. Update source, title, byline, dateline, and lead, then submit again.",
            score: null,
            threshold: null,
          },
        };
      }

      function resolveRevisionTasksFromCompliancePayload(
        payloadBody = {},
        failedFieldMap = {},
      ) {
        const direct = Array.isArray(payloadBody?.revisionTasks) ?
          payloadBody.revisionTasks
          .filter((task) => t(task?.field))
          .map((task) => ({
            ...task,
            field: t(task.field),
            steps: Array.isArray(task.steps) ? task.steps : [],
          })) :
          [];
        if (direct.length) return direct;
        const compliance = Array.isArray(payloadBody?.complianceRevisionTasks) ?
          payloadBody.complianceRevisionTasks
          .filter((task) => t(task?.field))
          .map((task) => ({
            ...task,
            field: t(task.field),
            steps: Array.isArray(task.steps) ? task.steps : [],
          })) :
          [];
        if (compliance.length) return compliance;
        const fromItemIssues = revisionTasksFromIssueMap(
          payloadBody?.item?.validationIssuesJson,
        );
        if (fromItemIssues.length) return fromItemIssues;
        return Object.keys(
          failedFieldMap && typeof failedFieldMap === "object" ?
          failedFieldMap :
          {},
        ).map((field) => ({
          field,
          steps: []
        }));
      }

      function clearNewsFieldValidationUi() {
        NEWS_FORM_FIELD_IDS.forEach((fieldId) => {
          const container = newsFormFieldContainer(fieldId);
          if (container) container.classList.remove("is-invalid");
          const helpEl = document.getElementById(`newsValidationHelp-${fieldId}`);
          if (helpEl) helpEl.remove();
        });
        ["actionWhy", "biasAssessment", "newsViewerActionWhy", "newsViewerBiasAssessment"].forEach((fieldId) => {
          const feedbackEl = document.getElementById(`newsSentenceFeedback-${fieldId}`);
          if (!feedbackEl) return;
          feedbackEl.replaceChildren();
          feedbackEl.hidden = true;
        });
        document.querySelectorAll("#newsVocabularyRows .news-vocabulary-row").forEach((row) => {
          row.querySelectorAll(".field-validation-message, [data-vocabulary-field].is-invalid").forEach((element) => {
            element.classList.remove("is-invalid");
            if (element.classList.contains("field-validation-message")) element.remove();
          });
        });
      }

      function renderNewsSentenceFeedback(fieldId = "", detail = {}) {
        const feedbackEl = document.getElementById(`newsSentenceFeedback-${fieldId}`);
        if (!feedbackEl) return;
        feedbackEl.replaceChildren();
        const issues = Array.isArray(detail?.sentenceIssues) ? detail.sentenceIssues : [];
        const raw = String(field(fieldId)?.value || "");
        if (!issues.length || !raw.trim()) {
          feedbackEl.hidden = true;
          return;
        }
        const isWhyField = fieldId === "actionWhy" || fieldId === "newsViewerActionWhy";
        const questionNumber = isWhyField ? "11" : "12";
        const ruleLabels = {
          "sentence-capitalization": "capitalization",
          "sentence-punctuation": "sentence punctuation",
          "sentence-spelling": "spelling",
          "subject-verb-agreement": "subject-verb agreement",
          "verb-tense-consistency": "verb tense consistency",
          "clause-fragment": "sentence fragment",
          "sentence-type": "sentence type",
          "conjunction-use": "conjunction use",
          "determiner-use": "determiner use",
          "adjective-use": "adjective use",
          "adverb-use": "adverb use",
          "parallel-structure": "parallel structure",
        };
        const ruleIds = [...new Set(issues
          .map((issue) => ruleLabels[t(issue?.ruleId)] || t(issue?.ruleId))
          .filter(Boolean))];
        const heading = document.createElement("h4");
        heading.textContent = `${questionNumber}. Incorrect sentence / grammar, please fix: ${ruleIds.join(", ")}`;
        feedbackEl.appendChild(heading);

        const rawPreview = document.createElement("div");
        rawPreview.className = "news-sentence-raw";
        const sortedIssues = issues
          .map((issue) => ({
            ...issue,
            start: Math.max(0, Math.min(raw.length, Number(issue.start) || 0)),
            length: Math.max(1, Number(issue.length) || 1),
          }))
          .sort((left, right) => left.start - right.start);
        let cursor = 0;
        sortedIssues.forEach((issue) => {
          const start = Math.max(cursor, issue.start);
          const end = Math.min(raw.length, Math.max(start + 1, start + issue.length));
          if (start > cursor) rawPreview.appendChild(document.createTextNode(raw.slice(cursor, start)));
          const marked = document.createElement("span");
          marked.className = "news-sentence-error";
          marked.textContent = raw.slice(start, end);
          marked.dataset.start = String(start);
          marked.dataset.length = String(end - start);
          rawPreview.appendChild(marked);
          cursor = end;
        });
        if (cursor < raw.length) rawPreview.appendChild(document.createTextNode(raw.slice(cursor)));
        feedbackEl.appendChild(rawPreview);

        const comments = document.createElement("ul");
        comments.className = "news-sentence-comments";
        issues.forEach((issue) => {
          const comment = document.createElement("li");
          const replacements = Array.isArray(issue?.replacements) ? issue.replacements : [];
          const suffix = replacements.length ? ` Suggested correction: ${replacements.join(", ")}.` : "";
          comment.textContent = `${issue?.blocking === false ? "Suggestion: " : ""}${t(issue?.message)}${suffix}`;
          comments.appendChild(comment);
        });
        feedbackEl.appendChild(comments);
        feedbackEl.hidden = false;
      }

      function hasNewsWarnings() {
        return Object.keys(state.newsWarningFields || {}).length > 0 || (Array.isArray(state.newsWarningTasks) && state.newsWarningTasks.length > 0);
      }

      function applyNewsFieldValidationUi(failedFieldMap = {}, revisionTasks = [], warningFieldMap = {}, warningTasks = []) {
        clearNewsFieldValidationUi();
        const failed = normalizeFailedFieldMap(failedFieldMap);
        state.newsFieldErrors = failed;
        state.newsRevisionTasks = Array.isArray(revisionTasks) ? revisionTasks : [];
        state.newsWarningFields = normalizeFailedFieldMap(warningFieldMap);
        state.newsWarningTasks = Array.isArray(warningTasks) ? warningTasks : [];
        ["actionWhy", "biasAssessment"].forEach((fieldId) => {
          renderNewsSentenceFeedback(fieldId, failed[fieldId] || {});
        });
        const hasFailed = Object.keys(failed).length > 0;
        const hasWarnings = Object.keys(state.newsWarningFields).length > 0 || state.newsWarningTasks.length > 0;
        setNewsComplianceModalCtaVisible(hasFailed);
        if (!hasFailed && !hasWarnings) {
          state.newsComplianceSummary = "";
          setNewsComplianceModalOpen(false);
        }
        const taskByField = new Map();
        state.newsRevisionTasks.forEach((task) => {
          const field = t(task?.field);
          if (!field) return;
          taskByField.set(field, task);
        });
        Object.keys(failed).forEach((fieldId) => {
          const container = newsFormFieldContainer(fieldId);
          if (!container) return;
          container.classList.add("is-invalid");
          const messageParts = [];
          const detail = failed[fieldId];
          if (t(detail.message)) messageParts.push(t(detail.message));
          if (
            Number.isFinite(Number(detail.score)) &&
            Number.isFinite(Number(detail.threshold))
          ) {
            messageParts.push(
              `Score ${Number(detail.score).toFixed(2)} < ${Number(detail.threshold).toFixed(2)}`,
            );
          }
          const task = taskByField.get(fieldId);
          if (task && Array.isArray(task.steps) && task.steps.length) {
            task.steps.forEach((step, index) => {
              messageParts.push(`Step ${index + 1}: ${t(step)}`);
            });
          }
          const helpEl = document.createElement("p");
          helpEl.id = `newsValidationHelp-${fieldId}`;
          helpEl.className = "field-validation-message";
          helpEl.textContent = messageParts.join(" | ");
          container.appendChild(helpEl);
          if (fieldId === "vocabulary" && Array.isArray(detail.rowErrors)) {
            detail.rowErrors.forEach((rowError) => {
              const row = document.querySelector(`#newsVocabularyRows [data-news-vocabulary-row="${rowError.index}"]`);
              if (!row) return;
              (Array.isArray(rowError.fields) ? rowError.fields : []).forEach((fieldKey) => {
                row.querySelector(`[data-vocabulary-field="${fieldKey}"]`)?.classList.add("is-invalid");
              });
              const rowHelp = document.createElement("p");
              rowHelp.className = "field-validation-message news-vocabulary-row-validation-message";
              rowHelp.textContent = rowError.english
                ? `Entry \"${rowError.english}\": ${rowError.message}`
                : rowError.message;
              row.appendChild(rowHelp);
            });
          }
        });
      }

      function hasNewsFieldValidationErrors() {
        const failed =
          state.newsFieldErrors && typeof state.newsFieldErrors === "object" ?
          state.newsFieldErrors :
          {};
        return Object.keys(failed).length > 0;
      }

      function setNewsComplianceModalOpen(open) {
        const shouldOpen = Boolean(open);
        state.newsComplianceModalOpen = shouldOpen;
        const modal = field("newsComplianceModal");
        if (!modal) return;
        modal.classList.toggle("hidden", !shouldOpen);
        syncPortalModalBodyState();
      }

      function setNewsComplianceModalCtaVisible(visible) {
        const button = field("openNewsComplianceModalBtn");
        if (!(button instanceof HTMLButtonElement)) return;
        const shouldShow = Boolean(visible);
        button.classList.toggle("hidden", !shouldShow);
        button.disabled = !shouldShow;
      }

      function studentFriendlyFeedbackType(fieldKey = "", entry = {}) {
        const normalizedField = t(fieldKey);
        if (normalizedField === "sourceLink") return "Source link needs fixing";
        if (normalizedField === "articleTitle") return "Title does not match the article";
        if (normalizedField === "byline") return "Author line is missing or wrong";
        if (normalizedField === "articleDateline") return "Date line is missing or unclear";
        if (normalizedField === "leadSynopsis") return "Summary does not match the article lead";
        if (normalizedField === "actionActor") return "Who did the action is unclear";
        if (normalizedField === "actionAffected") return "Who was affected is unclear";
        if (normalizedField === "actionWhere") return "Place is unclear";
        if (normalizedField === "actionWhat") return "Main action is unclear";
        if (normalizedField === "actionWhy") return "Reason is unclear";
        if (normalizedField === "biasAssessment") return "Bias check needs more detail";
        if (normalizedField === "vocabulary") {
          const errors = Array.isArray(entry?.rowErrors) ? entry.rowErrors : [];
          const warnings = Array.isArray(entry?.rowWarnings) ? entry.rowWarnings : [];
          const rows = errors.length ? errors : warnings;
          if (errors.length) return rows[0]?.english
            ? `Entry \"${rows[0].english}\" needs a specific vocabulary fix`
            : "Vocabulary entry needs a specific fix";
          return rows.length && rows[0].english
            ? `Entry \"${rows[0].english}\" has an optional syllabication improvement`
            : "Vocabulary entry has an optional improvement";
        }
        return t(entry?.message) || "This part needs fixing";
      }

      function studentFriendlyFeedbackFix(fieldKey = "", task = {}, entry = {}) {
        const normalizedField = t(fieldKey);
        if (normalizedField === "vocabulary" && ((Array.isArray(entry?.rowErrors) && entry.rowErrors.length) || (Array.isArray(entry?.rowWarnings) && entry.rowWarnings.length))) {
          const rows = Array.isArray(entry?.rowErrors) && entry.rowErrors.length ? entry.rowErrors : entry.rowWarnings;
          const rowMessages = rows
            .map((row) => row.english ? `Entry \"${row.english}\": ${row.message}` : row.message)
            .filter(Boolean)
          const score = Number.isFinite(Number(entry?.score)) && Number.isFinite(Number(entry?.threshold))
            ? [`Score ${Number(entry.score).toFixed(2)} < ${Number(entry.threshold).toFixed(2)}`]
            : [];
          const steps = Array.isArray(task?.steps)
            ? task.steps.map((step, index) => `Step ${index + 1}: ${t(step)}`).filter((step) => !step.endsWith(": "))
            : [];
          return [...rowMessages, ...score, ...steps].join(" | ");
        }
        const steps = Array.isArray(task?.steps)
          ? task.steps.map((step, index) => `Step ${index + 1}: ${t(step)}`).filter((step) => !step.endsWith(": "))
          : [];
        if (steps.length) return steps.join(" ");
        if (normalizedField === "sourceLink")
          return "Open the article page, copy the full article web address, and paste that exact link.";
        if (normalizedField === "articleTitle")
          return "Copy the headline exactly as it appears on the article page.";
        if (normalizedField === "byline")
          return "Add the author name shown on the article page. If there is no author, use the news organization name.";
        if (normalizedField === "articleDateline")
          return "Write the publish date and time shown on the article page. Include updated time if the article shows one.";
        if (normalizedField === "leadSynopsis")
          return "Rewrite the summary so it matches the first main paragraph of the article.";
        if (normalizedField === "actionActor")
          return "Name the person, group, or thing that did the main action.";
        if (normalizedField === "actionAffected")
          return "Name the person, group, or thing that received the action or was affected.";
        if (normalizedField === "actionWhere")
          return "Add the place where the main action happened.";
        if (normalizedField === "actionWhat")
          return "Write one clear sentence explaining what happened.";
        if (normalizedField === "actionWhy")
          return "Write one clear sentence explaining why it happened.";
        if (normalizedField === "biasAssessment")
          return "Explain simply if the article sounds balanced or one-sided, and say why.";
        if (normalizedField === "vocabulary") {
          return "Complete every vocabulary row and correct its syllabication.";
        }
        return t(entry?.message) || "Update this part and check again.";
      }

      function buildStudentFeedbackRowsFromTasks(fieldMap = {}, tasks = []) {
        const rows = [];
        const normalizedFieldMap = normalizeFailedFieldMap(fieldMap);
        const taskByField = new Map();
        (Array.isArray(tasks) ? tasks : []).forEach((task) => {
          const fieldKey = t(task?.field);
          if (fieldKey) taskByField.set(fieldKey, task);
        });
        const orderedFields = [
          ...NEWS_FORM_FIELD_IDS.filter((fieldKey) => Object.prototype.hasOwnProperty.call(normalizedFieldMap, fieldKey)),
          ...Object.keys(normalizedFieldMap).filter((fieldKey) => !NEWS_FORM_FIELD_IDS.includes(fieldKey)),
        ];
        const sentenceFields = orderedFields.filter((fieldKey) =>
          ["actionWhy", "biasAssessment"].includes(fieldKey) &&
          Array.isArray(normalizedFieldMap[fieldKey]?.sentenceIssues) &&
          normalizedFieldMap[fieldKey].sentenceIssues.length,
        );
        let sentenceDirectiveAdded = false;
        orderedFields.forEach((fieldKey, index) => {
          const entry = normalizedFieldMap[fieldKey] || {};
          if (["actionWhy", "biasAssessment"].includes(fieldKey) && sentenceFields.length) {
            if (sentenceDirectiveAdded) return;
            sentenceDirectiveAdded = true;
            rows.push({
              field: "11/12. Sentence review",
              errorType: "Review errors under 11 and/or 12 in the report.",
              suggestedFix: "Read the red-underlined sentence and comments directly beneath fields 11 and 12.",
            });
            return;
          }
          rows.push({
            field: `${index + 1}. ${t(NEWS_STUDENT_FIELD_LABELS[fieldKey]) || fieldKey}`,
            errorType: studentFriendlyFeedbackType(fieldKey, entry),
            suggestedFix: studentFriendlyFeedbackFix(fieldKey, taskByField.get(fieldKey), entry),
          });
        });
        return rows;
      }

      function stripComplianceBlockFromReviewNote(note = "") {
        const text = t(note).replaceAll(NEWS_AWAITING_RE_REVIEW_MARKER, "");
        if (!text) return "";
        const escapedStart = NEWS_COMPLIANCE_NOTE_START.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const escapedEnd = NEWS_COMPLIANCE_NOTE_END.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return t(text.replace(new RegExp(`${escapedStart}[\\s\\S]*?${escapedEnd}`, "g"), " ").replace(/\n{3,}/g, "\n\n"));
      }

      function renderStudentFeedbackRows(bodyEl, rows, emptyMessage = "No items right now.") {
        if (!bodyEl) return;
        bodyEl.replaceChildren();
        if (!Array.isArray(rows) || !rows.length) {
          const tr = document.createElement("tr");
          const td = document.createElement("td");
          td.colSpan = 3;
          if (emptyMessage.includes("NO ERRORS")) td.className = "news-feedback-empty-success";
          td.textContent = emptyMessage;
          tr.appendChild(td);
          bodyEl.appendChild(tr);
          return;
        }
        rows.forEach((row) => {
          const tr = document.createElement("tr");
          [row.field, row.errorType, row.suggestedFix].forEach((text) => {
            const td = document.createElement("td");
            td.textContent = t(text);
            tr.appendChild(td);
          });
          bodyEl.appendChild(tr);
        });
      }

      function renderNewsComplianceModalFromState(summaryText = "") {
        const summary = field("newsComplianceModalSummary");
        const requiredBody = field("newsComplianceRequiredBody");
        const warningBody = field("newsComplianceWarningBody");
        if (!summary || !requiredBody || !warningBody) return;
        const hasBlockingErrors = hasNewsFieldValidationErrors();
        const hasWarnings = hasNewsWarnings();
        const checksPassed = !hasBlockingErrors;
        const defaultSummary = checksPassed
          ? hasWarnings ? "Saved. Checks passed with warnings to review." : "Saved. CHECKS PASSED!"
          : "Saved. Required checks need attention.";
        state.newsComplianceSummary = checksPassed
          ? hasWarnings ? defaultSummary : "Saved. CHECKS PASSED!"
          : t(summaryText) || t(state.newsComplianceSummary) || defaultSummary;
        summary.textContent = state.newsComplianceSummary;
        summary.classList.toggle("news-compliance-success", checksPassed);
        const requiredTasks = Array.isArray(state.newsRevisionTasks) ? state.newsRevisionTasks : [];
        renderStudentFeedbackRows(
          requiredBody,
          buildStudentFeedbackRowsFromTasks(state.newsFieldErrors || {}, requiredTasks),
          "NO ERRORS — SUBMIT is now available."
        );
        const warningTasks = Array.isArray(state.newsWarningTasks) ? state.newsWarningTasks : [];
        renderStudentFeedbackRows(
          warningBody,
          buildStudentFeedbackRowsFromTasks(state.newsWarningFields || {}, warningTasks),
          "No warnings."
        );
        field("newsComplianceWarningsSection")?.classList.toggle("hidden", !hasWarnings);
        const vocabularyError = state.newsFieldErrors?.vocabulary?.rowErrors?.[0];
        const helpPanel = field("newsComplianceHelpPanel");
        helpPanel?.classList.toggle("hidden", !vocabularyError);
        field("newsComplianceHelpSubmit")?.classList.toggle("hidden", !vocabularyError);
        if (!vocabularyError) {
          state.newsVocabularyHelpSubmissionKey = "";
          if (field("newsComplianceHelpConsent")) field("newsComplianceHelpConsent").checked = false;
          if (field("newsComplianceHelpSubmit")) field("newsComplianceHelpSubmit").disabled = true;
          if (field("newsComplianceHelpStatus")) field("newsComplianceHelpStatus").textContent = "";
        }
        setNewsComplianceModalOpen(true);
      }

      async function submitNewsVocabularyHelpRequest() {
        const vocabularyError = state.newsFieldErrors?.vocabulary?.rowErrors?.[0];
        const consent = field("newsComplianceHelpConsent");
        const submitButton = field("newsComplianceHelpSubmit");
        const status = field("newsComplianceHelpStatus");
        if (!vocabularyError || !consent?.checked || !submitButton || submitButton.disabled) return;
        const vocabularyRow = document.querySelector(
          `#newsVocabularyRows [data-news-vocabulary-row="${Number(vocabularyError.index)}"]`,
        );
        const syllabication = t(vocabularyRow?.querySelector('[data-vocabulary-field="syllabication"]')?.value);
        if (!state.newsVocabularyHelpSubmissionKey) {
          state.newsVocabularyHelpSubmissionKey = globalThis.crypto?.randomUUID?.()
            || `news-vocab-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        }
        submitButton.disabled = true;
        if (status) status.textContent = "Submitting your request…";
        try {
          await api(STUDENT_NEWS_VOCABULARY_HELP_PATH, {
            method: "POST",
            body: {
              submissionKey: state.newsVocabularyHelpSubmissionKey,
              word: t(vocabularyError.english),
              syllabication,
              checkMessage: t(vocabularyError.message),
            },
          });
          if (status) status.textContent = "Submitted to the staff review queue.";
          state.newsVocabularyHelpSubmissionKey = "";
          consent.checked = false;
        } catch (error) {
          if (status) status.textContent = t(error?.message) || "Could not submit the request. Try again.";
          submitButton.disabled = !consent.checked;
          throw error;
        }
      }

      function escapeHtml(value) {
        return t(value)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/\"/g, "&quot;")
          .replace(/'/g, "&#39;");
      }

      function normalizeLower(v) {
        return t(v).toLowerCase();
      }

      function clampTextZoomPct(value) {
        const raw = t(value);
        if (!raw) return TEXT_ZOOM_DEFAULT;
        const parsed = Number(raw);
        if (!Number.isFinite(parsed)) return TEXT_ZOOM_DEFAULT;
        return Math.min(TEXT_ZOOM_MAX, Math.max(TEXT_ZOOM_MIN, Math.round(parsed)));
      }

      function applyPortalTextZoom(percent, { persist = true } = {}) {
        const next = clampTextZoomPct(percent);
        state.textZoomPct = next;
        document.documentElement.style.setProperty("--portal-text-zoom", String(next / 100));
        const label = field("studentTextZoomLabel");
        if (label) label.textContent = `${next}%`;
        if (!persist) return;
        try {
          void window.SIS_PORTAL_PREFERENCES?.save(TEXT_ZOOM_KEY, String(next));
        } catch (error) {
          void error;
        }
      }

      function adjustPortalTextZoom(delta) {
        applyPortalTextZoom(state.textZoomPct + delta);
      }

      function parseIsoDateKey(value) {
        const match = t(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!match) return null;
        const year = Number(match[1]);
        const month = Number(match[2]);
        const day = Number(match[3]);
        if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
        const parsed = new Date(Date.UTC(year, month - 1, day));
        if (
          parsed.getUTCFullYear() !== year ||
          parsed.getUTCMonth() !== month - 1 ||
          parsed.getUTCDate() !== day
        ) {
          return null;
        }
        return parsed;
      }

      function dateKeyFromUtc(value) {
        const date = value instanceof Date ? value : null;
        if (!date) return "";
        const year = String(date.getUTCFullYear());
        const month = String(date.getUTCMonth() + 1).padStart(2, "0");
        const day = String(date.getUTCDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
      }

      function addUtcDays(date, days) {
        const next = new Date(date.getTime());
        next.setUTCDate(next.getUTCDate() + days);
        return next;
      }

      function addDateKeyDays(dateKey, days) {
        const parsed = parseIsoDateKey(dateKey);
        if (!parsed) return "";
        return dateKeyFromUtc(addUtcDays(parsed, days));
      }

      function formatMonthViewLabel(startDate) {
        const start = startDate instanceof Date ? startDate : parseIsoDateKey(startDate);
        if (!start) return "Your View timeline";
        return `Your View: ${new Intl.DateTimeFormat("vi-VN", {
          month: "long",
          year: "numeric",
          timeZone: PORTAL_TIME_ZONE,
        }).format(start)}`;
      }

      function formatSubmittedClock(value) {
        const raw = t(value);
        if (!raw) return "";
        const parsed = parsePortalDateTimeValue(raw);
        if (!(parsed instanceof Date) || Number.isNaN(parsed.getTime())) return "";
        const parts = new Intl.DateTimeFormat("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
          timeZone: PORTAL_TIME_ZONE,
        }).formatToParts(parsed);
        const pick = (type) => parts.find((entry) => entry.type === type)?.value || "";
        return `${pick("hour")}:${pick("minute")}:${pick("second")} +07`;
      }

      function isLoopbackHostname(hostname) {
        const normalized = normalizeLower(hostname);
        return normalized === "127.0.0.1" || normalized === "localhost" || normalized === "::1";
      }

      function inferLoopbackPreviewApiOrigin() {
        const currentOriginUrl = new URL(window.location.origin);
        // Keep 8786 (test mirror), 8787 (production/admin-live), and 8788 (dev) in both origin lists below.
        const knownRuntimePorts = new Set(["8786", "8787", "8788"]);
        if (!isLoopbackHostname(currentOriginUrl.hostname)) return "";
        if (knownRuntimePorts.has(currentOriginUrl.port)) return "";
        return "http://127.0.0.1:8788";
      }

      function normalizePreviewApiOrigin(rawOrigin) {
        const text = t(rawOrigin);
        if (!text) return "";
        const knownRuntimePorts = new Set(["8786", "8787", "8788"]);
        let parsed;
        try {
          parsed = new URL(text, window.location.origin);
        } catch (error) {
          void error;
          return inferLoopbackPreviewApiOrigin();
        }
        if (isLoopbackHostname(parsed.hostname) && knownRuntimePorts.has(parsed.port)) {
          return parsed.origin;
        }
        return parsed.origin;
      }

      function isStaticStudentPreviewPath(pathname) {
        return t(pathname || window.location.pathname).endsWith("/web-asset/student/student-portal.html");
      }

      function resolveStudentApiOrigin() {
        const params = new URLSearchParams(window.location.search || "");
        const queryOrigin = t(params.get("apiOrigin"));
        const injectedOrigin = t(window.__SIS_STUDENT_API_ORIGIN);
        const selectedOrigin = queryOrigin || injectedOrigin;
        if (selectedOrigin) {
          const origin = normalizePreviewApiOrigin(selectedOrigin);
          return origin ? assertApiOriginSafe(origin) : "";
        }
        const currentPath = t(window.location.pathname);
        if (
          isStaticStudentPreviewPath(currentPath) ||
          currentPath === "/student" ||
          currentPath.startsWith("/student/")
        ) {
          if (currentPath === "/student" || currentPath.startsWith("/student/")) {
            return assertApiOriginSafe(window.location.origin);
          }
          const inferredOrigin = inferLoopbackPreviewApiOrigin();
          if (inferredOrigin) return assertApiOriginSafe(inferredOrigin);
        }
        return "";
      }

      function resolveApiUrl(pathname) {
        const rawPath = t(pathname);
        if (!rawPath) return rawPath;
        if (/^https?:\/\//i.test(rawPath)) return rawPath;
        const normalizedPath = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
        if (!STUDENT_API_ORIGIN) return normalizedPath;
        try {
          return new URL(normalizedPath, STUDENT_API_ORIGIN).toString();
        } catch (error) {
          void error;
          return normalizedPath;
        }
      }

      function isStaticStudentPreviewMode() {
        return isStaticStudentPreviewPath(window.location.pathname);
      }

      function staticPreviewHelpMessage() {
        return "Static preview mode requires ?apiOrigin=http://127.0.0.1:<mailer-port> or opening /student.";
      }

      function assertApiOriginConfiguredForStaticPreview() {
        if (!isStaticStudentPreviewMode() || STUDENT_API_ORIGIN) return;
        const error = new Error(staticPreviewHelpMessage());
        error.status = 400;
        throw error;
      }

      function assertApiOriginSafe(origin) {
        const text = t(origin);
        if (!text) throw new Error("Missing API origin. Set ?apiOrigin or use runtime-served portal.");
        let parsed;
        try {
          parsed = new URL(text);
        } catch (error) {
          throw new Error("Invalid API origin. Use a full http(s)://host[:port] value.");
        }
        const hostname = parsed.hostname.toLowerCase();
        const isLoopback = isLoopbackHostname(hostname);
        const env = RUNTIME_ENV;
        if (env === "development" && !isLoopback) {
          throw new Error("Dev portal requires a loopback apiOrigin (http://127.0.0.1:<port>).");
        }
        if (env === "test" && !isLoopback && parsed.origin !== window.location.origin) {
          throw new Error("Test portal requires a same-origin apiOrigin or a loopback test runtime.");
        }
        if (env !== "development" && env !== "test" && isLoopback) {
          throw new Error("Live portal cannot use loopback apiOrigin.");
        }
        return parsed.origin;
      }

      function field(id) {
        return document.getElementById(id);
      }

      function setNewWordsImageLightboxOpen(shouldOpen, returnFocus = null) {
        const modal = field("newWordsImageLightbox");
        if (!modal) return;
        state.newWordsLightboxOpen = shouldOpen === true;
        if (state.newWordsLightboxOpen) {
          state.newWordsLightboxReturnFocus = returnFocus instanceof HTMLElement ? returnFocus : document.activeElement;
          modal.classList.remove("hidden");
          field("newWordsImageLightboxCloseBtn")?.focus();
          return;
        }
        modal.classList.add("hidden");
        const focusTarget = state.newWordsLightboxReturnFocus;
        state.newWordsLightboxReturnFocus = null;
        if (focusTarget instanceof HTMLElement && document.contains(focusTarget)) focusTarget.focus();
      }

      function hoistPortalModals() {
        const host = document.body;
        if (!host) return;
        ["pastDueHomeworkModal", "newsComplianceModal", "newNewsFormConfirmModal", "reportAccessErrorModal", "submitSuccessModal", "newsWeekSetModal", "newsGrammarCheckWait"].forEach((id) => {
          const modal = field(id);
          if (!modal || modal.parentElement === host) return;
          host.appendChild(modal);
        });
      }

      function setMenuOpen(open) {
        const shouldOpen = Boolean(open);
        field("sideNav")?.classList.toggle("open", shouldOpen);
        document.body.classList.toggle("menu-open", shouldOpen);
      }

      function setGlobalStatus(message, isError = false) {
        const text = t(message);
        window.SIS_ACTION_FEEDBACK?.status(text, isError);
        ["globalStatus", "portalStatus", "loginStatus"].forEach((id) => {
          const el = field(id);
          if (!el) return;
          el.textContent = text;
          el.className = isError ? "status bad" : "status";
        });
      }

      function setFormStatus(message, isError = false, isOk = false) {
        const el = field("formStatus");
        window.SIS_ACTION_FEEDBACK?.status(t(message), isError);
        if (!el) return;
        el.textContent = t(message);
        el.className = isError ? "status bad" : isOk ? "status ok" : "status";
      }

      function parseNumber(value) {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : 0;
      }

      function formatPercent(value) {
        return `${parseNumber(value).toFixed(1)}%`;
      }

      function formatScoreOutOfTen(value) {
        return `${(parseNumber(value) / 10).toFixed(1)}/10`;
      }

      function portalDateParts(value = "") {
        const raw = value instanceof Date ? value : value;
        const text = typeof raw === "string" ? raw.trim() : t(raw);
        if (!text && !(raw instanceof Date)) return null;
        const date = raw instanceof Date
          ? new Date(raw.getTime())
          : /^\d{4}-\d{2}-\d{2}$/.test(text) ?
            new Date(`${text}T00:00:00+07:00`) :
            parsePortalDateTimeValue(text);
        if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
        const parts = new Intl.DateTimeFormat("vi-VN", {
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          timeZone: PORTAL_TIME_ZONE,
        }).formatToParts(date);
        const pick = (type) => parts.find((part) => part.type === type)?.value || "";
        const year = Number.parseInt(pick("year"), 10);
        const month = Number.parseInt(pick("month"), 10);
        const day = Number.parseInt(pick("day"), 10);
        if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
          return null;
        }
        return { year, month, day };
      }

      function portalQuarterForMonth(month = 0) {
        if (month >= 8 && month <= 10) return 1;
        if (month >= 11) return 2;
        if (month >= 2 && month <= 4) return 3;
        return 4;
      }

      function quarterLabelFromParts(parts = null) {
        if (!parts || typeof parts !== "object") return "";
        const quarter = portalQuarterForMonth(Number(parts.month) || 0);
        const schoolYearStart = quarter === 1 || quarter === 2 ? Number(parts.year) : Number(parts.year) - 1;
        const schoolYearEnd = schoolYearStart + 1;
        return {
          key: `${schoolYearStart}-${schoolYearEnd}|q${quarter}`,
          schoolYearLabel: `${schoolYearStart}-${schoolYearEnd}`,
          quarterLabel: `Q${quarter}`,
          displayLabel: `Q${quarter} ${schoolYearStart}-${schoolYearEnd}`,
          sequence: (schoolYearStart * 4) + quarter,
          quarter,
          schoolYearStart,
        };
      }

      function quarterLabelFromDate(value = "") {
        return quarterLabelFromParts(portalDateParts(value));
      }

      function portalIsoDateKey(value = "") {
        const parts = portalDateParts(value);
        if (!parts) return "";
        const year = String(parts.year).padStart(4, "0");
        const month = String(parts.month).padStart(2, "0");
        const day = String(parts.day).padStart(2, "0");
        return `${year}-${month}-${day}`;
      }

      function schoolSetupQuarterForIsoDate(value = "", setup = null) {
        const isoDate = portalIsoDateKey(value);
        if (!isoDate) return null;
        const quarters = Array.isArray(setup?.quarters) ? setup.quarters : [];
        for (let index = 0; index < quarters.length; index += 1) {
          const entry = quarters[index];
          const startDate = t(entry?.startDate).slice(0, 10);
          const endDate = t(entry?.endDate).slice(0, 10);
          if (!startDate || !endDate) continue;
          if (startDate <= isoDate && isoDate <= endDate) return entry;
        }
        if (
          t(setup?.startDate).slice(0, 10) &&
          t(setup?.endDate).slice(0, 10) &&
          t(setup?.startDate).slice(0, 10) <= isoDate &&
          isoDate <= t(setup?.endDate).slice(0, 10)
        ) {
          return quarters[quarters.length - 1] || null;
        }
        return null;
      }

      function quarterLabelFromDateWithSetup(value = "", setup = null) {
        const configured = schoolSetupQuarterForIsoDate(value, setup);
        if (configured) {
          const key = t(configured.quarter) || t(configured.key) || "";
          const quarterLabel = key ? key.toUpperCase() : "";
          const displayLabel = quarterLabel ?
            `${quarterLabel} ${t(configured.startDate).slice(0, 10)}-${t(configured.endDate).slice(0, 10)}`
            : `${t(configured.startDate).slice(0, 10)}-${t(configured.endDate).slice(0, 10)}`;
          return {
            key: `${t(setup?.schoolYear) || t(setup?.startDate).slice(0, 10) || "school"}|${key || t(configured.startDate).slice(0, 10)}`,
            schoolYearLabel: t(setup?.schoolYear) || "",
            quarterLabel: quarterLabel || key.toUpperCase() || "Q",
            displayLabel,
            sequence: Number.parseInt((key || "q0").replace(/\D/g, ""), 10) || 0,
            quarter: Number.parseInt((key || "").replace(/\D/g, ""), 10) || 0,
            startDate: t(configured.startDate).slice(0, 10),
            endDate: t(configured.endDate).slice(0, 10),
          };
        }
        return null;
      }

      function formatQuarterDateRange(startDate = "", endDate = "") {
        const start = t(startDate);
        const end = t(endDate);
        if (!start && !end) return "Date unavailable";
        if (start === end) return formatPortalDate(start);
        return `${formatPortalDate(start)} - ${formatPortalDate(end)}`;
      }

      function gradeQuarterSortKey(left = {}, right = {}, currentKey = "") {
        const leftCurrent = t(left.quarterCode || left.key) === currentKey;
        const rightCurrent = t(right.quarterCode || right.key) === currentKey;
        if (leftCurrent !== rightCurrent) return leftCurrent ? -1 : 1;
        if (left.sequence !== right.sequence) return right.sequence - left.sequence;
        return t(left.displayLabel).localeCompare(t(right.displayLabel));
      }

      function truncateHeaderTitle(value, maxLength = 12) {
        const text = t(value);
        if (!text) return "";
        const limit = Number.isFinite(maxLength) ? Math.max(4, Math.trunc(maxLength)) : 12;
        if (text.length <= limit) return text;
        return `${text.slice(0, Math.max(1, limit - 1)).trimEnd()}…`;
      }

      function buildHeaderActionButtons(label = "Column") {
        const normalizedLabel = t(label) || "Column";
        const safeLabel = escapeHtml(normalizedLabel);
        return (
          `<span class="header-action-row" role="group" aria-label="${safeLabel} column controls" data-header-label="${safeLabel}">` +
          `<button class="header-action-btn portal-button portal-button-alt" type="button" data-header-action="hide" aria-label="Hide ${safeLabel} column">Hide</button>` +
          `</span>`
        );
      }

      function notifyQuarterMatrixAction(message, isError = false) {
        const text = t(message);
        if (typeof setGlobalStatus === "function") {
          setGlobalStatus(text, isError);
          return;
        }
        if (typeof console !== "undefined" && console.log) {
          console.log(text);
        }
      }

      function resolveHeaderActionLabel(column) {
        const headerEl = column?.getElement?.();
        if (headerEl instanceof HTMLElement) {
          const actionRow = headerEl.querySelector(".header-action-row");
          const dataLabel = t(actionRow?.getAttribute("data-header-label")) ||
            t(actionRow?.getAttribute("aria-label"));
          if (dataLabel) return dataLabel.replace(/\s*column controls$/i, "") || "Column";
          const titleNode = headerEl.querySelector(".assignment-title-text");
          const titleText = t(titleNode?.textContent);
          if (titleText) return titleText;
        }
        const definition = column?.getDefinition?.() || {};
        const fallbackTitleHtml = t(definition?.title);
        if (fallbackTitleHtml) {
          const temp = document.createElement("div");
          temp.innerHTML = fallbackTitleHtml;
          const titleText = t(temp.textContent || temp.innerText);
          if (titleText) return titleText;
        }
        const fallbackField = t(definition?.field);
        return fallbackField || "Column";
      }

      function toggleColumnPinnedState(column) {
        const safeLabel = resolveHeaderActionLabel(column);
        const definition = column?.getDefinition?.() || {};
        const nextFrozen = !Boolean(definition?.frozen);
        const updateResult = column?.updateDefinition?.({
          frozen: nextFrozen,
        });
        const commit = () => {
          notifyQuarterMatrixAction(`${safeLabel} column ${nextFrozen ? "pinned" : "unpinned"}.`);
        };
        if (updateResult && typeof updateResult.then === "function") {
          updateResult.then(commit).catch(() => {});
          return;
        }
        commit();
      }

      function hideColumnFromHeaderAction(column) {
        const safeLabel = resolveHeaderActionLabel(column);
        if (typeof column?.hide === "function") {
          column.hide();
          notifyQuarterMatrixAction(`${safeLabel} column hidden.`);
        }
      }

      function resetQuarterTableColumns(table) {
        const columns = Array.isArray(table?.getColumns?.()) ? table.getColumns() : [];
        columns.forEach((column) => {
          column?.show?.();
          column?.updateDefinition?.({ frozen: false });
        });
        notifyQuarterMatrixAction("All grade columns restored.");
      }

      function handleHeaderActionClick(event, column) {
        const eventTarget = event?.target;
        if (!(eventTarget instanceof Element)) return;
        const actionButton = eventTarget.closest("[data-header-action]");
        if (!(actionButton instanceof HTMLButtonElement)) return;
        const action = t(actionButton.getAttribute("data-header-action")).toLowerCase();
        if (!action) return;
        event.preventDefault();
        event.stopPropagation();
        if (action === "pin") {
          toggleColumnPinnedState(column);
          return;
        }
        if (action === "hide") {
          hideColumnFromHeaderAction(column);
        }
      }

      function wireQuarterHeaderActionButtons(table) {
        const columns = Array.isArray(table?.getColumns?.()) ? table.getColumns() : [];
        columns.forEach((column) => {
          const headerEl = column?.getElement?.();
          if (!(headerEl instanceof HTMLElement)) return;
          headerEl.querySelectorAll("[data-header-action]").forEach((button) => {
            if (!(button instanceof HTMLButtonElement)) return;
            if (button.dataset.quarterMatrixWired === "true") return;
            button.dataset.quarterMatrixWired = "true";
            button.addEventListener("click", (event) => handleHeaderActionClick(event, column));
          });
        });
      }

      function resolveQuarterInfo(value = "", schoolSetup = null) {
        return quarterLabelFromDateWithSetup(value, schoolSetup) || null;
      }

      function parseQuarterEndTimestamp(endDate = "") {
        const endDateText = t(endDate).slice(0, 10);
        if (!endDateText) return null;
        const parsed = new Date(`${endDateText}T23:59:59.999+07:00`);
        return Number.isNaN(parsed.valueOf()) ? null : parsed.valueOf();
      }

      function resolveQuarterExerciseState(row = {}, quarterGroup = {}, asOfMs = Date.now()) {
        const dueText = t(row.dueAt || row.dueDate).slice(0, 10);
        const submittedText = t(row.submittedAt || row.submittedDate).slice(0, 10);
        const dueAt = dueText ? parsePortalDateTimeValue(dueText) : null;
        const submittedAt = submittedText ? parsePortalDateTimeValue(submittedText) : null;
        const dueAtMs = dueAt instanceof Date && !Number.isNaN(dueAt.valueOf()) ? dueAt.valueOf() : null;
        const submittedAtMs = submittedAt instanceof Date && !Number.isNaN(submittedAt.valueOf()) ? submittedAt.valueOf() : null;
        const quarterEndMs = parseQuarterEndTimestamp(quarterGroup?.endDate);
        const completed = submittedAtMs !== null
          ? quarterEndMs === null || submittedAtMs <= quarterEndMs
          : normalizeLower(row?.status) === "completed" || row?.homeworkCompleted === true;
        const lateCompleted = Boolean(
          completed &&
          dueAtMs !== null &&
          submittedAtMs !== null &&
          submittedAtMs > dueAtMs
        );
        const missed = Boolean(!completed && dueAtMs !== null && asOfMs > dueAtMs);
        const open = Boolean(!completed && !missed);
        return {
          completed,
          dueAt,
          dueAtMs,
          dueLabel: dueText ? formatPortalDate(dueText) : "",
          lateCompleted,
          missed,
          open,
          quarterEndMs,
          submittedAt,
          submittedAtMs,
          submittedLabel: submittedText ? formatPortalDate(submittedText) : "",
        };
      }

    function resolveQuarterMatrixCurrentCode(groups = [], schoolSetup = null, fallbackCode = "") {
      const setupQuarter = resolveQuarterInfo(new Date(), schoolSetup);
      const setupQuarterCode = setupQuarter?.quarter ? `q${setupQuarter.quarter}` : "";
      if (setupQuarterCode) {
        return setupQuarterCode;
      }
      const sourceGroups = Array.isArray(groups) ? groups : [];
      const normalizedFallback = t(fallbackCode);
      if (normalizedFallback && sourceGroups.some((group) => t(group.quarterCode) === normalizedFallback)) {
        return normalizedFallback;
      }
      for (let index = sourceGroups.length - 1; index >= 0; index -= 1) {
        const group = sourceGroups[index];
        if (Array.isArray(group?.rows) && group.rows.length) {
          return t(group.quarterCode) || `q${Number(group.quarterNumber) || 1}`;
        }
      }
      return t(sourceGroups[0]?.quarterCode) || "";
      }

      function buildQuarterGradeGroups(rows = [], schoolSetup = null) {
        const source = Array.isArray(rows) ? rows : [];
        const schoolSetupState = t(schoolSetup?.schoolSetupState);
        if (schoolSetupState && schoolSetupState !== "ok") {
          return {
            currentQuarter: null,
            currentQuarterCode: "",
            groups: [],
            quarterBoardState: "maintenance",
            maintenance: {
              title: "Quarter grades are temporarily unavailable",
              lead: "Quarter setup is incomplete or invalid.",
              note: "Open School Setup and save four explicit quarters before reloading the matrix.",
            },
          };
        }
        const groups = new Map();
        let latestRowTimestamp = -Infinity;
        let latestQuarterCode = "";
        let hasClassificationIssues = false;
        source.forEach((row) => {
          const rowDateValue = row?.dueDate || row?.dueAt || row?.submittedDate || row?.submittedAt;
          const rowDate = rowDateValue instanceof Date ? rowDateValue.toISOString() : t(rowDateValue);
          const resolvedQuarter = resolveQuarterInfo(rowDate, schoolSetup);
          const explicitQuarter = t(row?.quarter || row?.quarterCode || row?.quarterLabel).toLowerCase();
          const quarter = resolvedQuarter || (/^q[1-4]$/.test(explicitQuarter) ? {
            quarter: Number.parseInt(explicitQuarter.slice(1), 10) || 0,
            key: explicitQuarter,
            quarterLabel: explicitQuarter.toUpperCase(),
            displayLabel: explicitQuarter.toUpperCase(),
            startDate: "",
            endDate: "",
          } : null);
          if (!quarter?.quarter) {
            hasClassificationIssues = true;
            return;
          }
          const quarterNumber = Number(quarter.quarter) || 0;
          if (!quarterNumber) {
            hasClassificationIssues = true;
            return;
          }
          const quarterCode = `q${quarterNumber}`;
          if (!groups.has(quarterCode)) {
            groups.set(quarterCode, {
              ...quarter,
              quarterCode,
              quarterNumber,
              rows: [],
            });
          }
          const scoreValue = Number(row?.scorePercent);
          const rowState = resolveQuarterExerciseState(row, quarter, Date.now());
          const normalizedRow = {
            ...row,
            quarterKey: quarter.key,
            quarterCode,
            quarterNumber,
            quarterLabel: quarter.displayLabel,
            scorePercent: Number.isFinite(scoreValue) ? scoreValue : 0,
            scoreOutOfTen: Number.isFinite(scoreValue) ? scoreValue / 10 : 0,
            completed: rowState.completed,
            lateCompleted: rowState.lateCompleted,
            missed: rowState.missed,
            open: rowState.open,
            rowDate,
            dueLabel: rowState.dueLabel,
            submittedLabel: rowState.submittedLabel,
          };
          const rowTimestamp = new Date(rowDate).getTime();
          if (Number.isFinite(rowTimestamp) && rowTimestamp >= latestRowTimestamp) {
            latestRowTimestamp = rowTimestamp;
            latestQuarterCode = quarterCode;
          }
          groups.get(quarterCode).rows.push(normalizedRow);
        });
        if (hasClassificationIssues) {
          return {
            currentQuarter: null,
            currentQuarterCode: "",
            groups: [],
            quarterBoardState: "maintenance",
            maintenance: {
              title: "Quarter grades are temporarily unavailable",
              lead: "One or more grade rows could not be classified into a school quarter.",
              note: "Open School Setup and restore the missing quarter mapping before reloading this page.",
            },
          };
        }
        const currentQuarterCode = resolveQuarterMatrixCurrentCode(Array.from(groups.values()), schoolSetup, latestQuarterCode);
        const currentQuarter = groups.get(currentQuarterCode) || Array.from(groups.values())[0] || null;
        const ordered = [1, 2, 3, 4].map((quarterNumber) => {
          const quarterCode = `q${quarterNumber}`;
          const fallbackQuarter = quarterNumber === Number(currentQuarter?.quarter) ? currentQuarter : null;
          const group = groups.get(quarterCode) || fallbackQuarter || {
            quarter: quarterNumber,
            quarterCode,
            quarterNumber,
            quarterLabel: `Q${quarterNumber}`,
            displayLabel: `Q${quarterNumber}`,
            startDate: "",
            endDate: "",
            rows: [],
          };
          const rowsForGroup = Array.isArray(group.rows) ? group.rows : [];
          const total = rowsForGroup.length;
          const completedCount = rowsForGroup.filter((row) => row.completed).length;
          const uncompletedCount = Math.max(0, total - completedCount);
          const scoreTotal = rowsForGroup.reduce((sum, row) => sum + Number(row.scorePercent || 0), 0);
          const meanPercent = total > 0 ? scoreTotal / total : 0;
          const completionRate = total > 0 ? (completedCount / total) * 100 : 0;
          return {
            ...group,
            quarter: quarterNumber,
            quarterCode,
            quarterNumber,
            quarterLabel: t(group.quarterLabel) || `Q${quarterNumber}`,
            displayLabel: t(group.displayLabel) || `Q${quarterNumber}`,
            rows: rowsForGroup.slice().sort((left, right) => {
              const leftDate = t(left.rowDate || left.dueDate || left.submittedDate);
              const rightDate = t(right.rowDate || right.dueDate || right.submittedDate);
              if (leftDate !== rightDate) return rightDate.localeCompare(leftDate);
              return t(left.assignmentName).localeCompare(t(right.assignmentName));
            }),
            total,
            completedCount,
            uncompletedCount,
            meanPercent,
            meanScoreOutOfTen: meanPercent / 10,
          completionRate,
          };
        });
        const activeQuarter = ordered.find((group) => t(group.quarterCode) === currentQuarterCode) || ordered.find((group) => Array.isArray(group.rows) && group.rows.length) || ordered[0] || null;
        return {
          currentQuarter: activeQuarter ? {
            ...activeQuarter,
            quarterCode: currentQuarterCode,
          } : null,
          currentQuarterCode,
          groups: ordered,
          quarterBoardState: "ok",
        };
      }

      function buildQuarterExerciseTableRows(quarterGroup = {}, currentQuarterCode = "") {
        const rows = Array.isArray(quarterGroup.rows) ? quarterGroup.rows : [];
        const activeQuarterCode = t(quarterGroup.quarterCode || currentQuarterCode);
        const nowMs = Date.now();
        return rows.map((row, index) => {
          const rowDate = row.dueAt || row.dueDate || row.submittedAt || row.submittedDate;
          const scorePercent = Number(row.scorePercent);
          const rowState = resolveQuarterExerciseState(row, quarterGroup, nowMs);
          const exerciseStateLabel = rowState.missed
            ? "Incomplete"
            : rowState.lateCompleted
              ? "Completed"
              : rowState.completed
                ? "Completed"
                : "Open";
          const originLabel = t(row.sourceOriginLabel) || t(row.sourceSystem) || "Origin pending";
          const originHost = t(row.sourceOriginHost);
          return {
            id: t(row.id) || `${activeQuarterCode}-${index}`,
            rowOrder: index,
            current: activeQuarterCode === currentQuarterCode,
            completed: rowState.completed,
            lateCompleted: rowState.lateCompleted,
            missed: rowState.missed,
            open: rowState.open,
            exerciseLabel: t(row.assignmentName) || "Exercise",
            exerciseMeta: [
              exerciseStateLabel,
              rowState.lateCompleted ? "Late submission" : formatPortalDate(rowDate),
            ].filter(Boolean).join(" | "),
            originLabel,
            originHost,
            dateLabel: rowState.dueLabel || formatPortalDate(rowDate),
            dueLabel: rowState.dueLabel,
            submittedLabel: rowState.submittedLabel,
            statusLabel: rowState.open ? "Open" : rowState.missed ? "Incomplete" : "Completed",
            statusTone: rowState.open ? "warn" : rowState.missed ? "bad" : "good",
            scorePercent: Number.isFinite(scorePercent) ? scorePercent : 0,
            scoreOutOfTen: Number.isFinite(scorePercent) ? scorePercent / 10 : 0,
            commentLabel: t(row.comments) || "No grading comment was recorded.",
          };
        });
      }

      function hasCompleteQuarterSetup(schoolSetup = null) {
        const schoolSetupState = t(schoolSetup?.schoolSetupState);
        if (schoolSetupState) return schoolSetupState === "ok";
        const quarters = Array.isArray(schoolSetup?.quarters) ? schoolSetup.quarters : [];
        if (quarters.length < 4) return false;
        return quarters.every((quarter) => (
          quarter &&
          t(quarter.quarter) &&
          t(quarter.startDate).slice(0, 10) &&
          t(quarter.endDate).slice(0, 10)
        ));
      }

      function renderQuarterBoardMaintenance(target, maintenance = {}) {
        if (!target) return;
        target.innerHTML = "";
        const board = document.createElement("div");
        board.className = "quarter-board-shell";
        const card = document.createElement("section");
        card.className = "quarter-board-card quarter-board-maintenance-card";
        const wrap = document.createElement("div");
        wrap.className = "quarter-board-maintenance";
        const copy = document.createElement("div");
        copy.className = "quarter-board-maintenance-copy";
        const title = document.createElement("h4");
        title.className = "quarter-board-maintenance-title";
        title.textContent = maintenance.title || "Quarter grades are temporarily unavailable";
        const figure = document.createElement("div");
        figure.className = "quarter-board-maintenance-figure";
        const image = document.createElement("img");
        image.src = "/web-asset/shared/maintenance.svg";
        image.loading = "lazy";
        image.decoding = "async";
        image.alt = "";
        image.setAttribute("aria-hidden", "true");
        figure.append(image);
        const lead = document.createElement("p");
        lead.className = "quarter-board-maintenance-lead";
        lead.textContent = maintenance.lead || "Please check back soon.";
        const note = document.createElement("p");
        note.className = "quarter-board-maintenance-note";
        note.textContent = maintenance.note || "Apologies for the inconvenience while quarter dates are restored.";
        copy.append(lead, note);
        wrap.append(title, figure, copy);
        card.append(wrap);
        board.append(card);
        target.append(board);
      }

      function buildQuarterHeaderCard(title, topSubline, bottomSubline) {
        const normalizedTitle = t(title) || "Quarter";
        const normalizedTopSubline = t(topSubline) || "-";
        const normalizedBottomSubline = t(bottomSubline);
        return (
          `<span class="assignment-head core">` +
          `${buildHeaderActionButtons(normalizedTitle)}` +
          `<span class="assignment-title-text">${escapeHtml(truncateHeaderTitle(normalizedTitle))}</span>` +
          `<span class="assignment-sub core-sub">${escapeHtml(normalizedTopSubline)}</span>` +
          (normalizedBottomSubline ?
            `<span class="assignment-sub core-sub">${escapeHtml(normalizedBottomSubline)}</span>` :
            "") +
          `</span>`
        );
      }

      function buildQuarterStatBadge(label, value) {
        const card = document.createElement("div");
        card.className = "metric portal-theme-card metric-blue grade-quarter-stat";
        const key = document.createElement("span");
        key.className = "k grade-quarter-stat-label";
        key.textContent = t(label);
        const metricValue = document.createElement("span");
        metricValue.className = "v grade-quarter-stat-value";
        metricValue.textContent = t(value);
        card.append(key, metricValue);
        return card;
      }

      function renderQuarterGradeBoard(target, quarterState = {}) {
        if (!target) return;
        if (t(quarterState.quarterBoardState) === "maintenance") {
          state.detailGradeTable?.destroy?.();
          state.detailGradeTable = null;
          renderQuarterBoardMaintenance(target, quarterState.maintenance || {
            title: "Quarter grades are temporarily unavailable",
            lead: "Quarter setup is incomplete or invalid.",
            note: "Open School Setup and save four explicit quarters before reloading the matrix.",
          });
          return;
        }
        const groups = Array.isArray(quarterState.groups) ? quarterState.groups : [];
        target.innerHTML = "";
        state.detailGradeTable?.destroy?.();
        state.detailGradeTable = null;
        if (!groups.length) {
          const empty = document.createElement("div");
          empty.className = "detail-empty";
          empty.textContent = "No grade records are available yet.";
          target.append(empty);
          return;
        }
        if (typeof window.Tabulator !== "function") {
          target.innerHTML = "<div class='detail-empty'>Loading quarter grade table...</div>";
          loadTabulatorAssets().then(() => {
            renderQuarterGradeBoard(target, quarterState);
          }).catch((error) => {
            target.innerHTML = `<div class='detail-empty'>${escapeHtml(error.message || "Quarter grade table assets could not be loaded.")}</div>`;
          });
          return;
        }
        const shell = document.createElement("div");
        shell.className = "quarter-board-shell";
        const card = document.createElement("section");
        card.className = "quarter-board-card";
        const head = document.createElement("div");
        head.className = "quarter-board-head";
        const copy = document.createElement("div");
        copy.className = "quarter-board-copy";
        const title = document.createElement("h4");
        title.className = "quarter-board-title";
        title.textContent = "Grades YTD";
        const meta = document.createElement("p");
        meta.className = "quarter-board-meta";
        copy.append(title, meta);
        const resetColumnsButton = document.createElement("button");
        resetColumnsButton.type = "button";
        resetColumnsButton.className = "quarter-board-reset-columns portal-button portal-button-teal-refresh";
        resetColumnsButton.textContent = "Reset columns";
        resetColumnsButton.setAttribute("aria-label", "Show all grade columns");
        resetColumnsButton.addEventListener("click", () => resetQuarterTableColumns(state.detailGradeTable));
        const actions = document.createElement("div");
        actions.className = "quarter-board-actions";
        const picker = document.createElement("div");
        picker.className = "grade-quarter-picker";
        const summary = document.createElement("div");
        summary.className = "grade-quarter-picked-summary grade-quarter-stats";
        const tableHost = document.createElement("div");
        tableHost.className = "grade-tabulator-shell";
        const quarterButtons = new Map();
        let activeQuarterCode = t(quarterState.currentQuarter?.quarterCode) || t(quarterState.currentQuarterCode) || "";
        if (!activeQuarterCode) {
          activeQuarterCode = t(groups[0]?.quarterCode) || "";
        }

        function resolveGroup(code = activeQuarterCode) {
          const normalizedCode = t(code) || activeQuarterCode;
          return groups.find((group) => t(group.quarterCode) === normalizedCode) || groups[0] || null;
        }

        function paintQuarter(code = activeQuarterCode) {
          const group = resolveGroup(code);
          if (!group) return;
          activeQuarterCode = t(group.quarterCode) || activeQuarterCode;
          card.classList.toggle("is-current", group.quarterCode === quarterState.currentQuarterCode);
          quarterButtons.forEach((button, quarterCode) => {
            const isActive = quarterCode === activeQuarterCode;
            button.classList.toggle("is-active", isActive);
            button.classList.toggle("is-current", quarterCode === quarterState.currentQuarterCode);
            button.setAttribute("aria-pressed", isActive ? "true" : "false");
          });
          meta.replaceChildren();
          const quarterChip = document.createElement("span");
          quarterChip.className = "quarter-board-meta-chip quarter-board-meta-quarter";
          quarterChip.textContent = t(group.quarterLabel) || "Q";
          const rangeChip = document.createElement("span");
          rangeChip.className = "quarter-board-meta-chip quarter-board-meta-range";
          rangeChip.textContent = formatQuarterDateRange(group.startDate, group.endDate);
          const countChip = document.createElement("span");
          countChip.className = "quarter-board-meta-chip quarter-board-meta-count";
          countChip.textContent = `${group.total || 0} exercise record(s)`;
          meta.append(quarterChip, rangeChip, countChip);
          summary.replaceChildren(
            buildQuarterStatBadge("Exercises", String(group.total || 0)),
            buildQuarterStatBadge("Mean /10", formatScoreOutOfTen(group.meanPercent)),
            buildQuarterStatBadge("Completion", `${String(group.completedCount || 0)}/${String(group.total || 0)} (${formatPercent(group.completionRate)})`),
          );
          state.detailGradeTable?.destroy?.();
          state.detailGradeTable = null;
          tableHost.innerHTML = "";
          const exerciseRows = buildQuarterExerciseTableRows(group, quarterState.currentQuarterCode);
          if (!exerciseRows.length) {
            const empty = document.createElement("div");
            empty.className = "detail-empty";
            empty.textContent = `No exercise records are available for ${t(group.quarterLabel) || "this quarter"} yet.`;
            tableHost.append(empty);
            return;
          }
          const table = document.createElement("div");
          table.className = "grade-tabulator";
          tableHost.append(table);
          state.detailGradeTable = new window.Tabulator(table, {
            data: exerciseRows,
            layout: "fitColumns",
            placeholder: "No exercise rows are available yet.",
            headerSort: false,
            reactiveData: false,
            pagination: false,
            height: "auto",
            renderComplete: () => wireQuarterHeaderActionButtons(state.detailGradeTable),
            columns: [
              {
                title: buildQuarterHeaderCard("Exercise", "Name", "Quarter detail"),
                field: "exerciseLabel",
                cssClass: "grade-exercise-col",
                minWidth: 186,
                headerSort: false,
                headerClick: handleHeaderActionClick,
                formatter: (cell) => {
                  const data = cell.getRow().getData() || {};
                  const wrap = document.createElement("div");
                  wrap.className = "grade-exercise-cell";
                  const exerciseTitle = document.createElement("div");
                  exerciseTitle.className = "grade-exercise-title";
                  exerciseTitle.textContent = t(data.exerciseLabel) || "Exercise";
                  const exerciseMeta = document.createElement("div");
                  exerciseMeta.className = "grade-exercise-meta";
                  exerciseMeta.textContent = t(data.exerciseMeta) || "No exercise details were recorded.";
                  wrap.append(exerciseTitle, exerciseMeta);
                  return wrap;
                },
              },
              {
                title: buildQuarterHeaderCard("Origin", "Exercise source", "Origin host"),
                field: "originLabel",
                cssClass: "grade-class-col",
                minWidth: 128,
                headerSort: false,
                headerClick: handleHeaderActionClick,
                formatter: (cell) => {
                  const data = cell.getRow().getData() || {};
                  const wrap = document.createElement("div");
                  wrap.className = "grade-exercise-cell";
                  const originLabel = document.createElement("div");
                  originLabel.className = "grade-exercise-title";
                  originLabel.textContent = t(data.originLabel) || "Origin pending";
                  const originHost = document.createElement("div");
                  originHost.className = "grade-exercise-meta";
                  originHost.textContent = t(data.originHost) || "Pass origin data from source";
                  wrap.append(originLabel, originHost);
                  return wrap;
                },
              },
              {
                title: buildQuarterHeaderCard("Date", "Due / Submitted", "Quarter timing"),
                field: "dateLabel",
                cssClass: "grade-date-col",
                minWidth: 126,
                headerSort: false,
                headerClick: handleHeaderActionClick,
                formatter: (cell) => {
                  const data = cell.getRow().getData() || {};
                  const wrap = document.createElement("div");
                  wrap.className = "grade-exercise-cell";
                  const dueValue = document.createElement("div");
                  dueValue.className = "grade-exercise-title";
                  dueValue.textContent = `Due ${t(data.dueLabel) || t(data.dateLabel) || "-"}`;
                  const submittedValue = document.createElement("div");
                  submittedValue.className = "grade-exercise-meta";
                  submittedValue.textContent = data.submittedLabel ? `Submitted ${t(data.submittedLabel)}` : "Submitted pending";
                  wrap.append(dueValue, submittedValue);
                  return wrap;
                },
              },
              {
                title: buildQuarterHeaderCard("Status", "Completion", "Current row"),
                field: "statusLabel",
                cssClass: "grade-status-col",
                minWidth: 106,
                headerSort: false,
                headerClick: handleHeaderActionClick,
                formatter: (cell) => {
                  const data = cell.getRow().getData() || {};
                  const stack = document.createElement("div");
                  stack.className = "grade-status-stack";
                  const pill = document.createElement("span");
                  const tone = t(data.statusTone);
                  pill.className = `grade-status-pill ${tone === "bad" ? "is-bad" : tone === "warn" ? "is-warn" : "is-good"}`;
                  pill.textContent = t(data.statusLabel) || "-";
                  stack.append(pill);
                  if (data.lateCompleted) {
                    const latePill = document.createElement("span");
                    latePill.className = "grade-status-pill is-late";
                    latePill.textContent = "Late";
                    stack.append(latePill);
                  }
                  return stack;
                },
              },
              {
                title: buildQuarterHeaderCard("Score", "/10", "%"),
                field: "scorePercent",
                cssClass: "grade-score-col",
                minWidth: 104,
                headerSort: false,
                headerClick: handleHeaderActionClick,
                formatter: (cell) => {
                  const data = cell.getRow().getData() || {};
                  const wrap = document.createElement("div");
                  wrap.className = `grade-exercise-score ${data.completed ? "" : "is-open"}`.trim();
                  const scoreMain = document.createElement("span");
                  scoreMain.className = "grade-exercise-score-main";
                  scoreMain.textContent = formatScoreOutOfTen(data.scorePercent || 0);
                  const scoreSub = document.createElement("span");
                  scoreSub.className = "grade-exercise-score-sub";
                  scoreSub.textContent = formatPercent(data.scorePercent || 0);
                  wrap.append(scoreMain, scoreSub);
                  return wrap;
                },
              },
              {
                title: buildQuarterHeaderCard("Comment", "Teacher note", "Latest feedback"),
                field: "commentLabel",
                cssClass: "grade-comment-col",
                minWidth: 152,
                headerSort: false,
                headerClick: handleHeaderActionClick,
                formatter: (cell) => {
                  const data = cell.getRow().getData() || {};
                  const note = document.createElement("div");
                  note.className = "grade-exercise-comment";
                  note.textContent = t(data.commentLabel) || "No grading comment was recorded.";
                  return note;
                },
              },
            ],
            rowFormatter: (row) => {
            const data = row.getData() || {};
            const element = row.getElement();
            if (!element) return;
            element.classList.toggle("is-current-quarter", Boolean(data.current));
            element.classList.toggle("is-open", Boolean(data.open));
            element.classList.toggle("is-completed", Boolean(data.completed && !data.lateCompleted && !data.missed));
            element.classList.toggle("is-late", Boolean(data.lateCompleted));
            element.classList.toggle("is-missed", Boolean(data.missed));
          },
        });
          wireQuarterHeaderActionButtons(state.detailGradeTable);
        }

        groups.forEach((group) => {
          const quarterCode = t(group.quarterCode) || `q${group.quarterNumber || 1}`;
          const button = document.createElement("button");
          button.type = "button";
          button.className = "grade-quarter-picker-btn portal-button-info";
          button.innerHTML = (
            `<span class="grade-quarter-picker-btn-label">${escapeHtml(t(group.quarterLabel) || quarterCode.toUpperCase())}</span>` +
            `<span class="grade-quarter-picker-btn-sub">${escapeHtml(
              quarterCode === quarterState.currentQuarterCode ? "Current" : `${group.total || 0} rows`
            )}</span>`
          );
          button.setAttribute("aria-pressed", quarterCode === activeQuarterCode ? "true" : "false");
          button.title = `${t(group.displayLabel) || t(group.quarterLabel) || quarterCode.toUpperCase()}${group.startDate || group.endDate ? ` | ${formatQuarterDateRange(group.startDate, group.endDate)}` : ""}`;
          button.addEventListener("click", () => paintQuarter(quarterCode));
          quarterButtons.set(quarterCode, button);
          picker.append(button);
        });

        actions.append(picker, resetColumnsButton);
        head.append(copy, actions);
        card.append(head, summary, tableHost);
        shell.append(card);
        target.append(shell);
        paintQuarter(activeQuarterCode);
      }

      function setSquareValue(node, text, { percent = false } = {}) {
        if (!node) return;
        const label = t(text);
        node.classList.toggle("is-percent", Boolean(percent));
        if (percent) {
          const numeric = Number(label.replace(/%/g, ""));
          node.classList.toggle(
            "is-hundred",
            Number.isFinite(numeric) && numeric >= 100,
          );
          if (/%$/.test(label)) {
            const numberPart = label.slice(0, -1);
            const numberNode = document.createElement("span");
            numberNode.className = "square-number";
            numberNode.textContent = numberPart;
            const symbolNode = document.createElement("sup");
            symbolNode.className = "square-percent-symbol";
            symbolNode.textContent = "%";
            node.replaceChildren(numberNode, symbolNode);
            return;
          }
        } else {
          node.classList.remove("is-hundred");
        }
        node.textContent = label;
      }

      function metricCard(label, value, tone = "blue") {
        const article = document.createElement("article");
        article.className = "metric portal-theme-card";
        if (tone) article.classList.add(`metric-${tone}`);
        const key = document.createElement("div");
        key.className = "k";
        key.textContent = t(label);
        const metricValue = document.createElement("div");
        metricValue.className = "v";
        metricValue.textContent = t(value);
        article.append(key, metricValue);
        return article;
      }

      function setSummary(id, textValue) {
        const target = field(id);
        if (!target) return;
        target.textContent = t(textValue) || "No data yet.";
      }

      function normalizePortalLinkUrl(value) {
        const raw = t(value);
        if (!raw) return "";
        if (/^\//.test(raw)) return raw;
        try {
          const parsed = new URL(raw, window.location.origin);
          if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.toString();
          return "";
        } catch (error) {
          void error;
          return "";
        }
      }

      function extractFirstHttpUrl(text) {
        const match = t(text).match(/https?:\/\/[^\s<>"')]+/i);
        return match ? match[0] : "";
      }

      function resolveHomeworkAnnouncementUrl(row = {}) {
        const directCandidates = [
          row?.assignmentAnnouncementUrl,
          row?.announcementUrl,
          row?.assignmentLink,
          row?.exerciseUrl,
          row?.url,
          row?.link,
          row?.href,
          row?.assignmentBundleJson?.items?.[0]?.url,
          row?.assignmentBundleJson?.exerciseUrls?.[0],
        ];
        for (const candidate of directCandidates) {
          const normalized = normalizePortalLinkUrl(candidate);
          if (normalized) return normalized;
        }
        return normalizePortalLinkUrl(extractFirstHttpUrl(row?.comments));
      }

      function parseHomeworkDueMs(row = {}) {
        const dueAtRaw = t(row?.dueAt);
        if (dueAtRaw) {
          const dueAt = parsePortalDateTimeValue(dueAtRaw);
          if (!Number.isNaN(dueAt.getTime())) return dueAt.getTime();
        }
        const dueDateRaw = t(row?.dueDate);
        if (dueDateRaw && /^\d{4}-\d{2}-\d{2}$/.test(dueDateRaw)) {
          const dueDate = new Date(`${dueDateRaw}T00:00:00+07:00`);
          if (!Number.isNaN(dueDate.getTime())) return dueDate.getTime();
        }
        return Number.MAX_SAFE_INTEGER;
      }

      function sortedHomeworkRows(rows = []) {
        return (Array.isArray(rows) ? rows : [])
          .slice()
          .sort((left, right) => {
            const byDue = parseHomeworkDueMs(left) - parseHomeworkDueMs(right);
            if (byDue !== 0) return byDue;
            return t(left?.assignmentName).localeCompare(t(right?.assignmentName));
          });
      }

      function renderOverdueHomeworkTableRows(rows = []) {
        const target = field("pastDueHomeworkTableBody");
        if (!target) return;
        const list = Array.isArray(rows) ? rows : [];
        if (!list.length) {
          target.innerHTML = "<tr><td colspan=\"2\">Không có bài tập quá hạn.</td></tr>";
          return;
        }
        target.innerHTML = list.map((row) => {
          const dueText = escapeHtml(formatPortalDate(row?.dueAt || row?.dueDate));
          const assignmentText = escapeHtml(t(row?.assignmentName) || "Bài tập");
          const announcementUrl = resolveHomeworkAnnouncementUrl(row);
          const assignmentCell = announcementUrl ?
            `<a class=\"homework-link\" href=\"${escapeHtml(announcementUrl)}\" target=\"_blank\" rel=\"noopener noreferrer\">${assignmentText}</a>` :
            `<span>${assignmentText}</span>`;
          return `<tr><td>${dueText}</td><td>${assignmentCell}</td></tr>`;
        }).join("");
      }

      function setPastDueHomeworkModalOpen(open) {
        const shouldOpen = Boolean(open);
        state.pastDueModalOpen = shouldOpen;
        const modal = field("pastDueHomeworkModal");
        if (!modal) return;
        modal.classList.toggle("hidden", !shouldOpen);
        syncPortalModalBodyState();
      }

      function clearReportAccessErrorMarker() {
        try {
          const url = new URL(window.location.href);
          if (!url.searchParams.has("reportAccessError")) return false;
          url.searchParams.delete("reportAccessError");
          const nextSearch = url.searchParams.toString();
          const nextUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ""}${url.hash}`;
          window.history.replaceState({}, "", nextUrl);
          return true;
        } catch (error) {
          void error;
          return false;
        }
      }

      function resolvePortalNextTarget() {
        const rawTarget = t(new URLSearchParams(window.location.search).get("next"));
        if (!rawTarget) return "";
        try {
          const resolved = new URL(rawTarget, window.location.origin);
          if (resolved.origin !== window.location.origin) return "";
          if (!resolved.pathname.startsWith("/student")) return "";
          return `${resolved.pathname}${resolved.search}${resolved.hash}`;
        } catch (error) {
          void error;
          return "";
        }
      }

      function setReportAccessErrorModalOpen(open) {
        const shouldOpen = Boolean(open);
        state.reportAccessModalOpen = shouldOpen;
        const modal = field("reportAccessErrorModal");
        if (!modal) return;
        modal.classList.toggle("hidden", !shouldOpen);
        syncPortalModalBodyState();
      }

      function openReportAccessErrorModalIfNeeded() {
        const errorCode = t(new URLSearchParams(window.location.search).get("reportAccessError"));
        if (errorCode !== "account-mismatch") return false;
        clearReportAccessErrorMarker();
        setReportAccessErrorModalOpen(true);
        return true;
      }

      function syncPortalModalBodyState() {
        const hasOpenModal =
          state.pastDueModalOpen ||
          state.newsComplianceModalOpen ||
          state.newNewsFormConfirmModalOpen ||
          state.reportAccessModalOpen ||
          state.submitSuccessModalOpen ||
          state.newsWeekSetModalOpen;
        document.body.classList.toggle("modal-open", hasOpenModal);
      }

      function buildSubmitSuccessConfetti() {
        if (state.submitSuccessConfettiBuilt) return;
        const host = field("submitSuccessConfetti");
        if (!host) return;
        const palette = [
          "#ffd54f",
          "#2f5be3",
          "#39b86f",
          "#ff7a59",
          "#8e61ff",
          "#1ecad3",
        ];
        // Four compact bursts echo a Lighthouse-style 100/100/100/100 win.
        for (let burstIndex = 0; burstIndex < 4; burstIndex += 1) {
          const burst = document.createElement("span");
          burst.className = "submit-success-confetti-burst";
          burst.style.setProperty("--burst-delay", `${burstIndex * 90}ms`);
          for (let pieceIndex = 0; pieceIndex < 32; pieceIndex += 1) {
            const piece = document.createElement("span");
            const angle = ((pieceIndex * 11.25) + (burstIndex * 7) - 8) % 360;
            const distance = 230 + ((pieceIndex * 19 + burstIndex * 31) % 205);
            piece.className = "submit-success-confetti-piece";
            piece.style.setProperty("--piece-color", palette[(pieceIndex + burstIndex) % palette.length]);
            piece.style.setProperty("--piece-angle", `${angle}deg`);
            piece.style.setProperty("--piece-distance", `${distance}px`);
            piece.style.setProperty("--piece-width", `${9 + ((pieceIndex * 5) % 9)}px`);
            piece.style.setProperty("--piece-height", `${12 + ((pieceIndex * 7) % 12)}px`);
            piece.style.setProperty("--piece-delay", `${pieceIndex * 35}ms`);
            piece.style.setProperty("--piece-rotate-end", `${240 + ((pieceIndex * 41) % 420)}deg`);
            burst.appendChild(piece);
          }
          host.appendChild(burst);
        }
        state.submitSuccessConfettiBuilt = true;
      }

      function setSubmitSuccessModalOpen(open) {
        const shouldOpen = Boolean(open);
        state.submitSuccessModalOpen = shouldOpen;
        const modal = field("submitSuccessModal");
        if (!modal) return;
        if (shouldOpen) buildSubmitSuccessConfetti();
        modal.classList.toggle("hidden", !shouldOpen);
        syncPortalModalBodyState();
      }

      function renderCurrentHomeworkOverviewCard(child = {}, pendingHomework = 0) {
        const currentRows = sortedHomeworkRows(child?.details?.currentHomework || []);
        const assignmentsTotal = parseNumber(child?.assignments?.total);
        const badge = field("currentHomeworkBadge");
        const badgeValue = field("currentHomeworkBadgeValue");
        const summary = field("currentHomeworkSummary");
        const assignmentLink = field("currentHomeworkAssignmentLink");
        const header = field("currentHomeworkHeader");
        if (badge) badge.className = "homework-square is-none";
        if (badgeValue) badgeValue.textContent = "Không có";
        if (header) header.textContent = "Bài tập hiện tại";
        if (assignmentLink) {
          assignmentLink.classList.add("hidden");
          assignmentLink.removeAttribute("href");
          assignmentLink.textContent = "Xem thông báo bài tập";
        }
        if (pendingHomework > 0) {
          if (badge) badge.className = "homework-square is-pending";
          if (badgeValue) badgeValue.textContent = "Chưa xong";
          if (summary) summary.textContent = `${pendingHomework} bài tập hiện tại chưa nộp.`;
        } else if (assignmentsTotal > 0) {
          if (badge) badge.className = "homework-square is-complete";
          if (badgeValue) badgeValue.textContent = "Hoan thanh";
          if (summary) summary.textContent = "Tất cả bài tập hiện tại đã hoàn thành.";
        } else if (summary) {
          summary.textContent = "Không có bài tập hiện tại.";
        }
        const currentTop = currentRows[0] || null;
        if (!currentTop) return;
        if (header) header.textContent = t(currentTop.assignmentName) || "Bài tập hiện tại";
        if (assignmentLink) {
          const url = resolveHomeworkAnnouncementUrl(currentTop);
          if (url) {
            assignmentLink.href = url;
            assignmentLink.textContent = `Thông báo: ${t(currentTop.assignmentName) || "Bài tập"}`;
            assignmentLink.classList.remove("hidden");
          }
        }
      }

      function renderPastDueHomeworkOverviewCard(child = {}, overdueHomework = 0) {
        state.overdueHomeworkRows = sortedHomeworkRows(child?.details?.overdueHomework || []);
        const badge = field("pastDueHomeworkBadge");
        const badgeValue = field("pastDueHomeworkBadgeValue");
        const summary = field("pastDueHomeworkSummary");
        const openModalBtn = field("openPastDueHomeworkModalBtn");
        if (badgeValue) badgeValue.textContent = String(Math.max(0, overdueHomework));
        if (badge) badge.className = overdueHomework > 0 ? "homework-square is-arrears" : "homework-square is-clear";
        if (summary) {
          summary.textContent = overdueHomework > 0 ?
            `${overdueHomework} bài tập quá hạn cần xử lý ngay.` :
            "Không có bài tập quá hạn.";
        }
        if (openModalBtn) openModalBtn.disabled = state.overdueHomeworkRows.length === 0;
        renderOverdueHomeworkTableRows(state.overdueHomeworkRows);
      }

      function createAttendanceSquareMetric({
        label = "",
        value = "",
        percent = false,
        toneClass = "",
      } = {}) {
        const card = document.createElement("article");
        card.className = `attendance-square ${toneClass}`.trim();
        const key = document.createElement("span");
        key.className = "attendance-square-k";
        key.textContent = t(label);
        const number = document.createElement("strong");
        number.className = "attendance-square-v";
        setSquareValue(number, t(value), { percent });
        card.append(key, number);
        return card;
      }

      function renderAttendanceOverviewMetrics(child = {}) {
        const root = field("attendanceCalendarMetrics");
        if (!(root instanceof HTMLElement)) return;
        const attendance = child?.attendance || {};
        const totalClasses = parseNumber(attendance.total);
        const classesAttended = parseNumber(attendance.present);
        const tardy10 =
          parseNumber(attendance.tardy10) ||
          parseNumber(attendance.late10) ||
          parseNumber(attendance.lateUnder30) ||
          parseNumber(attendance.tardyUnder30);
        const tardy30 =
          parseNumber(attendance.tardy30) ||
          parseNumber(attendance.late30) ||
          parseNumber(attendance.lateOver30) ||
          parseNumber(attendance.tardyOver30);
        const lateTotal = parseNumber(attendance.late) || tardy10 + tardy30;
        const attendanceRate =
          totalClasses > 0 ? (classesAttended / totalClasses) * 100 : 0;
        const lateRate = totalClasses > 0 ? (lateTotal / totalClasses) * 100 : 0;
        const attendanceTone =
          attendanceRate >= 95 ? "is-good" :
          attendanceRate >= 90 ? "is-warn" :
          "is-risk";
        const lateTone =
          lateRate <= 5 ? "is-good" :
          lateRate <= 10 ? "is-warn" :
          "is-risk";
        root.replaceChildren(
          createAttendanceSquareMetric({
            label: "Lớp đã học",
            value: String(classesAttended),
            toneClass: "is-good",
          }),
          createAttendanceSquareMetric({
            label: "Tổng số lớp",
            value: String(totalClasses),
          }),
          createAttendanceSquareMetric({
            label: "Chuyên cần",
            value: formatPercent(attendanceRate),
            percent: true,
            toneClass: attendanceTone,
          }),
          createAttendanceSquareMetric({
            label: "Đi trễ 10'",
            value: String(tardy10),
          }),
          createAttendanceSquareMetric({
            label: "Đi trễ 30'",
            value: String(tardy30),
          }),
          createAttendanceSquareMetric({
            label: "% đi trễ",
            value: formatPercent(lateRate),
            percent: true,
            toneClass: lateTone,
          }),
        );
      }

      function formatPortalDate(value) {
        const date = parsePortalDateTimeValue(value);
        if (!date || Number.isNaN(date.getTime())) return "Date unavailable";
        return new Intl.DateTimeFormat("vi-VN", {
          day: "2-digit",
          month: "2-digit",
          year: "2-digit",
          timeZone: PORTAL_TIME_ZONE,
        }).format(date);
      }

      function formatPortalDateTime(value) {
        const date = parsePortalDateTimeValue(value);
        if (!date || Number.isNaN(date.getTime())) return "Time unavailable";
        const parts = new Intl.DateTimeFormat("vi-VN", {
          day: "2-digit",
          month: "2-digit",
          year: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
          timeZone: PORTAL_TIME_ZONE,
        }).formatToParts(date);
        const pick = (type) => parts.find((entry) => entry.type === type)?.value || "";
        const day = pick("day");
        const month = pick("month");
        const year = pick("year");
        const hour = pick("hour");
        const minute = pick("minute");
        const second = pick("second");
        if (!day || !month || !year || !hour || !minute || !second) return "Time unavailable";
        return `${day}/${month}/${year} ${hour}:${minute}:${second} +07`;
      }

      function formatPortalWeekdayDateTime(value) {
        const date = parsePortalDateTimeValue(value);
        if (!date || Number.isNaN(date.getTime())) return "Time unavailable";
        const parts = new Intl.DateTimeFormat("vi-VN", {
          weekday: "short",
          day: "2-digit",
          month: "2-digit",
          year: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
          timeZone: PORTAL_TIME_ZONE,
        }).formatToParts(date);
        const pick = (type) => parts.find((entry) => entry.type === type)?.value || "";
        const weekday = pick("weekday");
        const day = pick("day");
        const month = pick("month");
        const year = pick("year");
        const hour = pick("hour");
        const minute = pick("minute");
        const second = pick("second");
        if (!day || !month || !year || !hour || !minute || !second) return "Time unavailable";
        return [weekday, `${day}/${month}/${year}`, `${hour}:${minute}:${second} +07`].filter(Boolean).join(" ");
      }

      function parsePortalDateTimeValue(value) {
        const raw = value instanceof Date ? "" : t(value);
        if (value instanceof Date) return new Date(value.getTime());
        if (!raw) return null;
        if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return new Date(`${raw}T00:00:00+07:00`);
        const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/.test(raw)
          ? `${raw}+07:00`
          : raw;
        const parsed = new Date(normalized);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
      }

      function formatPortalWeekRange(startValue = "", endValue = "") {
        const startRaw = t(startValue);
        const endRaw = t(endValue);
        const parse = (value) => {
          if (!value) return null;
          const parsed = parsePortalDateTimeValue(value);
          return parsed instanceof Date && !Number.isNaN(parsed.getTime()) ? parsed : null;
        };
        const startDate = parse(startRaw);
        const endDate = parse(endRaw);
        if (!startDate || !endDate) {
          return `${formatPortalDate(startRaw)} to ${formatPortalDate(endRaw)}`;
        }
        return `${formatPortalDate(startDate)} to ${formatPortalDate(endDate)}`;
      }

      function formatQueueDateTimeTz7(value) {
        const date = parsePortalDateTimeValue(value);
        if (!date || Number.isNaN(date.getTime())) return null;
        const parts = new Intl.DateTimeFormat("vi-VN", {
          day: "2-digit",
          month: "2-digit",
          year: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
          timeZone: PORTAL_TIME_ZONE,
        }).formatToParts(date);
        const pick = (type) => parts.find((part) => part.type === type)?.value || "";
        const day = pick("day");
        const month = pick("month");
        const year = pick("year");
        const hour = pick("hour");
        const minute = pick("minute");
        const second = pick("second");
        if (!day || !month || !year || !hour || !minute || !second) return null;
        return {
          dateLabel: `${day}/${month}/${year}`,
          timeLabel: `${hour}:${minute}:${second} +07`,
        };
      }

      function formatQueueLatestSubmissionHtml(submittedAt, reportDate) {
        const compact = formatQueueDateTimeTz7(submittedAt || reportDate);
        if (!compact) return "-";
        return `<span class="queue-compact-datetime"><span class="queue-compact-datetime-date">${escapeHtml(compact.dateLabel)}</span><span class="queue-compact-datetime-time">${escapeHtml(compact.timeLabel)}</span></span>`;
      }

      function normalizeStudentPage(page) {
        const requested = normalizeLower(page);
        return STUDENT_PORTAL_PAGES.has(requested) ? requested : "home";
      }

      function studentDashboardChild() {
        return state.dashboard?.child || null;
      }

      function updateActiveStudentNav() {
        document.querySelectorAll(".side-link").forEach((link) => {
          const viewTarget = normalizeLower(link.getAttribute("data-view-target"));
          const pageTarget = normalizeStudentPage(link.getAttribute("data-page-target"));
          const shouldBeActive =
            state.activeView === "news" ?
            viewTarget === "news" :
            viewTarget === "home" && pageTarget === state.activePage;
          link.classList.toggle("active", shouldBeActive);
        });
      }

      function buildDetailItemMarkup(item = {}) {
        const article = document.createElement("article");
        article.className = "detail-item portal-theme-card";
        if (item?.tone) {
          article.classList.add(item.tone);
        }
        const head = document.createElement("div");
        head.className = "detail-item-head";
        const titleWrap = document.createElement("span");
        titleWrap.className = "detail-item-title";
        const titleHref = normalizePortalLinkUrl(item.href || item.url || "");
        if (titleHref && (!Array.isArray(item.links) || !item.links.length)) {
          const titleLink = document.createElement("a");
          titleLink.href = titleHref;
          if (item.sameTab === true) {
            titleLink.removeAttribute("target");
            titleLink.removeAttribute("rel");
          } else {
            titleLink.target = "_blank";
            titleLink.rel = "noopener noreferrer";
          }
          titleLink.textContent = item.title || "Detail";
          titleWrap.append(titleLink);
        } else {
          const title = document.createElement("strong");
          title.textContent = item.title || "Detail";
          titleWrap.append(title);
        }
        const meta = document.createElement("span");
        meta.className = "detail-meta";
        meta.textContent = item.meta || "";
        if (t(item.badgeLabel)) {
          const badge = document.createElement("span");
          badge.className = `chip ${chipClassForTone(item.badgeTone)}`;
          badge.textContent = item.badgeLabel;
          head.append(titleWrap, meta, badge);
        } else {
          head.append(titleWrap, meta);
        }
        const note = document.createElement("p");
        note.className = "detail-note";
        note.textContent = item.note || "No detail available.";
        article.append(head, note);
        if (Array.isArray(item.links) && item.links.length) {
          const linksWrap = document.createElement("div");
          linksWrap.className = "detail-links";
          item.links.forEach((linkItem, index) => {
            const href = normalizePortalLinkUrl(linkItem?.url || "");
            if (!href) return;
            const link = document.createElement("a");
            link.className = "detail-link";
            link.href = href;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.textContent = linkItem?.title || `Exercise ${index + 1}`;
            linksWrap.append(link);
          });
          if (linksWrap.childNodes.length) article.append(linksWrap);
        }
        return article.outerHTML;
      }

      function renderDetailList(targetId, items = [], emptyMessage = "No data yet.") {
        const target = field(targetId);
        if (!target) return;
        if (!Array.isArray(items) || !items.length) {
          target.innerHTML = `<div class="detail-empty">${escapeHtml(emptyMessage)}</div>`;
          return;
        }
        target.innerHTML = items.map((item) => buildDetailItemMarkup(item)).join("");
      }

      function buildHomeworkEvent(row, overdue = false) {
        const start = t(row?.dueDate || row?.submittedDate);
        if (!start) return null;
        const announcementUrl = resolveHomeworkAnnouncementUrl(row);
        return {
          id: `detail-homework-${t(row?.id) || start}`,
          title: t(row?.assignmentName) || "Homework",
          start,
          allDay: true,
          ...(announcementUrl ? { url: announcementUrl } : {}),
          classNames: overdue ? ["fc-event-homework-track", "fc-event-homework-overdue"] : ["fc-event-homework-track"],
        };
      }

      function normalizeReportSlugPart(value) {
        const normalized = t(value).toLowerCase();
        const slug = normalized
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/-+/g, "-")
          .replace(/^-|-$/g, "");
        return slug || "report";
      }

      function buildStudentReportSlugSegment(row = {}) {
        const reportId = t(row?.id);
        if (!reportId) return "";
        const slug = normalizeReportSlugPart([
          row?.fullName,
          row?.englishName,
          row?.studentName,
          row?.className,
          row?.schoolYear,
          row?.quarter,
        ].map((entry) => t(entry)).filter(Boolean).join(" "));
        return `${slug}-${reportId}`;
      }

      function buildStudentReportViewerUrl(report = {}) {
        const id = t(report?.id);
        if (!id) return "";
        const prefix = t(
          window.__SIS_STUDENT_REPORT_PAGE_PREFIX || "/student/reports",
        ).replace(/\/+$/, "");
        const slugSegment = buildStudentReportSlugSegment(report);
        return `${prefix}/${encodeURIComponent(slugSegment || id)}`;
      }

      function reportArchiveChipModel(row = {}, role = "student") {
        const acknowledgedAt =
          role === "parent" ? t(row?.parentReviewedAt) : t(row?.studentReviewedAt);
        if (acknowledgedAt) {
          return {
            label: "Reviewed",
            tone: "ok",
            note: `Reviewed ${formatPortalDateTime(acknowledgedAt)}`,
          };
        }
        return {
          label: "New",
          tone: "warn",
          note: "New report. Review pending.",
        };
      }

      function buildStudentDetailModel(page) {
        const child = studentDashboardChild();
        const news = state.dashboard?.newsReports || {};
        if (!child) {
          return {
            title: "Student Detail",
            lead: "Student detail is not available yet.",
            metrics: [metricCard("Overview", "No data")],
            calendarTitle: "Calendar",
            calendarSummary: "No calendar entries are available.",
            events: [],
            primaryTitle: "Current Focus",
            primarySummary: "No current-quarter assignments are available yet.",
            primaryItems: [],
            primaryEmpty: "No detail is available yet.",
            historyTitle: "Recent History",
            historySummary: "No past-quarter assignment details are available yet.",
            historyItems: [],
            historyEmpty: "No history is available yet.",
          };
        }
        const details = child.details || {};
        const attendanceHistory = Array.isArray(details.attendanceHistory) ? details.attendanceHistory : [];
        const assignmentHistory = Array.isArray(details.assignmentHistory) ? details.assignmentHistory : [];
        const currentHomework = Array.isArray(details.currentHomework) ? details.currentHomework : [];
        const overdueHomework = Array.isArray(details.overdueHomework) ? details.overdueHomework : [];
        const gradeHistory = Array.isArray(details.gradeHistory) ? details.gradeHistory : [];
        const reportArchive = Array.isArray(details.reportArchive) ? details.reportArchive : [];
        const unfinishedCurrentQuarterAssignments = Array.isArray(details.unfinishedCurrentQuarterAssignments) ? details.unfinishedCurrentQuarterAssignments : [];
        const pastQuartersUnfinishedAssignments = Array.isArray(details.pastQuartersUnfinishedAssignments) ? details.pastQuartersUnfinishedAssignments : [];
        const currentQuarterDeadline = t(details.currentQuarterDeadline);
        const attendance = child.attendance || {};
        const assignments = child.assignments || {};
        const grades = child.grades || {};
        const performance = child.performance || {};
        const schoolSetup = child.schoolSetup || {};
        const quarterSetupReady = hasCompleteQuarterSetup(schoolSetup);
        const totalAttendance = parseNumber(attendance.total);
        const presentAttendance = parseNumber(attendance.present);
        const absentAttendance = parseNumber(attendance.absent);
        const lateAttendance = parseNumber(attendance.late);
        const excusedAttendance = parseNumber(attendance.excused);
        const attendancePercent = totalAttendance > 0 ? (presentAttendance / totalAttendance) * 100 : 0;
        const averageScore = grades.averageScorePercent === null || grades.averageScorePercent === undefined ?
          null :
          Number(grades.averageScorePercent);
        const recommendationItems = [];
        if (parseNumber(assignments.overdue) > 0) {
          recommendationItems.push({
            title: "Clear past-due homework first",
            meta: `${parseNumber(assignments.overdue)} overdue item(s)`,
            note: "Finish the oldest overdue work before taking on new review tasks.",
            tone: "bad",
          });
        }
        if (parseNumber(assignments.pending) > 2) {
          recommendationItems.push({
            title: "Use a fixed homework block",
            meta: `${parseNumber(assignments.pending)} current item(s)`,
            note: "Protect one consistent homework block each day until the queue drops.",
            tone: "warn",
          });
        }
        if (totalAttendance > 0 && attendancePercent < 90) {
          recommendationItems.push({
            title: "Improve attendance consistency",
            meta: `Attendance ${formatPercent(attendancePercent)}`,
            note: "Attendance dips are now strong enough to affect pacing and review depth.",
            tone: "warn",
          });
        }
        if (Number.isFinite(averageScore) && averageScore < 75) {
          recommendationItems.push({
            title: "Prioritize low-scoring topics",
            meta: `Average ${formatPercent(averageScore)}`,
            note: "Use the recent grade history to review mistakes before the next assignment cycle.",
            tone: "bad",
          });
        }
        if (parseNumber(news.submittedCount) === 0) {
          recommendationItems.push({
            title: "Submit the daily news report",
            meta: "News report streak inactive",
            note: "Daily media analysis is still expected on each open report date.",
            tone: "warn",
          });
        }
        if (!recommendationItems.length) {
          recommendationItems.push({
            title: "Maintain the current routine",
            meta: "No urgent blockers",
            note: "Keep the current homework, attendance, and review rhythm in place this week.",
            tone: "good",
          });
        }
        if (page === "current-homework") {
          return {
            title: "Current Homework",
            lead: `${currentHomework.length || 0} active homework item(s) are still open for ${t(child.fullName || child.eaglesId)}.`,
            metrics: [
              metricCard("Open", String(currentHomework.length), currentHomework.length ? "warn" : "good"),
              metricCard("Overdue", String(parseNumber(assignments.overdue)), parseNumber(assignments.overdue) ? "bad" : "good"),
              metricCard("Completed", String(parseNumber(assignments.completed)), "good"),
              metricCard("Average Score", Number.isFinite(averageScore) ? formatPercent(averageScore) : "-", Number.isFinite(averageScore) && averageScore < 75 ? "warn" : "good"),
            ],
            calendarTitle: "Current Homework Calendar",
            calendarSummary: currentHomework.length ?
              "Open homework is plotted on each due date." :
              "No open homework is currently scheduled.",
            events: currentHomework.map((row) => buildHomeworkEvent(row, false)).filter(Boolean),
            primaryTitle: "Open Assignments",
            primaryItems: currentHomework.map((row) => ({
              title: t(row.assignmentName) || "Homework",
              meta: `Due ${formatPortalDate(row.dueAt || row.dueDate)}${t(row.className) ? ` | ${t(row.className)}` : ""}`,
              note: t(row.comments) || "Still waiting for submission.",
              tone: "warn",
            })),
            primaryEmpty: "No current homework is waiting for submission.",
            historyTitle: "Recent Assignment History",
            historyItems: assignmentHistory.slice(0, 10).map((row) => ({
              title: t(row.assignmentName) || "Assignment",
              meta: `${t(row.status)} | ${formatPortalDate(row.dueAt || row.dueDate)}`,
              note: Number.isFinite(Number(row.scorePercent)) ?
                `Score ${formatPercent(row.scorePercent)}` :
                (t(row.comments) || "No score has been recorded yet."),
              tone: row.status === "completed" ? "good" : row.status === "overdue" ? "bad" : "warn",
            })),
            historyEmpty: "No assignment history is available yet.",
          };
        }
        if (page === "past-due-homework") {
          return {
            title: "Past Due Homework",
            lead: overdueHomework.length ?
              `${overdueHomework.length} homework item(s) are already overdue.` :
              "No past-due homework is currently flagged.",
            metrics: [
              metricCard("Overdue", String(overdueHomework.length), overdueHomework.length ? "bad" : "good"),
              metricCard("Pending", String(parseNumber(assignments.pending)), parseNumber(assignments.pending) ? "warn" : "good"),
              metricCard("Completed", String(parseNumber(assignments.completed)), "good"),
              metricCard("Average Score", Number.isFinite(averageScore) ? formatPercent(averageScore) : "-", Number.isFinite(averageScore) && averageScore < 75 ? "warn" : "good"),
            ],
            calendarTitle: "Past Due Calendar",
            calendarSummary: overdueHomework.length ?
              "Overdue homework is highlighted on the original due dates." :
              "There are no overdue due dates to review.",
            events: overdueHomework.map((row) => buildHomeworkEvent(row, true)).filter(Boolean),
            primaryTitle: "Urgent Homework",
            primaryItems: overdueHomework.map((row) => ({
              title: t(row.assignmentName) || "Overdue homework",
              meta: `Due ${formatPortalDate(row.dueAt || row.dueDate)}${t(row.className) ? ` | ${t(row.className)}` : ""}`,
              note: t(row.comments) || "Requires immediate completion and submission.",
              tone: "bad",
              href: resolveHomeworkAnnouncementUrl(row),
            })),
            primaryEmpty: "No overdue homework requires action right now.",
            historyTitle: "Recent Homework Timeline",
            historyItems: assignmentHistory.slice(0, 10).map((row) => ({
              title: t(row.assignmentName) || "Assignment",
              meta: `${t(row.status)} | ${formatPortalDate(row.dueAt || row.dueDate)}`,
              note: row.homeworkOnTime === true ?
                "Completed on time." :
                row.status === "completed" ?
                "Completed after the due date." :
                (t(row.comments) || "Still open."),
              tone: row.status === "completed" ? "good" : row.status === "overdue" ? "bad" : "warn",
            })),
            historyEmpty: "No homework timeline is available yet.",
          };
        }
        if (page === "attendance-calendar") {
          const recentAlerts = attendanceHistory.filter((row) => row.status !== "present");
          return {
            title: "Attendance Calendar SYTD",
            lead: totalAttendance ?
              `Attendance history covers ${totalAttendance} recorded class day(s) so far this year.` :
              "Attendance has not been recorded yet.",
            metrics: [
              metricCard("Present", String(presentAttendance), "good"),
              metricCard("Absent", String(absentAttendance), absentAttendance ? "bad" : "good"),
              metricCard("Late", String(lateAttendance), lateAttendance ? "warn" : "good"),
              metricCard("Excused", String(excusedAttendance), excusedAttendance ? "warn" : "good"),
            ],
            calendarTitle: "Attendance Calendar",
            calendarSummary: attendanceHistory.length ?
              "Each recorded attendance entry is mapped to its class date." :
              "No attendance entries are available.",
            events: attendanceHistory.map((row) => ({
              id: `attendance-${t(row.id)}`,
              title: `${t(row.status) || "present"}${t(row.className) ? ` | ${t(row.className)}` : ""}`,
              start: t(row.attendanceDate),
              allDay: true,
              classNames: [`fc-event-attendance-${normalizeLower(row.status) || "present"}`],
            })),
            primaryTitle: "Attendance Alerts",
            primaryItems: recentAlerts.slice(0, 10).map((row) => ({
              title: `${t(row.status) || "Attendance"}${t(row.className) ? ` | ${t(row.className)}` : ""}`,
              meta: formatPortalDate(row.attendanceDate),
              note: t(row.comments) || "Recorded as a non-present attendance status.",
              tone: row.status === "absent" ? "bad" : "warn",
            })),
            primaryEmpty: "No absences, tardies, or excused notes are flagged in recent history.",
            historyTitle: "Recent Attendance Log",
            historyItems: attendanceHistory.slice(0, 12).map((row) => ({
              title: `${t(row.className) || "Class attendance"} | ${t(row.status) || "present"}`,
              meta: formatPortalDate(row.attendanceDate),
              note: t(row.comments) || "No extra attendance note was recorded.",
              tone: row.status === "present" ? "good" : row.status === "absent" ? "bad" : "warn",
            })),
            historyEmpty: "No attendance log is available yet.",
          };
        }
        if (page === "performance-reports") {
          return {
            title: "Performance Reports SYTD Archive",
            lead: reportArchive.length ?
              `${reportArchive.length} performance report archive item(s) are available for review.` :
              "No performance reports are available yet.",
            metrics: [
              metricCard("Reports", String(reportArchive.length), reportArchive.length ? "good" : "blue"),
              metricCard("Average", Number.isFinite(averageScore) ? formatPercent(averageScore) : "-", Number.isFinite(averageScore) && averageScore < 75 ? "warn" : "good"),
              metricCard("Pending", String(parseNumber(assignments.pending)), parseNumber(assignments.pending) ? "warn" : "good"),
              metricCard("Overdue", String(parseNumber(assignments.overdue)), parseNumber(assignments.overdue) ? "bad" : "good"),
            ],
            calendarTitle: "Performance Report Calendar",
            calendarSummary: reportArchive.length ?
              "Report publication dates are pinned to the archive calendar." :
              "There are no report dates to plot yet.",
            events: reportArchive.map((row) => ({
              id: `report-${t(row.id)}`,
              title: `Report${t(row.className) ? ` | ${t(row.className)}` : ""}`,
              start: t(row.generatedDate),
              allDay: true,
              url: buildStudentReportViewerUrl(row),
              classNames: ["fc-event-report"],
            })),
            primaryTitle: "Latest Reports",
            primaryItems: reportArchive.slice(0, 8).map((row) => {
              const chip = reportArchiveChipModel(row, "student");
              return {
                title: `${t(row.className) || "Report"} | ${t(row.quarter || "").toUpperCase() || "Quarter"}`,
                meta: formatPortalWeekdayDateTime(row.generatedAt || row.generatedDate),
                note: chip.note,
                tone: chip.label === "Reviewed" ? "good" : "warn",
                href: buildStudentReportViewerUrl(row),
                sameTab: true,
                badgeLabel: chip.label,
                badgeTone: chip.tone,
              };
            }),
            primaryEmpty: "No performance report archive is available yet.",
            historyTitle: "Report Context",
            historyItems: gradeHistory.slice(0, 10).map((row) => ({
              title: t(row.assignmentName) || "Assignment",
              meta: Number.isFinite(Number(row.scorePercent)) ? `Score ${formatPercent(row.scorePercent)}` : t(row.status),
              note: t(row.comments) || "Used as supporting evidence inside the report cycle.",
              tone: Number.isFinite(Number(row.scorePercent)) && Number(row.scorePercent) < 75 ? "warn" : "good",
            })),
            historyEmpty: "No supporting grade context is available yet.",
          };
        }
        if (page === "grades-ytd") {
          const quarterBoardRows = [
            ...assignmentHistory,
            ...gradeHistory,
          ].filter(Boolean).filter((row, index, rows) => {
            const rowId = [
              t(row?.assignmentName),
              t(row?.className),
              t(row?.dueDate || row?.dueAt || row?.submittedDate || row?.submittedAt),
            ].join("|");
            return rows.findIndex((candidate) => {
              const candidateId = [
                t(candidate?.assignmentName),
                t(candidate?.className),
                t(candidate?.dueDate || candidate?.dueAt || candidate?.submittedDate || candidate?.submittedAt),
              ].join("|");
              return candidateId === rowId;
            }) === index;
          });
          const quarterBoard = buildQuarterGradeGroups(quarterBoardRows, schoolSetup);
          return {
            title: "Grades YTD",
            lead: gradeHistory.length ?
              `${gradeHistory.length} graded or completed assignment record(s) are available this year.` :
              "No grade history is available yet.",
            metrics: [
              metricCard("Average", Number.isFinite(averageScore) ? formatPercent(averageScore) : "-", Number.isFinite(averageScore) && averageScore < 75 ? "warn" : "good"),
              metricCard("Graded", String(gradeHistory.length), gradeHistory.length ? "good" : "blue"),
              metricCard("Pending", String(parseNumber(assignments.pending)), parseNumber(assignments.pending) ? "warn" : "good"),
              metricCard("Completed", String(parseNumber(assignments.completed)), "good"),
            ],
            calendarTitle: "Quarter Exercise Matrix",
            calendarSummary: !quarterSetupReady ?
              "Quarter setup is temporarily unavailable while school dates are being restored." :
              quarterBoardRows.length ?
              "Use Q1-Q4 to filter the exercise detail rows for the active quarter." :
              "No quarter rows are available yet.",
            quarterBoard: quarterBoard.quarterBoardState === "ok" ? quarterBoard : null,
            quarterBoardMaintenance: quarterBoard.quarterBoardState === "ok" ? null : quarterBoard.maintenance,
            primaryTitle: "Unfinished Assignments: Current Quarter",
            primarySummary: currentQuarterDeadline ?
              `Finish these before ${formatPortalDate(currentQuarterDeadline)} to keep them in this quarter.` :
              "Finish these before the quarter closes to keep them in this quarter.",
            primaryItems: unfinishedCurrentQuarterAssignments.slice(0, 10).map((row) => ({
              title: t(row.assignmentTitle) || "Assignment",
              meta: t(row.meta) || "",
              note: t(row.note) || `Complete before ${currentQuarterDeadline ? formatPortalDate(currentQuarterDeadline) : "the quarter closes"} to keep the work in this quarter.`,
              tone: row.completed ? "good" : row.tone || "warn",
              href: t(row.href),
              links: Array.isArray(row.itemLinks) ? row.itemLinks : [],
            })),
            primaryEmpty: "No unfinished current-quarter assignments are available.",
            historyTitle: "Past Quarters' Unfinished Assignments",
            historySummary: "You can still finish these for practice and progress, but they will not change quarter grades.",
            historyItems: pastQuartersUnfinishedAssignments.slice(0, 12).map((row) => ({
              title: t(row.assignmentTitle) || "Assignment",
              meta: t(row.meta) || "",
              note: t(row.note) || "Late work is visible here for progress monitoring only.",
              tone: row.completed ? "good" : row.tone || "warn",
              href: t(row.href),
              links: Array.isArray(row.itemLinks) ? row.itemLinks : [],
            })),
            historyEmpty: "No past-quarter unfinished assignments are available.",
          };
        }
        const focusEvents = [
          ...overdueHomework.map((row) => buildHomeworkEvent(row, true)),
          ...currentHomework.map((row) => buildHomeworkEvent(row, false)),
          ...reportArchive.slice(0, 10).map((row) => ({
            id: `focus-report-${t(row.id)}`,
            title: `Report | ${t(row.className) || "Class"}`,
            start: t(row.generatedDate),
            allDay: true,
            url: buildStudentReportViewerUrl(row),
            classNames: ["fc-event-report"],
          })),
        ].filter(Boolean);
        return {
          title: "Recommendations for Success",
          lead: recommendationItems.map((item) => item.title).join(". "),
          metrics: [
            metricCard("Attendance", formatPercent(attendancePercent), attendancePercent < 90 ? "warn" : "good"),
            metricCard("Average", Number.isFinite(averageScore) ? formatPercent(averageScore) : "-", Number.isFinite(averageScore) && averageScore < 75 ? "warn" : "good"),
            metricCard("Pending", String(parseNumber(assignments.pending)), parseNumber(assignments.pending) ? "warn" : "good"),
            metricCard("Overdue", String(parseNumber(assignments.overdue)), parseNumber(assignments.overdue) ? "bad" : "good"),
          ],
          calendarTitle: "Priority Calendar",
          calendarSummary: focusEvents.length ?
            "The calendar combines urgent homework and recent report checkpoints." :
            "No urgent priorities are currently plotted.",
          events: focusEvents,
          primaryTitle: "Priority Actions",
          primaryItems: recommendationItems,
          primaryEmpty: "No immediate recommendations are available.",
          historyTitle: "Supporting Evidence",
          historyItems: [...overdueHomework, ...gradeHistory.slice(0, 6)].slice(0, 10).map((row) => ({
            title: t(row.assignmentName || row.className || "Supporting detail"),
            meta: t(row.generatedAt) ?
              formatPortalDateTime(row.generatedAt) :
              formatPortalDate(row.dueAt || row.dueDate || row.submittedAt || row.submittedDate),
            note: t(row.comments) || "Used to support the current recommendation set.",
            tone: t(row.status) === "overdue" ? "bad" : "warn",
          })),
          historyEmpty: "No supporting evidence is available yet.",
        };
      }

      function ensureStudentDetailCalendar() {
        const grid = field("studentDetailCalendarGrid");
        if (!grid) return null;
        if (!window.FullCalendar || !window.FullCalendar.Calendar) {
          grid.innerHTML = "<div class='detail-empty'>FullCalendar could not be loaded.</div>";
          return null;
        }
        if (!state.detailCalendar) {
          state.detailCalendar = new window.FullCalendar.Calendar(grid, {
            initialView: "dayGridMonth",
            height: "auto",
            headerToolbar: {
              left: "prev,next today",
              center: "title",
              right: "",
            },
            buttonText: {
              today: "Today",
            },
            events: [],
          });
        }
        return state.detailCalendar;
      }

      function renderStudentDetailPage() {
        if (state.activePage === "home" || state.activeView !== "home") return;
        const model = buildStudentDetailModel(state.activePage);
        field("studentDetailTitle").textContent = model.title;
        field("studentDetailLead").textContent = model.lead;
        field("studentDetailCalendarTitle").textContent = model.calendarTitle;
        field("studentDetailCalendarSummary").textContent = model.calendarSummary;
        field("studentDetailPrimaryTitle").textContent = model.primaryTitle;
        field("studentDetailPrimarySummary").textContent = model.primarySummary || "";
        field("studentDetailHistoryTitle").textContent = model.historyTitle;
        field("studentDetailHistorySummary").textContent = model.historySummary || "";
        field("studentDetailMetrics")?.replaceChildren(...model.metrics);
        renderDetailList("studentDetailPrimaryList", model.primaryItems, model.primaryEmpty);
        renderDetailList("studentDetailHistoryList", model.historyItems, model.historyEmpty);
        const grid = field("studentDetailCalendarGrid");
        if (!grid) return;
        if (state.activePage === "grades-ytd" && model.quarterBoardMaintenance) {
          state.detailCalendar?.destroy?.();
          state.detailCalendar = null;
          state.detailCalendarHasMounted = false;
          state.detailGradeTable?.destroy?.();
          state.detailGradeTable = null;
          renderQuarterBoardMaintenance(grid, model.quarterBoardMaintenance);
          return;
        }
        if (state.activePage === "grades-ytd" && model.quarterBoard) {
          state.detailCalendar?.destroy?.();
          state.detailCalendar = null;
          state.detailCalendarHasMounted = false;
          state.detailGradeTable?.destroy?.();
          state.detailGradeTable = null;
          renderQuarterGradeBoard(grid, model.quarterBoard);
          return;
        }
        if (!window.FullCalendar?.Calendar) {
          grid.innerHTML = "<div class='detail-empty'>Loading calendar...</div>";
          loadPortalAsset("fullcalendar").then(() => {
            renderStudentDetailPage();
          }).catch((error) => {
            grid.innerHTML = `<div class='detail-empty'>${escapeHtml(error.message || "FullCalendar could not be loaded.")}</div>`;
          });
          return;
        }
        state.detailGradeTable?.destroy?.();
        state.detailGradeTable = null;
        const calendar = ensureStudentDetailCalendar();
        if (!calendar) return;
        calendar.removeAllEvents();
        if (Array.isArray(model.events) && model.events.length) {
          calendar.addEventSource(model.events);
        }
        const anchorDate = t(model.events?.[0]?.start);
        if (anchorDate) {
          calendar.gotoDate(anchorDate);
        }
        calendar.render();
        labelFullCalendarIcons(grid);
        state.detailCalendarHasMounted = true;
      }

      function syncStudentPortalView() {
        const authenticated = field("loginPanel")?.classList.contains("hidden");
        if (!authenticated) {
          delete document.documentElement.dataset.studentActiveSurface;
          field("studentHomeCard")?.classList.add("hidden");
          field("studentDetailPageCard")?.classList.add("hidden");
          field("newsPageCard")?.classList.add("hidden");
          updateActiveStudentNav();
          return;
        }
        const showNews = state.activeView === "news";
        const showHome = !showNews && state.activePage === "home";
        const showDetail = !showNews && state.activePage !== "home";
        document.documentElement.dataset.studentActiveSurface = showNews ? "news" : showDetail ? "detail" : "home";
        field("studentHomeCard")?.classList.toggle("hidden", !showHome);
        field("studentDetailPageCard")?.classList.toggle("hidden", !showDetail);
        field("newsPageCard")?.classList.toggle("hidden", !showNews);
        updateActiveStudentNav();
        if (showNews) {
          if (!state.calendarLoaded) {
            loadCalendar({ deferNewWords: false }).then(() => {
              renderNewsVocabularySurface();
            }).catch(handleError);
          } else if (!state.newWordsLoaded) {
            loadNewWords().then(() => {
              renderNewsVocabularySurface();
            }).catch(handleError);
          } else {
            renderNewsVocabularySurface();
          }
          // Hidden-container first paint can collapse events into dot mode.
          // Re-render after reveal so the month grid and event rows size correctly.
          requestAnimationFrame(() => {
            renderCalendar(state.calendarRows);
            state.studentCalendar?.updateSize?.();
            requestAnimationFrame(() => {
              state.studentCalendar?.updateSize?.();
              syncCalendarAlertDayCells();
              window.SISPortalNav?.scrollPageTop?.();
            });
          });
        }
        if (showDetail) {
          requestAnimationFrame(() => {
            renderStudentDetailPage();
            state.detailCalendar?.updateSize?.();
            window.SISPortalNav?.scrollPageTop?.();
          });
        }
      }

      function setActiveStudentPage(page) {
        state.activePage = normalizeStudentPage(page);
        state.activeView = "home";
        setPastDueHomeworkModalOpen(false);
        setNewsComplianceModalOpen(false);
        closeNewsWeekSetModal();
        syncStudentPortalView();
      }

      function goToStudentMain() {
        setActiveStudentView("home");
        setActiveStudentPage("home");
      }

      function renderDashboard() {
        const root = field("dashboardMetrics");
        const identity = field("studentIdentity");
        const snapshotBadge = field("snapshotBadge");
        const overview = field("studentOverviewSummary");
        if (!root || !identity) return;
        const child = state.dashboard?.child || null;
        const news = state.dashboard?.newsReports || {};
        if (!child) {
          identity.textContent = "Student metrics are not available.";
          root.replaceChildren(metricCard("Tổng quan", "Chưa có dữ liệu"));
          renderCurrentHomeworkOverviewCard({}, 0);
          renderPastDueHomeworkOverviewCard({}, 0);
          renderAttendanceOverviewMetrics({});
          setSummary("attendanceCalendarSummary", "No data yet.");
          setSummary("performanceReportsSummary", "No data yet.");
          setSummary("gradesYtdSummary", "No data yet.");
          setSummary("recommendationsSummary", "No data yet.");
          setSummary("studentEaglesIdValue", "-");
          setSummary("studentNumberValue", "-");
          setSummary("studentNameValue", "-");
          setSummary("studentGradeValue", "-");
          if (overview) overview.textContent = "Student dashboard is not available.";
          if (snapshotBadge) {
            snapshotBadge.textContent = "Chưa có dữ liệu";
            snapshotBadge.className = "chip chip-neutral";
          }
          return;
        }
        const attendance = child.attendance || {};
        const assignments = child.assignments || {};
        const grades = child.grades || {};
        const performance = child.performance || {};
        const totalAttendance = parseNumber(attendance.total);
        const presentAttendance = parseNumber(attendance.present);
        const absentAttendance = parseNumber(attendance.absent);
        const attendancePercent = totalAttendance > 0 ? (presentAttendance / totalAttendance) * 100 : 0;
        const absencePercent = totalAttendance > 0 ? (absentAttendance / totalAttendance) * 100 : 0;
        const pendingHomework = parseNumber(assignments.pending);
        const overdueHomework = parseNumber(assignments.overdue);
        const averageScore = grades.averageScorePercent === null || grades.averageScorePercent === undefined ?
          null :
          Number(grades.averageScorePercent);
        const reportCount = parseNumber(performance.reportCount);
        const absenceTone = absencePercent > 10 ? "bad" : absencePercent > 5 ? "warn" : "good";
        const pendingTone = pendingHomework > 0 ? "amber" : "good";
        const overdueTone = overdueHomework > 0 ? "bad" : "good";
        const scoreTone = Number.isFinite(averageScore) && averageScore < 70 ? "bad" : Number.isFinite(averageScore) && averageScore < 80 ? "warn" : "good";
        const newsSummary = news.statusSummary || {};
        const approvedNews = parseNumber(newsSummary.approved);
        const waitingNews = parseNumber(newsSummary.submitted);
        const reviseNews = parseNumber(newsSummary.revisionRequested);
        const reportTone = reportCount > 0 ? "good" : "blue";
        const waitingTone = waitingNews > 0 ? "blue" : "good";
        const reviseTone = reviseNews > 0 ? "purple" : "good";
        const displayEaglesId = t(child.eaglesId);
        const displayName = t(child.englishName || child.fullName || child.eaglesId);
        identity.textContent = `${displayName} | ${displayEaglesId} | ${gradeLabel(child.currentGrade || "No class")}`;
        setSummary("studentEaglesIdValue", t(child.eaglesId) || "-");
        setSummary("studentNumberValue", t(child.studentNumber) || "-");
        setSummary("studentNameValue", t(child.fullName || child.englishName || child.eaglesId) || "-");
        setSummary("studentGradeValue", gradeLabel(child.currentGrade) || "-");
        if (overview) {
          overview.textContent = displayEaglesId ? `${displayName} (${displayEaglesId})` : displayName;
        }
        root.replaceChildren(
          metricCard("Attendance SYTD", formatPercent(attendancePercent), "good"),
          metricCard("Absent SYTD", formatPercent(absencePercent), absenceTone),
          metricCard("Homework Pending", String(pendingHomework), pendingTone),
          metricCard("Homework Overdue", String(overdueHomework), overdueTone),
          metricCard("Average Score", Number.isFinite(averageScore) ? formatPercent(averageScore) : "-", scoreTone),
          metricCard("Performance Reports", String(reportCount), reportTone),
          metricCard("News Approved", String(approvedNews), approvedNews ? "good" : "blue"),
          metricCard("News Waiting", String(waitingNews), waitingTone),
          metricCard("News Revise", String(reviseNews), reviseTone),
        );
        renderCurrentHomeworkOverviewCard(child, pendingHomework);
        renderPastDueHomeworkOverviewCard(child, overdueHomework);
        renderAttendanceOverviewMetrics(child);
        setSummary(
          "attendanceCalendarSummary",
          totalAttendance > 0 ?
          `Attendance SYTD: ${presentAttendance}/${totalAttendance} present (${formatPercent(attendancePercent)}), absent ${absentAttendance}.` :
          "Attendance SYTD has not been recorded yet."
        );
        setSummary(
          "performanceReportsSummary",
          `Performance reports SYTD: ${reportCount}. Archive access for prior school years is available through report exports.`
        );
        setSummary(
          "gradesYtdSummary",
          Number.isFinite(averageScore) ?
          `Grade average YTD: ${formatPercent(averageScore)}.` :
          "Grade average YTD is not available yet."
        );
        const recommendations = [];
        if (overdueHomework > 0) recommendations.push("Clear past-due homework first.");
        if (pendingHomework > 2) recommendations.push("Use a fixed daily homework block.");
        if (totalAttendance > 0 && attendancePercent < 90) recommendations.push("Improve attendance consistency to protect outcomes.");
        if (Number.isFinite(averageScore) && averageScore < 75) recommendations.push("Prioritize review on low-scoring topics this week.");
        if (parseNumber(news.submittedCount) === 0) recommendations.push("Submit the daily news report every open day.");
        if (!recommendations.length) recommendations.push("Maintain the current routine and run one weekly progress review.");
        setSummary("recommendationsSummary", recommendations.join(" "));
        if (snapshotBadge) {
          snapshotBadge.textContent = `HS ${t(child.eaglesId)}`;
          snapshotBadge.className = "chip chip-ok";
        }
        if (state.calendarLoaded) renderNewsQueue();
      }

      function normalizeNewsReviewStatusToken(reviewStatus = "") {
        const token = normalizeLower(reviewStatus);
        if (token === "approved") return "approved";
        if (
          token === "revision-requested" ||
          token === "revision" ||
          token === "request-revision"
        )
          return "revision-requested";
        return "submitted";
      }

      function resolveNewsChipToken(status = "", reviewStatus = "", awaitingReReview = false) {
        const normalizedStatus = normalizeLower(status);
        const normalizedReview = normalizeNewsReviewStatusToken(reviewStatus);
        if (normalizedReview === "revision-requested") return "revise";
        if (normalizedStatus === "ready") return "ready";
        if (normalizedStatus === "draft") return "draft";
        if (normalizedStatus === "open") return "open";
        if (normalizedStatus === "upcoming") return "upcoming";
        if (normalizedStatus === "missed") return "none-submitted";
        if (awaitingReReview === true) return "waiting";
        if (normalizedReview === "approved") return "approved";
        if (normalizedStatus === "completed" || normalizedReview === "submitted")
          return "submitted";
        return "none-submitted";
      }

      function newsStatusLabel(status = "", reviewStatus = "", awaitingReReview = false) {
        const token = resolveNewsChipToken(status, reviewStatus, awaitingReReview);
        if (token === "approved") return "Approved";
        if (token === "waiting") return "Waiting";
        if (token === "revise") return "Revise";
        if (token === "ready") return "Ready";
        if (token === "draft") return "Draft";
        if (token === "submitted") return "Submitted";
        if (token === "open") return "Open";
        if (token === "upcoming") return "Opens at 02:00";
        return "None Submitted";
      }

      function newsStatusColorToken(status = "", reviewStatus = "", awaitingReReview = false) {
        const token = resolveNewsChipToken(status, reviewStatus, awaitingReReview);
        if (token === "approved") return "green";
        if (token === "revise") return "revise";
        if (token === "ready") return "turquoise";
        if (token === "draft") return "blue";
        if (token === "submitted") return "amber";
        if (token === "waiting") return "purple";
        if (token === "open") return "blue";
        if (token === "upcoming") return "blue";
        return "red";
      }

      function newsStatusTone(status = "", reviewStatus = "", awaitingReReview = false) {
        const token = newsStatusColorToken(status, reviewStatus, awaitingReReview);
        if (token === "revise") return "revise";
        if (token === "purple") return "revise";
        if (token === "blue") return "open";
        if (token === "amber") return "warn";
        if (token === "red") return "bad";
        if (token === "turquoise") return "checked";
        return "good";
      }

      function newsReviewLabel(status = "", reviewStatus = "", awaitingReReview = false) {
        const normalizedStatus = normalizeLower(status);
        const normalizedReview = normalizeNewsReviewStatusToken(reviewStatus);
        if (normalizedReview === "approved") return "Approved";
        if (awaitingReReview === true) return "Waiting";
        if (normalizedReview === "revision-requested") return "Revise";
        if (normalizedStatus === "ready") return "Ready";
        if (normalizedStatus === "draft") return "Draft";
        if (normalizedStatus === "completed") return "Submitted";
        if (normalizedStatus === "open") return "Open";
        return "None Submitted";
      }

      function isoWeekStart(dateText = "") {
        const raw = t(dateText);
        if (!raw) return "";
        const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ?
          new Date(`${raw}T00:00:00Z`) :
          new Date(raw);
        if (!date || Number.isNaN(date.getTime())) return "";
        const day = date.getUTCDay();
        const diff = day === 0 ? -6 : 1 - day; // Monday start
        date.setUTCDate(date.getUTCDate() + diff);
        return date.toISOString().slice(0, 10);
      }

      function isoWeekEndFromStart(weekStart = "") {
        const raw = t(weekStart);
        if (!raw) return "";
        const date = new Date(`${raw}T00:00:00Z`);
        if (!date || Number.isNaN(date.getTime())) return "";
        date.setUTCDate(date.getUTCDate() + 6);
        return date.toISOString().slice(0, 10);
      }

      function chipClassForTone(tone = "") {
        const normalized = normalizeLower(tone);
        if (normalized === "good" || normalized === "ok" || normalized === "positive")
          return "chip-ok";
        if (normalized === "checked") return "chip-checked";
        if (normalized === "open") return "chip-open";
        if (normalized === "revise") return "chip-revise";
        if (normalized === "warn" || normalized === "warning") return "chip-warn";
        if (normalized === "bad" || normalized === "error") return "chip-bad";
        return "chip-neutral";
      }

      function newsStatusChipHtml(status = "", reviewStatus = "", awaitingReReview = false) {
        const label = newsStatusLabel(status, reviewStatus, awaitingReReview);
        const cls = chipClassForTone(
          newsStatusTone(status, reviewStatus, awaitingReReview),
        );
        const span = document.createElement("span");
        span.className = "chip " + cls;
        span.textContent = label;
        return span.outerHTML;
      }

      function newsReviewChipHtml(status = "", reviewStatus = "", awaitingReReview = false) {
        const label = newsReviewLabel(status, reviewStatus, awaitingReReview);
        const normalizedReview = normalizeNewsReviewStatusToken(reviewStatus);
        const tone =
          normalizedReview === "approved" ? "good" :
          awaitingReReview === true ? "revise" :
          normalizedReview === "revision-requested" ? "revise" :
          normalizeLower(status) === "completed" ? "warn" :
          normalizeLower(status) === "open" ? "open" :
          "bad";
        const cls = chipClassForTone(tone);
        const span = document.createElement("span");
        span.className = "chip " + cls;
        span.textContent = label;
        return span.outerHTML;
      }

      function normalizeNewsReportItem(entry = {}) {
        const reportDate = t(entry?.reportDate || entry?.date).slice(0, 10);
        if (!reportDate) return null;
        return {
          id: t(entry?.id) || `news-report:${reportDate}`,
          reportSequence: Math.max(1, Number(entry?.reportSequence) || 1),
          reportDate,
          sourceLink: t(entry?.sourceLink),
          articleTitle: t(entry?.articleTitle),
          byline: t(entry?.byline),
          articleDateline: t(entry?.articleDateline),
          leadSynopsis: t(entry?.leadSynopsis),
          actionActor: t(entry?.actionActor),
          actionAffected: t(entry?.actionAffected),
          actionWhere: t(entry?.actionWhere),
          actionWhat: t(entry?.actionWhat),
          actionWhy: t(entry?.actionWhy),
          biasAssessment: t(entry?.biasAssessment),
          vocabulary: Array.isArray(entry?.vocabulary) ? entry.vocabulary.map((row) => ({
            partOfSpeech: t(row?.partOfSpeech),
            english: t(row?.english),
            vietnamese: t(row?.vietnamese),
            syllabication: normalizeSyllabication(row?.syllabication),
            definition: definitionText(row?.definition),
            esl: row?.esl && typeof row.esl === "object" ? row.esl : {},
          })) : [],
          submittedAt: t(entry?.submittedAt),
          submissionState: normalizeLower(entry?.submissionState),
          firstSubmittedAt: t(entry?.firstSubmittedAt),
          reviewStatus: normalizeNewsReviewStatusToken(entry?.reviewStatus),
          awaitingReReview: entry?.awaitingReReview === true,
          currentMmrPassed: entry?.currentMmrPassed === true,
          editableUntil: t(entry?.editableUntil),
          reviewNote: t(entry?.reviewNote),
          validationIssuesJson: entry?.validationIssuesJson && typeof entry.validationIssuesJson === "object" && !Array.isArray(entry.validationIssuesJson)
            ? entry.validationIssuesJson
            : {},
          requiredTasks: Array.isArray(entry?.requiredTasks) ? entry.requiredTasks : [],
          warningTasks: Array.isArray(entry?.warningTasks) ? entry.warningTasks : [],
          mmrFailedFields: entry?.mmrFailedFields && typeof entry.mmrFailedFields === "object" ? entry.mmrFailedFields : {},
          warningFields: entry?.warningFields && typeof entry.warningFields === "object" ? entry.warningFields : {},
        };
      }

      function newsWeekSetViewerSortValue(item = {}) {
        return t(item?.submittedAt) || t(item?.reportDate);
      }

      function sortNewsWeekSetViewerItems(items = []) {
        const source = Array.isArray(items) ? items : [];
        return [...source].sort((left, right) => {
          const submittedCompare = newsWeekSetViewerSortValue(right).localeCompare(
            newsWeekSetViewerSortValue(left),
          );
          if (submittedCompare !== 0) return submittedCompare;
          const dateCompare = t(right?.reportDate).localeCompare(t(left?.reportDate));
          if (dateCompare !== 0) return dateCompare;
          return t(right?.id).localeCompare(t(left?.id));
        });
      }

      function newsWeekSetId(weekStart = "") {
        const child = state.dashboard?.child || {};
        const studentToken =
          t(child?.eaglesId) || t(child?.studentNumber) || t(child?.fullName) || "student";
        const weekToken = t(weekStart) || "week";
        return `news-week-set:${studentToken}:${weekToken}`;
      }

      function buildNewsWeekSetsFromItems(items = []) {
        const grouped = new Map();
        (Array.isArray(items) ? items : []).forEach((entry) => {
          const report = normalizeNewsReportItem(entry);
          if (!report) return;
          const weekStart = isoWeekStart(report.reportDate);
          if (!weekStart) return;
          const existing = grouped.get(weekStart) || {
            id: newsWeekSetId(weekStart),
            weekStart,
            weekEnd: isoWeekEndFromStart(weekStart),
            reports: [],
            reportCount: 0,
            draftCount: 0,
            readyCount: 0,
            approvedCount: 0,
            submittedCount: 0,
            awaitingReReviewCount: 0,
            revisionRequestedCount: 0,
            latestSubmittedAt: "",
            latestReportDate: "",
            latestReportId: "",
            _submittedReportCount: 0,
          };
          existing.reports.push(report);
          if (report.submissionState === "draft") existing.draftCount += 1;
          else if (report.submissionState === "ready") existing.readyCount += 1;
          else {
            existing._submittedReportCount += 1;
            if (report.reviewStatus === "approved") existing.approvedCount += 1;
            else if (report.reviewStatus === "revision-requested")
              existing.revisionRequestedCount += 1;
            else if (report.awaitingReReview === true) existing.awaitingReReviewCount += 1;
            else existing.submittedCount += 1;
            const candidateKey = t(report.submittedAt || report.firstSubmittedAt) || t(report.reportDate);
            const latestKey = t(existing.latestSubmittedAt) || t(existing.latestReportDate);
            if (!latestKey || candidateKey > latestKey) {
              existing.latestSubmittedAt = t(report.submittedAt || report.firstSubmittedAt);
              existing.latestReportDate = t(report.reportDate);
              existing.latestReportId = t(report.id);
            }
          }
          grouped.set(weekStart, existing);
        });
        return Array.from(grouped.values())
          .map((entry) => {
            const reports = sortNewsWeekSetViewerItems(entry.reports);
            return {
              id: entry.id,
              weekStart: t(entry.weekStart),
              weekEnd: t(entry.weekEnd),
              reports,
              reportCount: entry._submittedReportCount || 0,
              draftCount: entry.draftCount,
              readyCount: entry.readyCount,
              approvedCount: entry.approvedCount,
              submittedCount: entry.submittedCount,
              awaitingReReviewCount: entry.awaitingReReviewCount,
              revisionRequestedCount: entry.revisionRequestedCount,
              latestSubmittedAt: t(entry.latestSubmittedAt),
              latestReportDate: t(entry.latestReportDate),
              latestReportId: t(entry.latestReportId),
            };
          })
          .sort((left, right) => {
            const weekCompare = t(right?.weekStart).localeCompare(t(left?.weekStart));
            if (weekCompare !== 0) return weekCompare;
            return t(right?.latestSubmittedAt).localeCompare(t(left?.latestSubmittedAt));
          });
      }

      function buildNewsWeekSetsFromState() {
        const source = Array.isArray(state.newsItems) ? state.newsItems : [];
        return buildNewsWeekSetsFromItems(source);
      }

      function studentNewsCalendarLookbackDays() {
        const today = t(state.window?.todayDate) || portalIsoDateKey(new Date());
        const setup = state.dashboard?.child?.schoolSetup || state.dashboard?.schoolSetup || null;
        const quarter = schoolSetupQuarterForIsoDate(today, setup);
        const quarterStart = parseIsoDateKey(t(quarter?.startDate).slice(0, 10));
        const todayDate = parseIsoDateKey(today);
        if (!quarterStart || !todayDate) return 49;
        const quarterToDateDays = Math.floor((todayDate.getTime() - quarterStart.getTime()) / 86400000) + 1;
        return Math.max(49, quarterToDateDays);
      }

      function ensureNewsWeekSets() {
        if (!Array.isArray(state.newsWeekSets) || !state.newsWeekSets.length) {
          try {
            state.newsWeekSets = buildNewsWeekSetsFromState();
          } catch (error) {
            console.error("ensureNewsWeekSets: failed to build", error);
            state.newsWeekSets = [];
          }
        }
        return state.newsWeekSets;
      }

      function weeklyMinimumNewsReports() {
        return Math.max(
          1,
          Number.parseInt(
            String(state.dashboard?.newsReports?.weeklyMinimumReports || 5),
            10,
          ) || 5,
        );
      }

      function newsWeekSetStatusToken(weekSet = {}) {
        const approvedCount = Math.max(
          0,
          Number.parseInt(String(weekSet?.approvedCount || 0), 10) || 0,
        );
        const submittedCount = Math.max(
          0,
          Number.parseInt(String(weekSet?.submittedCount || 0), 10) || 0,
        );
        const awaitingReReviewCount = Math.max(
          0,
          Number.parseInt(
            String(
              weekSet?.awaitingReReviewCount ||
              weekSet?.waitingCount ||
              0,
            ),
            10,
          ) || 0,
        );
        const revisionRequestedCount = Math.max(
          0,
          Number.parseInt(String(weekSet?.revisionRequestedCount || 0), 10) || 0,
        );
        const reportCount = Math.max(
          0,
          Number.parseInt(String(weekSet?.reportCount || 0), 10) || 0,
        );
        const draftCount = Math.max(0, Number.parseInt(String(weekSet?.draftCount || 0), 10) || 0);
        const readyCount = Math.max(0, Number.parseInt(String(weekSet?.readyCount || 0), 10) || 0);
        const requiredReports = weeklyMinimumNewsReports();
        if (reportCount === 0 && readyCount > 0) return "ready";
        if (reportCount === 0 && draftCount > 0) return "draft";
        if (reportCount >= requiredReports && approvedCount >= requiredReports) return "approved";
        if (revisionRequestedCount > 0) return "revise";
        if (awaitingReReviewCount > 0) return "waiting";
        if (submittedCount > 0) return "submitted";
        return "submitted";
      }

      function newsWeekSetStatusLabel(token = "") {
        const normalized = normalizeLower(token);
        if (normalized === "approved") return "Approved";
        if (normalized === "revise") return "Revise";
        if (normalized === "waiting") return "Waiting";
        if (normalized === "submitted") return "Submitted";
        if (normalized === "ready") return "Ready";
        if (normalized === "draft") return "Draft";
        return "Waiting";
      }

      function newsWeekSetStatusChipHtml(token = "") {
        const normalized = normalizeLower(token);
        const tone =
          normalized === "approved" ? "good" :
          normalized === "revise" || normalized === "waiting" ? "revise" :
          normalized === "draft" || normalized === "ready" ? "neutral" :
          "warn";
        const span = document.createElement("span");
        span.className = `chip ${chipClassForTone(tone)}`;
        span.textContent = newsWeekSetStatusLabel(normalized);
        return span.outerHTML;
      }

      function newsQueueSummaryChipHtml(label = "", count = 0, tone = "") {
        const span = document.createElement("span");
        span.className = `chip ${chipClassForTone(tone)} queue-summary-chip`;
        const labelSpan = document.createElement("span");
        labelSpan.className = "queue-summary-chip-label";
        labelSpan.textContent = t(label);
        const countSpan = document.createElement("strong");
        countSpan.className = "queue-summary-chip-count";
        countSpan.textContent = String(Math.max(0, Number.parseInt(String(count), 10) || 0));
        span.append(labelSpan, countSpan);
        return span.outerHTML;
      }

      function renderNewsQueueSummaryChips(summaryEl, summary = {}) {
        if (!summaryEl) return;
        const counts = {
          submitted: Math.max(0, Number.parseInt(String(summary?.submitted || 0), 10) || 0),
          revise: Math.max(0, Number.parseInt(String(summary?.revise || 0), 10) || 0),
          waiting: Math.max(0, Number.parseInt(String(summary?.waiting || 0), 10) || 0),
          approved: Math.max(0, Number.parseInt(String(summary?.approved || 0), 10) || 0),
        };
        summaryEl.innerHTML = [
          newsQueueSummaryChipHtml("Submitted", counts.submitted, "warn"),
          newsQueueSummaryChipHtml("Needs revision", counts.revise, "bad"),
          newsQueueSummaryChipHtml("Awaiting approval", counts.waiting, "revise"),
          newsQueueSummaryChipHtml("Approved", counts.approved, "good"),
        ].join("");
        summaryEl.setAttribute(
          "aria-label",
          `Submitted ${counts.submitted}; Needs revision ${counts.revise}; Awaiting approval ${counts.waiting}; Approved ${counts.approved}`,
        );
      }

      function summarizeNewsWeekSetStatuses(weekSets = []) {
        const summary = {
          approved: 0,
          submitted: 0,
          waiting: 0,
          revise: 0,
        };
        (Array.isArray(weekSets) ? weekSets : []).forEach((entry) => {
          const token = newsWeekSetStatusToken(entry);
          if (token === "approved") summary.approved += 1;
          else if (token === "revise") summary.revise += 1;
          else if (token === "waiting") summary.waiting += 1;
          else summary.submitted += 1;
        });
        return summary;
      }

      function newsWeekSetById(weekSetId = "", weekSets = null) {
        const id = t(weekSetId);
        if (!id) return null;
        const source =
          Array.isArray(weekSets) ? weekSets :
          Array.isArray(state.newsWeekSets) ? state.newsWeekSets :
          [];
        return source.find((entry) => t(entry?.id) === id) || null;
      }

      function newsWeekSetContainingReportDate(reportDate = "", weekSets = null) {
        const dateKey = t(reportDate).slice(0, 10);
        if (!dateKey) return null;
        const source =
          Array.isArray(weekSets) ? weekSets :
          Array.isArray(state.newsWeekSets) ? state.newsWeekSets :
          [];
        return source.find((entry) =>
          (Array.isArray(entry?.reports) ? entry.reports : []).some(
            (report) => t(report?.reportDate) === dateKey,
          ),
        ) || null;
      }

      function newsViewerItemStatusChipModel(item = {}) {
        const submissionState = normalizeLower(item?.submissionState);
        if (submissionState === "draft" || submissionState === "ready") return {
          label: "-",
          tone: "neutral"
        };
        const hasStatus = Boolean(t(item?.reviewStatus)) || item?.awaitingReReview === true;
        if (!hasStatus) return {
          label: "-",
          tone: "neutral"
        };
        const status = normalizeNewsReviewStatusToken(item?.reviewStatus);
        if (status === "approved") return {
          label: "Approved",
          tone: "good"
        };
        if (status === "revision-requested") return {
          label: "Revise",
          tone: "revise"
        };
        if (status === "submitted" && item?.awaitingReReview === true)
          return {
            label: "Waiting",
            tone: "revise"
          };
        if (status === "submitted") return {
          label: "Submitted",
          tone: "warn"
        };
        return {
          label: "-",
          tone: "neutral"
        };
      }

      function setNewsViewerStatusChip(item = {}) {
        const chip = field("newsViewerReviewStatusChip");
        if (!chip) return;
        const model = newsViewerItemStatusChipModel(item);
        chip.className = `chip ${chipClassForTone(model.tone)}`;
        chip.textContent = model.label;
      }

      function canEditNewsWeekSetViewerItem(item = {}) {
        const status = normalizeNewsReviewStatusToken(item?.reviewStatus);
        if (status === "approved") return false;
        if (status === "revision-requested") return true;
        const editableUntil = t(item?.editableUntil);
        const editableUntilMs = editableUntil ? Date.parse(editableUntil) : Number.NaN;
        if (Number.isFinite(editableUntilMs)) return Date.now() < editableUntilMs;
        const openReportDate = t(state.window?.reportDate).slice(0, 10);
        return Boolean(openReportDate && t(item?.reportDate).slice(0, 10) === openReportDate);
      }

      function renderNewsWeekSetViewerFeedback(item = {}) {
        const shell = field("newsWeekSetModalFeedback");
        const deadlineEl = field("newsWeekSetModalDeadline");
        const noteEl = field("newsWeekSetModalTeacherNote");
        const bodyEl = field("newsWeekSetModalFeedbackBody");
        if (!shell || !deadlineEl || !noteEl || !bodyEl) return;
        const reviewNote = stripComplianceBlockFromReviewNote(item?.reviewNote || "");
        const issueMap =
          item?.validationIssuesJson && typeof item.validationIssuesJson === "object" ?
            item.validationIssuesJson :
            {};
        const pendingIssues = Object.fromEntries(
          Object.entries(issueMap).filter(([, entry]) => t(entry?.status).toLowerCase() !== "fixed")
        );
        const fallbackFailedFields = item?.mmrFailedFields && typeof item.mmrFailedFields === "object"
          ? item.mmrFailedFields
          : {};
        const issueSource = Object.keys(pendingIssues).length ? pendingIssues : fallbackFailedFields;
        const rows = buildStudentFeedbackRowsFromTasks(
          issueSource,
          Array.isArray(item?.requiredTasks) ? item.requiredTasks : [],
        );
        const editableUntil = t(item?.editableUntil);
        const shouldShow = Boolean(reviewNote || rows.length || editableUntil);
        shell.classList.toggle("hidden", !shouldShow);
        if (!shouldShow) return;
        const deadlineText = t(item?.reviewStatus) === "revision-requested" ?
          "Admin requested revision: editing remains available until you resubmit." :
          editableUntil ?
            `Revision deadline: you can check and submit again until ${formatPortalDateTime(editableUntil)}.` :
            "";
        deadlineEl.textContent = deadlineText;
        deadlineEl.classList.toggle("hidden", !deadlineText);
        noteEl.textContent = reviewNote;
        noteEl.classList.toggle("hidden", !reviewNote);
        renderStudentFeedbackRows(
          bodyEl,
          rows,
          "No line-by-line fixes were listed. Read the teacher note above and check again."
        );
      }

      function newsViewerFieldElement(fieldKey = "") {
        const id = NEWS_VIEWER_MODAL_FIELD_IDS[t(fieldKey)];
        return id ? field(id) : null;
      }

      function setNewsViewerFieldValue(fieldKey = "", value = "") {
        const input = newsViewerFieldElement(fieldKey);
        if (!input) return;
        input.value = t(value);
      }

      function readNewsViewerFieldValue(fieldKey = "") {
        const input = newsViewerFieldElement(fieldKey);
        if (!input) return "";
        return t(input.value);
      }

      function setNewsWeekSetModalStatus(message = "") {
        const statusEl = field("newsWeekSetModalStatus");
        if (!statusEl) return;
        statusEl.textContent = t(message) || "Viewer is ready.";
      }

      function newsWeekSetViewerCurrentItem() {
        const items = Array.isArray(state.newsWeekSetViewerItems) ?
          state.newsWeekSetViewerItems :
          [];
        const index = Number.parseInt(String(state.newsWeekSetViewerIndex), 10);
        if (!items.length || !Number.isFinite(index) || index < 0) return null;
        return items[index] || null;
      }

      function syncNewsWeekSetViewerControls() {
        const items = Array.isArray(state.newsWeekSetViewerItems) ?
          state.newsWeekSetViewerItems :
          [];
        const index = Number.parseInt(String(state.newsWeekSetViewerIndex), 10);
        const active = newsWeekSetViewerCurrentItem();
        const total = items.length;
        const pending = state.newsWeekSetViewerPending === true;
        const pendingAction = t(state.newsWeekSetViewerPendingAction);
        const canEdit = Boolean(active) && canEditNewsWeekSetViewerItem(active) && !pending;
        const indexEl = field("newsWeekSetModalIndex");
        if (indexEl)
          indexEl.textContent =
          total > 0 && index >= 0 ? `${index + 1} / ${total}` : "0 / 0";
        const prevBtn = field("newsWeekSetModalPrevBtn");
        if (prevBtn instanceof HTMLButtonElement) {
          prevBtn.disabled = total === 0 || index <= 0 || pending;
        }
        const nextBtn = field("newsWeekSetModalNextBtn");
        if (nextBtn instanceof HTMLButtonElement) {
          nextBtn.disabled = total === 0 || index >= total - 1 || pending;
        }
        const checkBtn = field("newsWeekSetModalCheckBtn");
        if (checkBtn instanceof HTMLButtonElement) {
          checkBtn.disabled = !canEdit;
          checkBtn.textContent = pendingAction === "check" ? "Checking..." : "Check";
        }
        const submitBtn = field("newsWeekSetModalSubmitBtn");
        if (submitBtn instanceof HTMLButtonElement) {
          submitBtn.disabled = !canEdit;
          submitBtn.textContent = pendingAction === "submit" ? "Submitting..." : "Submit";
        }
        Object.keys(NEWS_VIEWER_MODAL_FIELD_IDS).forEach((fieldKey) => {
          const input = newsViewerFieldElement(fieldKey);
          if (input) input.disabled = !canEdit;
        });
        Array.from(document.querySelectorAll("#newsWeekSetModalVocabularyRows input, #newsWeekSetModalVocabularyRows select, #newsWeekSetModalVocabularyRows textarea, #newsWeekSetModalVocabularyRows .news-vocabulary-remove"))
          .forEach((input) => { input.disabled = !canEdit; });
      }

      function renderNewsWeekSetViewer() {
        const weekSet = newsWeekSetById(state.newsWeekSetViewerWeekSetId);
        const active = newsWeekSetViewerCurrentItem();
        const metaEl = field("newsWeekSetModalMeta");
        if (metaEl) {
          if (!weekSet) {
            metaEl.textContent = "Open a week set to review and resubmit reports.";
          } else {
            const child = state.dashboard?.child || {};
            const studentLabel =
              t(child?.fullName || child?.englishName || child?.eaglesId) || "Student";
            const level = gradeLabel(child?.currentGrade) || "-";
            metaEl.textContent =
              `${formatPortalDate(weekSet.weekStart)} - ${formatPortalDate(weekSet.weekEnd)} | ${studentLabel} | ${level}`;
          }
        }
        setPortalReportDateInput("newsViewerReportDate", active?.reportDate || "");
        setNewsViewerStatusChip(active || {});
        setInputValue(
          "newsViewerSubmittedAt",
          active?.submittedAt ? formatPortalDateTime(active.submittedAt) : "-",
        );
        Object.keys(NEWS_VIEWER_MODAL_FIELD_IDS).forEach((fieldKey) => {
          setNewsViewerFieldValue(fieldKey, active?.[fieldKey] || "");
        });
        renderNewsSentenceFeedback("newsViewerActionWhy", active?.mmrFailedFields?.actionWhy || {});
        renderNewsSentenceFeedback("newsViewerBiasAssessment", active?.mmrFailedFields?.biasAssessment || {});
        renderVocabularyRows(field("newsWeekSetModalVocabularyRows"), active?.vocabulary || [], { editableExisting: true });
        renderNewsWeekSetViewerFeedback(active || {});
        syncNewsWeekSetViewerControls();
      }

      function setNewsWeekSetModalOpen(open) {
        const shouldOpen = Boolean(open);
        state.newsWeekSetModalOpen = shouldOpen;
        const modal = field("newsWeekSetModal");
        if (!modal) return;
        modal.classList.toggle("hidden", !shouldOpen);
        syncPortalModalBodyState();
      }

      function closeNewsWeekSetModal() {
        setNewsWeekSetModalOpen(false);
        state.newsWeekSetViewerWeekSetId = "";
        state.newsWeekSetViewerItems = [];
        state.newsWeekSetViewerIndex = -1;
        state.newsWeekSetViewerPending = false;
        state.newsWeekSetViewerPendingAction = "";
        renderNewsWeekSetViewer();
        setNewsWeekSetModalStatus("");
      }

      function shiftNewsWeekSetViewer(offset = 0) {
        const items = Array.isArray(state.newsWeekSetViewerItems) ?
          state.newsWeekSetViewerItems :
          [];
        if (!items.length) return;
        const parsedOffset = Number.parseInt(String(offset), 10);
        if (!Number.isFinite(parsedOffset) || parsedOffset === 0) return;
        const currentIndex = Number.parseInt(String(state.newsWeekSetViewerIndex), 10);
        const baseIndex = Number.isFinite(currentIndex) ? currentIndex : 0;
        const nextIndex = Math.max(0, Math.min(items.length - 1, baseIndex + parsedOffset));
        if (nextIndex === baseIndex) return;
        state.newsWeekSetViewerIndex = nextIndex;
        renderNewsWeekSetViewer();
        setNewsWeekSetModalStatus(`Viewing ${nextIndex + 1} / ${items.length} in selected week set.`);
      }

      function openNewsWeekSetModalByWeekSetId(weekSetId = "", options = {}) {
        const id = t(weekSetId);
        if (!id) return false;
        const weekSet = newsWeekSetById(id, ensureNewsWeekSets());
        if (!weekSet) return false;
        const items = sortNewsWeekSetViewerItems(weekSet.reports);
        const preferredId = t(options?.reportId);
        const preferredDate = t(options?.reportDate).slice(0, 10);
        const preferredIdIndex = preferredId ? items.findIndex((entry) => t(entry?.id) === preferredId) : -1;
        const preferredIndex = preferredIdIndex >= 0 ? preferredIdIndex : preferredDate ?
          items.findIndex((entry) => t(entry?.reportDate) === preferredDate) :
          -1;
        state.newsWeekSetViewerWeekSetId = id;
        state.newsWeekSetViewerItems = items;
        state.newsWeekSetViewerIndex = preferredIndex >= 0 ? preferredIndex : 0;
        state.newsWeekSetViewerPending = false;
        state.newsWeekSetViewerPendingAction = "";
        renderNewsWeekSetViewer();
        setNewsWeekSetModalOpen(true);
        if (!(options && options.silentStatus)) {
          setNewsWeekSetModalStatus(
            `Opened week set ${t(weekSet?.weekStart)} to ${t(weekSet?.weekEnd)}.`,
          );
        }
        return true;
      }

      function openNewsWeekSetModalByReportDate(reportDate = "", options = {}) {
        const dateKey = t(reportDate).slice(0, 10);
        if (!dateKey) return false;
        const weekSet = newsWeekSetContainingReportDate(dateKey, ensureNewsWeekSets());
        if (!weekSet) return false;
        return openNewsWeekSetModalByWeekSetId(weekSet.id, {
          ...options,
          reportDate: dateKey,
        });
      }

      function openNewsWeekSetModalByReportId(reportId = "", options = {}) {
        const id = t(reportId);
        if (!id) return false;
        const weekSet = ensureNewsWeekSets().find((entry) =>
          Array.isArray(entry?.reports) && entry.reports.some((report) => t(report?.id) === id),
        );
        if (!weekSet) return false;
        return openNewsWeekSetModalByWeekSetId(weekSet.id, {
          ...options,
          reportId: id,
        });
      }

      function renderNewsQueueTable(bodyId, items = []) {
        const body = field(bodyId);
        if (!body) return;
        const source = Array.isArray(items) ? items : [];
        if (!source.length) {
          body.innerHTML = "<tr><td colspan=\"5\">No student week sets found.</td></tr>";
          return;
        }
        body.innerHTML = source.map((item) => {
          const weekSetId = escapeHtml(t(item?.id));
          const statusToken = newsWeekSetStatusToken(item);
          const reportCount = Math.max(
            0,
            Number.parseInt(String(item?.reportCount || 0), 10) || 0,
          );
          const latestDate = t(item?.latestReportDate || item?.reports?.[0]?.reportDate);
          const latestHtml = formatQueueLatestSubmissionHtml(item?.latestSubmittedAt, latestDate);
          return `<tr data-news-week-set-id="${weekSetId}">\n            <td>${escapeHtml(formatPortalWeekRange(item?.weekStart, item?.weekEnd))}</td>\n            <td>${escapeHtml(`${reportCount}/${weeklyMinimumNewsReports()}`)}</td>\n            <td>${newsWeekSetStatusChipHtml(statusToken)}</td>\n            <td>${latestHtml}</td>\n            <td><button type="button" class="queue-row-btn portal-button portal-button-info portal-button-open-week-set" data-open-news-week-set="${weekSetId}" data-open-news-report-date="${escapeHtml(latestDate)}">Open Week Set</button></td>\n          </tr>`;
        }).join("");
        body.querySelectorAll(".queue-row-btn").forEach((button) => {
          button.title = "Open Week Set";
          button.setAttribute("aria-label", button.title);
        });
      }

      function renderNewsQueue() {
        let weekSets = [];
        try {
          weekSets = buildNewsWeekSetsFromState();
          state.newsWeekSets = weekSets;
        } catch (error) {
          console.error("renderNewsQueue: failed to build student week sets", error);
          weekSets = [];
          state.newsWeekSets = [];
        }
        const submittedWeekSets = weekSets.filter((weekSet) => Number(weekSet?.reportCount) > 0);
        const summary = summarizeNewsWeekSetStatuses(submittedWeekSets);
        const summaryEl = field("newsQueueSummary");
        renderNewsQueueSummaryChips(summaryEl, summary);
        const summaryPageEl = field("newsPageQueueSummary");
        renderNewsQueueSummaryChips(summaryPageEl, summary);
        renderNewsQueueTable("newsQueueBody", weekSets);
        renderNewsQueueTable("newsPageQueueBody", weekSets);
      }

      function openNewsDate(dateKey) {
        const targetDate = t(dateKey);
        setActiveStudentView("news");
        const calendarView = ensureStudentCalendar();
        if (calendarView && targetDate) {
          calendarView.gotoDate(targetDate);
          requestAnimationFrame(() => {
            calendarView.updateSize?.();
            syncCalendarAlertDayCells();
          });
        }
      }

      async function api(path, options = {}) {
        assertApiOriginConfiguredForStaticPreview();
        const init = {
          method: options.method || "GET",
          headers: {},
          credentials: "include",
        };
        if (options.body !== undefined) {
          init.headers["Content-Type"] = "application/json";
          init.body = JSON.stringify(options.body);
        }
        const requestUrl = resolveApiUrl(path);
        const requestPath = new URL(requestUrl, window.location.href).pathname;
        let response = await fetch(requestUrl, init);
        if (response.status === 204) return null;
        let data = await response.json().catch(() => ({}));
        const isStudentApiRequest = requestPath.startsWith(`${STUDENT_API_PREFIX}/`);
        const isStudentLoginRequest = requestPath === `${STUDENT_AUTH_PREFIX}/login`;
        const isStudentLogoutRequest = requestPath === `${STUDENT_AUTH_PREFIX}/logout`;
        if (response.status === 401 && isStudentApiRequest && !isStudentLoginRequest && !isStudentLogoutRequest) {
          if (state.newsFormDirty === true) persistNewsDraftLocally();
          if (requestPath === STUDENT_NEWS_REPORTS_CHECK_PATH) {
            const sessionResponse = await fetch(resolveApiUrl(`${STUDENT_AUTH_PREFIX}/me`), {
              method: "GET",
              credentials: "include",
              cache: "no-store",
            }).catch(() => null);
            const sessionPayload = sessionResponse?.ok
              ? await sessionResponse.json().catch(() => ({}))
              : null;
            if (sessionPayload?.authenticated === true) {
              response = await fetch(requestUrl, init);
              if (response.status === 204) return null;
              data = await response.json().catch(() => ({}));
            } else if (sessionResponse?.status !== 401) {
              const err = new Error("News Check could not confirm the student session. Your draft is saved; retry Check.");
              err.status = sessionResponse?.status || 503;
              err.payload = data;
              throw err;
            }
          }
        }
        if (response.status === 401 && isStudentApiRequest && !isStudentLoginRequest && !isStudentLogoutRequest) {
          if (state.newsFormDirty === true) persistNewsDraftLocally();
          setBrevoStudentIdentity(null);
          setAuthenticatedView(false);
          const err = new Error("Student session expired. Sign in again to continue.");
          err.status = response.status;
          err.payload = data;
          throw err;
        }
        if (!response.ok) {
          const err = new Error(data.error || `HTTP ${response.status}`);
          err.status = response.status;
          err.payload = data;
          throw err;
        }
        return data;
      }

      function setAuthenticatedView(authenticated) {
        document.documentElement.dataset.studentAuthState = authenticated ? "authenticated" : "unauthenticated";
        field("loginPanel")?.classList.toggle("hidden", authenticated);
        field("appPanel")?.classList.toggle("hidden", !authenticated);
        if (!authenticated) {
          setMenuOpen(false);
          state.activeView = "home";
          state.activePage = "home";
          setPastDueHomeworkModalOpen(false);
          setNewsComplianceModalOpen(false);
          closeNewsWeekSetModal();
          setNewsComplianceModalCtaVisible(false);
          state.newsComplianceSummary = "";
          state.calendarHasMounted = false;
          state.detailCalendarHasMounted = false;
          state.calendarRows = [];
          state.newsItems = [];
          state.newsWeekSets = [];
          state.newsOpenReport = null;
          state.dashboard = null;
          state.dashboardLoaded = false;
          state.calendarLoaded = false;
          studentPostPaintHydrationScheduled = false;
          state.calendarAlertDates = new Set();
          state.calendarStatusByDate = new Map();
          syncStudentPortalView();
          renderNewsQueue();
          return;
        }
        syncStudentPortalView();
      }

      function setActiveStudentView(view) {
        const nextView = normalizeLower(view) === "news" ? "news" : "home";
        state.activeView = nextView;
        setPastDueHomeworkModalOpen(false);
        setNewsComplianceModalOpen(false);
        closeNewsWeekSetModal();
        if (nextView === "home" && !STUDENT_PORTAL_PAGES.has(state.activePage)) {
          state.activePage = "home";
        }
        if (nextView === "news") {
          loadVocabularyEslEditor().then(() => {
            if (state.activeView === "news") syncStudentPortalView();
          }).catch((error) => {
            handleError(error);
            if (state.activeView === "news") syncStudentPortalView();
          });
          return;
        }
        syncStudentPortalView();
      }

      function setInputValue(id, value) {
        const el = field(id);
        if (!el) return;
        el.value = t(value);
      }

      function setPortalReportDateInput(id, value) {
        const el = field(id);
        if (!el) return;
        const isoDate = t(value).slice(0, 10);
        el.dataset.isoDate = isoDate;
        el.value = isoDate ? formatPortalDate(isoDate) : "";
      }

      function vocabularyMinimumWords() {
        const value = Number.parseInt(String(state.newsVocabularyMinimumWords), 10);
        return Number.isFinite(value) ? Math.max(1, Math.min(100, value)) : 5;
      }

      function renderVocabularyMinimumLabel() {
        const text = `13. Vocabulary (minimum ${vocabularyMinimumWords()} words)`;
        document.querySelectorAll("#newsVocabularyLabel, .news-vocabulary-label").forEach((node) => {
          node.textContent = text;
        });
      }

      const NEWS_VOCABULARY_LOOKUPS = Object.freeze([
        ["LD", (term) => `https://www.ldoceonline.com/dictionary/${term.replace(/%20/gu, "-")}`],
        ["GT", (term) => `https://translate.google.com/?sl=en&tl=vi&text=${term}&op=translate`],
        ["WH", (term) => `https://www.wordhelp.com/syllables/english/?q=${term}`],
      ]);

      function normalizeVocabularyLookupTerm(value) {
        return String(value || "")
          .normalize("NFC")
          .split("")
          .map((character) => {
            const code = character.charCodeAt(0);
            return code <= 0x1f || code === 0x7f ? " " : character;
          })
          .join("")
          .trim()
          .replace(/[’‘]/gu, "'")
          .replace(/[‐‑‒–—―]/gu, "-")
          .replace(/[^\p{L}\p{N}\s'\-]/gu, " ")
          .replace(/\s+/gu, " ")
          .trim();
      }

      function normalizeSyllabication(value) {
        return t(value)
          .normalize("NFC")
          .replace(/[\p{Pd}\u00AD\u2027\u00B7\u22C5\u2212]/gu, "-")
          .replace(/\p{Z}+/gu, " ");
      }

      function canonicalizeSyllabication(value) {
        return window.SIS_VOCABULARY_ESL?.canonicalizeSyllabication(value) || normalizeSyllabication(value);
      }

      function isDisallowedSingleCharacterStress(syllable, index) {
        const letters = String(syllable).normalize("NFD").replace(/\p{M}+/gu, "");
        return Array.from(syllable).length === 1
          && index !== 0
          && !/^[aeiouy]$/iu.test(letters);
      }

      function vocabularyEntryError(row = {}) {
        const english = t(row.english);
        const capitalizationError = window.SIS_VOCABULARY_ESL?.vocabularyEnglishCapitalizationError?.(row)
          || (() => {
            const partOfSpeech = t(row.partOfSpeech).toLocaleLowerCase("en-US");
            const primaryClassification = t(row.primaryClassification || row?.esl?.primaryClassification).toLocaleLowerCase("en-US");
            const isProperNoun = partOfSpeech === "proper noun" || primaryClassification === "proper";
            if (isProperNoun && !/\p{Lu}/u.test(english)) return "Proper nouns must include a capital letter.";
            if (!isProperNoun && /\p{Lu}/u.test(english)) return "English word/phrase must be lowercase unless it is a proper noun.";
            return "";
          })();
        if (capitalizationError) return capitalizationError;
        const words = normalizeSyllabication(row.syllabication).split(/\s+/u).filter(Boolean);
        if (!words.length) return "Add syllabication.";
        for (const word of words) {
          const syllables = word.split("-").filter(Boolean);
          if (!syllables.length || syllables.some((syllable) => !/^\p{L}+$/u.test(syllable))) return "Use letters, spaces, and hyphens only in syllabication.";
          const partial = syllables.find((syllable) => /[A-Z]/u.test(syllable) && Array.from(syllable).length > 1 && syllable !== syllable.toLocaleUpperCase("en-US"));
          if (partial) return `Capitalize the complete stressed syllable "${partial}", not only one character.`;
          const stress = syllables.map((syllable, index) => /[A-ZáéíóúýàèìòùâêîôûãẽĩõũÁÉÍÓÚÝÀÈÌÒÙÂÊÎÔÛÃẼĨÕŨ]/u.test(syllable) ? index : -1).filter((index) => index >= 0);
          if (stress.some((index) => isDisallowedSingleCharacterStress(syllables[index], index))) return "A single-character stressed syllable is allowed only as the first syllable.";
          const exactCompound = english.toLocaleLowerCase("en-US").split(/\s+/u).includes(word.toLocaleLowerCase("en-US"));
          if (syllables.length > 1 && !exactCompound && stress.length !== 1) return "Every split word needs exactly one stressed syllable. Research it using the provided dictionary links.";
          if (syllables.length === 1 && stress.length) return "Do not capitalize an unsplit syllabication word.";
          if (stress.length > 1) return "Use exactly one stressed syllable per word.";
        }
        return "";
      }

      function studentNewsVocabularyEntryError(row = {}) {
        const sharedError = window.SIS_VOCABULARY_ESL?.vocabularySyllabicationFormatAndSpellingError?.(row);
        if (typeof sharedError === "string") return sharedError;
        const value = normalizeSyllabication(row.syllabication);
        const renderedWords = value.split(/\s+/u).filter(Boolean);
        if (!renderedWords.length) return "Add syllabication.";
        for (const renderedWord of renderedWords) {
          const syllables = renderedWord.split("-").filter(Boolean);
          if (!syllables.length || syllables.some((syllable) => !/^\p{L}+$/u.test(syllable))) return "Use letters, spaces, and hyphens only in syllabication.";
          const partialCapital = syllables.find((syllable) => /[A-Z]/u.test(syllable) && Array.from(syllable).length > 1 && syllable !== syllable.toLocaleUpperCase("en-US"));
          if (partialCapital) return `Capitalize the complete stressed syllable "${partialCapital}"; do not capitalize only one character.`;
          const stressIndexes = syllables.map((syllable, index) => /[A-Z]/u.test(syllable) || /[aeiouy]\p{M}+/iu.test(syllable.normalize("NFD")) ? index : -1).filter((index) => index >= 0);
          if (stressIndexes.some((index) => isDisallowedSingleCharacterStress(syllables[index], index))) return "A single-character stressed syllable is allowed only as the first syllable.";
        }
        if (!t(row.english)) return "";
        const lettersOnly = (valueToNormalize) => String(valueToNormalize == null ? "" : valueToNormalize).normalize("NFD").replace(/\p{M}+/gu, "").replace(/[^\p{L}]/gu, "").toLocaleLowerCase("en-US");
        return lettersOnly(row.english) === lettersOnly(value) ? "" : "Syllabication spelling must match the English word or phrase.";
      }

      function showVocabularyEntryErrors(container) {
        let firstMessage = "";
        Array.from(container?.querySelectorAll("[data-news-vocabulary-row]") || []).forEach((rowEl) => {
          rowEl.querySelectorAll(".field-validation-message, [data-vocabulary-field].is-invalid").forEach((element) => {
            element.classList.remove("is-invalid");
            if (element.classList.contains("field-validation-message")) element.remove();
          });
          const row = Object.fromEntries(["english", "syllabication", "partOfSpeech"].map((key) => [key, t(rowEl.querySelector(`[data-vocabulary-field="${key}"]`)?.value)]));
          row.primaryClassification = t(rowEl.querySelector('[data-vocabulary-esl-field="primaryClassification"]')?.value);
          // Blank minimum-row placeholders are not entries. The server keeps
          // ownership of required-row and completeness validation.
          if (!row.english && !row.syllabication) return;
          const message = container === field("newWordsRows")
            ? vocabularyEntryError(row)
            : studentNewsVocabularyEntryError(row);
          if (message) {
            firstMessage ||= message;
            rowEl.querySelector('[data-vocabulary-field="english"]')?.classList.add("is-invalid");
            rowEl.querySelector('[data-vocabulary-field="syllabication"]')?.classList.add("is-invalid");
            const help = document.createElement("p");
            help.className = "field-validation-message news-vocabulary-row-validation-message";
            help.textContent = message;
            rowEl.appendChild(help);
          }
          if (container !== field("newWordsRows") && state.newWordsLoaded) {
            const partOfSpeech = t(rowEl.querySelector('[data-vocabulary-field="partOfSpeech"]')?.value).toLowerCase();
            const englishKey = t(row.english).normalize("NFC").toLocaleLowerCase("en-US");
            const match = state.newWords.find((word) =>
              t(word?.partOfSpeech).toLowerCase() === partOfSpeech &&
              t(word?.english).normalize("NFC").toLocaleLowerCase("en-US") === englishKey,
            );
            if (match) {
              const warning = document.createElement("p");
              warning.className = "field-validation-message news-vocabulary-row-library-warning";
              warning.textContent = `Warning: ${row.english} is already in your New Words library.`;
              rowEl.appendChild(warning);
            }
          }
        });
        return firstMessage;
      }

      function normalizeVocabularyEnglishEntry(event) {
        const input = event?.target;
        if (input?.matches?.('[data-vocabulary-field="english"]')) {
          input.value = window.SIS_VOCABULARY_ESL?.normalizeVocabularyEnglishText?.(input.value)
            || String(input.value || "").normalize("NFC").replace(/\p{Z}+/gu, " ").trim();
        }
      }

      function validateVocabularyEntrySurface(container, onInvalid) {
        const message = showVocabularyEntryErrors(container);
        if (!message) return true;
        onInvalid?.(message);
        return false;
      }

      function vocabularyLookupUrl(label, english) {
        const term = normalizeVocabularyLookupTerm(english);
        if (!term) return "";
        const lookup = NEWS_VOCABULARY_LOOKUPS.find(([key]) => key === label);
        return lookup ? lookup[1](encodeURIComponent(term)) : "";
      }

      function bindVocabularyLookupButtons(rowEl) {
        window.SIS_VOCABULARY_ESL?.bindLookupButtons(rowEl);
      }

      function autoResizeVocabularyDefinition(textarea) {
        if (!(textarea instanceof HTMLTextAreaElement)) return;
        textarea.style.height = "auto";
        textarea.style.height = `${Math.max(48, textarea.scrollHeight)}px`;
      }

      function bindVocabularyDefinitionAutosize(rowEl) {
        const textarea = rowEl?.querySelector('[data-vocabulary-field="definition"]');
        if (!(textarea instanceof HTMLTextAreaElement)) return;
        textarea.addEventListener("input", () => autoResizeVocabularyDefinition(textarea));
        autoResizeVocabularyDefinition(textarea);
      }

      let vocabularyRowUid = 0;

      function vocabularyRowHtml(index, removable = false, menuActions = "remove") {
        const rowUid = `${index}-${++vocabularyRowUid}`;
        const vocabularyEsl = window.SIS_VOCABULARY_ESL;
        const newWordMenuActions = menuActions === "new-word" ? `
                <button type="button" class="portal-button portal-button-affirm new-word-save" title="Lưu mục từ vựng đang chỉnh sửa" aria-label="Lưu mục từ vựng đang chỉnh sửa">Save</button>
                <button type="button" class="portal-button portal-button-warning new-word-close" title="Đóng trình chỉnh sửa từ vựng mà không lưu" aria-label="Đóng trình chỉnh sửa từ vựng mà không lưu">Close</button>` : "";
        return vocabularyEsl?.editorRowHtml(rowUid, {
          index,
          removable,
          actionsHtml: newWordMenuActions,
          originLookupPath: `${STUDENT_API_PREFIX}/library/etymonline`,
          lookupButtons: ["LD", "OA", "OB", "BR", "MW", "AP", "ET", "WK", "CA", "TH", "WH", "GT"],
        }) || "";
      }

      function syncVocabularyEslRow(row) {
        window.SIS_VOCABULARY_ESL?.sync(row);
      }

      function readVocabularyEsl(row) {
        const value = Object.fromEntries(VOCABULARY_ESL_FIELDS.filter((key) => key !== "grammarClassification").map((key) => {
          const input = row.querySelector(`[data-vocabulary-esl-field="${key}"]`);
          return [key, input?.type === "checkbox" ? Boolean(input.checked) : input?.type === "radio" ? (input.checked ? input.value : "") : t(input?.value)];
        }).filter(([, entry]) => entry !== "" && entry !== false));
        const grammarClassification = window.SIS_VOCABULARY_ESL?.classification(row) || {};
        if (Object.keys(grammarClassification).length) value.grammarClassification = grammarClassification;
        Object.assign(value, window.SIS_VOCABULARY_ESL?.originMetadata(row) || {});
        return value;
      }

      function renderVocabularyRows(container, rows = [], { editableExisting = false } = {}) {
        if (!container || !window.SIS_VOCABULARY_ESL) return;
        const source = Array.isArray(rows) ? rows : [];
        const minimum = vocabularyMinimumWords();
        const editorCount = editableExisting ? Math.max(minimum, source.length) : Math.max(0, minimum - source.length);
        const flatRows = editableExisting ? "" : source.map((row, index) => window.SIS_VOCABULARY_ESL?.flatEntryHtml(row, {
          index,
          editClass: "vocabulary-flat-edit",
          editAttributes: `data-vocabulary-edit-index="${index}"`,
        }) || "").join("");
        const editorRows = Array.from({ length: editorCount }, (_, index) => vocabularyRowHtml(editableExisting ? index : source.length + index, true)).join("");
        container.innerHTML = flatRows + editorRows;
        Array.from(container.querySelectorAll("[data-news-vocabulary-row]")).forEach((rowEl) => {
          const rowIndex = Number.parseInt(rowEl.getAttribute("data-news-vocabulary-row"), 10);
          const row = editableExisting && Number.isInteger(rowIndex) ? source[rowIndex] || {} : {};
          ["partOfSpeech", "english", "vietnamese", "syllabication", "definition"].forEach((key) => {
            const input = rowEl.querySelector(`[data-vocabulary-field="${key}"]`);
            if (input) input.value = key === "syllabication" ? normalizeSyllabication(row?.[key]) : key === "definition" ? definitionText(row?.[key]) : t(row?.[key]);
          });
          bindVocabularyDefinitionAutosize(rowEl);
          rowEl.addEventListener("change", (event) => {
            if (event.target?.matches('[data-vocabulary-field="partOfSpeech"], [data-vocabulary-esl-field]')) syncVocabularyEslRow(rowEl);
          });
          const esl = row?.esl && typeof row.esl === "object" ? row.esl : {};
          VOCABULARY_ESL_FIELDS.filter((key) => key !== "grammarClassification").forEach((key) => { const input = rowEl.querySelector(`[data-vocabulary-esl-field="${key}"]`); if (!input) return; if (input.type === "checkbox" || input.type === "radio") input.checked = input.value ? t(esl[key]) === input.value : Boolean(esl[key]); else input.value = t(esl[key]); });
          window.SIS_VOCABULARY_ESL?.hydrate(rowEl, { ...row, ...esl });
          rowEl.querySelector(".news-vocabulary-remove")?.addEventListener("click", () => {
            rowEl.remove();
            renumberVocabularyRows(container);
          });
          bindVocabularyLookupButtons(rowEl);
        });
        Array.from(container.querySelectorAll(".vocabulary-flat-edit")).forEach((button) => {
          button.addEventListener("click", () => {
            const article = button.closest("[data-vocabulary-flat-entry]");
            const index = Number.parseInt(article?.getAttribute("data-vocabulary-entry-index"), 10);
            const row = Number.isInteger(index) ? source[index] : null;
            if (!article || !row) return;
            article.outerHTML = vocabularyRowHtml(index, true);
            const rowEl = container.querySelector(`[data-news-vocabulary-row="${index}"]`);
            if (!rowEl) return;
            ["partOfSpeech", "english", "vietnamese", "syllabication", "definition"].forEach((key) => {
              const input = rowEl.querySelector(`[data-vocabulary-field="${key}"]`);
              if (input) input.value = key === "syllabication" ? normalizeSyllabication(row[key]) : t(row[key]);
            });
            bindVocabularyDefinitionAutosize(rowEl);
            bindVocabularyLookupButtons(rowEl);
            window.SIS_VOCABULARY_ESL?.hydrate(rowEl, { ...row, ...(row.esl && typeof row.esl === "object" ? row.esl : {}) });
            rowEl.addEventListener("change", (event) => {
              if (event.target?.matches('[data-vocabulary-field="partOfSpeech"], [data-vocabulary-esl-field]')) syncVocabularyEslRow(rowEl);
            });
            rowEl.querySelector(".news-vocabulary-remove")?.addEventListener("click", () => {
              rowEl.remove();
              renumberVocabularyRows(container);
            });
          });
        });
      }

      function renderNewsVocabularySurface() {
        if (!window.SIS_VOCABULARY_ESL) return;
        renderVocabularyRows(field("newsVocabularyRows"), state.newsOpenReport?.vocabulary || [], { editableExisting: true });
        renderVocabularyRows(field("newsWeekSetModalVocabularyRows"), [], { editableExisting: true });
      }

      function renumberVocabularyRows(container) {
        Array.from(container?.querySelectorAll("[data-news-vocabulary-row]") || []).forEach((row, index) => {
          row.setAttribute("data-news-vocabulary-row", String(index));
          const remove = row.querySelector(".news-vocabulary-remove");
          if (remove) remove.hidden = index < vocabularyMinimumWords();
        });
      }

      function addVocabularyRow(container) {
        if (!container) return;
        const index = container.querySelectorAll("[data-news-vocabulary-row]").length;
        container.insertAdjacentHTML("beforeend", vocabularyRowHtml(index, true));
        const row = container.lastElementChild;
        bindVocabularyLookupButtons(row);
        bindVocabularyDefinitionAutosize(row);
        row?.addEventListener("change", (event) => {
          if (event.target?.matches('[data-vocabulary-field="partOfSpeech"], [data-vocabulary-esl-field]')) syncVocabularyEslRow(row);
        });
        syncVocabularyEslRow(row);
        row?.querySelector(".news-vocabulary-remove")?.addEventListener("click", () => {
          row.remove();
          renumberVocabularyRows(container);
        });
      }

      function readVocabularyRows(container) {
        return Array.from(container?.children || [])
          .map((row) => {
            if (row.matches("[data-vocabulary-flat-entry]")) {
              try { return JSON.parse(row.dataset.vocabularyEntryJson || "{}"); } catch { return {}; }
            }
            if (!row.matches("[data-news-vocabulary-row]")) return {};
            const value = Object.fromEntries(["partOfSpeech", "english", "vietnamese", "syllabication", "definition"].map((key) => [key, key === "syllabication" ? canonicalizeSyllabication(row.querySelector(`[data-vocabulary-field="${key}"]`)?.value) : key === "definition" ? definitionText(row.querySelector(`[data-vocabulary-field="${key}"]`)?.value) : t(row.querySelector(`[data-vocabulary-field="${key}"]`)?.value)])); value.esl = readVocabularyEsl(row); return value;
          })
          .filter((row) => Object.values(row).some(Boolean));
      }

      function sortedNewWords() {
        const words = Array.isArray(state.newWords) ? [...state.newWords] : [];
        if (state.newWordsSort === "random") {
          return words.sort(() => Math.random() - 0.5);
        }
        return words.sort((left, right) => {
          if (state.newWordsSort === "alpha") return t(left.english).localeCompare(t(right.english), undefined, { sensitivity: "base" });
          if (state.newWordsSort === "part-of-speech") return t(left.partOfSpeech).localeCompare(t(right.partOfSpeech)) || t(left.english).localeCompare(t(right.english));
          if (state.newWordsSort === "syllables") return (Number(left.syllableCount) || 0) - (Number(right.syllableCount) || 0) || t(left.english).localeCompare(t(right.english));
          return t(right.sourceReportDate || right.updatedAt).localeCompare(t(left.sourceReportDate || left.updatedAt)) || t(left.english).localeCompare(t(right.english));
        });
      }

      function dictionaryDefinition(definition) {
        return t(definition) || "No definition yet.";
      }

      function renderNewWordsRows() {
        const container = field("newWordsRows");
        if (!container || !window.SIS_VOCABULARY_ESL) return;
        const words = sortedNewWords();
        const pageSize = state.newWordsPageSize === "all" ? words.length || 1 : Math.max(1, Number.parseInt(state.newWordsPageSize, 10) || 10);
        const totalPages = Math.max(1, Math.ceil(words.length / pageSize));
        state.newWordsPage = Math.min(Math.max(1, state.newWordsPage), totalPages);
        const start = (state.newWordsPage - 1) * pageSize;
        container.innerHTML = words.length ? words.map((word, index) => word.__editing === true ? vocabularyRowHtml(index, true, "new-word") : window.SIS_VOCABULARY_ESL?.flatEntryHtml(word, {
          index,
          editClass: "new-word-edit",
          editAttributes: `data-new-word-index="${index}"`,
          entryAttributes: `data-new-word-index="${index}"`,
        }) || "").join("") : '<p class="hint new-words-empty">No new words yet. Add a word or complete a news report vocabulary row.</p>';
        Array.from(container.children).forEach((rowEl, index) => {
          rowEl.setAttribute("data-new-word-index", String(index));
        });
        if (words.length) {
          Array.from(container.children).forEach((rowEl, index) => {
            const word = words[index] || {};
            const editing = word.__editing === true;
            if (editing) {
              ["partOfSpeech", "english", "vietnamese", "syllabication", "definition"].forEach((key) => {
                const input = rowEl.querySelector(`[data-vocabulary-field="${key}"]`);
                if (input) input.value = key === "syllabication" ? normalizeSyllabication(word[key]) : key === "definition" ? definitionText(word[key]) : t(word[key]);
              });
              bindVocabularyLookupButtons(rowEl);
              bindVocabularyDefinitionAutosize(rowEl);
              window.SIS_VOCABULARY_ESL?.hydrate(rowEl, { ...word, ...(word.esl && typeof word.esl === "object" ? word.esl : {}) });
              rowEl.addEventListener("change", (event) => {
                if (event.target?.matches('[data-vocabulary-field="partOfSpeech"], [data-vocabulary-esl-field]')) syncVocabularyEslRow(rowEl);
              });
            }
            rowEl.hidden = state.newWordsPageSize !== "all" && (index < start || index >= start + pageSize);
            rowEl.querySelector(".news-vocabulary-remove")?.addEventListener("click", () => {
              state.newWords = state.newWords.filter((candidate) => candidate !== word);
              renderNewWordsRows();
            });
            rowEl.querySelector(".new-word-close")?.addEventListener("click", () => {
              state.newWords = state.newWords.filter((candidate) => candidate !== word);
              renderNewWordsRows();
            });
            rowEl.querySelector(".new-word-save")?.addEventListener("click", () => {
              saveNewWords().catch(handleError);
            });
            rowEl.querySelector(".new-word-edit")?.addEventListener("click", () => {
              word.__editing = true;
              renderNewWordsRows();
            });
          });
        }
        field("newWordsSummary").textContent = `${words.length} word${words.length === 1 ? "" : "s"}`;
        field("newWordsPageStatus").textContent = `Page ${words.length ? state.newWordsPage : 0} / ${words.length ? totalPages : 0}`;
        field("newWordsPrevBtn").disabled = state.newWordsPage <= 1;
        field("newWordsNextBtn").disabled = state.newWordsPage >= totalPages;
      }

      async function loadNewWords() {
        await loadVocabularyEslEditor();
        if (state.newWordsLoaded) return state.newWords;
        if (newWordsLoadPromise) return newWordsLoadPromise;
        newWordsLoadPromise = (async () => {
          const data = await api(STUDENT_NEW_WORDS_PATH);
          state.newWords = Array.isArray(data?.items) ? data.items : [];
          state.newWordsLoaded = true;
          renderNewWordsRows();
          return state.newWords;
        })();
        try {
          return await newWordsLoadPromise;
        } finally {
          newWordsLoadPromise = null;
        }
      }

      async function refreshNewWords() {
        const button = field("newWordsRefreshBtn");
        if (button) {
          button.disabled = true;
          button.textContent = "Refreshing...";
        }
        invalidateNewWordsCache();
        try {
          await loadNewWords();
          setGlobalStatus("New Words refreshed.");
        } finally {
          if (button) {
            button.disabled = false;
            button.textContent = "Refresh";
          }
        }
      }

      function invalidateNewWordsCache() {
        state.newWordsLoaded = false;
      }

      async function saveNewWords({ reviewSubmission = false } = {}) {
        const words = sortedNewWords();
        let entryError = "";
        if (!validateVocabularyEntrySurface(field("newWordsRows"), (message) => { entryError = message; })) {
          throw new Error(`New words were not saved: ${entryError}`);
        }
        Array.from(field("newWordsRows")?.querySelectorAll("[data-news-vocabulary-row]") || []).forEach((rowEl, index) => {
          const sourceIndex = Number.parseInt(rowEl.getAttribute("data-new-word-index"), 10);
          const word = words[sourceIndex];
          if (!word) return;
          ["partOfSpeech", "english", "vietnamese", "syllabication", "definition"].forEach((key) => {
            word[key] = key === "syllabication" ? canonicalizeSyllabication(rowEl.querySelector(`[data-vocabulary-field="${key}"]`)?.value) : key === "definition" ? definitionText(rowEl.querySelector(`[data-vocabulary-field="${key}"]`)?.value) : t(rowEl.querySelector(`[data-vocabulary-field="${key}"]`)?.value);
          });
          word.esl = readVocabularyEsl(rowEl);
          delete word.__editing;
        });
        const rows = state.newWords.map((word) => ({
          id: t(word.id),
          partOfSpeech: t(word.partOfSpeech),
          english: t(word.english),
          vietnamese: t(word.vietnamese),
          syllabication: t(word.syllabication),
          definition: definitionText(word.definition),
          esl: word.esl && typeof word.esl === "object" ? word.esl : {},
        })).filter((word) => Object.values(word).some(Boolean));
        const data = await api(STUDENT_NEW_WORDS_PATH, { method: "PUT", body: { items: rows, reviewSubmission } });
        state.newWords = Array.isArray(data?.items) ? data.items : [];
        state.newWordsLoaded = true;
        renderNewWordsRows();
        const verificationWarnings = Array.isArray(data?.warnings) ? data.warnings : [];
        setGlobalStatus(verificationWarnings.length ? verificationWarnings[0]?.message || "New words saved with an unverified syllabication warning." : "New words saved.", verificationWarnings.length > 0);
      }

      async function submitNewWordsToLibrary() {
        await saveNewWords({ reviewSubmission: true });
        const submitted = [];
        for (const word of state.newWords) {
          if (!t(word.english) || !t(word.partOfSpeech)) continue;
          await api(`${STUDENT_API_PREFIX}/library/submissions`, { method: "POST", body: { sourceId: t(word.id), entry: word, reviewSubmission: true } });
          submitted.push(word.english);
        }
        setGlobalStatus(submitted.length ? `${submitted.length} New Word${submitted.length === 1 ? "" : "s"} submitted to Library for review.` : "No completed New Words are available to submit.");
      }

      function addNewWords(count = 1) {
        const amount = Math.max(1, Math.min(5, Number(count) || 1));
        for (let index = 0; index < amount; index += 1) state.newWords.push({ __editing: true });
        state.newWordsPageSize = "all";
        renderNewWordsRows();
      }

      function reportPayload() {
        if (!t(state.newsReportId)) state.newsReportId = globalThis.crypto.randomUUID();
        return {
          reportId: t(state.newsReportId),
          reportSequence: Number(state.newsReportSequence) || null,
          reportDate: t(field("reportDate")?.dataset?.isoDate || field("reportDate")?.value),
          sourceLink: t(field("sourceLink")?.value),
          articleTitle: t(field("articleTitle")?.value),
          byline: t(field("byline")?.value),
          articleDateline: t(field("articleDateline")?.value),
          leadSynopsis: t(field("leadSynopsis")?.value),
          actionActor: t(field("actionActor")?.value),
          actionAffected: t(field("actionAffected")?.value),
          actionWhere: t(field("actionWhere")?.value),
          actionWhat: t(field("actionWhat")?.value),
          actionWhy: t(field("actionWhy")?.value),
          biasAssessment: t(field("biasAssessment")?.value),
          vocabulary: readVocabularyRows(field("newsVocabularyRows")),
        };
      }

      const NEWS_DEV_AUTOFILL_FIXTURES = Object.freeze({
        valid: {
          sourceLink: "https://www.bbc.com/news/articles/cy91vrzxn34o",
          articleTitle: "How Pakistan won over Trump to become an unlikely mediator in the Iran war",
          byline: "Caroline Davies",
          articleDateline: "Updated 9 hours ago",
          leadSynopsis: "Pakistan has been making a diplomatic push to position itself as a negotiator in the war.",
          actionActor: "Pakistan",
          actionAffected: "Iran and the warring parties",
          actionWhere: "Iran",
          actionWhat: "Pakistan made a diplomatic push to act as a negotiator in the war.",
          actionWhy: "Pakistan sought to help the parties move toward an end to the conflict.",
          biasAssessment: "The report emphasizes Pakistan's diplomatic role and includes the wider conflict context.",
          vocabulary: [
            ["unlikely", "không có khả năng xảy ra", "un-LIKE-ly", "Not likely to happen or be true."],
            ["mediator", "người hòa giải", "ME-di-a-tor", "A person who helps settle a disagreement."],
            ["conflict", "xung đột", "CON-flict", "A serious disagreement or argument."],
            ["diplomatic", "thuộc ngoại giao", "dip-lo-MAT-ic", "Connected with managing relations between countries."],
            ["negotiator", "nhà đàm phán", "ne-GO-ti-a-tor", "A person who tries to reach an agreement through discussion."],
          ].map(([english, vietnamese, syllabication, definition]) => ({
            partOfSpeech: ["unlikely", "diplomatic"].includes(english) ? "adjective" : "noun",
            english,
            vietnamese,
            syllabication,
            definition,
            esl: ["mediator", "negotiator"].includes(english)
              ? { countability: "countable", physicalQuality: "concrete", grammaticalNumber: "singular", primaryClassification: "common" }
              : ["conflict"].includes(english)
                ? { countability: "countable", physicalQuality: "abstract", grammaticalNumber: "singular", primaryClassification: "common" }
                : { grammarClassification: { grammarSubtype: "attributive" } },
          })),
        },
        "grammar-errors": {
          sourceLink: "https://example.com/news/test-article",
          articleTitle: "Storms hit coast city",
          byline: "bbc",
          articleDateline: "Published March 1, 2026 at 9:00 AM ICT (Indochina Time GMT+7).",
          leadSynopsis: "Officials said emergency teams evacuated hundreds of families after rising waters flooded multiple districts near the river.",
          actionActor: "Emergency teams",
          actionAffected: "Hundreds of families",
          actionWhere: "Riverside districts in Coast City",
          actionWhat: "Emergency teams evacuated residents after flood levels surged quickly.",
          actionWhy: "because officials needed to protect residents",
          biasAssessment: "The article are biased, they omit resident context",
          vocabulary: [],
        },
        "blocking-errors": {
          sourceLink: "http://example.com/news/test-article",
          articleTitle: "",
          byline: "",
          articleDateline: "",
          leadSynopsis: "",
          actionActor: "",
          actionAffected: "",
          actionWhere: "",
          actionWhat: "",
          actionWhy: "",
          biasAssessment: "",
          vocabulary: [],
        },
      });

      async function autofillNewsDevFixture(name = "valid") {
        if (RUNTIME_ENV !== "development") return;
        const fixture = NEWS_DEV_AUTOFILL_FIXTURES[name] || NEWS_DEV_AUTOFILL_FIXTURES.valid;
        state.newsFormDirty = true;
        await loadVocabularyEslEditor();
        applyOpenReport(null);
        ["sourceLink", "articleTitle", "byline", "articleDateline", "leadSynopsis", "actionActor", "actionAffected", "actionWhere", "actionWhat", "actionWhy", "biasAssessment"].forEach((fieldId) => {
          setInputValue(fieldId, fixture[fieldId] || "");
        });
        renderVocabularyRows(field("newsVocabularyRows"), fixture.vocabulary || [], { editableExisting: true });
        state.newsFormDirty = true;
        state.newsCurrentMmrPassed = false;
        state.newsDateSatisfied = false;
        state.newsReportDateLocked = false;
        applyNewsFieldValidationUi({}, [], {}, []);
        setGlobalStatus(`DEV autofill loaded: ${name}. Click Check to run news validation.`);
      }

      function reportPayloadFromViewerItem(item = null) {
        const report = item && typeof item === "object" ? item : {};
        return {
          reportId: t(report?.id),
          reportSequence: Number(report?.reportSequence) || null,
          reportDate: t(report?.reportDate),
          sourceLink: readNewsViewerFieldValue("sourceLink"),
          articleTitle: readNewsViewerFieldValue("articleTitle"),
          byline: readNewsViewerFieldValue("byline"),
          articleDateline: readNewsViewerFieldValue("articleDateline"),
          leadSynopsis: readNewsViewerFieldValue("leadSynopsis"),
          actionActor: readNewsViewerFieldValue("actionActor"),
          actionAffected: readNewsViewerFieldValue("actionAffected"),
          actionWhere: readNewsViewerFieldValue("actionWhere"),
          actionWhat: readNewsViewerFieldValue("actionWhat"),
          actionWhy: readNewsViewerFieldValue("actionWhy"),
          biasAssessment: readNewsViewerFieldValue("biasAssessment"),
          vocabulary: readVocabularyRows(field("newsWeekSetModalVocabularyRows")),
        };
      }

      function applyOpenReport(report = null, options = {}) {
        const preserveExistingValidation =
          options && options.preserveExistingValidation === true;
        const preserveVocabularyEditor =
          options && options.preserveVocabularyEditor === true;
        const hasReport = report && typeof report === "object";
        if (!hasReport && options?.preserveExistingValues === true) return;
        state.newsOpenReport = hasReport ? report : null;
        ["sourceLink", "articleTitle", "byline", "articleDateline", "leadSynopsis", "actionActor", "actionAffected", "actionWhere", "actionWhat", "actionWhy", "biasAssessment"].forEach((fieldId) => {
          if (hasReport && !Object.prototype.hasOwnProperty.call(report, fieldId)) return;
          setInputValue(fieldId, hasReport ? report?.[fieldId] : "");
        });
        if (!preserveVocabularyEditor && (!hasReport || Object.prototype.hasOwnProperty.call(report, "vocabulary"))) {
          renderVocabularyRows(field("newsVocabularyRows"), hasReport && Array.isArray(report?.vocabulary) ? report.vocabulary : [], { editableExisting: true });
        }
        state.newsReportId = t(report?.id);
        state.newsReportSequence = Math.max(0, Number(report?.reportSequence) || 0);
        state.newsCurrentMmrPassed = report?.currentMmrPassed === true &&
          (report?.dateSatisfied === true || Boolean(t(report?.dateSatisfiedAt)));
        state.newsFormDirty = false;
        state.newsSubmissionState = t(report?.submissionState);
        state.newsDateSatisfied = report?.dateSatisfied === true || Boolean(t(report?.dateSatisfiedAt));
        state.newsReportDateLocked = report?.reportDateLocked === true || Boolean(t(report?.reportDateLockedAt));
        const reportCarriesValidation = Boolean(
          report && typeof report === "object" && (
            report.mmrFailedFields !== undefined ||
            report.failedFields !== undefined ||
            report.validationIssuesJson !== undefined ||
            report.validation !== undefined ||
            Array.isArray(report.requiredTasks) ||
            Array.isArray(report.warningTasks)
          )
        );
        if (
          preserveExistingValidation &&
          !reportCarriesValidation &&
          (hasNewsFieldValidationErrors() || hasNewsWarnings())
        ) {
          setNewsComplianceModalCtaVisible(true);
          return;
        }
        const failedFromIssues = resolveFailedFieldMapFromCompliancePayload({
          failedFields: report?.mmrFailedFields,
          item: report,
        });
        const warningFieldMap = normalizeFailedFieldMap(report?.warningFields || {});
        const requiredTasks = Array.isArray(report?.requiredTasks) ? report.requiredTasks : [];
        const warningTasks = Array.isArray(report?.warningTasks) ? report.warningTasks : [];
        if (
          preserveExistingValidation &&
          !Object.keys(failedFromIssues).length &&
          !Object.keys(warningFieldMap).length &&
          (hasNewsFieldValidationErrors() || hasNewsWarnings())
        ) {
          setNewsComplianceModalCtaVisible(true);
          return;
        }
        applyNewsFieldValidationUi(failedFromIssues, requiredTasks, warningFieldMap, warningTasks);
      }

      function buildStudentCalendarEvents(calendar = []) {
        const rows = Array.isArray(calendar) ?
          calendar
          .map((row) => ({
            date: t(row?.date),
            status: resolveNewsCalendarStatus(row),
            submittedAt: t(row?.submittedAt),
            statusColor: t(row?.statusColor || row?.color),
            reviewStatus: t(row?.reviewStatus),
            awaitingReReview: row?.awaitingReReview === true,
          }))
          .filter((row) => Boolean(row.date) && Boolean(row.status)) :
          [];
        const events = [];
        const alertDates = new Set();
        const statusByDate = new Map();
        const reviewTracks = Array.isArray(state.dashboard?.calendarTracks?.review) ?
          state.dashboard.calendarTracks.review :
          [];
        const homeworkTracks = Array.isArray(state.dashboard?.calendarTracks?.homework) ?
          state.dashboard.calendarTracks.homework :
          [];
        rows.forEach((row) => {
          const date = t(row.date);
          if (!date) return;
          const token = resolveNewsChipToken(
            row.status,
            row.reviewStatus,
            row.awaitingReReview === true,
          );
          if (token === "upcoming") return;
          const label = newsStatusLabel(
            row.status,
            row.reviewStatus,
            row.awaitingReReview === true,
          ).toUpperCase();
          const statusColor = newsStatusColorToken(
            row.status,
            row.reviewStatus,
            row.awaitingReReview === true,
          );
          statusByDate.set(date, {
            status: row.status,
            color: statusColor
          });
          const submittedClock = formatSubmittedClock(row.submittedAt);
          const classNames = [
            "fc-event-news-status",
            `fc-event-news-status-${statusColor}`,
          ];
          if (token === "open") classNames.push("fc-event-news-open");
          if (token === "revise") classNames.push("fc-event-news-status-revise");
          if (token === "none-submitted") {
            alertDates.add(date);
            classNames.push("fc-obtrusive-alert", "fc-event-news-missed");
          }
          const detail =
            token === "open" ? "Submission window is open." :
            token === "none-submitted" ? "No submission was recorded for this date." :
            token === "revise" ? "Revision requested." :
            token === "waiting" ? "Resubmitted and waiting for admin review." :
            token === "approved" ? "Approved." :
            token === "ready" ? "Checks passed; not submitted for review." :
            token === "draft" ? "Draft saved; not submitted for review." :
            "Submitted and awaiting review.";
          const displayOrder =
            token === "none-submitted" ? 0 :
            token === "revise" ? 1 :
            token === "open" ? 2 :
            token === "waiting" ? 3 :
            token === "submitted" ? 4 :
            5;
          events.push({
            id: `news-${token}-${date}`,
            title: label,
            start: date,
            end: addDateKeyDays(date, 1),
            allDay: true,
            classNames,
            extendedProps: {
              detail: [submittedClock ? `Submitted at ${submittedClock}` : "", detail]
                .filter(Boolean)
                .join(" | "),
              displayOrder,
            },
          });
        });
        reviewTracks.forEach((track) => {
          if (!t(track?.startDate) || !t(track?.endDate)) return;
          const reviewLabel = t(track?.title) || "Notes review track";
          const quarter = t(track?.quarter);
          const generatedDate = t(track?.generatedDate);
          events.push({
            id: `review-track-${t(track?.id) || generatedDate}`,
            title: `Notes review track: ${reviewLabel}`,
            start: track.startDate,
            end: track.endDate,
            allDay: true,
            classNames: ["fc-event-review-track"],
            extendedProps: {
              detail: [quarter ? `Quarter ${quarter}` : "", generatedDate ? `Generated ${generatedDate}` : ""]
                .filter(Boolean)
                .join(" | "),
              displayOrder: 4,
            },
          });
        });
        homeworkTracks.forEach((track) => {
          const startDate = t(track?.startDate);
          const endDate = t(track?.endDate);
          const dueDate = t(track?.dueDate);
          if (!startDate || !endDate || !dueDate) return;
          const title = t(track?.title) || "Current homework track";
          const detail = t(track?.className) ? `Class ${t(track.className)} | Due ${dueDate}` : `Due ${dueDate}`;
          const classNames = ["fc-event-homework-track"];
          if (track?.overdue) classNames.push("fc-event-homework-overdue");
          events.push({
            id: `homework-track-${t(track?.id) || dueDate}`,
            title: `Current homework: ${title}`,
            start: startDate,
            end: endDate,
            allDay: true,
            classNames,
            extendedProps: {
              detail,
              displayOrder: track?.overdue ? 3 : 5,
            },
          });
          if (track?.overdue) {
            alertDates.add(dueDate);
            events.push({
              id: `homework-alert-${t(track?.id) || dueDate}`,
              title: "MISSED HOMEWORK DEADLINE",
              start: dueDate,
              end: addDateKeyDays(dueDate, 1),
              allDay: true,
              classNames: ["fc-obtrusive-alert", "fc-event-homework-alert"],
              extendedProps: {
                detail,
                displayOrder: 0,
              },
            });
          }
        });
        return {
          events,
          alertDates,
          statusByDate
        };
      }

      function resolveNewsCalendarStatus(row = {}) {
        const status = normalizeLower(row?.status);
        if (status === "completed" || status === "open" || status === "upcoming" || status === "missed" || status === "ready" || status === "draft") return status;
        if (status === "approved" || status === "waiting" || status === "submitted" || status === "revise")
          return "completed";
        if (status === "none-submitted") return "missed";
        const color = normalizeLower(row?.color);
        if (color === "green") return "completed";
        if (color === "teal" || color === "turquoise") return "ready";
        if (color === "purple") return "completed";
        if (
          color === "amber" ||
          color === "yellow" ||
          color === "orange" ||
          color === "blue" ||
          color === "skyblue" ||
          color === "sky-blue"
        ) {
          return "open";
        }
        if (color === "red") return "missed";
        if (row?.canSubmit === true) return "open";
        if (t(row?.submittedAt)) return "completed";
        return "missed";
      }

      function buildCalendarDayClassList(dateStr) {
        const classes = [];
        const statusEntry = state.calendarStatusByDate.get(dateStr);
        const status = typeof statusEntry === "object" && statusEntry !== null ? statusEntry.status : statusEntry;
        const color = typeof statusEntry === "object" && statusEntry !== null ? statusEntry.color : "";
        if (status === "completed" || status === "open" || status === "missed" || status === "ready" || status === "draft") {
          classes.push(`calendar-day-${status}`);
          if (color) classes.push(`calendar-day-${color}`);
        }
        if (state.calendarAlertDates.has(dateStr)) {
          classes.push("calendar-day-alert");
        }
        return classes;
      }

      function syncCalendarAlertDayCells() {
        const grid = field("calendarGrid");
        if (!grid) return;
        Array.from(grid.querySelectorAll(".fc-daygrid-day")).forEach((dayEl) => {
          const dateStr = t(dayEl.getAttribute("data-date"));
          const classList = dateStr ? buildCalendarDayClassList(dateStr) : [];
          dayEl.classList.toggle("calendar-day-completed", classList.includes("calendar-day-completed"));
          dayEl.classList.toggle("calendar-day-open", classList.includes("calendar-day-open"));
          dayEl.classList.toggle("calendar-day-missed", classList.includes("calendar-day-missed"));
          dayEl.classList.toggle("calendar-day-ready", classList.includes("calendar-day-ready"));
          dayEl.classList.toggle("calendar-day-draft", classList.includes("calendar-day-draft"));
          dayEl.classList.toggle("calendar-day-green", classList.includes("calendar-day-green"));
          dayEl.classList.toggle("calendar-day-amber", classList.includes("calendar-day-amber"));
          dayEl.classList.toggle("calendar-day-blue", classList.includes("calendar-day-blue"));
          dayEl.classList.toggle(
            "calendar-day-turquoise",
            classList.includes("calendar-day-turquoise"),
          );
          dayEl.classList.toggle("calendar-day-red", classList.includes("calendar-day-red"));
          dayEl.classList.toggle("calendar-day-revise", classList.includes("calendar-day-revise"));
          dayEl.classList.toggle("calendar-day-alert", classList.includes("calendar-day-alert"));
        });
      }

      function ensureStudentCalendar() {
        const grid = field("calendarGrid");
        const title = field("calendarTitle");
        if (!grid) return null;
        if (!window.FullCalendar || !window.FullCalendar.Calendar) {
          if (title) title.textContent = "Your View timeline";
          grid.innerHTML = "<div class='calendar-empty'>FullCalendar could not be loaded.</div>";
          return null;
        }
        if (state.studentCalendar) return state.studentCalendar;
        grid.innerHTML = "";
        state.studentCalendar = new window.FullCalendar.Calendar(grid, {
          initialView: "yourView",
          views: {
            yourView: {
              type: "dayGridMonth",
              buttonText: "Your View",
            },
          },
          headerToolbar: {
            left: "prev,next today",
            center: "title",
            right: "yourView",
          },
          fixedWeekCount: false,
          showNonCurrentDates: true,
          dayMaxEvents: 4,
          eventDisplay: "block",
          displayEventTime: false,
          eventOrder(left, right) {
            const leftOrder = Number(left.extendedProps?.displayOrder ?? 99);
            const rightOrder = Number(right.extendedProps?.displayOrder ?? 99);
            if (leftOrder !== rightOrder) return leftOrder - rightOrder;
            return String(left.title || "").localeCompare(String(right.title || ""));
          },
          dayCellClassNames(arg) {
            return buildCalendarDayClassList(arg.dateStr);
          },
          datesSet(info) {
            if (title) {
              title.textContent = formatMonthViewLabel(info?.view?.currentStart || info?.start);
            }
            syncCalendarAlertDayCells();
          },
          eventClick(info) {
            if (normalizePortalLinkUrl(info?.event?.url || "")) return;
            info.jsEvent?.preventDefault?.();
            const dateKey = t(info?.event?.startStr || info?.event?.start);
            if (!openNewsWeekSetModalByReportDate(dateKey)) {
              openNewsDate(dateKey);
            }
          },
          eventDidMount(info) {
            const detail = t(info.event.extendedProps?.detail);
            const tooltip = [info.event.title, detail].filter(Boolean).join(" - ");
            if (tooltip) info.el.setAttribute("title", tooltip);
            const eventUrl = normalizePortalLinkUrl(info.event.url || "");
            if (eventUrl) {
              const eventLink = info.el instanceof HTMLAnchorElement ? info.el : info.el.querySelector("a");
              if (eventLink) {
                eventLink.href = eventUrl;
                eventLink.target = "_blank";
                eventLink.rel = "noopener noreferrer";
              }
            }
          },
        });
        state.studentCalendar.render();
        labelFullCalendarIcons(grid);
        return state.studentCalendar;
      }

      function labelFullCalendarIcons(root) {
        if (!root) return;
        root.querySelectorAll('.fc-icon[role="img"]').forEach((icon) => {
          const button = icon.closest("button");
          const label = t(button?.getAttribute("aria-label") || button?.getAttribute("title"));
          if (label) icon.setAttribute("aria-label", label);
        });
      }

      function renderCalendar(calendar = []) {
        if (!window.FullCalendar?.Calendar) {
          const grid = field("calendarGrid");
          if (grid) {
            grid.innerHTML = "<div class='calendar-empty'>Loading calendar...</div>";
            loadPortalAsset("fullcalendar").then(() => {
              renderCalendar(calendar);
            }).catch((error) => {
              grid.innerHTML = `<div class='calendar-empty'>${escapeHtml(error.message || "FullCalendar could not be loaded.")}</div>`;
            });
          }
          return;
        }
        const calendarView = ensureStudentCalendar();
        if (!calendarView) return;
        const {
          events,
          alertDates,
          statusByDate
        } = buildStudentCalendarEvents(calendar);
        state.calendarAlertDates = alertDates;
        state.calendarStatusByDate = statusByDate;
        calendarView.removeAllEvents();
        calendarView.addEventSource(events);
        if (!state.calendarHasMounted) {
          const anchorDate = t(state.window?.todayDate) || t(state.window?.reportDate);
          if (anchorDate) {
            calendarView.gotoDate(anchorDate);
            state.calendarHasMounted = true;
          }
        }
        calendarView.render();
        syncCalendarAlertDayCells();
        renderNewsQueue();
      }

      function updateSubmitAvailability() {
        const saveBtn = field("saveDraftBtn");
        const checkBtn = field("checkBtn");
        const btn = field("submitBtn");
        const hasReportDate = Boolean(t(field("reportDate")?.value));
        if (saveBtn instanceof HTMLButtonElement) saveBtn.disabled = !hasReportDate || state.newsAutoSaveBusy || state.newsGrammarCheckBusy;
        if (checkBtn instanceof HTMLButtonElement) {
          checkBtn.disabled = !hasReportDate || state.newsGrammarCheckBusy || state.newsAutoSaveBusy;
        }
        if (!btn) return;
        const windowInfo = state.window || {};
        const canSubmit = Boolean(t(windowInfo.reportDate));
        btn.disabled = !canSubmit || state.newsGrammarCheckBusy;
      }

      function setNewsGrammarCheckBusy(busy) {
        const shouldShow = Boolean(busy);
        state.newsGrammarCheckBusy = shouldShow;
        const wait = field("newsGrammarCheckWait");
        wait?.classList.toggle("hidden", !shouldShow);
        wait?.setAttribute("aria-hidden", String(!shouldShow));
        document.body.classList.toggle("news-grammar-check-busy", shouldShow);
        updateSubmitAvailability();
      }

      function hideNewsGrammarCheckWaitForResult() {
        const wait = field("newsGrammarCheckWait");
        wait?.classList.add("hidden");
        wait?.setAttribute("aria-hidden", "true");
        document.body.classList.remove("news-grammar-check-busy");
      }

      function markNewsDraftDirty() {
        state.newsFormDirty = true;
        state.newsCurrentMmrPassed = false;
        persistNewsDraftLocally();
        updateSubmitAvailability();
      }

      function newsLocalDraftKey() {
        const identity = t(state.studentEaglesId || field("loginEaglesId")?.value).toLocaleLowerCase("en-US");
        return identity ? `${NEWS_LOCAL_DRAFT_PREFIX}${identity}` : "";
      }

      function persistNewsDraftLocally() {
        const key = newsLocalDraftKey();
        if (!key) return;
        try {
          localStorage.setItem(key, JSON.stringify({ savedAt: new Date().toISOString(), payload: reportPayload() }));
        } catch {
          // Browser storage may be unavailable; keep the server draft path intact.
        }
      }

      function clearNewsDraftLocally() {
        const key = newsLocalDraftKey();
        if (!key) return;
        try { localStorage.removeItem(key); } catch { /* storage unavailable */ }
      }

      function restoreNewsDraftLocally(report = null) {
        const key = newsLocalDraftKey();
        if (!key || state.newsFormDirty) return false;
        try {
          const stored = JSON.parse(localStorage.getItem(key) || "null");
          const payload = stored?.payload;
          if (!payload || t(payload.reportDate) !== t(state.window?.reportDate)) return false;
          const serverUpdated = Date.parse(report?.updatedAt || "") || 0;
          const localSaved = Date.parse(stored.savedAt || "") || 0;
          if (serverUpdated && localSaved <= serverUpdated) return false;
          applyOpenReport(payload, { preserveExistingValidation: false });
          state.newsFormDirty = true;
          state.newsCurrentMmrPassed = false;
          setFormStatus("Recovered local work in progress. Save when online; Check runs MMR before Submit.", true);
          return true;
        } catch {
          return false;
        }
      }

      function clearNewsReportForm() {
        NEWS_FORM_FIELD_IDS
          .filter((fieldId) => fieldId !== "vocabulary")
          .forEach((fieldId) => setInputValue(fieldId, ""));
        renderVocabularyRows(field("newsVocabularyRows"), []);
        applyNewsFieldValidationUi({}, [], {}, []);
        state.newsCurrentMmrPassed = false;
        state.newsFormDirty = false;
        state.newsSubmissionState = "";
        state.newsDateSatisfied = false;
        state.newsReportDateLocked = false;
        state.newsReportId = "";
        state.newsReportSequence = 0;
        setNewsComplianceModalOpen(false);
        setFormStatus("New form ready. / Biểu mẫu mới đã sẵn sàng.", false, false);
        updateSubmitAvailability();
      }

      function requestNewNewsReportForm() {
        if (!state.newsFormDirty) {
          clearNewsReportForm();
          return;
        }
        const modal = field("newNewsFormConfirmModal");
        state.newNewsFormConfirmModalOpen = true;
        modal?.classList.remove("hidden");
        syncPortalModalBodyState();
      }

      function closeNewNewsFormConfirmModal() {
        state.newNewsFormConfirmModalOpen = false;
        field("newNewsFormConfirmModal")?.classList.add("hidden");
        syncPortalModalBodyState();
      }

      async function saveNewsWorkAndStartNewForm() {
        const saveButton = field("newNewsFormSaveBtn");
        if (saveButton instanceof HTMLButtonElement) saveButton.disabled = true;
        try {
          closeNewNewsFormConfirmModal();
          await checkReport();
          clearNewsReportForm();
        } catch (error) {
          handleError(error);
        } finally {
          if (saveButton instanceof HTMLButtonElement) saveButton.disabled = false;
        }
      }
      async function loadDashboard() {
        if (dashboardLoadPromise) return dashboardLoadPromise;
        dashboardLoadPromise = (async () => {
          state.dashboard = await api(STUDENT_DASHBOARD_PATH);
          const mailbox = state.dashboard?.mailbox || {};
          const mailboxStatus = String(mailbox.status || "pending").toLowerCase();
          const mailButton = field("studentMailButton");
          if (mailButton instanceof HTMLButtonElement) {
            mailButton.disabled = mailboxStatus !== "active";
            mailButton.dataset.launchHref = "/api/student/mail/launch";
            mailButton.textContent = mailbox.email || `${String(state.dashboard?.child?.eaglesId || "").toLowerCase()}@eagles.vn`;
            mailButton.title = mailboxStatus === "active" ? "Open your school mailbox" : "Your school mailbox is not ready yet";
            mailButton.onclick = () => {
              if (!mailButton.disabled) window.open(mailButton.dataset.launchHref, "_blank", "noopener,noreferrer");
            };
          }
          state.dashboardLoaded = true;
          renderDashboard();
          if (state.activeView === "home" && state.activePage !== "home") renderStudentDetailPage();
          if (state.activeView === "news" && state.calendarLoaded) renderCalendar(state.calendarRows);
          return state.dashboard;
        })();
        try {
          return await dashboardLoadPromise;
        } finally {
          dashboardLoadPromise = null;
        }
      }
      async function loadCalendar(options = {}) {
        if (state.calendarLoaded && options?.force !== true) {
          if (options?.deferNewWords !== true && !state.newWordsLoaded) await loadNewWords();
          return state.calendarRows;
        }
        if (calendarLoadPromise) return calendarLoadPromise;
        calendarLoadPromise = (async () => {
          const data = await api(`${STUDENT_NEWS_CALENDAR_PATH}?days=${studentNewsCalendarLookbackDays()}`);
          state.calendarLoaded = true;
          state.newsVocabularyMinimumWords = Number.parseInt(String(data?.validationConfig?.vocabularyMinimumWords), 10) || 5;
          renderVocabularyMinimumLabel();
          state.window = data?.window || null;
          state.calendarRows = Array.isArray(data?.calendar) ? data.calendar : [];
          state.newsItems = Array.isArray(data?.items) ? data.items : [];
          state.newsWeekSets = [];
          renderNewsQueue();
          setPortalReportDateInput("reportDate", t(data?.window?.reportDate));
          if (state.activeView === "news") renderCalendar(state.calendarRows);
          const preserveDirtyForm = state.newsFormDirty === true;
          if (options?.preserveForm !== true && !preserveDirtyForm) {
            const currentReport = state.newsReportId
              ? state.newsItems.find((entry) => t(entry?.id) === state.newsReportId) || data?.openReport || null
              : data?.openReport || null;
            applyOpenReport(currentReport, {
              preserveExistingValidation: options?.preserveValidation === true,
            });
            restoreNewsDraftLocally(currentReport);
          }
          const openDate = t(data?.window?.reportDate);
          const closesAt = t(data?.window?.closesAt);
          field("windowSummary").textContent = openDate ?
            `Open entry date: ${formatPortalDate(openDate)} (window closes at ${closesAt ? formatPortalDateTime(closesAt) : "02:00 +07"}).` :
            "No open date currently.";
          if (options?.deferNewWords !== true && !state.newWordsLoaded) await loadNewWords();
          updateSubmitAvailability();
          return state.calendarRows;
        })();
        try {
          return await calendarLoadPromise;
        } finally {
          calendarLoadPromise = null;
        }
      }

      async function loadStudentData(options = {}) {
        const dashboardPromise = loadDashboard();
        const calendarPromise = options?.deferCalendar === true ? Promise.resolve() : loadCalendar({
          ...options,
          force: true,
        });
        await Promise.all([dashboardPromise, calendarPromise]);
      }

      async function revealAuthenticatedStudentView() {
        setAuthenticatedView(true);
        renderDashboard();
        scheduleStudentPostPaintHydration();
        scheduleStudentPrivacyConsent();
      }

      async function handleNewsCheckResult(payloadBody = {}, options = {}) {
        const reopenReportDate = t(options?.reopenReportDate).slice(0, 10);
        const summaryMessage =
          t(payloadBody?.message) ||
          t(options?.messageFallback) ||
          "Draft saved.";
        const checksPassed = payloadBody?.mmrPassed === true && payloadBody?.complianceFailed !== true;
        const failedFieldMap = resolveFailedFieldMapFromCompliancePayload(payloadBody);
        const revisionTasks = resolveRevisionTasksFromCompliancePayload(
          payloadBody,
          failedFieldMap,
        );
        const warningFieldMap = normalizeFailedFieldMap(payloadBody?.warningFields || {});
        const warningTasks = Array.isArray(payloadBody?.warningTasks) ? payloadBody.warningTasks : [];
        const displaySummaryMessage = checksPassed
          ? Object.keys(warningFieldMap).length || warningTasks.length
            ? "Saved. Checks passed with warnings to review."
            : "Saved. CHECKS PASSED!"
          : summaryMessage;
        const checkedItem = payloadBody?.item && typeof payloadBody.item === "object"
          ? payloadBody.item
          : null;
        if (checkedItem && options?.viewerItem !== true) {
          applyOpenReport(checkedItem, {
            preserveExistingValidation: true,
            preserveVocabularyEditor: true,
          });
        }
        if (checkedItem && options?.viewerItem === true) {
          const currentId = t(checkedItem?.id);
          const viewerItems = Array.isArray(state.newsWeekSetViewerItems) ? state.newsWeekSetViewerItems : [];
          const viewerIndex = viewerItems.findIndex((entry) => t(entry?.id) === currentId);
          if (viewerIndex >= 0) viewerItems[viewerIndex] = normalizeNewsReportItem(checkedItem);
          state.newsWeekSetViewerItems = viewerItems;
          renderNewsWeekSetViewer();
          renderNewsSentenceFeedback("newsViewerActionWhy", checkedItem?.mmrFailedFields?.actionWhy || {});
          renderNewsSentenceFeedback("newsViewerBiasAssessment", checkedItem?.mmrFailedFields?.biasAssessment || {});
        }
        if (options?.viewerItem === true) {
          renderNewsSentenceFeedback("newsViewerActionWhy", failedFieldMap.actionWhy || {});
          renderNewsSentenceFeedback("newsViewerBiasAssessment", failedFieldMap.biasAssessment || {});
          setNewsWeekSetModalStatus(summaryMessage);
        } else {
          applyNewsFieldValidationUi(
            failedFieldMap,
            revisionTasks,
            warningFieldMap,
            warningTasks,
          );
        }
        setFormStatus(
          displaySummaryMessage,
          false,
          payloadBody?.mmrPassed === true,
        );
        state.newsComplianceSummary = displaySummaryMessage;
        invalidateNewWordsCache();
        if (options?.viewerItem !== true && (hasNewsFieldValidationErrors() || hasNewsWarnings())) {
          renderNewsComplianceModalFromState(displaySummaryMessage);
        }
        await loadStudentData({
          preserveValidation: true,
          preserveForm: options?.viewerItem === true,
        });
        // Calendar hydration can briefly return without openReport while the
        // just-saved row is being read back. Restore the authoritative check
        // response so vocabulary and prose never disappear from the form.
        if (checkedItem && options?.viewerItem !== true) {
          applyOpenReport(checkedItem, { preserveExistingValidation: true, preserveVocabularyEditor: true });
          state.newsReportId = t(checkedItem?.id);
          state.newsReportSequence = Math.max(0, Number(checkedItem?.reportSequence) || 0);
          applyNewsFieldValidationUi(
            failedFieldMap,
            revisionTasks,
            warningFieldMap,
            warningTasks,
          );
        }
        if (options?.reopenReportId) {
          openNewsWeekSetModalByReportId(options.reopenReportId, {
            reportDate: reopenReportDate,
            silentStatus: true,
          });
        } else if (reopenReportDate) {
          openNewsWeekSetModalByReportDate(reopenReportDate, {
            silentStatus: true,
          });
        }
      }

      const STUDENT_NEWS_CHECK_UNAUTHORIZED_MESSAGE =
        "News Check requires an active student session. Sign in again, then retry Check.";

      async function checkNewsPayload(payload = {}, options = {}) {
        const reportDate = t(payload?.reportDate);
        if (!reportDate) throw new Error("Report date is locked.");
        setNewsGrammarCheckBusy(true);
        try {
          const saved = await api(STUDENT_NEWS_REPORTS_CHECK_PATH, {
            method: "POST",
            body: payload,
          });
          hideNewsGrammarCheckWaitForResult();
          if (saved?.mmrPassed === true && saved?.complianceFailed !== true) clearNewsDraftLocally();
          await handleNewsCheckResult(saved, options);
        } catch (error) {
          if (Number(error?.status) === 401) {
            const sessionError = new Error(STUDENT_NEWS_CHECK_UNAUTHORIZED_MESSAGE);
            sessionError.status = 401;
            sessionError.payload = error?.payload;
            throw sessionError;
          }
          throw error;
        } finally {
          setNewsGrammarCheckBusy(false);
        }
      }

      async function saveNewsDraft({ auto = false } = {}) {
        if (auto && (!state.newsFormDirty || state.newsGrammarCheckBusy)) return;
        const payload = reportPayload();
        if (!t(payload?.reportDate)) throw new Error("Report date is locked.");
        const mmrWasPassed = state.newsCurrentMmrPassed === true && state.newsFormDirty !== true;
        state.newsAutoSaveBusy = true;
        updateSubmitAvailability();
        try {
          const saved = await api(`${STUDENT_NEWS_REPORTS_PATH}/draft`, {
            method: "POST",
            body: payload,
          });
          if (saved?.item) applyOpenReport(saved.item, { preserveExistingValidation: false, preserveVocabularyEditor: true });
          // Save is draft-only: it never runs MMR and preserves a prior passing
          // check when the saved content has not changed.
          applyNewsFieldValidationUi({}, [], {}, []);
          state.newsComplianceSummary = "";
          setNewsComplianceModalOpen(false);
          state.newsCurrentMmrPassed = mmrWasPassed;
          state.newsFormDirty = false;
          invalidateNewWordsCache();
          clearNewsDraftLocally();
          setFormStatus(auto ? "Draft autosaved." : "Draft saved. Check when you are ready to run MMR.");
        } finally {
          state.newsAutoSaveBusy = false;
          updateSubmitAvailability();
        }
      }

      async function submitNewsPayload(payload = {}, options = {}) {
        const reportDate = t(payload?.reportDate);
        if (!reportDate) throw new Error("Report date is locked.");
        const reopenReportDate = t(options?.reopenReportDate).slice(0, 10);
        try {
          const saved = await api(STUDENT_NEWS_REPORTS_PATH, {
            method: "POST",
            body: payload,
          });
          clearNewsDraftLocally();
          if (saved?.complianceFailed === true) {
            await handleNewsCheckResult(saved, {
              reopenReportDate,
              reopenReportId: options?.reopenReportId,
              viewerItem: options?.viewerItem === true,
            });
            if (options?.viewerItem === true) setNewsWeekSetModalStatus(t(saved?.message) || "Submitted for review.");
            setFormStatus(t(saved?.message) || "Submitted for review.", false, false);
            return;
          }
          if (options?.viewerItem === true) {
            const savedItem = saved?.item && typeof saved.item === "object" ? normalizeNewsReportItem(saved.item) : null;
            const viewerItems = Array.isArray(state.newsWeekSetViewerItems) ? state.newsWeekSetViewerItems : [];
            const viewerIndex = viewerItems.findIndex((entry) => t(entry?.id) === t(payload?.reportId));
            if (savedItem && viewerIndex >= 0) viewerItems[viewerIndex] = savedItem;
            state.newsWeekSetViewerItems = viewerItems;
            renderNewsWeekSetViewer();
            setNewsWeekSetModalStatus(t(saved?.message) || "Report submitted.");
            setFormStatus(t(saved?.message) || "Report saved.", false, true);
            invalidateNewWordsCache();
            await loadStudentData({ preserveForm: true, preserveValidation: true });
            openNewsWeekSetModalByReportId(t(payload?.reportId), {
              reportDate: reopenReportDate,
              silentStatus: true,
            });
            setSubmitSuccessModalOpen(true);
            return;
          }
          applyNewsFieldValidationUi(
            {},
            [],
            normalizeFailedFieldMap(saved?.warningFields || {}),
            Array.isArray(saved?.warningTasks) ? saved.warningTasks : [],
          );
          if (reopenReportDate) {
            setFormStatus(t(saved?.message) || "Report saved.", false, true);
          } else {
            clearNewsReportForm();
            setFormStatus(t(saved?.message) || "Report submitted successfully. A new blank form is ready.", false, true);
          }
          invalidateNewWordsCache();
          await loadStudentData();
          if (reopenReportDate) {
            openNewsWeekSetModalByReportDate(reopenReportDate, {
              silentStatus: true,
            });
          }
          setSubmitSuccessModalOpen(true);
        } catch (error) {
          if (error?.payload && typeof error.payload === "object") {
            const payloadBody =
              error.payload && typeof error.payload === "object" ?
              error.payload :
              {};
            await handleNewsCheckResult(payloadBody, {
              reopenReportDate,
              reopenReportId: options?.reopenReportId,
              viewerItem: options?.viewerItem === true,
              messageFallback: t(error.message),
            });
            return;
          }
          throw error;
        }
      }
      async function submitReport() {
        await submitNewsPayload(reportPayload());
      }

      async function checkReport() {
        if (!validateVocabularyEntrySurface(field("newsVocabularyRows"), (message) => {
          setFormStatus(`Vocabulary needs correction: ${message}`, true);
        })) {
          return;
        }
        await checkNewsPayload(reportPayload());
      }

      async function checkNewsWeekSetModalCurrentItem() {
        const active = newsWeekSetViewerCurrentItem();
        if (!active) throw new Error("Select a report in the week set viewer.");
        if (!canEditNewsWeekSetViewerItem(active)) throw new Error("This report is locked.");
        if (!validateVocabularyEntrySurface(field("newsWeekSetModalVocabularyRows"), (message) => {
          setNewsWeekSetModalStatus(`Vocabulary needs correction: ${message}`);
        })) {
          return;
        }
        state.newsWeekSetViewerPending = true;
        state.newsWeekSetViewerPendingAction = "check";
        syncNewsWeekSetViewerControls();
        try {
          const payload = reportPayloadFromViewerItem(active);
          await checkNewsPayload(payload, {
            reopenReportDate: payload.reportDate,
            reopenReportId: active.id,
            viewerItem: true,
          });
        } finally {
          state.newsWeekSetViewerPending = false;
          state.newsWeekSetViewerPendingAction = "";
          syncNewsWeekSetViewerControls();
        }
      }

      async function submitNewsWeekSetModalCurrentItem() {
        const active = newsWeekSetViewerCurrentItem();
        if (!active) throw new Error("Select a report in the week set viewer.");
        if (!canEditNewsWeekSetViewerItem(active)) throw new Error("This report is locked.");
        state.newsWeekSetViewerPending = true;
        state.newsWeekSetViewerPendingAction = "submit";
        syncNewsWeekSetViewerControls();
        try {
          const payload = reportPayloadFromViewerItem(active);
          await submitNewsPayload(payload, {
            reopenReportDate: payload.reportDate,
            reopenReportId: active.id,
            viewerItem: true,
          });
        } finally {
          state.newsWeekSetViewerPending = false;
          state.newsWeekSetViewerPendingAction = "";
          syncNewsWeekSetViewerControls();
        }
      }
      async function login() {
        const eaglesId = t(field("loginEaglesId")?.value);
        const password = t(field("loginPassword")?.value);
        if (!eaglesId || !password) throw new Error("Eagles ID and password are required.");
        await api(`${STUDENT_AUTH_PREFIX}/login`, {
          method: "POST",
          body: {
            eaglesId,
            password
          },
        });
      }
      async function logout() {
        setMenuOpen(false);
        await api(`${STUDENT_AUTH_PREFIX}/logout`, {
          method: "POST"
        });
        setBrevoStudentIdentity(null);
        setReportAccessErrorModalOpen(false);
      }
      function handlePortalPostAuthRouteState() {
        const nextTarget = resolvePortalNextTarget();
        if (nextTarget) {
          window.location.assign(nextTarget);
          return true;
        }
        return false;
      }
      async function boot() {
        assertApiOriginConfiguredForStaticPreview();
        if (!STUDENT_API_ORIGIN) {
          throw new Error("API origin is missing. Open this portal from the correct runtime or provide ?apiOrigin=");
        }
        updateEnvBadge();
        if (INITIAL_AUTH_STATE && typeof INITIAL_AUTH_STATE === "object") {
          if (INITIAL_AUTH_STATE.authenticated) {
            setBrevoStudentIdentity(INITIAL_AUTH_STATE.user?.eaglesId);
            setGlobalStatus("Student session active.");
            if (handlePortalPostAuthRouteState()) return;
            openReportAccessErrorModalIfNeeded();
            setFormStatus("Use Save to keep a draft. Check runs MMR; Submit unlocks only after Check passes.");
            await revealAuthenticatedStudentView();
          } else {
            setAuthenticatedView(false);
            setGlobalStatus("Sign in to submit daily news reports.");
          }
          return;
        }
        try {
          await api(`${STUDENT_AUTH_PREFIX}/me`);
          setGlobalStatus("Student session active.");
          if (handlePortalPostAuthRouteState()) return;
          openReportAccessErrorModalIfNeeded();
          setFormStatus("Use Save to keep a draft. Check runs MMR; Submit unlocks only after Check passes.");
          await revealAuthenticatedStudentView();
        } catch (error) {
          if (error && error.status === 401) {
            setAuthenticatedView(false);
            setGlobalStatus("Sign in to submit daily news reports.");
            return;
          }
          handleError(error);
        }
      }

      function handleError(error) {
        const message = error?.message || String(error);
        setGlobalStatus(message, true);
        setFormStatus(message, true);
      }
      hoistPortalModals();
      field("menuBtn")?.addEventListener("click", () => {
        setMenuOpen(!field("sideNav")?.classList.contains("open"));
      });
      field("navOverlay")?.addEventListener("click", () => {
        setMenuOpen(false);
      });
      window.SISPortalNav?.bindAnchoredNavLinks({
        onActivate({ link }) {
          const targetView = normalizeLower(link.getAttribute("data-view-target"));
          const pageTarget = normalizeStudentPage(link.getAttribute("data-page-target"));
          if (targetView === "news") {
            setActiveStudentView("news");
          } else {
            setActiveStudentPage(pageTarget);
          }
        },
        onClose() {
          setMenuOpen(false);
        },
      });
      field("loginForm")?.addEventListener("submit", async (event) => {
        event.preventDefault();
        setGlobalStatus("Signing in...");
        try {
          await login();
          setBrevoStudentIdentity(field("loginEaglesId")?.value);
          await window.SIS_PORTAL_PREFERENCES?.migrate?.();
          setGlobalStatus("Student session active.");
          if (handlePortalPostAuthRouteState()) return;
          await revealAuthenticatedStudentView();
          openReportAccessErrorModalIfNeeded();
          setFormStatus("Fill out all sections and submit once per open date.");
        } catch (error) {
          handleError(error);
        }
      });
      field("loginForm")?.addEventListener("reset", () => {
        setFormStatus("");
        requestAnimationFrame(() => field("loginEaglesId")?.focus());
      });
      field("reportAccessErrorModalBackdrop")?.addEventListener("click", () => {
        setReportAccessErrorModalOpen(false);
        clearReportAccessErrorMarker();
      });
      field("closeReportAccessErrorModalBtn")?.addEventListener("click", () => {
        setReportAccessErrorModalOpen(false);
        clearReportAccessErrorMarker();
      });
      field("logoutBtn")?.addEventListener("click", async () => {
        try {
          await logout();
          setAuthenticatedView(false);
          setGlobalStatus("Logged out.");
        } catch (error) {
          handleError(error);
        }
      });
      field("studentNavLogoutBtn")?.addEventListener("click", async () => {
        try {
          await logout();
          setAuthenticatedView(false);
          setGlobalStatus("Logged out.");
        } catch (error) {
          handleError(error);
        }
      });
      field("logoutBtnNews")?.addEventListener("click", async () => {
        try {
          await logout();
          setAuthenticatedView(false);
          setGlobalStatus("Logged out.");
        } catch (error) {
          handleError(error);
        }
      });
      field("reloadBtn")?.addEventListener("click", () => {
        loadStudentData().then(() => {
          setFormStatus("Window refreshed.");
          setGlobalStatus("Student dashboard refreshed.");
        }).catch(handleError);
      });
      (field("openNewsPageBtn") || field("newsQueueOpenBtn"))?.addEventListener("click", () => {
        openNewsDate(state.window?.reportDate || state.window?.todayDate);
      });
      field("newsQueueRefreshBtn")?.addEventListener("click", () => {
        loadStudentData().catch(handleError);
      });
      field("studentDetailBackToMainBtn")?.addEventListener("click", () => {
        goToStudentMain();
      });
      field("backToHomeBtn")?.addEventListener("click", () => {
        goToStudentMain();
      });
      field("openPastDueHomeworkModalBtn")?.addEventListener("click", () => {
        renderOverdueHomeworkTableRows(state.overdueHomeworkRows);
        setPastDueHomeworkModalOpen(true);
      });
      field("closePastDueHomeworkModalBtn")?.addEventListener("click", () => {
        setPastDueHomeworkModalOpen(false);
      });
      field("pastDueHomeworkModalBackdrop")?.addEventListener("click", () => {
        setPastDueHomeworkModalOpen(false);
      });
      document.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        if (state.newsGrammarCheckBusy) return;
        if (state.newWordsLightboxOpen) {
          setNewWordsImageLightboxOpen(false);
          return;
        }
        if (state.reportAccessModalOpen) {
          setReportAccessErrorModalOpen(false);
          clearReportAccessErrorMarker();
          return;
        }
        if (state.submitSuccessModalOpen) {
          setSubmitSuccessModalOpen(false);
          return;
        }
        if (state.newsComplianceModalOpen) {
          setNewsComplianceModalOpen(false);
          return;
        }
        if (state.newsWeekSetModalOpen) {
          closeNewsWeekSetModal();
          return;
        }
        if (state.pastDueModalOpen) setPastDueHomeworkModalOpen(false);
      });
      document.addEventListener("click", (event) => {
        const openBtn = event.target?.closest?.("button[data-open-news-week-set]");
        if (openBtn) {
          event.preventDefault();
          const weekSetId = openBtn.getAttribute("data-open-news-week-set");
          const reportDate = openBtn.getAttribute("data-open-news-report-date");
          openNewsWeekSetModalByWeekSetId(weekSetId, {
            reportDate
          });
          return;
        }
        const rowTarget = event.target?.closest?.("tr[data-news-week-set-id]");
        if (rowTarget && !event.target?.closest?.("button, a, input, textarea, select")) {
          event.preventDefault();
          const weekSetId = rowTarget.getAttribute("data-news-week-set-id");
          openNewsWeekSetModalByWeekSetId(weekSetId);
        }
      });
      field("openNewsComplianceModalBtn")?.addEventListener("click", () => {
        renderNewsComplianceModalFromState();
      });
      field("newsComplianceModalBackdrop")?.addEventListener("click", () => {
        setNewsComplianceModalOpen(false);
      });
      field("closeNewsComplianceModalBtn")?.addEventListener("click", () => {
        setNewsComplianceModalOpen(false);
      });
          field("newsComplianceModalCloseActionBtn")?.addEventListener("click", () => {
            setNewsComplianceModalOpen(false);
          });
      field("newsComplianceHelpConsent")?.addEventListener("change", (event) => {
        field("newsComplianceHelpSubmit").disabled = !event.currentTarget.checked;
      });
      field("newsComplianceHelpSubmit")?.addEventListener("click", () => {
        submitNewsVocabularyHelpRequest().catch(handleError);
      });
          field("newNewsFormBtn")?.addEventListener("click", () => {
            requestNewNewsReportForm();
          });
          field("newsDevAutofill")?.classList.toggle("hidden", RUNTIME_ENV !== "development");
          field("newsDevAutofillBtn")?.addEventListener("click", () => {
            autofillNewsDevFixture(t(field("newsDevFixture")?.value) || "valid").catch(handleError);
          });
          field("newNewsFormIgnoreBtn")?.addEventListener("click", () => {
            closeNewNewsFormConfirmModal();
            clearNewsReportForm();
          });
          field("newNewsFormSaveBtn")?.addEventListener("click", () => {
            saveNewsWorkAndStartNewForm();
          });
      field("submitSuccessModalBackdrop")?.addEventListener("click", () => {
        setSubmitSuccessModalOpen(false);
      });
      field("closeSubmitSuccessModalBtn")?.addEventListener("click", () => {
        setSubmitSuccessModalOpen(false);
      });
      field("submitSuccessModalOkBtn")?.addEventListener("click", () => {
        setSubmitSuccessModalOpen(false);
      });
      field("newsWeekSetModalBackdrop")?.addEventListener("click", () => {
        closeNewsWeekSetModal();
      });
      field("closeNewsWeekSetModalBtn")?.addEventListener("click", () => {
        closeNewsWeekSetModal();
      });
      field("newsWeekSetModalCloseActionBtn")?.addEventListener("click", () => {
        closeNewsWeekSetModal();
      });
      field("newsWeekSetModalPrevBtn")?.addEventListener("click", () => {
        shiftNewsWeekSetViewer(-1);
      });
      field("newsWeekSetModalNextBtn")?.addEventListener("click", () => {
        shiftNewsWeekSetViewer(1);
      });
      field("newsWeekSetModalCheckBtn")?.addEventListener("click", () => {
        checkNewsWeekSetModalCurrentItem().catch(handleError);
      });
      field("newsWeekSetModalSubmitBtn")?.addEventListener("click", () => {
        submitNewsWeekSetModalCurrentItem().catch(handleError);
      });
      document.querySelectorAll("[data-new-words-lightbox]").forEach((button) => {
        button.addEventListener("click", () => {
          setNewWordsImageLightboxOpen(true, button);
        });
      });
      document.querySelectorAll("[data-new-words-lightbox-close]").forEach((button) => {
        button.addEventListener("click", () => {
          setNewWordsImageLightboxOpen(false);
        });
      });
      field("newsWeekSetModal")?.addEventListener("input", (event) => {
        normalizeVocabularyEnglishEntry(event);
        if (!event.target?.matches?.("input, select, textarea")) return;
        const active = newsWeekSetViewerCurrentItem();
        if (!active) return;
        active.currentMmrPassed = false;
        syncNewsWeekSetViewerControls();
      });
          field("addNewsVocabularyRowBtn")?.addEventListener("click", () => {
            addVocabularyRow(field("newsVocabularyRows"));
            markNewsDraftDirty();
          });
          field("addFiveNewsVocabularyRowsBtn")?.addEventListener("click", () => {
            for (let index = 0; index < 5; index += 1) addVocabularyRow(field("newsVocabularyRows"));
            markNewsDraftDirty();
          });
          field("newsVocabularyRows")?.addEventListener("input", (event) => {
            normalizeVocabularyEnglishEntry(event);
            markNewsDraftDirty();
            const message = showVocabularyEntryErrors(field("newsVocabularyRows"));
            if (message) setFormStatus(`Critical entry issue: ${message}`, true);
          });
          field("newWordsRows")?.addEventListener("input", (event) => {
            normalizeVocabularyEnglishEntry(event);
          });
          field("newsVocabularyRows")?.addEventListener("change", () => {
            markNewsDraftDirty();
          });
          field("addNewsWeekSetModalVocabularyRowBtn")?.addEventListener("click", () => {
            addVocabularyRow(field("newsWeekSetModalVocabularyRows"));
          });
          field("newWordsSaveBtn")?.addEventListener("click", () => {
            saveNewWords().catch(handleError);
          });
          field("newWordsSubmitLibraryBtn")?.addEventListener("click", () => {
            submitNewWordsToLibrary().catch(handleError);
          });
          field("newWordsRefreshBtn")?.addEventListener("click", () => {
            refreshNewWords().catch(handleError);
          });
          field("newWordsAddOneBtn")?.addEventListener("click", () => addNewWords(1));
          field("newWordsAddFiveBtn")?.addEventListener("click", () => addNewWords(5));
          field("newWordsSort")?.addEventListener("change", (event) => {
            state.newWordsSort = t(event.target?.value) || "date-desc";
            state.newWordsPage = 1;
            renderNewWordsRows();
          });
          field("newWordsPageSize")?.addEventListener("change", (event) => {
            state.newWordsPageSize = t(event.target?.value) || "10";
            state.newWordsPage = 1;
            renderNewWordsRows();
          });
          field("newWordsPrevBtn")?.addEventListener("click", () => {
            state.newWordsPage = Math.max(1, state.newWordsPage - 1);
            renderNewWordsRows();
          });
          field("newWordsNextBtn")?.addEventListener("click", () => {
            state.newWordsPage += 1;
            renderNewWordsRows();
          });
      field("studentTextZoomDownBtn")?.addEventListener("click", () => adjustPortalTextZoom(-TEXT_ZOOM_STEP));
      field("studentTextZoomUpBtn")?.addEventListener("click", () => adjustPortalTextZoom(TEXT_ZOOM_STEP));
      field("studentTextZoomResetBtn")?.addEventListener("click", () => applyPortalTextZoom(TEXT_ZOOM_DEFAULT));
      NEWS_FORM_FIELD_IDS.forEach((fieldId) => {
        field(fieldId)?.addEventListener("input", () => {
          markNewsDraftDirty();
        });
      });
      applyPortalTextZoom(TEXT_ZOOM_DEFAULT, { persist: false });
      const preferenceHydration = window.SIS_PORTAL_PREFERENCES?.load?.();
      if (preferenceHydration && typeof preferenceHydration.then === "function") {
        preferenceHydration.then(() => {
          const savedTextZoom = window.SIS_PORTAL_PREFERENCES?.get?.(TEXT_ZOOM_KEY, "");
          if (savedTextZoom !== "") applyPortalTextZoom(savedTextZoom, { persist: false });
        }).catch((error) => { void error; });
      }
      field("submitBtn")?.addEventListener("click", () => {
        submitReport().catch(handleError);
      });
      field("saveDraftBtn")?.addEventListener("click", () => {
        saveNewsDraft().catch(handleError);
      });
      field("checkBtn")?.addEventListener("click", () => {
        checkReport().catch(handleError);
      });
      window.setInterval(() => {
        saveNewsDraft({ auto: true }).catch(handleError);
      }, 80000);
      boot().catch(handleError);
    })();
