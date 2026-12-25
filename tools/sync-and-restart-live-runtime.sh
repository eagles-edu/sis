#!/usr/bin/env bash
set -euo pipefail

MODE="${1:-full}"

case "${MODE}" in
  full|public|restart-only|boot-prep|backup-only|check-only)
    ;;
  *)
    echo "Usage: $(basename "$0") [full|backup-only|check-only]" >&2
    exit 2
    ;;
esac

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SOURCE_ROOT="${SIS_SOURCE_ROOT:-${REPO_ROOT}}"
LIVE_ROOT="${SIS_LIVE_ROOT:-/home/admin.eagles.edu.vn/sis}"
LIVE_LIBRARY_MEDIA_ROOT="${SIS_LIVE_LIBRARY_MEDIA_ROOT:-$(dirname "${LIVE_ROOT}")/sis-library-media/production}"
PUBLIC_ROOT="${SIS_LIVE_PUBLIC_ROOT:-/home/admin.eagles.edu.vn/public_html}"
LIVE_ORIGIN="${SIS_LIVE_PRIMARY_ORIGIN:-https://admin.eagles.edu.vn}"
LIVE_LIGHTHOUSE_ENABLED="${SIS_LIVE_LIGHTHOUSE_ENABLED:-1}"
LIVE_LIGHTHOUSE_THRESHOLD="${SIS_SYNC_LIGHTHOUSE_THRESHOLD:-100}"
LIVE_RUNTIME_ENV="${SIS_LIVE_RUNTIME_ENV:-production}"
LIVE_SERVICE="${SIS_LIVE_SERVICE:-exercise-mailer.service}"
BACKUP_ROOT="${SIS_LIVE_BACKUP_ROOT:-/home/eagles/dockerz/backups/live-admin}"
POSTGRES_BACKUP_DIR="${SIS_LIVE_POSTGRES_BACKUP_DIR:-/home/eagles/dockerz/backups/postgres}"
LIVE_NGINX_ENABLED_VHOST="${SIS_LIVE_NGINX_ENABLED_VHOST:-/etc/nginx/sites-enabled/admin.eagles.edu.vn.conf}"
LIVE_NGINX_AVAILABLE_VHOST="${SIS_LIVE_NGINX_AVAILABLE_VHOST:-/etc/nginx/sites-available/admin.eagles.edu.vn.conf}"
LIVE_LITESPEED_VHOST="${SIS_LIVE_LITESPEED_VHOST:-/usr/local/lsws/conf/vhosts/admin.eagles.edu.vn/vhconf.conf}"
LIVE_HEALTH_URL="${SIS_LIVE_HEALTH_URL:-http://127.0.0.1:8787/healthz}"
CURL_BROWSER_USER_AGENT="${CURL_BROWSER_USER_AGENT:-Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36}"
RSYNC_EXCLUDES=(
  "--exclude=*.BAK-*"
  "--exclude=*~"
  "--exclude=.DS_Store"
)

LIVE_RUNTIME_CODE_DIRS=(
  "data"
  "src"
  "server"
  "schemas"
  "prisma"
)

LIVE_RUNTIME_CODE_FILES=(
  "package.json"
  "package-lock.json"
  "prisma.config.ts"
  ".nvmrc"
  "tools/async-side-effects-worker.mjs"
  "tools/run-assignment-reminder-dispatcher.mjs"
  "tools/run-sis-config-repair-cron.sh"
  "tools/sis-config-repair.mjs"
  "ops/systemd/sis-assignment-reminders.service"
  "ops/systemd/sis-assignment-reminders.timer"
)

LIVE_RUNTIME_DATA_FILES=(
)

LIVE_PRESERVED_RUNTIME_FILES=(
  "SIS_CONFIG.json"
  "runtime-data/admin-ui-settings.json"
)

