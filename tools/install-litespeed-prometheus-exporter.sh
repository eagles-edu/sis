#!/usr/bin/env bash
set -euo pipefail

VERSION="0.2.1"
REPOSITORY="litespeedtech/litespeed-prometheus-exporter"
ASSET="lsws-prometheus-exporter.${VERSION}.tgz"
BASE_URL="https://github.com/${REPOSITORY}/releases/download/v${VERSION}"
INSTALL_DIRECTORY="/usr/local/lsws-prometheus-exporter"
UNIT_SOURCE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/ops/monitoring/systemd/litespeed-prometheus-exporter.service"
TEMP_DIRECTORY="$(mktemp -d)"
trap 'rm -rf "$TEMP_DIRECTORY"' EXIT

if [[ "$(id -u)" != "0" ]]; then
  echo "Run this installer as root." >&2
  exit 1
fi

curl -fsSL "${BASE_URL}/${ASSET}" -o "${TEMP_DIRECTORY}/${ASSET}"
curl -fsSL "${BASE_URL}/${ASSET}.sha256" -o "${TEMP_DIRECTORY}/${ASSET}.sha256"
EXPECTED_SHA256="$(awk 'NR == 1 {print $1}' "${TEMP_DIRECTORY}/${ASSET}.sha256")"
ACTUAL_SHA256="$(sha256sum "${TEMP_DIRECTORY}/${ASSET}" | awk '{print $1}')"
if [[ -z "$EXPECTED_SHA256" || "$ACTUAL_SHA256" != "$EXPECTED_SHA256" ]]; then
  echo "LiteSpeed exporter checksum verification failed." >&2
  exit 1
fi

mkdir -p "${TEMP_DIRECTORY}/extract" "$INSTALL_DIRECTORY"
tar -xzf "${TEMP_DIRECTORY}/${ASSET}" -C "${TEMP_DIRECTORY}/extract" \
  "lsws-prometheus-exporter/lsws-prometheus-exporter"
install -o root -g root -m 0755 \
  "${TEMP_DIRECTORY}/extract/lsws-prometheus-exporter/lsws-prometheus-exporter" \
  "${INSTALL_DIRECTORY}/lsws-prometheus-exporter"
install -o root -g root -m 0644 "$UNIT_SOURCE" \
  /etc/systemd/system/litespeed-prometheus-exporter.service
systemctl daemon-reload
systemctl enable --now litespeed-prometheus-exporter.service
systemctl restart litespeed-prometheus-exporter.service
systemctl --no-pager --full status litespeed-prometheus-exporter.service
