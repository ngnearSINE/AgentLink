#!/usr/bin/env bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export PATH="$SCRIPT_DIR/../node_modules/.bin:$PATH"

source "$SCRIPT_DIR/dev-home.sh"

export AGENTLINK_LISTEN="${AGENTLINK_LISTEN:-127.0.0.1:6798}"
configure_dev_agentlink_home

if [ -z "${AGENTLINK_LOCAL_MODELS_DIR}" ]; then
  export AGENTLINK_LOCAL_MODELS_DIR="$HOME/.agentlink/models/local-speech"
  mkdir -p "$AGENTLINK_LOCAL_MODELS_DIR"
fi

echo "══════════════════════════════════════════════════════"
echo "  AgentLink Dev Daemon"
echo "══════════════════════════════════════════════════════"
echo "  Home:    ${AGENTLINK_HOME}"
echo "  Models:  ${AGENTLINK_LOCAL_MODELS_DIR}"
echo "  Listen:  ${AGENTLINK_LISTEN}"
echo "══════════════════════════════════════════════════════"

export AGENTLINK_CORS_ORIGINS="${AGENTLINK_CORS_ORIGINS:-*}"
export AGENTLINK_NODE_INSPECT="${AGENTLINK_NODE_INSPECT:---inspect=0}"

if [ "${AGENTLINK_SKIP_DEV_SERVER_BUILD:-0}" = "1" ]; then
  exec npm run dev:server:watch
fi

exec sh -c 'npm run build:server-deps && npm run dev:server:watch'