LIVE_RUNTIME_WEBFILE_MAP=(
  "web-asset/llms.txt|web-asset/llms.txt"
  "web-asset/admin/llms.txt|web-asset/admin/llms.txt"
  "web-asset/parent/llms.txt|web-asset/parent/llms.txt"
  "web-asset/student/llms.txt|web-asset/student/llms.txt"
  "web-asset/admin/student-admin.html|web-asset/admin/student-admin.html"
  "web-asset/admin/student-enrollment.html|web-asset/admin/student-enrollment.html"
  "web-asset/admin/portal-hub.html|web-asset/admin/portal-hub.html"
  "web-asset/admin/library-admin.html|web-asset/admin/library-admin.html"
  "web-asset/admin/library-reference-catalogs.js|web-asset/admin/library-reference-catalogs.js"
  "web-asset/admin/library-definitions.html|web-asset/admin/library-definitions.html"
  "web-asset/admin/library-definitions.min.css|web-asset/admin/library-definitions.min.css"
  "web-asset/admin/library-definitions.min.js|web-asset/admin/library-definitions.min.js"
  "web-asset/admin/library-definitions.min.js.map|web-asset/admin/library-definitions.min.js.map"
  "web-asset/admin/admin-b612-mono-loader.js|web-asset/admin/admin-b612-mono-loader.js"
  "web-asset/admin/report-card.html|web-asset/admin/report-card.html"
  "web-asset/admin/grades-tabulator.html|web-asset/admin/grades-tabulator.html"
  "web-asset/admin/grades-tabulator.css|web-asset/admin/grades-tabulator.css"
  "web-asset/admin/grades-tabulator.min.css|web-asset/admin/grades-tabulator.min.css"
  "web-asset/admin/grades-tabulator.js|web-asset/admin/grades-tabulator.js"
  "web-asset/admin/grades-tabulator.min.js|web-asset/admin/grades-tabulator.min.js"
  "web-asset/admin/grades-tabulator.min.js.map|web-asset/admin/grades-tabulator.min.js.map"
  "web-asset/admin/student-enrollment.css|web-asset/admin/student-enrollment.css"
  "web-asset/admin/student-enrollment.min.css|web-asset/admin/student-enrollment.min.css"
  "web-asset/admin/student-enrollment.js|web-asset/admin/student-enrollment.js"
  "web-asset/admin/student-enrollment.min.js|web-asset/admin/student-enrollment.min.js"
  "web-asset/admin/student-enrollment.min.js.map|web-asset/admin/student-enrollment.min.js.map"
  "web-asset/admin/report-card.css|web-asset/admin/report-card.css"
  "web-asset/admin/report-card.min.css|web-asset/admin/report-card.min.css"
  "web-asset/admin/report-card.js|web-asset/admin/report-card.js"
  "web-asset/admin/report-card.min.js|web-asset/admin/report-card.min.js"
  "web-asset/admin/report-card.min.js.map|web-asset/admin/report-card.min.js.map"
  "web-asset/student/student-portal.css|web-asset/student/student-portal.css"
  "web-asset/student/student-portal.min.css|web-asset/student/student-portal.min.css"
  "web-asset/student/student-portal.js|web-asset/student/student-portal.js"
  "web-asset/student/student-portal.min.js|web-asset/student/student-portal.min.js"
  "web-asset/student/student-portal.min.js.map|web-asset/student/student-portal.min.js.map"
  "web-asset/parent/parent-portal.css|web-asset/parent/parent-portal.css"
  "web-asset/parent/parent-portal.min.css|web-asset/parent/parent-portal.min.css"
  "web-asset/parent/parent-portal.js|web-asset/parent/parent-portal.js"
  "web-asset/parent/parent-portal.min.js|web-asset/parent/parent-portal.min.js"
  "web-asset/parent/parent-portal.min.js.map|web-asset/parent/parent-portal.min.js.map"
  "web-asset/admin/assignment-controls-island.mjs|web-asset/admin/assignment-controls-island.mjs"
  "web-asset/admin/assignment-engagement-island.mjs|web-asset/admin/assignment-engagement-island.mjs"
  "web-asset/admin/performance-engagement-island.mjs|web-asset/admin/performance-engagement-island.mjs"
  "web-asset/admin/engagement-matrix.mjs|web-asset/admin/engagement-matrix.mjs"
  "web-asset/admin/overview-chart-island.mjs|web-asset/admin/overview-chart-island.mjs"
  "web-asset/admin/overview-dashboard-island.mjs|web-asset/admin/overview-dashboard-island.mjs"
  "web-asset/admin/admin-overview-shell.mjs|web-asset/admin/admin-overview-shell.mjs"
  "web-asset/admin/admin-fallbacks.mjs|web-asset/admin/admin-fallbacks.mjs"
  "web-asset/admin/attendance-grade-controls-island.mjs|web-asset/admin/attendance-grade-controls-island.mjs"
  "web-asset/admin/news-review-island.mjs|web-asset/admin/news-review-island.mjs"
  "web-asset/admin/overview-news-queue-island.mjs|web-asset/admin/overview-news-queue-island.mjs"
  "web-asset/admin/parent-tracking-island.mjs|web-asset/admin/parent-tracking-island.mjs"
  "web-asset/admin/profile-island.mjs|web-asset/admin/profile-island.mjs"
  "web-asset/admin/profile-engagement-island.mjs|web-asset/admin/profile-engagement-island.mjs"
  "web-asset/admin/queue-hub-island.mjs|web-asset/admin/queue-hub-island.mjs"
  "web-asset/admin/report-settings-island.mjs|web-asset/admin/report-settings-island.mjs"
  "web-asset/admin/school-setup-branding-island.mjs|web-asset/admin/school-setup-branding-island.mjs"
  "web-asset/admin/student-admin-bootstrap.mjs|web-asset/admin/student-admin-bootstrap.mjs"
  "web-asset/admin/library-review-workbench.js|web-asset/admin/library-review-workbench.js"
  "web-asset/admin/student-admin.min.css|web-asset/admin/student-admin.min.css"
  "web-asset/admin/admin-portal-theme.css|web-asset/admin/admin-portal-theme.css"
  "web-asset/admin/admin-portal-theme.min.css|web-asset/admin/admin-portal-theme.min.css"
  "web-asset/admin/student-admin.critical.css|web-asset/admin/student-admin.critical.css"
  "web-asset/admin/student-admin.min.js|web-asset/admin/student-admin.min.js"
  "web-asset/admin/student-admin.min.js.map|web-asset/admin/student-admin.min.js.map"
  "web-asset/admin/student-admin.css|web-asset/admin/student-admin.css"
  "web-asset/admin/student-admin.js|web-asset/admin/student-admin.js"
  "web-asset/parent/parent-portal.html|web-asset/parent/parent-portal.html"
  "web-asset/student/student-portal.html|web-asset/student/student-portal.html"
  "web-asset/student/library.html|web-asset/student/library.html"
  "web-asset/shared/portal-settings.html|web-asset/shared/portal-settings.html"
  "web-asset/shared/portal-settings.js|web-asset/shared/portal-settings.js"
  "web-asset/shared/portal-theme-state.js|web-asset/shared/portal-theme-state.js"
  "web-asset/shared/portal-preferences.js|web-asset/shared/portal-preferences.js"
  "web-asset/shared/portal-password-visibility.js|web-asset/shared/portal-password-visibility.js"
  "web-asset/shared/portal-navigation.js|web-asset/shared/portal-navigation.js"
  "web-asset/shared/portal-environment.js|web-asset/shared/portal-environment.js"
  "web-asset/shared/portal-action-feedback.js|web-asset/shared/portal-action-feedback.js"
  "web-asset/shared/vocabulary-esl-editor.js|web-asset/shared/vocabulary-esl-editor.js"
  "web-asset/shared/portal-theme.css|web-asset/shared/portal-theme.css"
  "web-asset/shared/portal-theme.min.css|web-asset/shared/portal-theme.min.css"
  "web-asset/fonts/B612Mono/stylesheet.css|web-asset/fonts/B612Mono/stylesheet.css"
  "web-asset/fonts/B612Mono/b612mono-regular-webfont.woff2|web-asset/fonts/B612Mono/b612mono-regular-webfont.woff2"
  "web-asset/fonts/B612Mono/b612mono-regular-webfont.woff|web-asset/fonts/B612Mono/b612mono-regular-webfont.woff"
  "web-asset/fonts/B612Mono/b612mono-bold-webfont.woff2|web-asset/fonts/B612Mono/b612mono-bold-webfont.woff2"
  "web-asset/fonts/B612Mono/b612mono-bold-webfont.woff|web-asset/fonts/B612Mono/b612mono-bold-webfont.woff"
  "web-asset/fonts/B612Mono/b612mono-italic-webfont.woff2|web-asset/fonts/B612Mono/b612mono-italic-webfont.woff2"
  "web-asset/fonts/B612Mono/b612mono-italic-webfont.woff|web-asset/fonts/B612Mono/b612mono-italic-webfont.woff"
  "web-asset/fonts/B612Mono/b612mono-bolditalic-webfont.woff2|web-asset/fonts/B612Mono/b612mono-bolditalic-webfont.woff2"
  "web-asset/fonts/B612Mono/b612mono-bolditalic-webfont.woff|web-asset/fonts/B612Mono/b612mono-bolditalic-webfont.woff"
  "web-asset/shared/maintenance.svg|web-asset/shared/maintenance.svg"
  "web-asset/shared/secure-network.svg|web-asset/shared/secure-network.svg"
  "web-asset/shared/secure-network-white.svg|web-asset/shared/secure-network-white.svg"
  "web-asset/images/logo.svg|web-asset/images/logo.svg"
  "web-asset/images/new-words.png|web-asset/images/new-words.png"
  "web-asset/images/K9f9G9VR1Z.lottie|web-asset/images/K9f9G9VR1Z.lottie"
  "web-asset/images/caret-down.svg|web-asset/images/caret-down.svg"
  "web-asset/images/eggs-chicks.svg|web-asset/images/eggs-chicks.svg"
  "web-asset/images/starters.svg|web-asset/images/starters.svg"
  "web-asset/images/movers.svg|web-asset/images/movers.svg"
  "web-asset/images/flyers.svg|web-asset/images/flyers.svg"
  "web-asset/images/ket.svg|web-asset/images/ket.svg"
  "web-asset/images/pet.svg|web-asset/images/pet.svg"
  "web-asset/images/favicon.ico|web-asset/images/favicon.ico"
  "web-asset/images/favicon.png|web-asset/images/favicon.png"
  "web-asset/images/favicon.svg|web-asset/images/favicon.svg"
  "web-asset/admin/favicon.ico|web-asset/admin/favicon.ico"
  "web-asset/icons/web-component/svg-icon.js|web-asset/icons/web-component/svg-icon.js"
  "web-asset/icons/web-component/svgs/theme-moon.svg|web-asset/icons/web-component/svgs/theme-moon.svg"
  "web-asset/icons/web-component/svgs/theme-sun.svg|web-asset/icons/web-component/svgs/theme-sun.svg"
  "web-asset/icons/web-component/svgs/joggling-lava.svg|web-asset/icons/web-component/svgs/joggling-lava.svg"
  "web-asset/icons/web-component/svgs/joggling-triangles.svg|web-asset/icons/web-component/svgs/joggling-triangles.svg"
  "web-asset/icons/web-component/svgs/spiral.svg|web-asset/icons/web-component/svgs/spiral.svg"
  "web-asset/icons/svg/water-ripples.svg|web-asset/icons/svg/water-ripples.svg"
  "web-asset/icons/svg/speaker-red-usa.svg|web-asset/icons/svg/speaker-red-usa.svg"
  "web-asset/vendor/fullcalendar/index.global.min.js|web-asset/vendor/fullcalendar/index.global.min.js"
  "web-asset/vendor/tabulatorz/tabulator.min.css|web-asset/vendor/tabulatorz/tabulator.min.css"
  "web-asset/vendor/tabulatorz/tabulator.min.css.map|web-asset/vendor/tabulatorz/tabulator.min.css.map"
  "web-asset/vendor/tabulatorz/tabulator.min.js|web-asset/vendor/tabulatorz/tabulator.min.js"
  "web-asset/vendor/tabulatorz/tabulator.min.js.map|web-asset/vendor/tabulatorz/tabulator.min.js.map"
  "web-asset/images/favicon.ico|favicon.ico"
  "web-asset/images/favicon.png|favicon.png"
  "web-asset/images/favicon.svg|favicon.svg"
)

# Keep the local portal UI source and generated payloads explicit so every
# full live sync applies the same reviewed UI change set as the test mirror.
LIVE_LOCAL_UI_RUNTIME_PARITY_MAP=(
  "web-asset/admin/student-admin.html|web-asset/admin/student-admin.html"
  "web-asset/admin/student-admin.css|web-asset/admin/student-admin.css"
  "web-asset/admin/student-admin.js|web-asset/admin/student-admin.js"
  "web-asset/admin/library-admin.html|web-asset/admin/library-admin.html"
  "web-asset/admin/admin-b612-mono-loader.js|web-asset/admin/admin-b612-mono-loader.js"
  "web-asset/admin/library-review-workbench.js|web-asset/admin/library-review-workbench.js"
  "web-asset/admin/engagement-matrix.mjs|web-asset/admin/engagement-matrix.mjs"
  "web-asset/admin/student-admin.min.css|web-asset/admin/student-admin.min.css"
  "web-asset/admin/admin-portal-theme.css|web-asset/admin/admin-portal-theme.css"
  "web-asset/admin/admin-portal-theme.min.css|web-asset/admin/admin-portal-theme.min.css"
  "web-asset/admin/student-admin.critical.css|web-asset/admin/student-admin.critical.css"
  "web-asset/admin/student-admin.min.js|web-asset/admin/student-admin.min.js"
  "web-asset/admin/student-admin.min.js.map|web-asset/admin/student-admin.min.js.map"
  "web-asset/admin/grades-tabulator.css|web-asset/admin/grades-tabulator.css"
  "web-asset/admin/grades-tabulator.min.css|web-asset/admin/grades-tabulator.min.css"
  "web-asset/admin/grades-tabulator.js|web-asset/admin/grades-tabulator.js"
  "web-asset/admin/grades-tabulator.min.js|web-asset/admin/grades-tabulator.min.js"
  "web-asset/admin/grades-tabulator.min.js.map|web-asset/admin/grades-tabulator.min.js.map"
  "web-asset/admin/student-enrollment.css|web-asset/admin/student-enrollment.css"
  "web-asset/admin/student-enrollment.min.css|web-asset/admin/student-enrollment.min.css"
  "web-asset/admin/student-enrollment.js|web-asset/admin/student-enrollment.js"
  "web-asset/admin/student-enrollment.min.js|web-asset/admin/student-enrollment.min.js"
  "web-asset/admin/student-enrollment.min.js.map|web-asset/admin/student-enrollment.min.js.map"
  "web-asset/admin/report-card.css|web-asset/admin/report-card.css"
  "web-asset/admin/report-card.min.css|web-asset/admin/report-card.min.css"
  "web-asset/admin/report-card.js|web-asset/admin/report-card.js"
  "web-asset/admin/report-card.min.js|web-asset/admin/report-card.min.js"
  "web-asset/admin/report-card.min.js.map|web-asset/admin/report-card.min.js.map"
  "web-asset/student/student-portal.css|web-asset/student/student-portal.css"
  "web-asset/student/student-portal.min.css|web-asset/student/student-portal.min.css"
  "web-asset/student/student-portal.js|web-asset/student/student-portal.js"
  "web-asset/student/student-portal.min.js|web-asset/student/student-portal.min.js"
  "web-asset/student/student-portal.min.js.map|web-asset/student/student-portal.min.js.map"
  "web-asset/parent/parent-portal.css|web-asset/parent/parent-portal.css"
  "web-asset/parent/parent-portal.min.css|web-asset/parent/parent-portal.min.css"
  "web-asset/parent/parent-portal.js|web-asset/parent/parent-portal.js"
  "web-asset/parent/parent-portal.min.js|web-asset/parent/parent-portal.min.js"
  "web-asset/parent/parent-portal.min.js.map|web-asset/parent/parent-portal.min.js.map"
  "web-asset/parent/parent-portal.html|web-asset/parent/parent-portal.html"
  "web-asset/student/student-portal.html|web-asset/student/student-portal.html"
  "web-asset/student/library.html|web-asset/student/library.html"
  "web-asset/shared/portal-settings.html|web-asset/shared/portal-settings.html"
  "web-asset/shared/portal-settings.js|web-asset/shared/portal-settings.js"
  "web-asset/images/K9f9G9VR1Z.lottie|web-asset/images/K9f9G9VR1Z.lottie"
  "web-asset/shared/portal-theme.css|web-asset/shared/portal-theme.css"
  "web-asset/shared/portal-theme.min.css|web-asset/shared/portal-theme.min.css"
  "web-asset/fonts/B612Mono/stylesheet.css|web-asset/fonts/B612Mono/stylesheet.css"
  "web-asset/fonts/B612Mono/b612mono-regular-webfont.woff2|web-asset/fonts/B612Mono/b612mono-regular-webfont.woff2"
  "web-asset/fonts/B612Mono/b612mono-regular-webfont.woff|web-asset/fonts/B612Mono/b612mono-regular-webfont.woff"
  "web-asset/fonts/B612Mono/b612mono-bold-webfont.woff2|web-asset/fonts/B612Mono/b612mono-bold-webfont.woff2"
  "web-asset/fonts/B612Mono/b612mono-bold-webfont.woff|web-asset/fonts/B612Mono/b612mono-bold-webfont.woff"
  "web-asset/fonts/B612Mono/b612mono-italic-webfont.woff2|web-asset/fonts/B612Mono/b612mono-italic-webfont.woff2"
  "web-asset/fonts/B612Mono/b612mono-italic-webfont.woff|web-asset/fonts/B612Mono/b612mono-italic-webfont.woff"
  "web-asset/fonts/B612Mono/b612mono-bolditalic-webfont.woff2|web-asset/fonts/B612Mono/b612mono-bolditalic-webfont.woff2"
  "web-asset/fonts/B612Mono/b612mono-bolditalic-webfont.woff|web-asset/fonts/B612Mono/b612mono-bolditalic-webfont.woff"
  "web-asset/shared/portal-password-visibility.js|web-asset/shared/portal-password-visibility.js"
  "web-asset/shared/portal-action-feedback.js|web-asset/shared/portal-action-feedback.js"
  "web-asset/shared/vocabulary-esl-editor.js|web-asset/shared/vocabulary-esl-editor.js"
)

