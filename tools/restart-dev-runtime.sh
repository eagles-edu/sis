#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEV_PORT="${SIS_DEV_PORT:-8788}"
DEV_PID_FILE="${SIS_DEV_PID_FILE:-${REPO_ROOT}/runtime-data/dev-runtime.pid}"
DEV_LOG_FILE="${SIS_DEV_LOG_FILE:-${REPO_ROOT}/runtime-data/dev-runtime.log}"
DEV_WORKER_PID_FILE="${SIS_DEV_WORKER_PID_FILE:-${REPO_ROOT}/runtime-data/dev-async-worker.pid}"
DEV_WORKER_LOG_FILE="${SIS_DEV_WORKER_LOG_FILE:-${REPO_ROOT}/runtime-data/dev-async-worker.log}"
DEV_API_SERVICE="sis-dev-api.service"

if [[ "$DEV_PORT" != "8788" ]]; then
  printf '[restart-dev] ERROR: refusing to manage non-dev port :%s (expected :8788)\n' "$DEV_PORT" >&2
  exit 1
fi

log() {
  printf '[restart-dev] %s\n' "$*"
}

port_listener_pids() {
  local port="$1"
  ss -lntp "( sport = :${port} )" 2>/dev/null \
    | sed -n 's/.*pid=\([0-9]\+\).*/\1/p' \
    | sort -u
}

wait_for_port_release() {
  local port="$1"
  local retries="${2:-10}"
  local delay="${3:-1}"
  local i
  for i in $(seq 1 "$retries"); do
    if ! ss -lnt "( sport = :${port} )" 2>/dev/null | grep -q LISTEN; then
      return 0
    fi
    sleep "$delay"
  done
  return 1
}

build_admin_assets() {
  log "building admin minified assets from source"
  (cd "$REPO_ROOT" && npm run build:admin-assets)
}

refresh_runtime_prisma_client() {
  if [[ ! -f "$REPO_ROOT/package.json" ]]; then
    log "skip Prisma refresh (package.json missing)"
    return 0
  fi

  log "refreshing dev Prisma client and applying migrations"
  (
    cd "$REPO_ROOT" &&
      env SIS_ENV_FILE=.env.dev DOTENV_CONFIG_PATH=.env.dev NODE_ENV=development npm run db:generate &&
      env SIS_ENV_FILE=.env.dev DOTENV_CONFIG_PATH=.env.dev NODE_ENV=development npm run db:migrate:deploy
  )
}

stop_runtime() {
  mkdir -p "$(dirname "$DEV_PID_FILE")"

  local load_state
  load_state="$(systemctl --user show "$DEV_API_SERVICE" --property=LoadState --value 2>/dev/null || true)"
  if [[ "$load_state" == "loaded" ]]; then
    log "stopping managed dev API service"
    systemctl --user stop "$DEV_API_SERVICE"
  fi

  if [[ -f "$DEV_PID_FILE" ]]; then
    local pid
    pid="$(tr -dc '0-9' < "$DEV_PID_FILE")"
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      local process_cwd process_command
      process_cwd="$(readlink -f "/proc/${pid}/cwd" 2>/dev/null || true)"
      process_command="$(tr '\0' ' ' < "/proc/${pid}/cmdline" 2>/dev/null || true)"
      if [[ "$process_cwd" != "$REPO_ROOT" || "$process_command" != *"server/exercise-mailer.mjs"* ]]; then
        log "refusing to stop pid=$pid because it does not match the dev API workspace"
        return 1
      fi
      log "stopping pid=$pid"
      kill "$pid" 2>/dev/null || true
      wait_for_port_release "$DEV_PORT" 10 1 || true
      if kill -0 "$pid" 2>/dev/null; then
        log "forcing stop pid=$pid"
        kill -9 "$pid" 2>/dev/null || true
      fi
    fi
  fi

  local pids
  pids="$(port_listener_pids "$DEV_PORT")"
  if [[ -n "$pids" ]]; then
    local pid process_cwd process_command
    while IFS= read -r pid; do
      [[ -n "$pid" ]] || continue
      process_cwd="$(readlink -f "/proc/${pid}/cwd" 2>/dev/null || true)"
      process_command="$(tr '\0' ' ' < "/proc/${pid}/cmdline" 2>/dev/null || true)"
      if [[ "$process_cwd" != "$REPO_ROOT" || "$process_command" != *"server/exercise-mailer.mjs"* ]]; then
        log "refusing to stop listener pid=$pid on :${DEV_PORT}; it does not match the dev API workspace"
        return 1
      fi
    done <<< "$pids"
    log "stopping listeners on :${DEV_PORT} -> ${pids//$'\n'/ }"
    # shellcheck disable=SC2086
    kill $pids 2>/dev/null || true
    wait_for_port_release "$DEV_PORT" 10 1 || true
    pids="$(port_listener_pids "$DEV_PORT")"
    if [[ -n "$pids" ]]; then
      # shellcheck disable=SC2086
      kill -9 $pids 2>/dev/null || true
    fi
  fi
}

stop_worker() {
  local load_state
  load_state="$(systemctl --user show sis-async-side-effects-dev.service --property=LoadState --value 2>/dev/null || true)"
  if [[ "$load_state" == "loaded" ]]; then
    log "stopping managed dev async side-effects worker"
    systemctl --user stop sis-async-side-effects-dev.service
  fi
}

start_runtime() {
  mkdir -p "$(dirname "$DEV_LOG_FILE")"
  log "starting dev runtime from current workspace on :${DEV_PORT}"
  local load_state pid
  load_state="$(systemctl --user show "$DEV_API_SERVICE" --property=LoadState --value 2>/dev/null || true)"
  if [[ "$load_state" != "loaded" ]]; then
    log "dev API restart guard is not installed; run npm run dev:install-restart-guard first"
    return 1
  fi
  systemctl --user reset-failed "$DEV_API_SERVICE"
  systemctl --user start "$DEV_API_SERVICE"
  pid="$(systemctl --user show "$DEV_API_SERVICE" --property=MainPID --value)"
  [[ "$pid" =~ ^[1-9][0-9]*$ ]] || {
    log "dev API service has no main process"
    return 1
  }
  printf '%s\n' "$pid" > "$DEV_PID_FILE"

  local i
  for i in $(seq 1 30); do
    if curl -fsS "http://127.0.0.1:${DEV_PORT}/healthz" >/dev/null 2>&1; then
      log "dev health ok on :${DEV_PORT} (pid=${pid})"
      return 0
    fi
    if ! kill -0 "$pid" 2>/dev/null; then
      break
    fi
    sleep 1
  done

  log "dev runtime health check failed"
  journalctl --user -u "$DEV_API_SERVICE" -n 80 --no-pager || true
  return 1
}

start_worker() {
  local load_state
  load_state="$(systemctl --user show sis-async-side-effects-dev.service --property=LoadState --value 2>/dev/null || true)"
  if [[ "$load_state" != "loaded" ]]; then
    log "dev async worker service is not installed; run npm run dev:install-restart-guard first"
    return 1
  fi
  log "starting managed dev parent-profile invitation worker"
  systemctl --user reset-failed sis-async-side-effects-dev.service
  systemctl --user start sis-async-side-effects-dev.service
  systemctl --user is-active --quiet sis-async-side-effects-dev.service
}

main() {
  build_admin_assets
  stop_worker
  stop_runtime
  refresh_runtime_prisma_client
  start_runtime
  start_worker
}

main "$@"
