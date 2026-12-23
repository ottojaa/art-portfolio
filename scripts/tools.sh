#!/bin/bash
# Runs a command-line tool against the server's database: bash scripts/tools.sh pnpm user:create
set -euo pipefail
# shellcheck source=scripts/server-env.sh
source "$(dirname "${BASH_SOURCE[0]}")/server-env.sh"
exec "${COMPOSE[@]}" run --rm migrate "$@"
