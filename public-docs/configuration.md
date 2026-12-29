---
title: Configuration
description: Configure the AgentLink daemon with config.json, apply changes live with agentlink reload, and customize metadata generation.
nav: Configuration
order: 17
category: Features
---

# Configuration

Managed AgentLink daemons load their settings from `$AGENTLINK_HOME/config.json` and built-in defaults. Foreground deployments can layer environment variables on top of that file.

## Where configuration lives

By default, AgentLink stores its home directory at `~/.agentlink`, and its main configuration file is:

```bash
~/.agentlink/config.json
```

Override the home directory with `AGENTLINK_HOME` or by passing `--home <dir>` to a CLI command. Add `"$schema": "https://agentlink.ngnear.dev/schemas/agentlink.config.v1.json"` for editor autocompletion and validation, or browse every key in the [`config.json` schema](/docs/reference/configuration#configjson).

## Precedence

Managed `agentlink daemon start` and AgentLink Desktop launches apply built-in defaults followed by `config.json`. Inherited daemon-setting environment variables are stripped from managed launches so `config.json` stays authoritative.

Foreground `agentlink daemon run`, Docker containers, and direct supervisor launches apply deployment [environment variables](/docs/reference/configuration#environment-variables) after `config.json`. Existing legacy supervisor flags keep their precedence across worker restarts. List fields such as `daemon.hostnames` and `daemon.cors.allowedOrigins` append across sources.

## Minimal example

Configure the listen address, allowed hostnames, and built-in agent tools in `config.json`:

```json
{
  "$schema": "https://agentlink.ngnear.dev/schemas/agentlink.config.v1.json",
  "version": 1,
  "daemon": {
    "listen": "127.0.0.1:6797",
    "hostnames": ["localhost", ".localhost"],
    "tools": {
      "enabled": true
    }
  }
}
```

## Apply changes {#apply-changes}

Edit `config.json` safely through the CLI:

```bash
agentlink daemon config get daemon.listen --home ~/agentlink-test
agentlink daemon config set daemon.listen 127.0.0.1:6800 --home ~/agentlink-test
agentlink daemon config unset features.webUi.enabled --home ~/agentlink-test
```

`get [path]` reads the configured value without creating a home directory and marks missing fields as unset. `set` parses JSON values first and falls back to a string (pass `--string` to force a literal string). Pass `--json` for JSON output, and use whole-object JSON for dynamic keys containing dots. Unknown paths, invalid values, and invalid existing files are rejected without writing. Manage passwords with `agentlink daemon set-password`.

A valid edit saves the file and reloads the daemon once if the instance is reachable. Output separates applied changes, restart-required paths, and deployment overrides. A stopped or unreachable instance reports **saved; not applied**, and a failed reload reports **saved; reload failed** with a nonzero exit while keeping the saved file. Configuration edits never restart the daemon implicitly.

After editing `config.json` directly in an editor, reload the running daemon:

```bash
agentlink reload
```

The daemon validates the entire file before applying any change. It applies live-reloadable settings such as `daemon.tools`, `agents.providers`, and `daemon.auth.password` immediately, and lists any remaining paths that require a restart or are controlled by deployment overrides (`overrideControlledPaths`).

Settings such as changing the primary address in `daemon.listen` or editing `log` require a restart. Review the full path-by-path list under [reloadable vs restart-required settings](/docs/reference/configuration#reloadable-settings). When `agentlink reload` reports restart-required paths, run:

```bash
agentlink daemon restart
```

## Common settings

### Listen addresses

Set `daemon.listen` to a single TCP address, a comma-separated list of TCP addresses (such as `127.0.0.1:6797,100.101.102.103:6797`), or a Unix socket or named pipe path (always treated as one address, even if it contains a comma).

The first address is the primary listener and requires a restart to change. Adding or removing extra TCP listeners applies live on `agentlink reload`, and removing an extra listener disconnects clients using it. The daemon retries unavailable extra addresses and reports their state in `agentlink daemon status`.

### Agent providers and idle runtimes

Configure built-in provider overrides and custom providers under `agents.providers` following [Providers](/docs/providers).

AgentLink releases resumable idle agent runtimes after one hour when its baseline safety rules and any implemented provider check allow cleanup, and your next prompt resumes the same conversation. `agents.idleRuntimeCleanup` defaults to `true`. Turn it off in **Settings → Host → Daemon** (**Release idle agents**) or in `config.json`:

```json
{
  "agents": {
    "idleRuntimeCleanup": false
  }
}
```

Changes apply live in Settings and on `agentlink reload`. Active work, subagents, pending finish notifications, and running ACP terminals prevent cleanup.

### Worktrees

AgentLink creates managed worktrees under `$AGENTLINK_HOME/worktrees` by default. Set `worktrees.root` to place new worktrees elsewhere (relative paths resolve against `AGENTLINK_HOME`, and changes require a daemon restart):

```json
{
  "worktrees": {
    "root": "/mnt/fast/agentlink-worktrees"
  }
}
```

Per-project worktree setup commands, teardown hooks, scripts, and services live in [`agentlink.json`](/docs/worktrees#agentlinkjson) at the repository root.

### Password authentication and relay {#password-authentication}

Run `agentlink daemon set-password` to protect network HTTP and WebSocket access with a password. Password precedence, pairing invitations, and permission presets live in [Access & permissions](/docs/server/access-and-permissions).

Control the opt-in relay with `daemon.relay.enabled` and `daemon.relay.requireProtectedSecurity`. Pairing and connection flows are covered in [Remote access](/docs/server/remote-access), and the cryptographic protocol and defaults are documented in [Relay encryption](/docs/security/relay-encryption).

### Bundled web UI, logging, and voice

- **Bundled web UI**: serve the browser client directly from the daemon by enabling `features.webUi.enabled` as described in [Self-hosted web UI](/docs/server/web-ui).
- **Logging**: adjust console verbosity and rotated file logs under the [`log` reference](/docs/reference/configuration#log).
- **Voice**: configure local or cloud dictation and voice mode under `features.dictation` and `features.voiceMode` in [Voice](/docs/voice).

## Metadata generation {#metadata-generation}

AgentLink uses small background model calls to generate short text artifacts separately from your active agent session:

- **Workspace titles:** short task-shaped labels shown in the sidebar.
- **Worktree branch names:** branch slugs for new worktree-backed workspaces.
- **Commit messages:** concise messages drafted for staged or pending changes.
- **Pull request title and body:** drafted from the diff when opening a pull request.

### Model selection

AgentLink supports **Automatic** (default) and **Manual** modes. Configure them in **Settings → Host → Workspaces** or under `agents.metadataGeneration.providers` in `config.json`. Changes apply live on `agentlink reload`.

In **Automatic** mode, AgentLink tries candidates in order until one succeeds:

1. A matching `haiku` model from an enabled provider.
2. `gpt-5.4-mini` (low reasoning).
3. `minimax-m3`.
4. `nemotron-3-super`.
5. The model currently selected for that agent session or draft, as a last resort.

Unmatched defaults are skipped and duplicates are removed before trying the list top to bottom.

In **Manual** mode, AgentLink tries only the models listed in `agents.metadataGeneration.providers` in order and never adds built-in defaults or the selected model. If every configured model fails, workspace titles and branch names are skipped and commits and pull requests receive placeholder text. Failures are logged to `$AGENTLINK_HOME/daemon.log` with the provider, model, and error.

```json
{
  "agents": {
    "metadataGeneration": {
      "providers": [
        { "provider": "claude", "model": "claude-haiku-4-5-20251001", "thinkingOptionId": "low" },
        { "provider": "opencode" }
      ]
    }
  }
}
```

Each entry accepts:

- `provider` (required): built-in provider IDs include `claude`, `codex`, `copilot`, `opencode`, `pi`, and `omp`, or any custom provider ID.
- `model` (optional): a specific model ID. Omit it to use that provider's default model.
- `thinkingOptionId` (optional): a reasoning or thinking level supported by that model.

Selecting a model in **Settings → Host → Workspaces** replaces the first entry in `agents.metadataGeneration.providers` and preserves the rest of the list. Switching back to **Automatic** clears the list.

### Host-wide instructions

Set host-wide style guidance in **Settings → Host → Workspaces** under **Metadata generation → Instructions**, or in `config.json` (applies live on `agentlink reload`):

```json
{
  "agents": {
    "metadataGeneration": {
      "instructions": "Write in Simplified Chinese. Keep phrasing consistent across titles and commits. Do not use em dashes."
    }
  }
}
```

Host instructions apply alongside AgentLink's default styles for titles, branch names, commit messages, and pull request drafts. When a project also defines style instructions in `agentlink.json`, both apply and the project instructions take precedence on conflicts. Functional requirements (valid git branch names and JSON output format) always apply.

### Per-project instructions

Customize wording per repository by adding `metadataGeneration.<key>.instructions` to [`agentlink.json`](/docs/reference/configuration#agentlinkjson) at the repository root. AgentLink reads these instructions from the repository's working tree:

```json
{
  "metadataGeneration": {
    "title": { "instructions": "Keep titles to a few words, no leading verb." },
    "branchName": { "instructions": "Use the format <type>/<scope>-<short-desc>." },
    "commitMessage": { "instructions": "Follow Conventional Commits." },
    "pullRequest": { "instructions": "Include a Testing section in the body." }
  }
}
```

Each key is optional. Setting a key replaces AgentLink's default style for that metadata type instead of appending to it, while functional output requirements still apply.
