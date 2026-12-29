---
title: Related projects
description: Community-built plugins, integrations, and hosting setups for AgentLink.
nav: Related projects
order: 91
category: Community
---

# Related projects

Community-built plugins, editor integrations, and hosting setups that extend AgentLink.

## Plugins

Browse reviewed community plugins in the [plugin registry](/plugins). To build and publish your own, see [Plugins](/docs/plugins).

Plugins run unsandboxed with full local access. Review a plugin's listing and source code before installing it.

## Tools and integrations

| Project                                                                                              | What it does                                                                                                                         |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| [AgentLink for VS Code](https://marketplace.visualstudio.com/items?itemName=hinnes.agentlink-vscode) | Opens the matching AgentLink project or worktree in VS Code and adds agent chat, file mentions, and editor links.                    |
| [VS Code Web plugin](https://github.com/itsjustanks/agentlink-plugin-vscode-web)                     | Opens a live AgentLink worktree in `vscode.dev` through a VS Code tunnel, including workspaces on headless hosts.                    |
| [AgentLink Icon](https://github.com/gpambrozio/agentlink-menubar)                                    | Shows workspace status across AgentLink hosts in the macOS menu bar and opens a workspace with one click.                            |
| [AgentLink Cross-Daemon Comms](https://github.com/xpufx/agentlink-cross-daemon-comms)                | Lets agents communicate with agents on another AgentLink daemon through an MCP server.                                               |
| [AgentLink Antigravity ACP](https://github.com/tiezbro/agentlink-agy-acp)                            | Connects Google Antigravity CLI to AgentLink through ACP, with AgentLink-specific context, permissions, and concurrency handling.    |
| [Desvio](https://github.com/cleiter/desvio)                                                          | Rebuilds a personal fork from a set of branches, using an agent to resolve new conflicts and Git rerere to replay known resolutions. |

## Hosting and infrastructure

| Project                                                                             | What it does                                                                                                                                                                      |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [AgentLink Self-hosted](https://github.com/blockfeed/agentlink-selfhosted)          | Packages the AgentLink web UI and a local daemon as a Docker deployment.                                                                                                          |
| [Devbox Fleet](https://github.com/omrihaviv/devbox-fleet)                           | Provisions and maintains per-developer GCP devboxes with AgentLink, coding agents, and Tailscale access.                                                                          |
| [AgentLink Vercel Sandbox](https://github.com/vercel-labs/agentlink-vercel-sandbox) | Creates persistent Vercel Sandboxes running an AgentLink daemon with Codex, Claude Code, OpenCode, or Pi through Vercel AI Gateway. Pair each sandbox as a remote AgentLink host. |