LIVE_PUBLIC_WEBFILE_MAP=(
  "robots.txt|robots.txt"
  "web-asset/llms.txt|llms.txt"
  "web-asset/admin/llms.txt|sis-admin/llms.txt"
  "web-asset/parent/llms.txt|sis-parent/llms.txt"
  "web-asset/student/llms.txt|sis-student/llms.txt"
  "web-asset/admin/student-admin.html|sis-admin/student-admin.html"
  "web-asset/admin/student-enrollment.html|sis-admin/student-enrollment.html"
  "web-asset/admin/portal-hub.html|sis-admin/portal-hub.html"
  "web-asset/admin/portal-hub.html|index.html"
  "web-asset/admin/library-admin.html|sis-admin/library-admin.html"
  "web-asset/admin/library-reference-catalogs.js|web-asset/admin/library-reference-catalogs.js"
  "web-asset/admin/library-definitions.html|sis-admin/library-definitions.html"
  "web-asset/admin/library-definitions.min.css|web-asset/admin/library-definitions.min.css"
  "web-asset/admin/library-definitions.min.js|web-asset/admin/library-definitions.min.js"
  "web-asset/admin/library-definitions.min.js.map|web-asset/admin/library-definitions.min.js.map"
  "web-asset/admin/admin-b612-mono-loader.js|web-asset/admin/admin-b612-mono-loader.js"
  "web-asset/admin/admin-b612-mono-loader.js|sis-admin/admin-b612-mono-loader.js"
  "web-asset/admin/grades-tabulator.html|sis-admin/grades-tabulator.html"
  "web-asset/admin/grades-tabulator.min.css|web-asset/admin/grades-tabulator.min.css"
  "web-asset/admin/grades-tabulator.min.js|web-asset/admin/grades-tabulator.min.js"
  "web-asset/admin/grades-tabulator.min.js.map|web-asset/admin/grades-tabulator.min.js.map"
  "web-asset/admin/student-enrollment.min.css|web-asset/admin/student-enrollment.min.css"
  "web-asset/admin/student-enrollment.min.js|web-asset/admin/student-enrollment.min.js"
  "web-asset/admin/student-enrollment.min.js.map|web-asset/admin/student-enrollment.min.js.map"
  "web-asset/admin/report-card.min.css|web-asset/admin/report-card.min.css"
  "web-asset/admin/report-card.min.js|web-asset/admin/report-card.min.js"
  "web-asset/admin/report-card.min.js.map|web-asset/admin/report-card.min.js.map"
  "web-asset/admin/assignment-controls-island.mjs|web-asset/admin/assignment-controls-island.mjs"
  "web-asset/admin/assignment-engagement-island.mjs|web-asset/admin/assignment-engagement-island.mjs"
  "web-asset/admin/performance-engagement-island.mjs|web-asset/admin/performance-engagement-island.mjs"
  "web-asset/admin/engagement-matrix.mjs|web-asset/admin/engagement-matrix.mjs"
  "web-asset/admin/overview-chart-island.mjs|web-asset/admin/overview-chart-island.mjs"
  "web-asset/admin/overview-dashboard-island.mjs|web-asset/admin/overview-dashboard-island.mjs"
  "web-asset/admin/admin-overview-shell.mjs|web-asset/admin/admin-overview-shell.mjs"
  "web-asset/admin/admin-fallbacks.mjs|web-asset/admin/admin-fallbacks.mjs"
  "web-asset/admin/attendance-grade-controls-island.mjs|web-asset/admin/attendance-grade-controls-island.mjs"
  "web-asset/admin/news-review-island.mjs|web-asset/admin/news-review-island.mjs"
  "web-asset/admin/overview-news-queue-island.mjs|web-asset/admin/overview-news-queue-island.mjs"
  "web-asset/admin/parent-tracking-island.mjs|web-asset/admin/parent-tracking-island.mjs"
  "web-asset/admin/profile-island.mjs|web-asset/admin/profile-island.mjs"
  "web-asset/admin/profile-engagement-island.mjs|web-asset/admin/profile-engagement-island.mjs"
  "web-asset/admin/queue-hub-island.mjs|web-asset/admin/queue-hub-island.mjs"
  "web-asset/admin/report-settings-island.mjs|web-asset/admin/report-settings-island.mjs"
  "web-asset/admin/school-setup-branding-island.mjs|web-asset/admin/school-setup-branding-island.mjs"
  "web-asset/admin/student-admin-bootstrap.mjs|web-asset/admin/student-admin-bootstrap.mjs"
  "web-asset/parent/parent-portal.html|sis-parent/parent-portal.html"
  "web-asset/parent/parent-portal.min.css|web-asset/parent/parent-portal.min.css"
  "web-asset/parent/parent-portal.min.js|web-asset/parent/parent-portal.min.js"
  "web-asset/parent/parent-portal.min.js.map|web-asset/parent/parent-portal.min.js.map"
  "web-asset/student/student-portal.html|sis-student/student-portal.html"
  "web-asset/student/library.html|sis-student/library.html"
  "web-asset/student/student-portal.min.css|web-asset/student/student-portal.min.css"
  "web-asset/student/student-portal.min.js|web-asset/student/student-portal.min.js"
  "web-asset/student/student-portal.min.js.map|web-asset/student/student-portal.min.js.map"
  "web-asset/admin/student-admin.min.css|web-asset/admin/student-admin.min.css"
  "web-asset/admin/admin-portal-theme.css|web-asset/admin/admin-portal-theme.css"
  "web-asset/admin/admin-portal-theme.min.css|web-asset/admin/admin-portal-theme.min.css"
  "web-asset/admin/student-admin.critical.css|web-asset/admin/student-admin.critical.css"
  "web-asset/admin/student-admin.min.js|web-asset/admin/student-admin.min.js"
  "web-asset/admin/student-admin.min.js.map|web-asset/admin/student-admin.min.js.map"
  "web-asset/admin/student-admin.css|web-asset/admin/student-admin.css"
  "web-asset/admin/student-admin.js|web-asset/admin/student-admin.js"
  "web-asset/admin/library-review-workbench.js|web-asset/admin/library-review-workbench.js"
  "web-asset/shared/portal-theme-state.js|web-asset/shared/portal-theme-state.js"
  "web-asset/shared/portal-settings.js|web-asset/shared/portal-settings.js"
  "web-asset/shared/portal-preferences.js|web-asset/shared/portal-preferences.js"
  "web-asset/shared/portal-password-visibility.js|web-asset/shared/portal-password-visibility.js"
  "web-asset/shared/portal-navigation.js|web-asset/shared/portal-navigation.js"
  "web-asset/shared/portal-environment.js|web-asset/shared/portal-environment.js"
  "web-asset/shared/portal-action-feedback.js|web-asset/shared/portal-action-feedback.js"
  "web-asset/shared/vocabulary-esl-editor.js|web-asset/shared/vocabulary-esl-editor.js"
  "web-asset/shared/portal-theme.css|web-asset/shared/portal-theme.css"
  "web-asset/shared/portal-theme.min.css|web-asset/shared/portal-theme.min.css"
  "web-asset/fonts/B612Mono/stylesheet.css|web-asset/fonts/B612Mono/stylesheet.css"
  "web-asset/fonts/B612Mono/b612mono-regular-webfont.woff2|web-asset/fonts/B612Mono/b612mono-regular-webfont.woff2"
  "web-asset/fonts/B612Mono/b612mono-regular-webfont.woff|web-asset/fonts/B612Mono/b612mono-regular-webfont.woff"
  "web-asset/fonts/B612Mono/b612mono-bold-webfont.woff2|web-asset/fonts/B612Mono/b612mono-bold-webfont.woff2"
  "web-asset/fonts/B612Mono/b612mono-bold-webfont.woff|web-asset/fonts/B612Mono/b612mono-bold-webfont.woff"
  "web-asset/fonts/B612Mono/b612mono-italic-webfont.woff2|web-asset/fonts/B612Mono/b612mono-italic-webfont.woff2"
  "web-asset/fonts/B612Mono/b612mono-italic-webfont.woff|web-asset/fonts/B612Mono/b612mono-italic-webfont.woff"
  "web-asset/fonts/B612Mono/b612mono-bolditalic-webfont.woff2|web-asset/fonts/B612Mono/b612mono-bolditalic-webfont.woff2"
  "web-asset/fonts/B612Mono/b612mono-bolditalic-webfont.woff|web-asset/fonts/B612Mono/b612mono-bolditalic-webfont.woff"
  "web-asset/shared/maintenance.svg|web-asset/shared/maintenance.svg"
  "web-asset/shared/secure-network.svg|web-asset/shared/secure-network.svg"
  "web-asset/shared/secure-network-white.svg|web-asset/shared/secure-network-white.svg"
  "web-asset/images/logo.svg|web-asset/images/logo.svg"
  "web-asset/images/new-words.png|web-asset/images/new-words.png"
  "web-asset/images/K9f9G9VR1Z.lottie|web-asset/images/K9f9G9VR1Z.lottie"
  "web-asset/images/caret-down.svg|web-asset/images/caret-down.svg"
  "web-asset/images/eggs-chicks.svg|web-asset/images/eggs-chicks.svg"
  "web-asset/images/starters.svg|web-asset/images/starters.svg"
  "web-asset/images/movers.svg|web-asset/images/movers.svg"
  "web-asset/images/flyers.svg|web-asset/images/flyers.svg"
  "web-asset/images/ket.svg|web-asset/images/ket.svg"
  "web-asset/images/pet.svg|web-asset/images/pet.svg"
  "web-asset/images/favicon.ico|web-asset/images/favicon.ico"
  "web-asset/images/favicon.png|web-asset/images/favicon.png"
  "web-asset/images/favicon.svg|web-asset/images/favicon.svg"
  "web-asset/admin/favicon.ico|web-asset/admin/favicon.ico"
  "web-asset/icons/web-component/svg-icon.js|web-asset/icons/web-component/svg-icon.js"
  "web-asset/icons/web-component/svgs/theme-moon.svg|web-asset/icons/web-component/svgs/theme-moon.svg"
  "web-asset/icons/web-component/svgs/theme-sun.svg|web-asset/icons/web-component/svgs/theme-sun.svg"
  "web-asset/icons/web-component/svgs/joggling-lava.svg|web-asset/icons/web-component/svgs/joggling-lava.svg"
  "web-asset/icons/web-component/svgs/joggling-triangles.svg|web-asset/icons/web-component/svgs/joggling-triangles.svg"
  "web-asset/icons/web-component/svgs/spiral.svg|web-asset/icons/web-component/svgs/spiral.svg"
  "web-asset/vendor/fullcalendar/index.global.min.js|web-asset/vendor/fullcalendar/index.global.min.js"
  "web-asset/vendor/tabulatorz/tabulator.min.css|web-asset/vendor/tabulatorz/tabulator.min.css"
  "web-asset/vendor/tabulatorz/tabulator.min.css.map|web-asset/vendor/tabulatorz/tabulator.min.css.map"
  "web-asset/vendor/tabulatorz/tabulator.min.js|web-asset/vendor/tabulatorz/tabulator.min.js"
  "web-asset/vendor/tabulatorz/tabulator.min.js.map|web-asset/vendor/tabulatorz/tabulator.min.js.map"
  "web-asset/images/favicon.ico|favicon.ico"
  "web-asset/images/favicon.png|favicon.png"
  "web-asset/images/favicon.svg|favicon.svg"
  "web-asset/icons/svg/water-ripples.svg|web-asset/icons/svg/water-ripples.svg"
  "web-asset/icons/svg/speaker-red-usa.svg|web-asset/icons/svg/speaker-red-usa.svg"
)

