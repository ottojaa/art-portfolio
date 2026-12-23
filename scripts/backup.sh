#!/bin/bash
# Dumps the database and copies the photos to BACKUP_DIR, for the daily run and for scripts/deploy.sh.
#
#   scripts/backup.sh                    # a "daily" dump, keeping the newest 14, and the photos
#   scripts/backup.sh predeploy 7        # a "predeploy" dump, keeping the newest 7, and the photos
#
# To restore, see "On a server" in the README.
set -euo pipefail

# shellcheck source=scripts/server-env.sh
source "$(dirname "${BASH_SOURCE[0]}")/server-env.sh"
CONTAINER=art-portfolio-postgres
PREFIX="${1:-daily}"
KEEP="${2:-14}"

if ! [[ "$PREFIX" =~ ^[a-z]+$ ]] || ! [[ "$KEEP" =~ ^[1-9][0-9]*$ ]]; then
    echo "Usage: backup.sh [prefix: lowercase letters] [keep: how many dumps]" >&2
    exit 2
fi

BACKUP_DIR="${BACKUP_DIR:-$(read_env_value BACKUP_DIR)}"
STORAGE="$(read_env_value ART_PORTFOLIO_STORAGE)"

# Both must exist already: making them would quietly fill the wrong disk when the right one isn't mounted.
if [ -z "$BACKUP_DIR" ] || [ ! -d "$BACKUP_DIR" ]; then
    echo "ERROR: BACKUP_DIR '${BACKUP_DIR}' does not exist (is its disk mounted?)" >&2
    exit 1
fi
if [[ "$STORAGE" != /* ]] || [ ! -d "$STORAGE" ]; then
    echo "ERROR: ART_PORTFOLIO_STORAGE '${STORAGE}' is not a folder on this machine" >&2
    exit 1
fi

DUMP="${BACKUP_DIR}/art-portfolio-${PREFIX}-$(date -u '+%Y%m%dT%H%M%SZ').dump"
# A half-written file must never look like a dump, nor be left behind when the dump fails.
trap 'rm -f "${DUMP}.partial"' EXIT
docker exec "$CONTAINER" sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' >"${DUMP}.partial"
# Reading the table of contents catches an empty or garbled file before it is kept.
docker exec -i "$CONTAINER" pg_restore --list <"${DUMP}.partial" >/dev/null
mv "${DUMP}.partial" "$DUMP"

# After the dump, so every photo the dump knows is in the copy. Nothing is ever deleted from the copy.
mkdir -p "${BACKUP_DIR}/storage"
rsync -a "${STORAGE}/" "${BACKUP_DIR}/storage/"

ls -1t "$BACKUP_DIR"/art-portfolio-"${PREFIX}"-*.dump | tail -n +$((KEEP + 1)) | xargs -r rm -f
echo "$(date -u '+%Y-%m-%dT%H:%M:%SZ') wrote ${DUMP} ($(du -h "$DUMP" | cut -f1)); photo copy $(du -sh "${BACKUP_DIR}/storage" | cut -f1)"
