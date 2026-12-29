# syntax=docker/dockerfile:1

ARG NODE_IMAGE=node:22-trixie-slim@sha256:45721e27b64d8e502e2f73c1662ecc4ec1e21da6c750402cbff7b508b4e42298
# Build the workspace packages once, on the build host. The output is plain JS and is
# the same for every target architecture.
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS build

ARG AGENTLINK_VERSION

ENV ONNXRUNTIME_NODE_INSTALL=skip

WORKDIR /tmp/agentlink-src
COPY . .

RUN set -eux; \
    if [ -n "${AGENTLINK_VERSION:-}" ]; then \
      test "$(node -p "require('./package.json').version")" = "${AGENTLINK_VERSION}"; \
    fi; \
    node -e 'const fs=require("node:fs"); const pkg=JSON.parse(fs.readFileSync("package.json","utf8")); delete pkg.scripts.prepare; fs.writeFileSync("package.json", `${JSON.stringify(pkg)}\n`);'; \
    npm ci

RUN set -eux; \
    npm run build:server; \
    npm run build:daemon-web-ui

# Assemble the daemon's runtime closure on the target platform, from the root
# package-lock.json, root overrides and root patches/, the way the Nix package does.
# Only the daemon workspaces are installed, so native packages (node-pty, the sherpa
# speech runtime) resolve for the architecture the image runs on.
FROM ${NODE_IMAGE} AS closure

ENV ONNXRUNTIME_NODE_INSTALL=skip

WORKDIR /tmp/agentlink-src
COPY . .

RUN set -eux; \
    npm ci --ignore-scripts --include-workspace-root \
      --workspace=@agentlink/server \
      --workspace=@agentlink/cli; \
    PATH="$PWD/node_modules/.bin:$PATH" node scripts/postinstall-patches.mjs

COPY --from=build /tmp/agentlink-src/packages/highlight/dist packages/highlight/dist
COPY --from=build /tmp/agentlink-src/packages/relay/dist packages/relay/dist
COPY --from=build /tmp/agentlink-src/packages/protocol/dist packages/protocol/dist
COPY --from=build /tmp/agentlink-src/packages/client/dist packages/client/dist
COPY --from=build /tmp/agentlink-src/packages/plugin/dist packages/plugin/dist
COPY --from=build /tmp/agentlink-src/packages/server/dist packages/server/dist
COPY --from=build /tmp/agentlink-src/packages/cli/dist packages/cli/dist

RUN set -eux; \
    mkdir -p /opt/agentlink; \
    node scripts/trace-daemon.mjs > daemon-files.txt; \
    grep -v '^$' daemon-files.txt | tar --no-recursion -T - -cf - | tar -xf - -C /opt/agentlink; \
    cp package.json /opt/agentlink/; \
    cp -r packages/server/dist/server/web-ui /opt/agentlink/packages/server/dist/server/

FROM ${NODE_IMAGE}

ENV HOME=/home/agentlink \
    AGENTLINK_HOME=/home/agentlink/.agentlink \
    AGENTLINK_LISTEN=0.0.0.0:6797 \
    AGENTLINK_WEB_UI_ENABLED=true \
    AGENTLINK_LOG_FORMAT=json \
    AGENTLINK_LOG_LEVEL=info \
    CLAUDE_CONFIG_DIR=/home/agentlink/.claude \
    CODEX_HOME=/home/agentlink/.codex \
    XDG_CONFIG_HOME=/home/agentlink/.config \
    XDG_DATA_HOME=/home/agentlink/.local/share \
    XDG_STATE_HOME=/home/agentlink/.local/state \
    XDG_CACHE_HOME=/home/agentlink/.cache \
    ONNXRUNTIME_NODE_INSTALL=skip

RUN set -eux; \
    apt-get update; \
    apt-get install -y --no-install-recommends \
      bash \
      ca-certificates \
      curl \
      git \
      gosu \
      lbzip2 \
      openssh-client \
      procps \
      tini; \
    rm -rf /var/lib/apt/lists/*

COPY --from=closure /opt/agentlink /opt/agentlink
RUN set -eux; \
    ln -s /opt/agentlink/packages/cli/bin/agentlink /usr/local/bin/agentlink; \
    server_entry=/opt/agentlink/packages/server/dist/scripts/supervisor-entrypoint.js; \
    test -f "$server_entry"; \
    printf '%s\n' "$server_entry" > /etc/agentlink-server-entry; \
    node --check "$server_entry"; \
    agentlink --version

RUN set -eux; \
    existing_group="$(getent group 1000 | cut -d: -f1 || true)"; \
    if [ -n "$existing_group" ] && [ "$existing_group" != "agentlink" ]; then \
      groupmod --new-name agentlink "$existing_group"; \
    elif [ -z "$existing_group" ]; then \
      groupadd --gid 1000 agentlink; \
    fi; \
    existing_user="$(getent passwd 1000 | cut -d: -f1 || true)"; \
    if [ -n "$existing_user" ] && [ "$existing_user" != "agentlink" ]; then \
      usermod --login agentlink --gid agentlink --home /home/agentlink --shell /bin/bash "$existing_user"; \
    elif [ -z "$existing_user" ]; then \
      useradd --uid 1000 --gid agentlink --create-home --home-dir /home/agentlink --shell /bin/bash agentlink; \
    fi; \
    mkdir -p \
      /workspace \
      "$AGENTLINK_HOME" \
      "$CLAUDE_CONFIG_DIR" \
      "$CODEX_HOME" \
      "$XDG_CONFIG_HOME" \
      "$XDG_DATA_HOME" \
      "$XDG_STATE_HOME" \
      "$XDG_CACHE_HOME"; \
    chown -R agentlink:agentlink /home/agentlink /workspace

COPY docker/base/rootfs/ /
RUN chmod +x /usr/local/bin/agentlink-docker-entrypoint

WORKDIR /workspace

EXPOSE 6797
VOLUME ["/home/agentlink"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "const listen=process.env.AGENTLINK_LISTEN||'0.0.0.0:6797'; const m=listen.match(/:(\\d+)$/); const port=m?Number(m[1]):6797; require('http').get({hostname:'127.0.0.1',port,path:'/api/health'},r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"

ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/agentlink-docker-entrypoint"]
