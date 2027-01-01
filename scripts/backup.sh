#!/bin/sh
# Automated Daily PostgreSQL Backup with 7-day retention & SHA-256 checksum
set -eu

BACKUP_DIR="${BACKUP_DIR:-/backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"
STAMP="$(date -u +%Y%m%d-%H%M%S)"
OUT_FILE="${BACKUP_DIR}/esportsiq-${STAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"
pg_dump -h "${PGHOST:-postgres}" -U "${PGUSER:-esportsiq}" "${PGDATABASE:-esportsiq}" | gzip > "${OUT_FILE}"
sha256sum "${OUT_FILE}" > "${OUT_FILE}.sha256"

find "${BACKUP_DIR}" -type f -name "esportsiq-*.sql.gz*" -mtime "+${RETENTION_DAYS}" -delete
echo "[Backup] Created ${OUT_FILE} (retention=${RETENTION_DAYS}d)"
