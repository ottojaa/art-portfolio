# Sourced by the server scripts: where things are, and the compose command with this machine's own files.
DEPLOY_DIR="${DEPLOY_DIR:-/opt/art-portfolio}"
ENV_FILE="${DEPLOY_DIR}/.env.production"

if [ ! -f "$ENV_FILE" ]; then
    echo "ERROR: ${ENV_FILE} does not exist" >&2
    exit 1
fi

COMPOSE=(docker compose --project-directory "$DEPLOY_DIR" --env-file "$ENV_FILE" -f "${DEPLOY_DIR}/docker-compose.prod.yml")
if [ -f "${DEPLOY_DIR}/docker-compose.server.yml" ]; then
    COMPOSE+=(-f "${DEPLOY_DIR}/docker-compose.server.yml")
fi

# Reads one KEY=value line from the env file without sourcing it (nothing in there is shell code).
read_env_value() {
    { grep -E "^$1=" "$ENV_FILE" || true; } | tail -n 1 | cut -d= -f2-
}
