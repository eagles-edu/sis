#!/usr/bin/env bash
set -Eeuo pipefail

if [[ "$EUID" -ne 0 ]]; then
  printf 'Run this installer with sudo.\n' >&2
  exit 2
fi

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SOURCE_DIR="$ROOT_DIR/ops/monitoring/systemd"
TARGET_DIR="/etc/systemd/system"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_DIR="/home/eagles/dockerz/backups/manual-edits/${STAMP}-student-mail-monitor-timers"
UNITS=(
  sis-student-mail-monitor-dev.service
  sis-student-mail-monitor-dev.timer
  sis-student-mail-monitor-test.service
  sis-student-mail-monitor-test.timer
  sis-student-mail-monitor-live.service
  sis-student-mail-monitor-live.timer
)

for unit_name in "${UNITS[@]}"; do
  source_file="$SOURCE_DIR/$unit_name"
  target_file="$TARGET_DIR/$unit_name"
  [[ -s "$source_file" ]] || { printf 'Missing source unit: %s\n' "$source_file" >&2; exit 1; }
  if [[ -f "$target_file" ]] && ! cmp -s "$source_file" "$target_file"; then
    install -D -o root -g root -m 0600 "$target_file" "$BACKUP_DIR/installed-units/$unit_name"
  fi
done

for unit_name in "${UNITS[@]}"; do
  install -D -o root -g root -m 0644 "$SOURCE_DIR/$unit_name" "$TARGET_DIR/$unit_name"
done

systemd-analyze verify "${UNITS[@]/#/$TARGET_DIR/}"
systemctl daemon-reload
for environment in dev test live; do
  timer="sis-student-mail-monitor-$environment.timer"
  systemctl enable --now "$timer"
  systemctl is-enabled --quiet "$timer"
  systemctl is-active --quiet "$timer"
done
printf 'Student-mail monitoring timers are active; unit backup directory: %s\n' "$BACKUP_DIR"
