---
title: Docker
description: Run the AgentLink daemon and bundled web UI with the official Docker image.
nav: Docker
order: 61
category: Server
---

# Docker

The official AgentLink Docker image runs the daemon and serves the bundled browser UI from the same HTTP origin. Use it on servers, dev boxes, NAS devices, and homelab hosts where you want AgentLink running without the desktop app.

Docker images follow the stable AgentLink release cadence. `ghcr.io/ngnearsine/agentlink:latest` points at the latest stable release, not an arbitrary `main` build.

```bash
docker run -d --name agentlink \
  -p 6797:6797 \
  -e AGENTLINK_PASSWORD=change-me \
  -v "$PWD/agentlink-home:/home/agentlink" \
  -v "$PWD:/workspace" \
  ghcr.io/ngnearsine/agentlink:latest
```

Then open:

```text
http://localhost:6797
```

If you set `AGENTLINK_PASSWORD`, enter that same password when adding the direct daemon connection in the web UI, mobile app, or CLI.

## What the image includes

The official image:

- Installs the AgentLink daemon and CLI
- Serves the bundled web UI with `AGENTLINK_WEB_UI_ENABLED=true`
- Listens on `0.0.0.0:6797` inside the container
- Stores daemon state under `/home/agentlink/.agentlink`
- Runs the daemon and launched agents as the non-root `agentlink` user (uid/gid `1000:1000`)

The base image does not bundle agent CLIs such as Claude Code, Codex, OpenCode, GitHub Copilot, Pi, or Muse Code. Add the agents you use in a child image.

Host-side CLI commands must target the container explicitly over TCP and pass `AGENTLINK_PASSWORD` when a password is set, for example `AGENTLINK_PASSWORD=change-me agentlink --host 127.0.0.1:6797 project ls`. Without an endpoint selector, the CLI looks for a local home supervisor. Container environment variables act as deployment overrides that worker restarts preserve; your container manager owns full supervisor replacement.

## Docker Compose

```yaml
services:
  agentlink:
    image: ghcr.io/ngnearsine/agentlink:latest
    container_name: agentlink
    restart: unless-stopped
    ports:
      - "6797:6797"
    environment:
      AGENTLINK_PASSWORD: "change-me"
      # AGENTLINK_HOSTNAMES: "agentlink.example.com,.lan"
    volumes:
      - ./agentlink-home:/home/agentlink
      - ./workspace:/workspace
```

Start the service:

```bash
docker compose up -d
```

## Install agent CLIs

Create a child image for the providers you want available:

```Dockerfile
FROM ghcr.io/ngnearsine/agentlink:latest

USER root
RUN npm install -g @openai/codex @anthropic-ai/claude-code opencode-ai
```

Build the image:

```bash
docker build -t agentlink-with-agents .
```

Then set `image: agentlink-with-agents` in your Compose file.

Leave the child image user as `root`. The base entrypoint uses `root` only for first-run mounted-volume setup, then drops the daemon and launched agents to the non-root `agentlink` user.

Authenticate agents either by passing provider environment variables (such as `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`) or by running each provider login flow inside the container:

```bash
docker exec -it --user agentlink agentlink codex
docker exec -it --user agentlink agentlink claude
```

Agent credentials persist in `/home/agentlink`.

## Volumes

Mount two paths for most deployments:

| Mount             | Purpose                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------- |
| `/home/agentlink` | AgentLink state under `.agentlink` plus agent configuration and credentials (`.codex`, `.claude`) |
| `/workspace`      | Repositories and files that AgentLink and launched agents can read and write                      |

On Linux, the built-in `agentlink` user runs as uid/gid `1000:1000`. Make mounted directories writable by `1000:1000`, or run the container with Docker's `--user` flag or Compose `user:` option to match your host uid/gid.

## Reverse proxy

Forward normal HTTP traffic and WebSocket upgrades to the container.

### Caddy

```caddy
agentlink.example.com {
  reverse_proxy 127.0.0.1:6797
}
```

### Nginx

```nginx
server {
    listen 443 ssl;
    server_name agentlink.example.com;

    ssl_certificate     /etc/letsencrypt/live/agentlink.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/agentlink.example.com/privkey.pem;

    client_max_body_size 100m;

    location / {
        proxy_pass http://127.0.0.1:6797;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $http_host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }
}
```

If you reach AgentLink by DNS name, add that host to `AGENTLINK_HOSTNAMES`:

```yaml
environment:
  AGENTLINK_HOSTNAMES: "agentlink.example.com,.lan"
```

IP addresses and `localhost` are allowed by default. If your reverse proxy runs in another container rather than on loopback, also set `AGENTLINK_TRUSTED_PROXIES` so the daemon trusts `X-Forwarded-Proto`. See [Self-hosted web UI](/docs/server/web-ui#https-and-tls).

## Security

Set `AGENTLINK_PASSWORD` for any published port or network-reachable deployment. Terminate HTTPS at your reverse proxy for browser access outside localhost.

The static web UI files load without daemon authentication so the login screen can render. The daemon API and WebSocket require the configured password before returning data or accepting commands.

The container is the isolation boundary. Launched agents can read and write whatever you mount into `/workspace` and any credentials you store in `/home/agentlink`. Scope both mounts to what the agents should access.

See [Security overview](/docs/security) for the full daemon trust model and [Access & permissions](/docs/server/access-and-permissions) for password and device access controls.

## Troubleshooting

- **The UI loads but cannot connect**: If `AGENTLINK_PASSWORD` is set, enter the same password when adding the direct connection.
- **403 Host not allowed**: Set `AGENTLINK_HOSTNAMES` to the DNS names you use. See [DNS rebinding protection](/docs/security#dns-rebinding-protection).
- **Provider not available**: Install that agent CLI in a child image or make sure its binary is on `PATH`.
- **Permission errors in `/workspace`**: Make the mounted directory writable by uid/gid `1000:1000`, or run the container with your host uid/gid.
- **Logs**: Run `docker logs agentlink`, or inspect `/home/agentlink/.agentlink/daemon.log` inside the container.
