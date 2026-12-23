#!/bin/bash
# Deploys origin/main on the server: bash /opt/art-portfolio/scripts/deploy.sh
# (DEPLOY_REF=<branch> before it tries a branch out.) Order: build, dump the database, migrate, start. A step that fails stops the deploy there, and the site that was
# running keeps running unless the failure is the new container's own health check.
# It touches this site's containers and images only: other things may live on the same machine.
set -euo pipefail

# All in a function: `git reset` below replaces this very file, and bash reads a script as it runs.
main() {
    # shellcheck source=scripts/server-env.sh
    source "$(dirname "${BASH_SOURCE[0]}")/server-env.sh"

    # One deploy at a time. Held on fd 9 until the script exits, however it exits.
    exec 9>"${DEPLOY_DIR}/deploy.lock"
    if ! flock -n 9; then
        echo "Another deploy is already running. Follow it with: tail -f ${DEPLOY_DIR}/deploy.log" >&2
        exit 1
    fi
    exec > >(tee "${DEPLOY_DIR}/deploy.log") 2>&1

    cd "$DEPLOY_DIR"
    # A hard reset rather than a pull: the server is a clean checkout of main. Untracked files are left alone.
    git fetch origin "${DEPLOY_REF:-main}"
    git reset --hard FETCH_HEAD

    local before after id
    before=$(image_ids)
    "${COMPOSE[@]}" build art-portfolio migrate

    # The first deploy has nothing to dump. Later a failed dump stops the deploy before anything has changed.
    if [ -n "$(docker ps -aq --filter 'name=^art-portfolio-postgres$')" ]; then
        "${COMPOSE[@]}" up -d --wait --no-recreate postgres
        bash scripts/backup.sh predeploy 7
    fi

    "${COMPOSE[@]}" up -d --wait postgres
    "${COMPOSE[@]}" run --rm migrate
    "${COMPOSE[@]}" up -d --wait
    # A site that can't save photos looks healthy until someone adds one.
    docker exec art-portfolio test -w /data/storage || { echo "ERROR: the photo storage isn't writable" >&2; exit 1; }

    # Remove the images this deploy replaced, by id (newer Docker has already done it). Not `docker image prune`: that would take other apps' too.
    after=$(image_ids)
    for id in $before; do
        grep -qxF "$id" <<<"$after" || docker image rm "$id" >/dev/null 2>&1 || true
    done

    echo "Deployed $(git rev-parse --short HEAD)"
}

image_ids() {
    local name
    for name in art-portfolio-app art-portfolio-tools; do
        docker image inspect --format '{{.Id}}' "$name" 2>/dev/null || true
    done
}

main "$@"; exit