LIVE_ROUTE_MATRIX=(
  # The sync runner is on the origin host, outside the admin trusted-IP list.
  # Verify that its admin requests are denied while public parent/student routes work.
  "https://admin.eagles.edu.vn/|403||"
  "https://admin.eagles.edu.vn/admin|403||"
  "https://admin.eagles.edu.vn/admin/enrollment|403||"
  "https://admin.eagles.edu.vn/parent|200|dành cho phụ huynh|"
  "https://admin.eagles.edu.vn/student|200|Student Portal|"
  "https://admin.eagles.edu.vn/admin/students|308||/admin"
  "https://admin.eagles.edu.vn/parent/portal|308||/parent"
  "https://admin.eagles.edu.vn/student/portal|308||/student"
)

LIVE_WRITE_PREFIX=()
PUBLIC_WRITE_PREFIX=()
LIVE_BACKUP_BUNDLE_DIR=""
LIVE_DATABASE_BACKUP_DIR=""

if [[ ! -d "${LIVE_ROOT}" ]]; then
  echo "Live root not found: ${LIVE_ROOT}" >&2
  exit 1
fi
if [[ ! -d "${PUBLIC_ROOT}" ]]; then
  echo "Public root not found: ${PUBLIC_ROOT}" >&2
  exit 1
fi
if [[ ! -f "${LIVE_ROOT}/.env" ]]; then
  echo "Live runtime env not found: ${LIVE_ROOT}/.env" >&2
  exit 1
fi

can_use_sudo() {
  if sudo -n true >/dev/null 2>&1; then
    return 0
  fi
  return 1
}

should_use_sudo_for_root() {
  local root="$1"
  local current_user
  current_user="$(id -un)"

  if [[ ! -w "${root}" ]]; then
    return 0
  fi

  if find "${root}" -mindepth 1 -maxdepth 1 ! -user "${current_user}" -print -quit | grep -q .; then
    return 0
  fi

  return 1
}

if should_use_sudo_for_root "${LIVE_ROOT}"; then
  if ! can_use_sudo; then
    echo "Live root is not writable or contains non-owned files and passwordless sudo is unavailable: ${LIVE_ROOT}" >&2
    exit 1
  fi
  LIVE_WRITE_PREFIX=(sudo -n)
fi

if should_use_sudo_for_root "${PUBLIC_ROOT}"; then
  if ! can_use_sudo; then
    echo "Public root is not writable or contains non-owned files and passwordless sudo is unavailable: ${PUBLIC_ROOT}" >&2
    exit 1
  fi
  PUBLIC_WRITE_PREFIX=(sudo -n)
fi

log() {
  printf '[sync-live] %s\n' "$*"
}

check_admin_asset_build_parity() {
  log "checking admin asset build parity"
  (cd "${REPO_ROOT}" && npm run build:admin-assets:check)
}

verify_portal_sync_proof() {
  log "verifying portal parity proof"
  (cd "${REPO_ROOT}" && tools/verify-portal-sync-proof.sh \
    --source-root "${SOURCE_ROOT}" \
    --runtime-root "${LIVE_ROOT}" \
    --public-root "${PUBLIC_ROOT}")
}

read_env_value() {
  local env_path="$1"
  local key="$2"
  ENV_PATH="${env_path}" KEY_NAME="${key}" node --input-type=module <<'EOF'
import fs from "node:fs"

const envPath = process.env.ENV_PATH
const keyName = process.env.KEY_NAME
const raw = fs.readFileSync(envPath, "utf8")
let value = ""
for (const rawLine of raw.split(/\r?\n/u)) {
  const line = rawLine.trim()
  if (!line || line.startsWith("#")) continue
  const idx = line.indexOf("=")
  if (idx < 0) continue
  const key = line.slice(0, idx).trim()
  if (key !== keyName) continue
  value = line.slice(idx + 1).trim()
  if (
    (value.startsWith("\"") && value.endsWith("\"")) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1)
  }
  break
}
process.stdout.write(value)
EOF
}

upsert_env_value() {
  local env_path="$1"
  local key="$2"
  local value="$3"
  ENV_PATH="${env_path}" KEY_NAME="${key}" KEY_VALUE="${value}" node --input-type=module <<'EOF'
import fs from "node:fs"

const envPath = process.env.ENV_PATH
const keyName = process.env.KEY_NAME
const keyValue = process.env.KEY_VALUE || ""
const raw = fs.readFileSync(envPath, "utf8")
const lines = raw.split(/\r?\n/u)
if (lines.length && lines[lines.length - 1] === "") lines.pop()

const updated = []
let replaced = false
for (const line of lines) {
  const trimmed = line.trim()
  const idx = line.indexOf("=")
  if (!trimmed || trimmed.startsWith("#") || idx < 0) {
    updated.push(line)
    continue
  }
  const currentKey = line.slice(0, idx).trim()
  if (currentKey !== keyName) {
    updated.push(line)
    continue
  }
  if (!replaced) {
    updated.push(`${keyName}=${keyValue}`)
    replaced = true
  }
}

if (!replaced) {
  if (updated.length && updated[updated.length - 1] !== "") updated.push("")
  updated.push(`${keyName}=${keyValue}`)
}

const next = `${updated.join("\n").replace(/\n+$/u, "")}\n`
if (next !== raw) {
  fs.writeFileSync(envPath, next)
}
EOF
}

