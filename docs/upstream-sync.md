# Taking changes from Paseo

AgentLink is a fork of [Paseo](https://github.com/getpaseo/paseo). A script renames Paseo, and Git merges the result.

| Branch               | Contents                                              |
| -------------------- | ----------------------------------------------------- |
| `upstream-agentlink` | Paseo with only its names changed. Never edit by hand |
| `main`               | `upstream-agentlink` plus AgentLink's own commits     |

Because both sides of the merge already use AgentLink's names, only real changes conflict.

## Steps

```bash
git remote add upstream https://github.com/getpaseo/paseo.git   # once
git fetch upstream main

# 1. Rename the new version onto upstream-agentlink.
node scripts/upstream/rebrand.mjs --source upstream/main

# 2. Names change line lengths and package order, so normalize the result.
git switch upstream-agentlink
npm install --package-lock-only --ignore-scripts
npx oxfmt .
git add -u && git commit --amend --no-edit

# 3. Merge.
git switch main
git merge upstream-agentlink
```

Then run `npm ci`, `npm run typecheck`, `npm run lint`, and the tests for what changed.

## Changing a name

All rules are in `scripts/upstream/rename-rules.mjs`. Change a rule there, not in the renamed files: a hand edit is lost, or conflicts, at the next update.

AgentLink's logo is its own. When Paseo changes its logo, the files under `assets/brand/marks`, `assets/brand/lockups`, and every generated icon conflict: keep AgentLink's side and run the two scripts in `assets/brand`.

Some names must stay as they are: the license, links to Paseo's issues, other people's repositories, and the plugin registry. The rules list them.

## What keeps working from Paseo

`packages/protocol/src/legacy-paseo.ts` is the only product code that knows Paseo's names. It lets AgentLink load plugins written for Paseo, read `paseo.json`, and give project scripts the `PASEO_*` variables.

## Build targets

AgentLink builds for Windows, Linux (x64 and arm64), and Android. The iOS, macOS, website, Nix, npm, and Nightly code stays so that updates merge, but its workflows only start by hand.
