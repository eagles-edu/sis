#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
UNIT_DIR="/etc/systemd/system"

install -o root -g root -m 0644 \
  "$ROOT/ops/monitoring/systemd/sis-live-portal-traffic.service" \
  "$UNIT_DIR/sis-live-portal-traffic.service"
install -o root -g root -m 0644 \
  "$ROOT/ops/monitoring/systemd/sis-live-portal-traffic.timer" \
  "$UNIT_DIR/sis-live-portal-traffic.timer"
systemctl daemon-reload
systemctl enable --now sis-live-portal-traffic.timer
systemctl start sis-live-portal-traffic.service
systemctl --no-pager --full status sis-live-portal-traffic.timer
