# AgentLink gateway

One Node process that serves everything behind `agentlink.ngnear.dev`:

| Path                                               | What it serves                                                   |
| -------------------------------------------------- | ---------------------------------------------------------------- |
| `/ws`                                              | The relay that joins an app to a daemon it cannot reach directly |
| `/health`                                          | `{"status":"ok","connections":n}`                                |
| `/docs/*`, `/schemas/*`, `/changelog`, `/download` | Redirects to this repository on GitHub                           |
| `/llms.txt`                                        | The list of documentation pages                                  |
| Everything else                                    | The web app                                                      |

The relay is the one in `packages/relay`. `@agentlink/relay/node` runs its Durable Object class in
Node, so both hosts share the routing, authentication, and buffering code. The relay sees only
encrypted frames; see [SECURITY.md](../../SECURITY.md).

## Build and run

```bash
npm run build:server
npm run build:web --workspace=@agentlink/app
npm run build:gateway
node packages/gateway/dist/gateway.mjs
```

`packages/gateway/dist` needs nothing but Node 22. Copy the folder to the host.

| Variable                            | Default          | Meaning                                                |
| ----------------------------------- | ---------------- | ------------------------------------------------------ |
| `AGENTLINK_GATEWAY_LISTEN`          | `127.0.0.1:8787` | Address and port                                       |
| `AGENTLINK_GATEWAY_ALLOWED_DAEMONS` | any daemon       | Server IDs that may use the relay, separated by commas |

Put TLS in front of it. If the proxy asks people to sign in, let `/ws`, `/health`, `/docs`,
`/schemas`, `/changelog`, `/download`, and `/llms.txt` through without it: the mobile app and the
daemon cannot sign in there. Set the allowed daemons when only your own machines should use it.

## As a systemd user service

```bash
mkdir -p ~/apps/agentlink-gateway ~/.config/systemd/user
cp -r packages/gateway/dist/. ~/apps/agentlink-gateway/
cp packages/gateway/deploy/agentlink-gateway.service ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now agentlink-gateway
curl http://127.0.0.1:8787/health
```

Settings go in `~/.config/agentlink-gateway.env`. Without `loginctl enable-linger` the service stops
when you sign out. All rooms live in memory, so a restart drops the connections and both sides
reconnect on their own.