sync_exact_file() {
  local source_path="$1"
  local target_path="$2"

  if [[ ! -f "${source_path}" ]]; then
    echo "missing source file: ${source_path}" >&2
    return 1
  fi

  "${LIVE_WRITE_PREFIX[@]}" install -D -m 0644 "${source_path}" "${target_path}"
}

remove_managed_paths() {
  local target_root="$1"
  shift
  local rel_path=""
  local target_path=""

  for rel_path in "$@"; do
    target_path="${target_root}/${rel_path}"
    if [[ ! -e "${target_path}" && ! -L "${target_path}" ]]; then
      continue
    fi
    "${LIVE_WRITE_PREFIX[@]}" rm -rf -- "${target_path}"
  done
}

sync_file_map() {
  local source_root="$1"
  local target_root="$2"
  local map_name="$3"
  local -n map_ref="$map_name"
  local entry=""
  local source_rel=""
  local target_rel=""

  for entry in "${map_ref[@]}"; do
    source_rel="${entry%%|*}"
    target_rel="${entry#*|}"
    sync_exact_file "${source_root}/${source_rel}" "${target_root}/${target_rel}"
  done
}

sha256_or_missing() {
  local file_path="$1"
  if [[ ! -f "${file_path}" ]]; then
    echo "missing"
    return
  fi
  sha256sum "${file_path}" | awk '{print $1}'
}

collect_dir_drift() {
  local source_dir="$1"
  local target_dir="$2"
  local label="$3"
  local diff_output
  diff_output="$(rsync -nrc --delete --itemize-changes "${RSYNC_EXCLUDES[@]}" "${source_dir}/" "${target_dir}/" | sed '/^$/d')"
  if [[ -n "${diff_output}" ]]; then
    echo "[drift] ${label} mismatch:"
    while IFS= read -r line; do
      echo "  ${line}"
    done <<< "${diff_output}"
    return 1
  fi
  return 0
}

verify_cleared_root() {
  local target_root="$1"
  local label="$2"
  shift 2
  local allowed_paths=("$@")
  local remaining

  remaining="$(
    TARGET_ROOT="${target_root}" ALLOWED_PATHS_TEXT="$(printf '%s\n' "${allowed_paths[@]}")" node --input-type=module <<'EOF'
import fs from "node:fs"
import path from "node:path"

const targetRoot = process.env.TARGET_ROOT || ""
const allowedPaths = new Set(
  String(process.env.ALLOWED_PATHS_TEXT || "")
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter(Boolean),
)
const entries = fs.existsSync(targetRoot) ? fs.readdirSync(targetRoot, { withFileTypes: true }) : []
const remaining = []

for (const entry of entries) {
  const entryPath = path.join(targetRoot, entry.name)
  if (allowedPaths.has(entryPath)) continue
  remaining.push(entry.name)
}

process.stdout.write(remaining.join("\n"))
EOF
  )"

  if [[ -n "${remaining}" ]]; then
    echo "[drift] ${label} not empty after wipe:" >&2
    while IFS= read -r line; do
      [[ -n "${line}" ]] && echo "  ${line}" >&2
    done <<< "${remaining}"
    return 1
  fi
}

check_whitelist_drift() {
  local status=0

  for entry in "${LIVE_RUNTIME_WEBFILE_MAP[@]}"; do
    local source_rel="${entry%%|*}"
    local target_rel="${entry#*|}"
    local source_hash
    local live_hash
    source_hash="$(sha256_or_missing "${SOURCE_ROOT}/${source_rel}")"
    live_hash="$(sha256_or_missing "${LIVE_ROOT}/${target_rel}")"
    if [[ "${source_hash}" != "${live_hash}" ]]; then
      echo "[drift] runtime ${target_rel} source=${source_hash} live=${live_hash}"
      status=1
    fi
  done

  for entry in "${LIVE_PUBLIC_WEBFILE_MAP[@]}"; do
    local source_rel="${entry%%|*}"
    local target_rel="${entry#*|}"
    # index.html is derived from portal-hub.html with the production origin and
    # runtime-path injection. Its dedicated validator checks that contract.
    if [[ "${target_rel}" == "index.html" ]]; then
      continue
    fi
    local source_hash
    local public_hash
    source_hash="$(sha256_or_missing "${SOURCE_ROOT}/${source_rel}")"
    public_hash="$(sha256_or_missing "${PUBLIC_ROOT}/${target_rel}")"
    if [[ "${source_hash}" != "${public_hash}" ]]; then
      echo "[drift] public ${target_rel} source=${source_hash} public=${public_hash}"
      status=1
    fi
  done

  local code_dir=""
  for code_dir in "${LIVE_RUNTIME_CODE_DIRS[@]}"; do
    collect_dir_drift "${SOURCE_ROOT}/${code_dir}" "${LIVE_ROOT}/${code_dir}" "${code_dir}" || status=1
  done

  local code_file=""
  for code_file in "${LIVE_RUNTIME_CODE_FILES[@]}"; do
    local source_hash
    local live_hash
    source_hash="$(sha256_or_missing "${SOURCE_ROOT}/${code_file}")"
    live_hash="$(sha256_or_missing "${LIVE_ROOT}/${code_file}")"
    if [[ "${source_hash}" != "${live_hash}" ]]; then
      echo "[drift] code file ${code_file} source=${source_hash} live=${live_hash}"
      status=1
    fi
  done

  for data_file in "${LIVE_RUNTIME_DATA_FILES[@]}"; do
    local source_hash
    local live_hash
    source_hash="$(sha256_or_missing "${SOURCE_ROOT}/${data_file}")"
    live_hash="$(sha256_or_missing "${LIVE_ROOT}/${data_file}")"
    if [[ "${source_hash}" != "${live_hash}" ]]; then
      echo "[drift] data file ${data_file} source=${source_hash} live=${live_hash}"
      status=1
    fi
  done

  return "${status}"
}

verify_live_public_html_index() {
  local target_index_path="${PUBLIC_ROOT}/index.html"

  if [[ ! -f "${target_index_path}" ]]; then
    echo "live public index missing: ${target_index_path}" >&2
    return 1
  fi

  if ! grep -Fq "https://admin.eagles.edu.vn" "${target_index_path}"; then
    echo "live public index missing live admin origin: ${target_index_path}" >&2
    return 1
  fi

  if ! grep -Fq '<script src="/web-asset/shared/portal-theme-state.js"></script>' "${target_index_path}"; then
    echo "live public index missing shared theme state asset link: ${target_index_path}" >&2
    return 1
  fi

  if ! grep -Fq '<link rel="stylesheet" href="/web-asset/shared/portal-theme.min.css">' "${target_index_path}"; then
    echo "live public index missing shared theme stylesheet link: ${target_index_path}" >&2
    return 1
  fi

  if ! grep -Fq '<img class="brand-logo" src="/web-asset/images/logo.svg" alt="The Eagles Club logo">' "${target_index_path}"; then
    echo "live public index missing root-safe logo asset link: ${target_index_path}" >&2
    return 1
  fi

  if ! grep -Fq 'window.__SIS_RUNTIME_ENV="production"' "${target_index_path}"; then
    echo "live public index missing runtime env injection: ${target_index_path}" >&2
    return 1
  fi

  if ! grep -Fq 'window.__SIS_ADMIN_PAGE_PATH="/admin"' "${target_index_path}"; then
    echo "live public index missing admin page injection: ${target_index_path}" >&2
    return 1
  fi

  if ! grep -Fq 'window.__SIS_PARENT_PORTAL_PAGE_PATH="/parent"' "${target_index_path}"; then
    echo "live public index missing parent page injection: ${target_index_path}" >&2
    return 1
  fi

  if ! grep -Fq 'window.__SIS_STUDENT_PORTAL_PAGE_PATH="/student"' "${target_index_path}"; then
    echo "live public index missing student page injection: ${target_index_path}" >&2
    return 1
  fi

  if grep -Fq 'href="https://eagles.edu.vn"' "${target_index_path}"; then
    echo "live public index still references the bare eagles origin: ${target_index_path}" >&2
    return 1
  fi

  if grep -Fq "https://test.eagles.edu.vn" "${target_index_path}"; then
    echo "live public index still references the test origin: ${target_index_path}" >&2
    return 1
  fi
}

verify_live_roots_cleared() {
  local allowed_runtime_paths=("${LIVE_ROOT}/.env" "${LIVE_ROOT}/SIS_CONFIG.json")
  if [[ -f "${LIVE_ROOT}/runtime-data/admin-ui-settings.json" ]]; then
    allowed_runtime_paths+=("${LIVE_ROOT}/runtime-data")
  fi

  log "verifying cleared live runtime root"
  verify_cleared_root "${LIVE_ROOT}" "runtime root" "${allowed_runtime_paths[@]}"
  log "verifying cleared live public root"
  verify_cleared_root "${PUBLIC_ROOT}" "public root"
}

verify_live_sync_whitelist() {
  log "verifying synced runtime and public whitelist"
  check_whitelist_drift
}

verify_live_preserved_runtime_files() {
  local rel_path=""
  for rel_path in "${LIVE_PRESERVED_RUNTIME_FILES[@]}"; do
    if [[ -f "${LIVE_ROOT}/${rel_path}" ]]; then
      log "preserved immutable present: ${rel_path}"
    else
      echo "preserved immutable missing after wipe restore: ${rel_path}" >&2
      return 1
    fi
  done
}

