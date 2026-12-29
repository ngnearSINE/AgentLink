---
title: CLI commands
description: Complete reference for AgentLink CLI commands, flags, defaults, and global options.
nav: CLI commands
order: 70
category: References
---

# CLI commands

Complete reference for AgentLink CLI commands, subcommands, flags, and defaults. See [The CLI](/docs/cli) for target resolution, output formatting, and multi-agent scripting patterns.

## Agents {#agents}

:::entry[`agentlink run <prompt>` — Create and start an agent {#agentlink-run}]
Alias: `agentlink agent run <prompt>`. Creates an agent with an initial task and waits for completion by default.

| Flag                                | Description                                                                                                                 |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `--provider <provider>`             | Agent provider, or `provider/model` (for example `codex` or `codex/gpt-5.4`).                                               |
| `--model <model>`                   | Model ID to use for the run.                                                                                                |
| `--thinking <id>`                   | Thinking option ID. List valid IDs with `agentlink provider models <provider> --thinking`.                                  |
| `--mode <mode>`                     | Provider-specific operational mode (for example `plan`, `default`, `bypass`).                                               |
| `--title <title>`                   | Assign a display title to the agent.                                                                                        |
| `--no-wait`                         | Return immediately without waiting for completion.                                                                          |
| `--workspace <id>`                  | Run in an existing workspace. Cannot be combined with `--new-workspace`.                                                    |
| `--new-workspace <local\|worktree>` | Explicitly create a separate `local` or `worktree` workspace for the run.                                                   |
| `--worktree-mode <mode>`            | Worktree mode: `branch-off`, `checkout-branch`, or `checkout-pr`. Requires `--new-workspace worktree`.                      |
| `--worktree-slug <slug>`            | Managed worktree path slug. Requires `--new-workspace worktree`.                                                            |
| `--new-branch <name>`               | New branch name for `--worktree-mode branch-off`.                                                                           |
| `--base <ref>`                      | Base ref for `--worktree-mode branch-off`. A bare branch resolves remote-first; pass `refs/heads/<name>` for local commits. |
| `--branch <name>`                   | Existing branch for `--worktree-mode checkout-branch`.                                                                      |
| `--pr-number <n>`                   | Pull request or change request number for `--worktree-mode checkout-pr`.                                                    |
| `--forge <forge>`                   | Forge name for `--worktree-mode checkout-pr` when it cannot be inferred.                                                    |
| `--image <path>`                    | Attach an image file to the initial prompt (repeatable).                                                                    |
| `--cwd <path>`                      | Working directory. Defaults to the current directory.                                                                       |
| `--env <key=value>`                 | Set an environment variable for the agent process (repeatable).                                                             |
| `--label <key=value>`               | Add a label to the agent (repeatable).                                                                                      |
| `--wait-timeout <duration>`         | Maximum wait time (for example `30s`, `5m`, `1h`). Default: no limit.                                                       |
| `--output-schema <schema>`          | Return only JSON matching a schema file path or inline JSON schema object. Cannot be combined with `--no-wait`.             |

**Workspace placement order**: `--new-workspace` (cannot be combined with `--workspace`), then `--workspace <id>`, then the calling agent's workspace when `AGENTLINK_AGENT_ID` is set (making the new agent its subagent), then `AGENTLINK_WORKSPACE_ID`, and finally a new local workspace for `--cwd`.

```bash
agentlink run --provider codex/gpt-5.4 "fix the flaky test"
agentlink run --no-wait --workspace ws_123 "review the current diff"
agentlink run --new-workspace worktree --worktree-mode branch-off --new-branch feat/auth --base origin/main "implement auth"
agentlink run --output-schema schema.json "extract release notes"
```

:::

:::entry[`agentlink ls` — List agents {#agentlink-ls}]
Alias: `agentlink agent ls`. Lists active, non-archived agents in active workspaces by default.

| Flag                  | Description                                                                       |
| --------------------- | --------------------------------------------------------------------------------- |
| `-a, --all`           | Include archived and background agents. Adds `BACKGROUND` and `ARCHIVED` columns. |
| `-g, --global`        | List agents across all directories and workspaces.                                |
| `--background`        | Include background agents and agents in background workspaces.                    |
| `--label <key=value>` | Filter by exact label match (repeatable).                                         |
| `--thinking <id>`     | Filter by thinking option ID.                                                     |

```bash
agentlink ls
agentlink ls -a -g --json
agentlink ls --background --label team=core
```

:::

:::entry[`agentlink send <id> [prompt]` — Send a message to an agent {#agentlink-send}]
Alias: `agentlink agent send <id> [prompt]`. Sends a follow-up prompt to an existing agent and waits up to 10 minutes for completion unless `--no-wait` is set. Provide exactly one of `[prompt]`, `--prompt`, or `--prompt-file`.

| Flag                                   | Description                                        |
| -------------------------------------- | -------------------------------------------------- |
| `--prompt <text>`                      | Provide the message inline as a flag.              |
| `--prompt-file <path>`                 | Read the message from a UTF-8 text file.           |
| `--image <path>`                       | Attach an image file to the message (repeatable).  |
| `--behavior <queue\|steer\|interrupt>` | Active-turn delivery mode. See defaults below.     |
| `--no-wait`                            | Return immediately without waiting for completion. |

**`--behavior` defaults**:

- When `AGENTLINK_AGENT_ID` is set (agent sender): defaults to `steer`, which joins the running turn or falls back to `queue` if the provider cannot steer. Pass `queue` to wait for turn end, or `interrupt` to stop and replace the turn.
- From a human shell: defaults to `interrupt`. Pass `steer` to join the running turn (falls back to `interrupt` if the provider cannot steer), or `queue` to wait for turn end.

```bash
agentlink send abc123 "now run the tests"
agentlink send abc123 --behavior queue --no-wait "follow up after this turn"
agentlink send abc123 --prompt-file review.md --image screenshot.png
```

:::

:::entry[`agentlink attach <id>` — Stream live agent output {#agentlink-attach}]
Alias: `agentlink agent attach <id>`. Prints the agent's existing timeline and streams live updates until `Ctrl+C`. `<id>` accepts a full agent ID or unambiguous prefix. With `--json`, emits one JSON timeline item per line (NDJSON) and prints status notices to stderr.

```bash
agentlink attach abc123
agentlink attach abc123 --json
```

:::

:::entry[`agentlink logs <id>` — View agent activity and timeline {#agentlink-logs}]
Alias: `agentlink agent logs <id>`. Displays the curated timeline for an agent. `<id>` accepts a full agent ID or unambiguous prefix.

| Flag              | Description                                                                                                |
| ----------------- | ---------------------------------------------------------------------------------------------------------- |
| `-f, --follow`    | Stream new timeline entries until `Ctrl+C`.                                                                |
| `--tail <n>`      | Show the last `n` entries. Defaults to `10` in follow mode; omitted in one-shot mode returns full history. |
| `--filter <type>` | Filter entries by `tools`, `text`, `errors`, `permissions`, or a timeline type substring.                  |
| `--since <time>`  | Show entries at or after a timestamp (for example `2026-01-01T00:00:00Z`).                                 |

With `--json`, one-shot mode returns `{ agentId, items }` and follow mode streams NDJSON.

```bash
agentlink logs abc123 --tail 20
agentlink logs abc123 -f --filter tools
```

:::

:::entry[`agentlink wait <id>` — Wait for an agent to finish {#agentlink-wait}]
Alias: `agentlink agent wait <id>`. Blocks until the agent becomes idle, requests permission, errors, or reaches `--timeout`. Prints the last 5 activity items on `idle` or `timeout`.

| Flag                   | Description                                                                                         |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| `--timeout <duration>` | Maximum wait time in seconds or duration syntax (for example `60`, `30s`, `5m`). Default: no limit. |

```bash
agentlink wait abc123
agentlink wait abc123 --timeout 60
```

:::

:::entry[`agentlink inspect <id>` — Inspect an agent {#agentlink-inspect}]
Alias: `agentlink agent inspect <id>`. Prints detailed agent metadata: ID, name, provider, model, thinking option, status, archive state, mode, `cwd`, timestamps, last token usage and cost, capabilities, available modes, pending permissions, worktree, and parent agent ID.

```bash
agentlink inspect abc123
agentlink inspect abc123 --json
```

:::

:::entry[`agentlink stop [id]` — Interrupt a running agent {#agentlink-stop}]
Alias: `agentlink agent stop [id]`. Interrupts a running agent's active turn. Idle agents are a no-op. Requires `[id]`, `--all`, or `--cwd`.

| Flag           | Description                                                                  |
| -------------- | ---------------------------------------------------------------------------- |
| `--all`        | Interrupt all non-archived running agents on the host.                       |
| `--cwd <path>` | Interrupt all non-archived running agents in `<path>` or its subdirectories. |

```bash
agentlink stop abc123
agentlink stop --cwd ~/dev/my-app
agentlink stop --all
```

:::

:::entry[`agentlink archive <id>` — Archive an agent {#agentlink-archive}]
Alias: `agentlink agent archive <id>`. Soft-deletes an agent and removes it from active listings. `<id>` accepts an ID, prefix, or name. Fails with `AGENT_RUNNING` on a running agent unless `--force` is passed.

| Flag      | Description                                    |
| --------- | ---------------------------------------------- |
| `--force` | Interrupt a running agent before archiving it. |

```bash
agentlink archive abc123
agentlink archive abc123 --force
```

:::

:::entry[`agentlink delete [id]` — Permanently delete an agent {#agentlink-delete}]
Alias: `agentlink agent delete [id]`. Interrupts running agents if needed and permanently removes them from daemon history. Requires `[id]`, `--all`, or `--cwd`.

| Flag           | Description                                                               |
| -------------- | ------------------------------------------------------------------------- |
| `--all`        | Delete all agents on the host, including archived agents.                 |
| `--cwd <path>` | Delete all agents (including archived) in `<path>` or its subdirectories. |

```bash
agentlink delete abc123
agentlink delete --cwd ~/dev/my-app
```

:::

:::entry[`agentlink import <id>` — Import a provider session {#agentlink-import}]
Alias: `agentlink agent import <id>`. Imports an existing provider session or thread ID as an AgentLink agent.

| Flag                    | Description                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------- |
| `--provider <provider>` | Agent provider ID (required).                                                       |
| `--cwd <path>`          | Working directory for providers that require it. Defaults to the current directory. |
| `--label <key=value>`   | Add a label to the imported agent (repeatable).                                     |

```bash
agentlink import --provider codex --cwd ~/dev/my-app thread_01abc
```

:::

:::entry[`agentlink agent <open|mode|reload|detach|update>` — Advanced agent operations {#agentlink-agent}]
Manages additional agent lifecycle actions. `agentlink agent` also exposes subcommands for every top-level agent command (`ls`, `run`, `import`, `attach`, `logs`, `stop`, `delete`, `send`, `inspect`, `wait`, `archive`).

| Subcommand                         | Flags and behavior                                                                                                                                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `agentlink agent open <agent-id>`  | Open an existing agent in AgentLink Desktop. `--server <server-id>` overrides the local daemon server ID.                                                                                              |
| `agentlink agent mode <id> [mode]` | Switch an agent's operational mode. Pass `--list` to display available modes instead of changing it.                                                                                                   |
| `agentlink agent reload <id>`      | Restart the underlying provider process for an agent (accepts ID, prefix, or name).                                                                                                                    |
| `agentlink agent detach <id>`      | Make a subagent independent without stopping or moving it (accepts ID, prefix, or name).                                                                                                               |
| `agentlink agent update <id>`      | Update metadata (`--name <name>`, `--label <label>`, repeatable or comma-separated) or runtime thinking level (`--thinking <id>`). Do not combine `--thinking` with `--name` or `--label` in one call. |

```bash
agentlink agent open abc123
agentlink agent mode abc123 --list
agentlink agent mode abc123 plan
agentlink agent reload abc123
agentlink agent detach abc123
agentlink agent update abc123 --name "API refactor" --label area=api
agentlink agent update abc123 --thinking high
```

:::

## Workspaces, projects, and scripts {#workspaces-projects-and-scripts}

:::entry[`agentlink workspace <create|ls|rename|archive|setup>` — Manage workspaces {#agentlink-workspace}]
Creates, lists, renames, sets up, and archives workspaces.

| Subcommand                                          | Description                                                                               |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `agentlink workspace create`                        | Create a workspace backed by a managed directory, local directory, or git worktree.       |
| `agentlink workspace ls`                            | List active workspaces. Pass `--background` to include background workspaces.             |
| `agentlink workspace rename <workspace-id> [title]` | Set a workspace title, or pass `--reset` to revert to the branch or directory name.       |
| `agentlink workspace archive <workspace-id>`        | Archive a workspace and its sessions. Pass `--force` to proceed despite archive warnings. |
| `agentlink workspace setup <workspace-id>`          | Allow and run workspace setup for a workspace.                                            |

**`workspace create` flags**:

| Flag                                     | Description                                                                                                                                        |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--isolation <local\|worktree\|managed>` | Backing isolation. Defaults to `managed` when `--path`, `--project`, and worktree options are all omitted; required when any of them are provided. |
| `--path <path>`                          | Local directory or source git checkout (default: current directory). Forbidden with `--isolation managed`.                                         |
| `--project <id>`                         | Existing project ID to own the workspace. Forbidden with `--isolation managed`.                                                                    |
| `--title <title>`                        | User-visible workspace title.                                                                                                                      |
| `--mode <mode>`                          | Worktree mode: `branch-off` (default), `checkout-branch`, or `checkout-pr`. Requires `--isolation worktree`.                                       |
| `--worktree-slug <slug>`                 | Managed worktree path slug. Requires `--isolation worktree`.                                                                                       |
| `--new-branch <name>`                    | New branch name for `--mode branch-off`.                                                                                                           |
| `--base <ref>`                           | Base ref for `--mode branch-off`. A bare branch resolves remote-first; use `refs/heads/<name>` for local commits.                                  |
| `--branch <name>`                        | Existing branch for `--mode checkout-branch` (required in that mode).                                                                              |
| `--pr-number <n>`                        | Pull request or change request number for `--mode checkout-pr` (required in that mode).                                                            |
| `--forge <forge>`                        | Forge for `--mode checkout-pr` (defaults to the source checkout's forge).                                                                          |
| `--background`                           | Hide the workspace from default listings and the sidebar. Visibility is fixed at creation.                                                         |
| `--no-background`                        | Force a visible workspace instead of inheriting background visibility from a calling agent.                                                        |

```bash
agentlink workspace create
agentlink workspace create --isolation local --path ~/dev/my-app --title main
agentlink workspace create --isolation worktree --path ~/dev/my-app --mode branch-off --new-branch feat/auth --base origin/main
agentlink workspace ls --background
agentlink workspace rename ws_123 "Auth rework"
agentlink workspace archive ws_123
```

:::

:::entry[`agentlink project <create|ls|rename|delete>` — Manage projects {#agentlink-project}]
Registers and manages project roots on the selected daemon.

| Subcommand                                     | Flags and behavior                                                                                                                                                                                                       |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `agentlink project create [path]`              | Register a directory as a project. Defaults to the current directory (pass a daemon-local path when using `--host`).                                                                                                     |
| `agentlink project ls`                         | List projects known to the daemon.                                                                                                                                                                                       |
| `agentlink project rename <project-id> [name]` | Set a custom project display name, or pass `--reset` to revert to the directory name.                                                                                                                                    |
| `agentlink project delete <project-id>`        | Archive active workspaces, dispose AgentLink-managed worktrees, and remove the project without deleting the project directory. Exits `1` with `PROJECT_REMOVE_BLOCKED` on workspace warnings unless `--force` is passed. |

```bash
agentlink project create ~/dev/my-app
agentlink project ls
agentlink project rename prj_0123456789abcdef "My app"
agentlink project delete prj_0123456789abcdef --force
```

:::

:::entry[`agentlink clone <repo>` — Clone a repository into a workspace {#agentlink-clone}]
Clones a GitHub `owner/repo` shorthand or full git remote URL into a target parent directory and registers it as an AgentLink workspace.

| Flag                      | Description                                                 |
| ------------------------- | ----------------------------------------------------------- |
| `--dir <path>`            | Parent directory to clone into (required).                  |
| `--protocol <https\|ssh>` | Transport protocol for `owner/repo` shorthand repositories. |

```bash
agentlink clone ngnearSINE/AgentLink --dir ~/dev --protocol ssh
```

:::

:::entry[`agentlink script <ls|start|stop>` — Manage workspace scripts {#agentlink-script}]
Lists, starts, and stops scripts and services configured in a workspace's `agentlink.json`.

| Subcommand                      | Description                                                                                                                      |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `agentlink script ls`           | List configured scripts with lifecycle, supervised terminal ID, service port, local URL (`http://localhost:<port>`), and health. |
| `agentlink script start <name>` | Start a configured script through AgentLink's managed launcher.                                                                  |
| `agentlink script stop <name>`  | Stop a running script through its supervised terminal.                                                                           |

**Shared selection flags**:

| Flag                         | Description                                                                  |
| ---------------------------- | ---------------------------------------------------------------------------- |
| `--cwd <path>`               | Workspace directory. Defaults to the current directory.                      |
| `--workspace <workspace-id>` | Explicit workspace ID (required when multiple workspaces share a directory). |

```bash
agentlink script ls --workspace ws_123
agentlink script start web
agentlink script stop web
```

:::

:::entry[`agentlink terminal <ls|create|kill|capture|send-keys>` — Manage workspace terminals {#agentlink-terminal}]
Creates, lists, reads, drives, and kills workspace-scoped PTY terminals.

| Subcommand                                             | Flags and behavior                                                                                                                                                                    |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agentlink terminal ls`                                | List terminals. `--all` lists across all workspaces (conflicts with `--cwd` and `--workspace`); `--workspace <id>` filters by workspace; `--cwd <path>` filters by directory.         |
| `agentlink terminal create`                            | Create a terminal. `--workspace <id>` sets the owning workspace; `--cwd <path>` sets the process directory (defaults to the workspace directory); `--name <name>` names the terminal. |
| `agentlink terminal kill <terminal-id>`                | Kill a terminal by ID, ID prefix, or name.                                                                                                                                            |
| `agentlink terminal capture <terminal-id>`             | Capture output lines. `--start <n>`, `--end <n>`, `-S, --scrollback` (start from beginning of scrollback), `--ansi` (preserve ANSI escape codes), `--json`.                           |
| `agentlink terminal send-keys <terminal-id> <keys...>` | Send key tokens (`Enter`, `C-c`, `Up`, and so on) or text. `-l, --literal` sends raw text without interpreting special tokens; `--json`.                                              |

```bash
agentlink terminal create --workspace ws_123 --name Development
agentlink terminal send-keys term_1 -l "npm test"
agentlink terminal send-keys term_1 Enter
agentlink terminal capture term_1 --scrollback
agentlink terminal kill term_1
```

:::

## Schedules and heartbeats {#schedules-and-heartbeats}

:::entry[`agentlink schedule <create|ls|inspect|logs|pause|resume|run-once|update|delete>` — Manage schedules {#agentlink-schedule}]
Manages recurring cron schedules that start a fresh agent on every run. Run workspaces are archived when each run ends by default; pass `--no-archive-on-finish` to `create` or `update` to [keep subsequent run workspaces](/docs/schedules#keep-run-workspaces) active (the **Archive on finish** option in the app).

| Subcommand                           | Description                                                                            |
| ------------------------------------ | -------------------------------------------------------------------------------------- |
| `agentlink schedule create <prompt>` | Create a new-agent schedule.                                                           |
| `agentlink schedule ls`              | List new-agent schedules. Pass `--all` to include schedules targeting existing agents. |
| `agentlink schedule inspect <id>`    | Show schedule configuration and run summary.                                           |
| `agentlink schedule logs <id>`       | Show recent runs and output for a schedule.                                            |
| `agentlink schedule pause <id>`      | Pause an active schedule.                                                              |
| `agentlink schedule resume <id>`     | Resume a paused schedule.                                                              |
| `agentlink schedule run-once <id>`   | Trigger one immediate run without changing the schedule's cadence.                     |
| `agentlink schedule update <id>`     | Update an existing schedule in place.                                                  |
| `agentlink schedule delete <id>`     | Permanently delete a schedule.                                                         |

**`schedule create` and `schedule update` flags**:

| Flag                      | Availability       | Description                                                                           |
| ------------------------- | ------------------ | ------------------------------------------------------------------------------------- |
| `--every <duration>`      | `create`, `update` | Cron-compatible cadence preset (for example `5m`, `1h`). Compiled to five-field cron. |
| `--cron <expr>`           | `create`, `update` | Five-field cron expression.                                                           |
| `--timezone <iana>`       | `create`, `update` | IANA time zone for cron cadence (default `UTC`). Requires `--cron` on `update`.       |
| `--name <name>`           | `create`, `update` | Schedule name. On `update`, an empty string clears the name.                          |
| `--prompt <text>`         | `update`           | Replace the schedule prompt.                                                          |
| `--provider <provider>`   | `create`, `update` | Provider, or `provider/model` (for example `codex/gpt-5.4`).                          |
| `--model <model>`         | `update`           | Model ID for new-agent target.                                                        |
| `--mode <mode>`           | `create`, `update` | Provider-specific operational mode.                                                   |
| `--thinking <id>`         | `create`           | Thinking option ID for new-agent runs.                                                |
| `--cwd <path>`            | `create`, `update` | Working directory (default: current directory; required with `--host`).               |
| `--run-now`               | `create`           | Start one immediate run on creation.                                                  |
| `--archive-on-finish`     | `create`, `update` | Archive each run's workspace when the run ends (default).                             |
| `--no-archive-on-finish`  | `create`, `update` | Keep each run's workspace and agent active (**Archive on finish** off).               |
| `--max-runs <n>`          | `create`, `update` | Maximum number of runs.                                                               |
| `--no-max-runs`           | `update`           | Clear the max-runs limit.                                                             |
| `--expires-in <duration>` | `create`, `update` | Relative time to live (for example `10h`).                                            |
| `--no-expires-in`         | `update`           | Clear the expiration time.                                                            |

```bash
agentlink schedule create --every 30m --name overnight-refactor --provider codex/gpt-5.4 --cwd ~/dev/my-app --max-runs 16 --expires-in 10h "Continue the refactor."
agentlink schedule create --cron "0 9 * * 1-5" --timezone America/New_York --no-archive-on-finish --cwd ~/dev/my-app "Triage overnight CI failures."
agentlink schedule update sched_123 --every 10m --no-max-runs
```

:::

:::entry[`agentlink heartbeat <create|update|delete>` — Manage agent heartbeats {#agentlink-heartbeat}]
Creates, updates, or deletes recurring cron prompts sent back into the calling agent's own conversation. Requires `AGENTLINK_AGENT_ID` (must run inside an AgentLink agent). Heartbeats require a raw five-field `--cron` expression and do not support `--every`.

| Subcommand                            | Flags and behavior                                                                                             |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `agentlink heartbeat create <prompt>` | `--cron <expr>` (required), `--timezone <iana>`, `--name <name>`, `--max-runs <n>`, `--expires-in <duration>`. |
| `agentlink heartbeat update <id>`     | `--cron <expr>` (required), `--timezone <iana>`. Changes cadence only; target and prompt stay fixed.           |
| `agentlink heartbeat delete <id>`     | Delete a heartbeat owned by the calling agent.                                                                 |

```bash
agentlink heartbeat create --cron "*/20 * * * *" --name build-watch "Check CI status and report blockers."
agentlink heartbeat update hb_123 --cron "*/10 * * * *"
agentlink heartbeat delete hb_123
```

:::

## Daemon and server {#daemon-and-server}

:::entry[`agentlink onboard` — Run first-time setup {#agentlink-onboard}]
Runs first-time setup, persists configuration, starts the local daemon (or reloads if already running), and prints pairing instructions. Running bare `agentlink` (or `agentlink --relay` / `agentlink --no-relay`) invokes `agentlink onboard`. Running `agentlink <directory>` opens AgentLink Desktop at that directory instead. Local-only (rejects `--host`).

| Flag                             | Description                                                                                                                                                                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--home <path>`                  | Local daemon home (default `~/.agentlink`).                                                                                                                                                                                          |
| `--listen <listen>`              | Listen target (`host:port`, port, or Unix socket path). Cannot be combined with `--port`.                                                                                                                                            |
| `--port <port>`                  | TCP port to listen on (default `6797`). Cannot be combined with `--listen`.                                                                                                                                                          |
| `--relay`                        | Enable relay connection without prompting.                                                                                                                                                                                           |
| `--no-relay`                     | Disable relay connection and skip pairing output.                                                                                                                                                                                    |
| `--no-mcp`                       | Set legacy `daemon.mcp.enabled` to `false`. Ignored if `daemon.tools.enabled` is explicitly `true` (set `daemon.tools.enabled: false` directly instead). Does not disable the external HTTP MCP server (`daemon.mcpServer.enabled`). |
| `--hostnames <hosts>`            | Allowed hostnames (comma-separated, for example `"myhost,.example.com"`, or `"true"` for any).                                                                                                                                       |
| `--timeout <seconds>`            | Maximum time to wait for daemon readiness (default `600`).                                                                                                                                                                           |
| `--voice <ask\|enable\|disable>` | Voice feature setup mode (default `ask`; non-TTY defaults to disabled).                                                                                                                                                              |

```bash
agentlink onboard --port 6797 --no-relay
agentlink ~/dev/my-app
```

:::

:::entry[`agentlink daemon <start|run|stop|status|restart|reload|pair|config|set-password>` — Manage the daemon {#agentlink-daemon}]
Controls local and remote AgentLink daemons. Root aliases exist for `agentlink start`, `agentlink status`, `agentlink restart`, `agentlink reload`, and `agentlink pair` (root `agentlink run` and `agentlink stop` remain agent commands).

| Subcommand                                  | Scope             | Flags and behavior                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `agentlink daemon start`                    | Local (`--home`)  | Start a managed background daemon from `config.json`. Ignores inherited daemon-setting env overrides (`PORT`, `AGENTLINK_LISTEN`, relay, voice, web UI). `--timeout <seconds>` sets the readiness deadline (default `600`).                                                                                                                                  |
| `agentlink daemon run`                      | Local (`--home`)  | Run the daemon in the foreground for deployments, honoring environment overrides such as `AGENTLINK_LISTEN` and `AGENTLINK_RELAY_ENABLED`. Returns `already_running` if a live supervisor owns the home.                                                                                                                                                     |
| `agentlink daemon stop`                     | Local or `--host` | Stop the daemon. `--timeout <seconds>` (default `15`), `--force` (local `--home` only; permits forced process-tree cleanup; cannot combine with `--keep-terminals`), `--keep-terminals` (leave terminals running for the next daemon), `--kill-timeout <seconds>` (default `3`).                                                                             |
| `agentlink daemon status`                   | Local or `--host` | Report local supervisor state, published endpoint, configured listen address, RPC reachability, and the live relay connection.                                                                                                                                                                                                                               |
| `agentlink daemon restart`                  | Local or `--host` | Request a replacement worker from the existing supervisor while retaining launch arguments. `--timeout <seconds>` (default `600`), `--kill-terminals` (close terminals instead of preserving them).                                                                                                                                                          |
| `agentlink daemon reload`                   | Local or `--host` | Validate and apply runtime-safe `config.json` changes without restarting. Reports `appliedPaths`, `restartRequiredPaths`, and `overrideControlledPaths`.                                                                                                                                                                                                     |
| `agentlink daemon pair`                     | Local or `--host` | Print the pairing QR code, link, and relay connection URI. Fails with `RELAY_DISABLED` when relay is off unless `--relay` is passed.                                                                                                                                                                                                                         |
| `agentlink daemon config <get\|set\|unset>` | Local (`--home`)  | Read or edit `config.json` and reload if running: `get [path]`, `set <path> <value>` (`--string` prevents JSON parsing), `unset <path>`. Sensitive keys are redacted in `get`. Relay addresses are saved as `host:port`, and a [relay setting](/docs/server/remote-access#use-your-own-relay) that the running daemon takes from the environment is refused. |
| `agentlink daemon set-password`             | Local (`--home`)  | Set or change the host password interactively. Pass `--remove` to clear it. Access control stays as it is.                                                                                                                                                                                                                                                   |

```bash
agentlink daemon config set daemon.listen 127.0.0.1:6799 --home ~/agentlink-test
agentlink daemon start --home ~/agentlink-test
AGENTLINK_LISTEN=127.0.0.1:6799 AGENTLINK_RELAY_ENABLED=false agentlink daemon run --home ~/agentlink-test
agentlink daemon reload
agentlink daemon restart --kill-terminals
agentlink daemon stop --keep-terminals
agentlink daemon pair --relay
```

:::

## Connected hosts and access {#connected-hosts-and-access}

:::entry[`agentlink host <ls|add|inspect|update|enable|disable|rm>` — Manage connected hosts {#agentlink-host}]
Manages remote daemon connections saved on the selected daemon. Targets are addressed by `registrationId`, not by label. Credentials are omitted from JSON output.

| Subcommand                                 | Flags and behavior                                                                                                                                                                                                                      |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agentlink host ls`                        | List saved host registrations, including disabled and failed entries.                                                                                                                                                                   |
| `agentlink host add <connection>`          | Save a host connection (TCP/`host:port`, `ws://`/`wss://`, socket/pipe, `ssh://`, or relay/pairing URL). `--label <name>`, `--meta <key=value>` (repeatable).                                                                           |
| `agentlink host inspect <registration-id>` | Show safe connection details, status, and recovery guidance.                                                                                                                                                                            |
| `agentlink host update <registration-id>`  | Update registration fields: `--label <name>`, `--connection <connection>`, `--replace-identity` (accept a changed destination identity), `--meta <key=value>` (repeatable; replaces supplied keys), `--remove-meta <key>` (repeatable). |
| `agentlink host enable <registration-id>`  | Enable a disabled host registration.                                                                                                                                                                                                    |
| `agentlink host disable <registration-id>` | Disable a host registration without removing it.                                                                                                                                                                                        |
| `agentlink host rm <registration-id>`      | Remove a saved registration. Running agents and workspaces on that host continue running.                                                                                                                                               |

```bash
agentlink host add 'ssh://deploy@build-box' --label build-box --meta team=infra
agentlink host ls --json
agentlink host update hst_123 --connection 'ssh://deploy@new-box' --replace-identity
agentlink host rm hst_123
```

:::

:::entry[`agentlink access <status|enable|disable|require-relay-invites|invite|ls|revoke>` — Manage access control {#agentlink-access}]
Turns access control on or off and manages accounts, signed-in devices, and single-use invites. Works against a running daemon or directly against `agentlink.db` when the local daemon is stopped.

| Subcommand                               | Flags and behavior                                                                                                                                                                                                                     |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agentlink access status`                | Show whether access control is on, whether invite-only relay is on, and which account you are using.                                                                                                                                   |
| `agentlink access enable`                | Require a saved sign-in, an invite, or the host password on every remote route. Also turns on invite-only relay.                                                                                                                       |
| `agentlink access disable`               | Let direct connections connect with no sign-in required. Invite-only relay stays on, and a host password, if set, is still required.                                                                                                   |
| `agentlink access require-relay-invites` | Turn on invite-only relay and leave direct connections as they are. Cannot be undone.                                                                                                                                                  |
| `agentlink access invite`                | Create a single-use invite. `--account <name>` invites a new person; `--add-device <accountId>` adds a device to an existing account; `--role <collaborator\|owner>` (default `collaborator`); `--expires <duration>` (default `24h`). |
| `agentlink access ls`                    | List accounts (with role `owner`, `collaborator`, or `service`), signed-in devices, and pending invites.                                                                                                                               |
| `agentlink access revoke <id>`           | Remove an account (`acc_`), sign out a device (`cred_`), or revoke an invite (`inv_`). Disconnects active sessions immediately.                                                                                                        |

```bash
agentlink access enable
agentlink access invite --account Alex --role collaborator --expires 1h
agentlink access invite --add-device owner
agentlink access ls
agentlink access revoke cred_123
```

:::

:::entry[`agentlink permit <ls|allow|deny>` — Manage permission requests {#agentlink-permit}]
Lists, approves, or denies pending tool-permission requests from agents.

| Subcommand                                | Flags and behavior                                                                                                                                         |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agentlink permit ls`                     | List all pending permission requests across agents.                                                                                                        |
| `agentlink permit allow <agent> [req_id]` | Approve a request. `--all` approves all pending requests for `<agent>`; `--input <json>` passes modified tool input parameters.                            |
| `agentlink permit deny <agent> [req_id]`  | Deny a request. `--all` denies all pending requests for `<agent>`; `--message <msg>` provides a denial reason; `--interrupt` stops the agent after denial. |

```bash
agentlink permit ls
agentlink permit allow abc123 --all
agentlink permit deny abc123 req_456 --message "Do not push directly" --interrupt
```

:::

## Providers, usage, and plugins {#providers-usage-and-plugins}

:::entry[`agentlink provider <ls|models|diagnostic>` — Inspect agent providers {#agentlink-provider}]
Inspects configured agent providers, available models, and daemon runtime diagnostics.

| Subcommand                                 | Flags and behavior                                                                                                               |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `agentlink provider ls`                    | List configured providers and availability status.                                                                               |
| `agentlink provider models <provider>`     | List models for a provider. Pass `--thinking` to include thinking option IDs per model.                                          |
| `agentlink provider diagnostic <provider>` | Report configured command, daemon `PATH` and shell, matching binaries, resolved path, version, model count, and provider status. |

```bash
agentlink provider ls
agentlink provider models codex --thinking
agentlink provider diagnostic claude --json
```

:::

:::entry[`agentlink usage [ls|inspect]` — Show account usage reports {#agentlink-usage}]
Shows account quotas and balances reported by the host's usage sources. Bare `agentlink usage` is equivalent to `agentlink usage ls`. Uses the host's five-minute cache unless `--refresh` is passed.

| Subcommand                            | Flags and behavior                                                                                                                                                                          |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agentlink usage ls`                  | List account usage reports. `--agent <id>` selects the account quota associated with that agent (not token consumption); `--refresh` bypasses the cache.                                    |
| `agentlink usage inspect <report-id>` | Show the complete report for an exact opaque Report ID, including reset times, balances, plan details, and login errors. `--refresh` bypasses the cache. Cannot be combined with `--agent`. |

```bash
agentlink usage
agentlink usage ls --agent abc123 --refresh
agentlink usage inspect claude:default --json
```

:::

:::entry[`agentlink plugin <init|ls|logs|install|update|reload|enable|disable|require|unrequire|remove>` — Manage plugins {#agentlink-plugin}]
Scaffolds and manages trusted, unsandboxed plugins on a daemon. `install` has the alias `add`.

| Subcommand                          | Flags and behavior                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agentlink plugin init <directory>` | Scaffold a typecheckable local plugin. `--id <id>` sets the manifest ID (defaults to directory name); `--server-only` omits client UI files and React dependencies.                                                                                                                                                                                                 |
| `agentlink plugin ls [id]`          | List configured plugins (or one plugin by ID) without contacting remote sources.                                                                                                                                                                                                                                                                                    |
| `agentlink plugin logs <id>`        | Show recent daemon-side stdout and stderr for a plugin.                                                                                                                                                                                                                                                                                                             |
| `agentlink plugin install <source>` | Alias `add`. Trust and install from registry (`owner/slug`), local directory (`./plugin`), Git (`git:owner/repo` or URL, optional `:subdir`), or `npm:`. `--id <id>` overrides the runtime ID; `--ref <ref>` pins a Git ref; `--path <path>` sets a subdirectory. `--require` also marks the installed plugin [required](/docs/reference/plugins#required-plugins). |
| `agentlink plugin update [id]`      | Review and apply updates. `--all` checks all plugins; `--check` lists updates without installing; `--yes` applies without prompting; `--ref <ref>` applies a Git ref; `--version <version>` applies an npm version, tag, or range.                                                                                                                                  |
| `agentlink plugin reload <id>`      | Stop and restart a plugin, waiting behind queued plugin work.                                                                                                                                                                                                                                                                                                       |
| `agentlink plugin enable <id>`      | Enable a disabled plugin.                                                                                                                                                                                                                                                                                                                                           |
| `agentlink plugin disable <id>`     | Disable a plugin without removing its configuration.                                                                                                                                                                                                                                                                                                                |
| `agentlink plugin require <id>`     | Mark a plugin as required for the daemon to start and stay running. Pass `--offline` to edit local `config.json` directly when the daemon is stopped.                                                                                                                                                                                                               |
| `agentlink plugin unrequire <id>`   | Clear the required flag from a plugin. Pass `--offline` when the local daemon is stopped.                                                                                                                                                                                                                                                                           |
| `agentlink plugin remove <id>`      | Remove a plugin's configuration from the daemon.                                                                                                                                                                                                                                                                                                                    |

```bash
agentlink plugin init ./my-plugin --server-only
agentlink plugin install owner/slug
agentlink plugin install owner/slug --require
agentlink plugin update --all --check
agentlink plugin require my-plugin --offline
```

:::

:::entry[`agentlink auth <ls|login|start|observe|input|cancel|disconnect|revoke>` — Manage plugin authentication sources {#agentlink-auth}]
Signs in to, observes, and disconnects plugin [authentication sources](/docs/reference/plugins#authentication-sources) on the selected host. Independent of agent providers and daemon pairing. Keep the same target and `AGENTLINK_HOME` across a sign-in journey because `AGENTLINK_HOME/cli-client-id` owns attempt observation and input.

| Subcommand                              | Flags and behavior                                                                                                                                                                                                             |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `agentlink auth ls`                     | List authentication sources, method IDs, status, and any environment variable override (`via: "env_override"`, `envKey`).                                                                                                      |
| `agentlink auth login <source-id>`      | Interactive sign-in. `--method <method-id>` selects a method when more than one exists; `--no-open` keeps browser links closed and sets `isLocalClient: false` for headless or remote clients. Ctrl-C cancels and exits `130`. |
| `agentlink auth start <source-id>`      | Start an attempt asynchronously and return a receipt immediately. `--method <method-id>`.                                                                                                                                      |
| `agentlink auth observe <attempt-id>`   | Return the current attempt snapshot and next commands. Pass `--wait` to wait for completion (returns exit code `2` when a non-interactive caller must supply input; resumes interactive prompts on a human terminal).          |
| `agentlink auth input <attempt-id>`     | Submit prompt input (max 16384 chars; one trailing line ending stripped). `--prompt <prompt-id>` (required), plus either `--file <path>` (UTF-8 file) or `--stdin` (pipe). Never pass secrets as positional arguments.         |
| `agentlink auth cancel <attempt-id>`    | Request cancellation. Reports `cancelled`, `terminal`, or `too_late` (exit code `2` once the host admits a credential save).                                                                                                   |
| `agentlink auth disconnect <source-id>` | Clear the local saved login for `<source-id>`. Existing sessions can keep credentials already issued to them.                                                                                                                  |
| `agentlink auth revoke <source-id>`     | Available when the source supports remote revocation. Revokes remotely before clearing the local login; retains local state if remote revocation fails.                                                                        |

**Exit codes**: `0` for success or an active one-shot receipt, `1` for a failed, expired, or cancelled attempt or command error, `2` for required non-interactive input or `too_late` cancellation, and `130` for Ctrl-C during observation or method selection.

```bash
agentlink auth ls
agentlink auth login synthetic-auth --no-open
agentlink auth start <source-id> --method <method-id> --json
secret-manager read <entry> | agentlink auth input <attempt-id> --prompt <prompt-id> --stdin --json
agentlink auth observe <attempt-id> --wait --json
agentlink auth disconnect <source-id>
```

:::

:::entry[`agentlink hooks [agent] [event]` — Deprecated no-op {#agentlink-hooks}]
Retained as a silent exit-0 no-op so leftover terminal agent hook entries in uncleaned configs never fail an agent session. Terminal agent status is now reported natively via OSC 7501.

```bash
agentlink hooks claude stop
```

:::

## AgentLink Hub {#hub}

:::entry[`agentlink hub <login|init|connect|status|disconnect|permissions|projects|export|deploy|run|logout>` — Manage AgentLink Hub {#agentlink-hub}]
Authenticates with AgentLink Hub, enrolls daemons, manages daemon permissions, and exports, deploys, or runs Hub triggers.

| Subcommand                                        | Flags and behavior                                                                                                                                                                                                                                           |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `agentlink hub login [origin]`                    | Open the Hub approval page and store an organization-scoped CLI credential under `AGENTLINK_HOME`.                                                                                                                                                           |
| `agentlink hub init`                              | Interactive TTY wizard that signs in, connects the daemon, and writes a starter trigger under `.agentlink/triggers/`.                                                                                                                                        |
| `agentlink hub connect [origin]`                  | Enroll the selected daemon with a Hub. `--api-key <secret>`, `--permission <permission...>` (grant daemon permissions during enrollment).                                                                                                                    |
| `agentlink hub status`                            | Show the selected daemon's current Hub relationship.                                                                                                                                                                                                         |
| `agentlink hub disconnect`                        | Disconnect the daemon from its Hub. `--force` removes local authority without notifying the Hub.                                                                                                                                                             |
| `agentlink hub permissions <list\|grant\|revoke>` | `list` shows granted daemon permissions; `grant <permission>` and `revoke <permission>` update them (for example `hub.execute`).                                                                                                                             |
| `agentlink hub projects`                          | List legacy projects in the authenticated organization. `--hub <origin>`, `--api-key <secret>`.                                                                                                                                                              |
| `agentlink hub export [directory]`                | Export active Hub triggers as one YAML file per trigger (default directory: `.agentlink/triggers`). `--hub <origin>`, `--api-key <secret>`, `--force` (overwrite differing files).                                                                           |
| `agentlink hub deploy`                            | Validate and install `.agentlink/triggers/*.yml` from the repository root. `--dry-run` validates without installing; `-p, --project <slug>` deploys a legacy project bundle; `--hub <origin>`, `--api-key <secret>`.                                         |
| `agentlink hub run [trigger] [prompt]`            | Dispatch a `manual.run` trigger. `-i, --input <name=value>` (repeatable), `--prompt-file <path>`, `--actor <name>` (default `agentlink-cli`), `--delivery-key <key>` (idempotent retry key), `-p, --project <slug>`, `--hub <origin>`, `--api-key <secret>`. |
| `agentlink hub logout`                            | Remove the stored Hub CLI login. `--disconnect-daemon` also disconnects a daemon on the same Hub; `--force` removes daemon authority without notifying the Hub.                                                                                              |

**Destination and credential precedence**: origin resolves from `[origin]` / `--hub`, then `AGENTLINK_HUB_URL`, then the active stored login, then `https://hub.paseo.sh`. Credentials resolve from `--api-key`, then `AGENTLINK_HUB_API_KEY`, then a stored login matching the exact origin.

```bash
agentlink hub login
agentlink hub connect --permission hub.execute
agentlink hub deploy --dry-run
agentlink hub run deploy -i environment=staging "ship the hotfix"
```

:::

## Global options {#global-options}

Global options can be placed before or after the command name.

| Flag                               | Default        | Description                                                                                                                                                           |
| ---------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `-v, --version`                    | —              | Print the CLI version and exit.                                                                                                                                       |
| `-o, --format <table\|json\|yaml>` | `table`        | Output format: `table`, `json`, or `yaml`.                                                                                                                            |
| `--json`                           | `false`        | Alias for `--format json`.                                                                                                                                            |
| `-q, --quiet`                      | `false`        | Minimal output (IDs only).                                                                                                                                            |
| `--no-headers`                     | `false`        | Omit table header rows.                                                                                                                                               |
| `--no-color`                       | `false`        | Disable ANSI colors in terminal output.                                                                                                                               |
| `--host <host>`                    | —              | Explicit daemon endpoint (`host:port`, `ws://`/`wss://`, Unix socket, Windows pipe, `ssh://`, or pairing offer URL). Overrides `AGENTLINK_HOST` and `AGENTLINK_HOME`. |
| `--home <path>`                    | `~/.agentlink` | Local daemon home directory. Overrides `AGENTLINK_HOME` and `AGENTLINK_HOST`.                                                                                         |

Passing both `--home` and `--host`, conflicting duplicates of either flag, or setting both `AGENTLINK_HOME` and `AGENTLINK_HOST` without a CLI flag fails with `TARGET_AMBIGUOUS`. Local-only commands (`onboard`, `start`, `daemon run`, `daemon config`, `daemon set-password`) reject `--host` and ignore `AGENTLINK_HOST`.
