#!/bin/bash
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/art-portfolio}"
ENV_FILE="${DEPLOY_DIR}/.env.production"

cd "$DEPLOY_DIR"
git pull origin main

docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE" build art-portfolio migrate
docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE" up -d postgres
docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE" run --rm migrate
docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE" up -d art-portfolio
docker image prune -f

echo "Deploy complete"