backup_live_state() {
  local timestamp
  local previous_umask
  previous_umask="$(umask)"
  umask 077
  timestamp="$(date +%Y%m%d-%H%M%S)"
  local bundle_dir="${BACKUP_ROOT}/live-admin-${timestamp}"
  local runtime_snapshot_dir="${bundle_dir}/runtime"
  local public_snapshot_dir="${bundle_dir}/public_html"
  local vhost_snapshot_dir="${bundle_dir}/vhost"
  local db_snapshot_dir="${bundle_dir}/database"
  local live_env_path="${LIVE_ROOT}/.env"
  local database_url=""
  local db_backup_dir="${POSTGRES_BACKUP_DIR}"
  local db_latest_json=""
  local db_dump_path=""
  local db_checksum_path=""
  local db_metadata_path=""
  local bundle_dump_path=""
  local bundle_checksum_path=""
  local bundle_metadata_path=""

  LIVE_BACKUP_BUNDLE_DIR="${bundle_dir}"
  LIVE_DATABASE_BACKUP_DIR="${db_snapshot_dir}"

  log "creating backup bundle at ${bundle_dir}"
  mkdir -p "${runtime_snapshot_dir}" "${public_snapshot_dir}" "${vhost_snapshot_dir}"

  if [[ -d "${LIVE_ROOT}" ]]; then
    rsync -a --delete --exclude='node_modules' --exclude='.git' --exclude='*.BAK-*' "${LIVE_ROOT}/" "${runtime_snapshot_dir}/"
  fi
  if [[ -d "${PUBLIC_ROOT}" ]]; then
    rsync -a --delete --exclude='*.BAK-*' "${PUBLIC_ROOT}/" "${public_snapshot_dir}/"
  fi

  if [[ -e "${LIVE_NGINX_ENABLED_VHOST}" ]]; then
    cp -aL "${LIVE_NGINX_ENABLED_VHOST}" "${vhost_snapshot_dir}/sites-enabled-admin.eagles.edu.vn.conf"
  fi
  if [[ -e "${LIVE_NGINX_AVAILABLE_VHOST}" ]]; then
    cp -aL "${LIVE_NGINX_AVAILABLE_VHOST}" "${vhost_snapshot_dir}/sites-available-admin.eagles.edu.vn.conf"
  fi
  if [[ -e "${LIVE_LITESPEED_VHOST}" ]]; then
    cp -aL "${LIVE_LITESPEED_VHOST}" "${vhost_snapshot_dir}/litespeed-admin.eagles.edu.vn.vhconf.conf"
  fi
  for repo_vhost_path in "${REPO_ROOT}/deploy/nginx/admin.eagles.edu.vn.conf" "${REPO_ROOT}/deploy/nginx/admin.eagles.edu.vn_ssl.conf" "${REPO_ROOT}/deploy/litespeed/admin.eagles.edu.vn.vhost.conf"; do
    if [[ -e "${repo_vhost_path}" ]]; then
      cp -a "${repo_vhost_path}" "${vhost_snapshot_dir}/repo-$(basename "${repo_vhost_path}")"
    fi
  done

  if [[ "${MODE}" == "full" || "${MODE}" == "backup-only" ]]; then
    database_url="$(read_env_value "${live_env_path}" "DATABASE_URL")"
    if [[ -z "${database_url}" ]]; then
      echo "Live DATABASE_URL missing from ${live_env_path}" >&2
      return 1
    fi

    mkdir -p "${db_snapshot_dir}" "${db_backup_dir}"
    chmod 0700 "${db_backup_dir}"
    log "backing up postgres into ${db_backup_dir}"
    node "${REPO_ROOT}/tools/db-backup-failsafe.mjs" --output-dir "${db_backup_dir}" --database-url "${database_url}"

    db_latest_json="${db_backup_dir}/latest.json"
    if [[ ! -f "${db_latest_json}" ]]; then
      echo "database backup did not produce latest.json: ${db_latest_json}" >&2
      return 1
    fi

    IFS=$'\t' read -r db_dump_path db_checksum_path db_metadata_path <<EOF
$(DB_LATEST_JSON="${db_latest_json}" node --input-type=module <<'NODE'
import fs from "node:fs"
const latest = JSON.parse(fs.readFileSync(process.env.DB_LATEST_JSON, "utf8"))
const dumpPath = latest.backupPath || ""
const checksumPath = dumpPath ? dumpPath.replace(/\.dump$/u, ".sha256") : ""
const metadataPath = dumpPath ? dumpPath.replace(/\.dump$/u, ".json") : ""
process.stdout.write([dumpPath, checksumPath, metadataPath].join("\t"))
NODE
)
EOF

    if [[ -z "${db_dump_path}" || ! -f "${db_dump_path}" ]]; then
      echo "database dump missing from latest.json: ${db_dump_path}" >&2
      return 1
    fi

    cp -a "${db_latest_json}" "${db_snapshot_dir}/latest.json"
    cp -a "${db_dump_path}" "${db_snapshot_dir}/$(basename "${db_dump_path}")"
    bundle_dump_path="${db_snapshot_dir}/$(basename "${db_dump_path}")"
    if [[ -f "${db_checksum_path}" ]]; then
      cp -a "${db_checksum_path}" "${db_snapshot_dir}/$(basename "${db_checksum_path}")"
      bundle_checksum_path="${db_snapshot_dir}/$(basename "${db_checksum_path}")"
    fi
    if [[ -f "${db_metadata_path}" ]]; then
      cp -a "${db_metadata_path}" "${db_snapshot_dir}/$(basename "${db_metadata_path}")"
      bundle_metadata_path="${db_snapshot_dir}/$(basename "${db_metadata_path}")"
    fi
  fi

  cat > "${bundle_dir}/manifest.json" <<EOF
{
  "createdAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "sourceRoot": "${SOURCE_ROOT}",
  "liveRoot": "${LIVE_ROOT}",
  "publicRoot": "${PUBLIC_ROOT}",
  "liveOrigin": "${LIVE_ORIGIN}",
  "bundleDir": "${bundle_dir}",
  "runtimeSnapshotDir": "${runtime_snapshot_dir}",
  "publicSnapshotDir": "${public_snapshot_dir}",
  "vhostSnapshotDir": "${vhost_snapshot_dir}",
  "databaseBackupDir": "${LIVE_DATABASE_BACKUP_DIR}",
  "databaseBackupRequired": $([[ "${MODE}" == "full" || "${MODE}" == "backup-only" ]] && echo true || echo false),
  "databaseManagedByPrisma": true,
  "mirrorPurgeLeavesDatabaseUntouched": true,
  "postgresLatestJson": "${db_snapshot_dir}/latest.json",
  "postgresDumpPath": "${bundle_dump_path}",
  "postgresChecksumPath": "${bundle_checksum_path}",
  "postgresMetadataPath": "${bundle_metadata_path}"
}
EOF

  find "${db_backup_dir}" -maxdepth 1 -type f -exec chmod 0600 {} +
  find "${bundle_dir}" -type d -exec chmod 0700 {} +
  find "${bundle_dir}" -type f -exec chmod 0600 {} +
  if find "${bundle_dir}" -type d ! -perm 0700 -print -quit | grep -q .; then
    echo "live backup bundle contains a directory without mode 0700: ${bundle_dir}" >&2
    return 1
  fi
  if find "${bundle_dir}" -type f ! -perm 0600 -print -quit | grep -q .; then
    echo "live backup bundle contains a file without mode 0600: ${bundle_dir}" >&2
    return 1
  fi
  umask "${previous_umask}"

  log "backup bundle ready: ${bundle_dir}"
}

build_admin_assets() {
  case "${MODE}" in
    full|public)
      log "building admin assets before live sync"
      (cd "${REPO_ROOT}" && npm run build:admin-assets)
      ;;
    restart-only|boot-prep)
      log "skip admin asset build for mode=${MODE}"
      ;;
  esac
}

cleanup_live_backup_artifacts() {
  if [[ ! -d "${LIVE_ROOT}" ]]; then
    log "skip backup artifact cleanup (live root missing)"
    return 0
  fi

  log "removing backup artifacts from ${LIVE_ROOT}"
  "${LIVE_WRITE_PREFIX[@]}" find "${LIVE_ROOT}" -type f -name '*.BAK-*' -delete
}

ensure_live_library_media_root() {
  log "ensuring live Library media root ${LIVE_LIBRARY_MEDIA_ROOT}"
  if [[ ! -d "${LIVE_LIBRARY_MEDIA_ROOT}" || ! -w "${LIVE_LIBRARY_MEDIA_ROOT}" || ! -x "${LIVE_LIBRARY_MEDIA_ROOT}" ]]; then
    if [[ "${EUID}" -eq 0 ]]; then
      install -d -o eagles -g eagles -m 0750 "${LIVE_LIBRARY_MEDIA_ROOT}"
    else
      sudo -n install -d -o eagles -g eagles -m 0750 "${LIVE_LIBRARY_MEDIA_ROOT}"
    fi
  fi
  if [[ "${EUID}" -eq 0 ]] && runuser -u eagles -- test -w "${LIVE_LIBRARY_MEDIA_ROOT}" -a -x "${LIVE_LIBRARY_MEDIA_ROOT}"; then
    return 0
  fi
  if [[ "$(id -un)" == "eagles" && -w "${LIVE_LIBRARY_MEDIA_ROOT}" && -x "${LIVE_LIBRARY_MEDIA_ROOT}" ]]; then
    return 0
  fi
  if [[ "$(id -un)" != "eagles" ]] && sudo -n -u eagles test -w "${LIVE_LIBRARY_MEDIA_ROOT}" -a -x "${LIVE_LIBRARY_MEDIA_ROOT}"; then
    return 0
  fi
  echo "live Library media root is not writable by the runtime user: ${LIVE_LIBRARY_MEDIA_ROOT}" >&2
  return 1
}

sync_runtime_code_trees() {
  local code_dir=""
  local code_file=""
  for code_dir in "${LIVE_RUNTIME_CODE_DIRS[@]}"; do
    log "syncing runtime tree ${code_dir}"
    "${LIVE_WRITE_PREFIX[@]}" mkdir -p "${LIVE_ROOT}/${code_dir}"
    "${LIVE_WRITE_PREFIX[@]}" rsync -a --delete "${RSYNC_EXCLUDES[@]}" "${SOURCE_ROOT}/${code_dir}/" "${LIVE_ROOT}/${code_dir}/"
  done

  for code_file in "${LIVE_RUNTIME_CODE_FILES[@]}"; do
    if [[ ! -f "${SOURCE_ROOT}/${code_file}" ]]; then
      log "skip missing code file ${code_file}"
      continue
    fi
    sync_exact_file "${SOURCE_ROOT}/${code_file}" "${LIVE_ROOT}/${code_file}"
  done
}

