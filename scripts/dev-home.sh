#!/usr/bin/env bash

default_dev_agentlink_root() {
  git rev-parse --show-toplevel 2>/dev/null || pwd
}

seed_worktree_agentlink_home() {
  local script_dir
  script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  node "$script_dir/seed-dev-home.mjs" "${AGENTLINK_DEV_SEED_HOME:-$HOME/.agentlink}" "$1"
}

configure_dev_daemon_config() {
  if [ -z "${AGENTLINK_LISTEN:-}" ]; then
    return
  fi

  mkdir -p "$AGENTLINK_HOME"
  node -e '
const fs = require("fs");
const [path, listen] = [process.argv[1], process.argv[2]];
let cfg = {};
try { cfg = JSON.parse(fs.readFileSync(path, "utf8")); } catch {}
cfg.version = cfg.version || 1;
cfg.daemon = cfg.daemon || {};
cfg.daemon.listen = listen;
cfg.daemon.cors = cfg.daemon.cors || {};
cfg.daemon.cors.allowedOrigins = ["*"];
fs.writeFileSync(path, JSON.stringify(cfg, null, 2));
' "$AGENTLINK_HOME/config.json" "$AGENTLINK_LISTEN"
}

resolve_dev_daemon_endpoint() {
  if [ -n "${AGENTLINK_DEV_DAEMON_ENDPOINT:-}" ]; then
    echo "$AGENTLINK_DEV_DAEMON_ENDPOINT"
    return
  fi

  case "${AGENTLINK_LISTEN:-127.0.0.1:6798}" in
    0.0.0.0:*) echo "localhost:${AGENTLINK_LISTEN#0.0.0.0:}" ;;
    127.0.0.1:*) echo "localhost:${AGENTLINK_LISTEN#127.0.0.1:}" ;;
    *) echo "$AGENTLINK_LISTEN" ;;
  esac
}

configure_dev_agentlink_home() {
  # A blank value counts as unset, as it does in the daemon's home resolver.
  if [[ "${AGENTLINK_HOME:-}" =~ [^[:space:]] ]]; then
    export AGENTLINK_HOME
    if [ -n "${AGENTLINK_DEV_SEED_HOME:-}" ]; then
      seed_worktree_agentlink_home "$AGENTLINK_HOME"
    fi
    mkdir -p "$AGENTLINK_HOME"
    if [ "${AGENTLINK_DEV_MANAGED_HOME:-0}" = "1" ] || [ -n "${AGENTLINK_DEV_SEED_HOME:-}" ]; then
      configure_dev_daemon_config
    fi
    return
  fi

  export AGENTLINK_HOME
  local dev_root
  dev_root="${AGENTLINK_DEV_ROOT:-$(default_dev_agentlink_root)}"
  AGENTLINK_HOME="$dev_root/.dev/agentlink-home"
  export AGENTLINK_DEV_MANAGED_HOME=1

  if [ -n "${AGENTLINK_DEV_SEED_HOME:-}" ]; then
    seed_worktree_agentlink_home "$AGENTLINK_HOME"
  fi

  mkdir -p "$AGENTLINK_HOME"
  configure_dev_daemon_config
}

configure_dev_command_env() {
  if [ -z "${AGENTLINK_LISTEN:-}" ]; then
    if [ -n "${AGENTLINK_SERVICE_DAEMON_PORT:-}" ]; then
      export AGENTLINK_LISTEN="0.0.0.0:${AGENTLINK_SERVICE_DAEMON_PORT}"
    else
      export AGENTLINK_LISTEN="127.0.0.1:6798"
    fi
  fi

  configure_dev_agentlink_home
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  if [ "$#" -gt 0 ]; then
    configure_dev_command_env
    exec "$@"
  fi

  configure_dev_agentlink_home
fi
