#!/usr/bin/env bash
set -Eeuo pipefail

if [[ "$EUID" -ne 0 ]]; then
  printf 'Run this installer with sudo.\n' >&2
  exit 2
fi

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SOURCE_DIR="$ROOT_DIR/ops/monitoring/systemd"
TARGET_DIR="/etc/systemd/system"
BACKUP_DIR="/home/eagles/dockerz/backups/manual-edits/$(date +%Y%m%d)-live-admin-readonly-smoke-systemd"
SERVICE_NAME="sis-keepalive-nightly-smoke-live.service"
TIMER_NAME="sis-keepalive-nightly-smoke-live.timer"

grep -Fxq 'Environment=SIS_ENV_FILE=.env' "$SOURCE_DIR/$SERVICE_NAME"
grep -Fxq 'Environment=DOTENV_CONFIG_PATH=.env' "$SOURCE_DIR/$SERVICE_NAME"
grep -Fxq 'Environment=NODE_ENV=production' "$SOURCE_DIR/$SERVICE_NAME"
grep -Fxq 'Environment=SIS_LIVE_SMOKE_ENABLED=1' "$SOURCE_DIR/$SERVICE_NAME"
grep -Fxq 'ExecStart=/home/eagles/.nvm/versions/node/v22.22.1/bin/node tools/run-live-admin-smoke.mjs' "$SOURCE_DIR/$SERVICE_NAME"
grep -Fxq 'Unit=sis-keepalive-nightly-smoke-live.service' "$SOURCE_DIR/$TIMER_NAME"

mkdir -p "$BACKUP_DIR/installed-units"
for unit_name in "$SERVICE_NAME" "$TIMER_NAME"; do
  if [[ -f "$TARGET_DIR/$unit_name" ]] && ! cmp -s "$SOURCE_DIR/$unit_name" "$TARGET_DIR/$unit_name"; then
    cp -a "$TARGET_DIR/$unit_name" "$BACKUP_DIR/installed-units/$unit_name"
  fi
  install -D -o root -g root -m 0644 "$SOURCE_DIR/$unit_name" "$TARGET_DIR/$unit_name"
done

systemd-analyze verify "$TARGET_DIR/$SERVICE_NAME" "$TARGET_DIR/$TIMER_NAME"
systemctl daemon-reload
systemctl enable --now "$TIMER_NAME"
systemctl is-enabled --quiet "$TIMER_NAME"
systemctl is-active --quiet "$TIMER_NAME"
printf '%s is installed and active. Unit backup directory: %s\n' "$TIMER_NAME" "$BACKUP_DIR"