restore_live_legacy_ui_settings_from_config() {
  local target_path="${LIVE_ROOT}/runtime-data/admin-ui-settings.json"
  local sis_config_path="${LIVE_ROOT}/SIS_CONFIG.json"
  local temp_path=""

  if [[ -f "${target_path}" ]]; then
    log "preserved immutable present: runtime-data/admin-ui-settings.json"
    return 0
  fi

  if [[ ! -f "${sis_config_path}" ]]; then
    echo "live UI settings missing and SIS_CONFIG.json is unavailable for exact repair: ${target_path}" >&2
    return 1
  fi

  temp_path="$(mktemp)"
  if ! SIS_CONFIG_PATH="${sis_config_path}" node --input-type=module >"${temp_path}" <<'NODE'
import fs from "node:fs"

const sourcePath = process.env.SIS_CONFIG_PATH || ""
const payload = JSON.parse(fs.readFileSync(sourcePath, "utf8"))
if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
  throw new Error(`invalid SIS_CONFIG.json object: ${sourcePath}`)
}
if (!payload.uiSettings || typeof payload.uiSettings !== "object" || Array.isArray(payload.uiSettings)) {
  throw new Error(`SIS_CONFIG.json has no exact uiSettings payload: ${sourcePath}`)
}
process.stdout.write(`${JSON.stringify({
  uiSettings: payload.uiSettings,
  updatedAt: payload.updatedAt || "",
  updatedBy: payload.updatedBy || null,
}, null, 2)}\n`)
NODE
  then
    rm -f "${temp_path}"
    echo "failed to derive exact legacy UI settings from ${sis_config_path}" >&2
    return 1
  fi

  "${LIVE_WRITE_PREFIX[@]}" mkdir -p "$(dirname "${target_path}")"
  "${LIVE_WRITE_PREFIX[@]}" install -m 0644 "${temp_path}" "${target_path}"
  rm -f "${temp_path}"

  if [[ ! -f "${target_path}" ]]; then
    echo "exact legacy UI settings repair did not create: ${target_path}" >&2
    return 1
  fi
  log "self-healed runtime-data/admin-ui-settings.json from live SIS_CONFIG.json"
}

sync_live_runtime_data_files() {
  local data_file=""

  for data_file in "${LIVE_RUNTIME_DATA_FILES[@]}"; do
    if [[ ! -f "${SOURCE_ROOT}/${data_file}" ]]; then
      log "skip missing data file ${data_file}"
      continue
    fi
    log "syncing runtime data ${data_file}"
    sync_exact_file "${SOURCE_ROOT}/${data_file}" "${LIVE_ROOT}/${data_file}"
  done
}

sync_live_runtime_assets() {
  local managed_paths=(
    "favicon.ico"
    "web-asset/admin"
    "web-asset/parent"
    "web-asset/student"
    "web-asset/shared"
    "web-asset/images"
    "web-asset/icons"
    "web-asset/vendor"
  )

  remove_managed_paths "${LIVE_ROOT}" "${managed_paths[@]}"
  log "syncing strict runtime whitelist into ${LIVE_ROOT}"
  sync_file_map "${SOURCE_ROOT}" "${LIVE_ROOT}" LIVE_RUNTIME_WEBFILE_MAP
}

verify_local_ui_live_parity() {
  local entry=""
  local source_rel=""
  local target_rel=""
  local source_hash=""
  local target_hash=""

  log "verifying local UI source parity in ${LIVE_ROOT}"
  for entry in "${LIVE_LOCAL_UI_RUNTIME_PARITY_MAP[@]}"; do
    source_rel="${entry%%|*}"
    target_rel="${entry#*|}"
    if [[ ! -f "${SOURCE_ROOT}/${source_rel}" || ! -f "${LIVE_ROOT}/${target_rel}" ]]; then
      echo "local UI live parity file missing: ${source_rel} -> ${target_rel}" >&2
      return 1
    fi
    source_hash="$(sha256sum "${SOURCE_ROOT}/${source_rel}" | awk '{print $1}')"
    target_hash="$(sha256sum "${LIVE_ROOT}/${target_rel}" | awk '{print $1}')"
    if [[ "${source_hash}" != "${target_hash}" ]]; then
      echo "local UI live parity mismatch: ${source_rel} -> ${target_rel}" >&2
      return 1
    fi
  done
}

sync_live_public_assets() {
  local managed_paths=(
    "favicon.ico"
    "sis-admin"
    "sis-parent"
    "sis-student"
    "web-asset"
  )

  remove_managed_paths "${PUBLIC_ROOT}" "${managed_paths[@]}"
  log "syncing strict public whitelist into ${PUBLIC_ROOT}"
  sync_file_map "${SOURCE_ROOT}" "${PUBLIC_ROOT}" LIVE_PUBLIC_WEBFILE_MAP
}

sync_live_public_html_index() {
  local source_hub_html="${SOURCE_ROOT}/web-asset/admin/portal-hub.html"
  local target_index_path="${PUBLIC_ROOT}/index.html"

  if [[ ! -f "${source_hub_html}" ]]; then
    log "skip public_html index sync (portal hub source missing)"
    return 0
  fi

  mkdir -p "${PUBLIC_ROOT}"
  if [[ ! -w "${PUBLIC_ROOT}" ]]; then
    echo "public root is not writable: ${PUBLIC_ROOT}" >&2
    return 1
  fi

  log "syncing portal hub into ${target_index_path}"
  install -m 0644 "${source_hub_html}" "${target_index_path}"

  env TARGET_INDEX_PATH="${target_index_path}" LIVE_RUNTIME_ENV="${LIVE_RUNTIME_ENV}" node --input-type=module <<'EOF'
import fs from "node:fs"

const targetIndexPath = process.env.TARGET_INDEX_PATH
const runtimeEnv = process.env.LIVE_RUNTIME_ENV || "production"
const raw = fs.readFileSync(targetIndexPath, "utf8")
const replacements = [
  ["https://test.eagles.edu.vn", "https://admin.eagles.edu.vn"],
  ["https://eagles.edu.vn", "https://admin.eagles.edu.vn"],
]
const injectedRuntimeConfig =
  `<script>window.__SIS_RUNTIME_ENV=${JSON.stringify(runtimeEnv)};window.__SIS_ADMIN_PAGE_PATH="/admin";window.__SIS_PARENT_PORTAL_PAGE_PATH="/parent";window.__SIS_STUDENT_PORTAL_PAGE_PATH="/student";</script>`

let next = raw
if (next.includes("</head>")) {
  next = next.replace("</head>", `  ${injectedRuntimeConfig}\n</head>`)
}
for (const [from, to] of replacements) {
  next = next.split(from).join(to)
}

if (next !== raw) {
  fs.writeFileSync(targetIndexPath, next)
}
EOF
}

ensure_live_dependencies() {
  log "installing live dependencies in ${LIVE_ROOT}"
  (cd "${LIVE_ROOT}" && npm ci --include=dev --no-audit --no-fund)
}

wipe_live_target_contents() {
  local env_backup=""
  local runtime_file_backup_dir=""
  local env_backup_sha=""
  local env_restored_sha=""
  local rel_path=""
  local backup_sha=""
  local restored_sha=""
  local restore_env=0
  local restore_runtime_files=0

  if [[ -f "${LIVE_ROOT}/.env" ]]; then
    env_backup="$(mktemp)"
    cp -a "${LIVE_ROOT}/.env" "${env_backup}"
    env_backup_sha="$(sha256_or_missing "${env_backup}")"
    restore_env=1
  fi

  log "checking live root writability before wipe"
  if should_use_sudo_for_root "${LIVE_ROOT}"; then
    if can_use_sudo; then
      log "live root contains non-owned or non-writable entries; using sudo wrapper"
      LIVE_WRITE_PREFIX=(sudo -n)
    else
      echo "Live root is not writable or contains non-owned files and passwordless sudo is unavailable: ${LIVE_ROOT}" >&2
      return 1
    fi
  fi
  if should_use_sudo_for_root "${PUBLIC_ROOT}"; then
    if can_use_sudo; then
      log "public root contains non-owned or non-writable entries; using sudo wrapper"
      PUBLIC_WRITE_PREFIX=(sudo -n)
    else
      echo "Public root is not writable or contains non-owned files and passwordless sudo is unavailable: ${PUBLIC_ROOT}" >&2
      return 1
    fi
  fi

  runtime_file_backup_dir="$(mktemp -d)"
  for rel_path in "${LIVE_PRESERVED_RUNTIME_FILES[@]}"; do
    if [[ -f "${LIVE_ROOT}/${rel_path}" ]]; then
      mkdir -p "${runtime_file_backup_dir}/$(dirname "${rel_path}")"
      cp -a "${LIVE_ROOT}/${rel_path}" "${runtime_file_backup_dir}/${rel_path}"
      restore_runtime_files=1
    fi
  done

  log "emptying live runtime root ${LIVE_ROOT}"
  "${LIVE_WRITE_PREFIX[@]}" find "${LIVE_ROOT}" -mindepth 1 -maxdepth 1 ! -name '.env' -exec rm -rf -- {} +

  if [[ "${restore_env}" -eq 1 ]]; then
    "${LIVE_WRITE_PREFIX[@]}" cp -a "${env_backup}" "${LIVE_ROOT}/.env"
    env_restored_sha="$(sha256_or_missing "${LIVE_ROOT}/.env")"
    if [[ "${env_backup_sha}" != "${env_restored_sha}" ]]; then
      echo "immutable restore mismatch: .env" >&2
      return 1
    fi
    log "preserved immutable hash verified: .env"
    rm -f "${env_backup}"
  fi

  if [[ "${restore_runtime_files}" -eq 1 ]]; then
    for rel_path in "${LIVE_PRESERVED_RUNTIME_FILES[@]}"; do
      if [[ -f "${runtime_file_backup_dir}/${rel_path}" ]]; then
        "${LIVE_WRITE_PREFIX[@]}" mkdir -p "${LIVE_ROOT}/$(dirname "${rel_path}")"
        "${LIVE_WRITE_PREFIX[@]}" cp -a "${runtime_file_backup_dir}/${rel_path}" "${LIVE_ROOT}/${rel_path}"
        backup_sha="$(sha256_or_missing "${runtime_file_backup_dir}/${rel_path}")"
        restored_sha="$(sha256_or_missing "${LIVE_ROOT}/${rel_path}")"
        if [[ "${backup_sha}" != "${restored_sha}" ]]; then
          echo "immutable restore mismatch: ${rel_path}" >&2
          return 1
        fi
        log "preserved immutable hash verified: ${rel_path}"
      fi
    done
  fi
  rm -rf "${runtime_file_backup_dir}"

  log "emptying live public root ${PUBLIC_ROOT}"
  "${PUBLIC_WRITE_PREFIX[@]}" find "${PUBLIC_ROOT}" -mindepth 1 -maxdepth 1 -exec rm -rf -- {} +
}

pin_live_env_contract() {
  local env_path="${LIVE_ROOT}/.env"
  upsert_env_value "${env_path}" "EXERCISE_MAILER_HOST" "127.0.0.1"
  upsert_env_value "${env_path}" "EXERCISE_MAILER_PORT" "8787"
  upsert_env_value "${env_path}" "EXERCISE_MAILER_ORIGIN" "${LIVE_ORIGIN}"
  upsert_env_value "${env_path}" "STUDENT_ADMIN_STORE_ENABLED" "true"
  log "pinned live env contract in ${env_path}"
}

refresh_runtime_prisma_client() {
  ensure_live_dependencies
  log "refreshing Prisma client and applying migrations in ${LIVE_ROOT}"
  (cd "${LIVE_ROOT}" && env SIS_ENV_FILE=.env DOTENV_CONFIG_PATH=.env NODE_ENV=production npm run db:generate && env SIS_ENV_FILE=.env DOTENV_CONFIG_PATH=.env NODE_ENV=production npm run db:migrate:deploy)
}

refresh_runtime_prisma_client_without_migrations() {
  ensure_live_dependencies
  log "refreshing Prisma client without applying migrations in ${LIVE_ROOT}"
  (cd "${LIVE_ROOT}" && env SIS_ENV_FILE=.env DOTENV_CONFIG_PATH=.env NODE_ENV=production npm run db:generate)
}

should_refresh_prisma() {
  [[ "${MODE}" == "full" || "${MODE}" == "restart-only" || "${MODE}" == "boot-prep" ]]
}

should_restart_runtime() {
  [[ "${MODE}" != "boot-prep" ]]
}

restart_live_service() {
  log "restarting ${LIVE_SERVICE}"
  sudo -n systemctl restart "${LIVE_SERVICE}"
  systemctl is-active "${LIVE_SERVICE}" >/dev/null
}

verify_route() {
  local url="$1"
  local expected_status="$2"
  local expected_needle="$3"
  local expected_location="$4"
  if [[ "$url" == https://admin.eagles.edu.vn/* ]]; then
    env \
      PROBE_URL="${url}" \
      EXPECTED_STATUS="${expected_status}" \
      EXPECTED_NEEDLE="${expected_needle}" \
      EXPECTED_LOCATION="${expected_location}" \
      CURL_BROWSER_USER_AGENT="${CURL_BROWSER_USER_AGENT}" \
      node --input-type=module <<'EOF'
import assert from "node:assert/strict"
import { chromium } from "playwright"

const probeUrl = process.env.PROBE_URL || ""
const expectedStatus = Number.parseInt(process.env.EXPECTED_STATUS || "0", 10)
const expectedNeedle = process.env.EXPECTED_NEEDLE || ""
const expectedLocation = process.env.EXPECTED_LOCATION || ""
const browser = await chromium.launch({ headless: true })

try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    userAgent: process.env.CURL_BROWSER_USER_AGENT || undefined,
  })
  const page = await context.newPage()
  const response = await page.goto(probeUrl, { waitUntil: "domcontentloaded", timeout: 30000 })

  if (expectedStatus === 308) {
    const finalUrl = page.url()
    assert.ok(
      finalUrl.endsWith(expectedLocation),
      `${probeUrl} expected redirect to ${expectedLocation}, got ${finalUrl}`,
    )
  } else {
    assert.equal(
      response?.status() || 0,
      expectedStatus,
      `${probeUrl} expected ${expectedStatus}, got ${response?.status() || 0}`,
    )
    await page.waitForFunction(
      (needle) => String(document.body?.innerText || "").includes(needle),
      expectedNeedle,
      { timeout: 5000 },
    ).catch(() => {})
    const bodyText = await page.textContent("body")
    const titleText = await page.title()
    const acceptsLoginGate =
      probeUrl.endsWith("/admin/enrollment") &&
      (String(bodyText || "").includes("Administration Login") ||
        String(titleText || "").includes("Administration Login"))
    assert.ok(
      String(bodyText || "").includes(expectedNeedle) ||
        String(titleText || "").includes(expectedNeedle) ||
        acceptsLoginGate,
      `${probeUrl} missing body needle: ${expectedNeedle}`,
    )
  }
} finally {
  await browser.close().catch(() => {})
}
EOF
    return
  fi

  local headers_file
  headers_file="$(mktemp)"
  local body_file
  body_file="$(mktemp)"
  local code

  code="$(
    curl -A "${CURL_BROWSER_USER_AGENT}" -sS -D "${headers_file}" -o "${body_file}" -w '%{http_code}' "${url}" || true
  )"

  if [[ "${code}" != "${expected_status}" ]]; then
    echo "[route] ${url} expected ${expected_status} got ${code}" >&2
    rm -f "${headers_file}" "${body_file}"
    return 1
  fi

  if [[ -n "${expected_needle}" ]] && ! grep -Fq "${expected_needle}" "${body_file}"; then
    echo "[route] ${url} missing body needle: ${expected_needle}" >&2
    rm -f "${headers_file}" "${body_file}"
    return 1
  fi

  if [[ -n "${expected_location}" ]] && ! grep -Eiq "^Location: .*${expected_location}" "${headers_file}"; then
    echo "[route] ${url} missing redirect location: ${expected_location}" >&2
    rm -f "${headers_file}" "${body_file}"
    return 1
  fi

  rm -f "${headers_file}" "${body_file}"
}

verify_live_routes() {
  local entry=""
  for entry in "${LIVE_ROUTE_MATRIX[@]}"; do
    local url status needle location
    IFS='|' read -r url status needle location <<< "${entry}"
    verify_route "${url}" "${status}" "${needle}" "${location}"
  done
}

precompress_live_assets() {
  log "precompressing and verifying live admin mirror"
  (cd "${REPO_ROOT}" && ADMIN_URL="${LIVE_ORIGIN}/parent" tools/precompress-web-assets.sh admin)
}

verify_lighthouse_performance() {
  if [[ "${LIVE_LIGHTHOUSE_ENABLED}" != "1" ]]; then
    log "skip Lighthouse portal gate (SIS_LIVE_LIGHTHOUSE_ENABLED=${LIVE_LIGHTHOUSE_ENABLED})"
    return 0
  fi
  log "verifying Lighthouse performance on ${LIVE_ORIGIN}"
  (cd "${REPO_ROOT}" && LIGHTHOUSE_ORIGIN="${LIVE_ORIGIN}" LIGHTHOUSE_MIN_PERF_SCORE="${LIVE_LIGHTHOUSE_THRESHOLD}" npm run audit:lighthouse:portals)
}

run_check_only() {
  log "file mirror only; git commit matching is not part of the live sync contract"
  log "checking live whitelist drift"
  check_whitelist_drift
  log "checking public hub index derivation"
  verify_live_public_html_index
  check_admin_asset_build_parity
  log "checking live route coverage"
  verify_live_routes
  verify_lighthouse_performance
}

run_apply() {
  log "file mirror sync; full mode includes a restorable live DB backup; git commit matching is not part of the contract"
  build_admin_assets
  backup_live_state
  wipe_live_target_contents
  verify_live_roots_cleared
  sync_runtime_code_trees
  restore_live_legacy_ui_settings_from_config
  verify_live_preserved_runtime_files
  sync_live_runtime_data_files
  sync_live_runtime_assets
  verify_local_ui_live_parity
  cleanup_live_backup_artifacts
  ensure_live_library_media_root
  pin_live_env_contract
  if should_refresh_prisma; then
    refresh_runtime_prisma_client
  elif [[ "${MODE}" == "public" ]]; then
    refresh_runtime_prisma_client_without_migrations
  else
    log "skip Prisma refresh for mode=${MODE}"
  fi
  if should_restart_runtime; then
    restart_live_service
    sleep 3
    if [[ "${MODE}" != "boot-prep" ]]; then
      sync_live_public_assets
      sync_live_public_html_index
      precompress_live_assets
    else
      log "skip public_html sync for mode=boot-prep"
      log "skip public web asset sync for mode=boot-prep"
    fi
    verify_live_sync_whitelist
    verify_live_public_html_index
    verify_live_routes
    verify_portal_sync_proof
    verify_lighthouse_performance
    curl -fsS "${LIVE_HEALTH_URL}" >/dev/null
  else
    log "skip runtime restart and route probes for mode=${MODE}"
  fi
  log "completed mode=${MODE}"
}

case "${MODE}" in
  check-only)
    run_check_only
    ;;
  backup-only)
    backup_live_state
    ;;
  full|public|restart-only|boot-prep)
    run_apply
    ;;
esac
