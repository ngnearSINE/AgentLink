// Rewrites an upstream Paseo tree into an AgentLink tree and commits it to a branch.
//
// The rename is a pure function of the upstream tree, so the branch it writes holds
// nothing but "upstream, renamed". Hand-made AgentLink changes live on `main`, and a new
// upstream version arrives as an ordinary merge. See docs/upstream-sync.md.
//
//   node scripts/upstream/rebrand.mjs --source upstream/main --branch upstream-agentlink
//   node scripts/upstream/rebrand.mjs --source upstream/main --report

import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { pathToFileURL } from "node:url";
import { createRebrander } from "./rename-rules.mjs";

const MAX_BUFFER = 1024 * 1024 * 1024;

function git(args, options = {}) {
  const result = spawnSync("git", args, { maxBuffer: MAX_BUFFER, ...options });
  if (result.status !== 0) {
    throw new Error(`git ${args[0]} failed: ${result.stderr?.toString() ?? result.error}`);
  }
  return result.stdout;
}

function resolveCommit(ref) {
  const result = spawnSync("git", ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);
  return result.status === 0 ? result.stdout.toString().trim() : null;
}

function readTree(commit) {
  return git(["ls-tree", "-r", "-z", commit])
    .toString("utf8")
    .split("\0")
    .filter(Boolean)
    .map((line) => {
      const [meta, path] = line.split("\t");
      const [mode, type, sha] = meta.split(" ");
      return { mode, type, sha, path };
    });
}

function readBlobs(shas) {
  const output = git(["cat-file", "--batch"], { input: `${shas.join("\n")}\n` });
  const blobs = new Map();
  let offset = 0;
  for (const sha of shas) {
    const headerEnd = output.indexOf(10, offset);
    const size = Number(output.toString("utf8", offset, headerEnd).split(" ")[2]);
    blobs.set(sha, output.subarray(headerEnd + 1, headerEnd + 1 + size));
    offset = headerEnd + 1 + size + 1;
  }
  return blobs;
}

/** Renames every path and text blob of a commit. Returns the entries of the new tree. */
export function rebrandCommit(commit, rebrander = createRebrander()) {
  const entries = readTree(commit);
  const blobs = readBlobs([
    ...new Set(entries.filter((entry) => entry.type === "blob").map((entry) => entry.sha)),
  ]);
  const seen = new Map();
  return entries.map((entry) => {
    const path = rebrander.renamePath(entry.path);
    const clash = seen.get(path.toLowerCase());
    if (clash) throw new Error(`Both ${clash} and ${entry.path} become ${path}`);
    seen.set(path.toLowerCase(), entry.path);

    const before = blobs.get(entry.sha);
    // A NUL byte in the first 8000 bytes is git's own test for a binary file.
    if (!before || before.subarray(0, 8000).includes(0)) {
      return Object.assign(entry, { sourcePath: entry.path, path, content: null });
    }
    const text = before.toString("utf8");
    const renamed = rebrander.renameText(text, entry.path);
    return Object.assign(entry, {
      sourcePath: entry.path,
      path,
      content: renamed === text ? null : Buffer.from(renamed, "utf8"),
    });
  });
}

async function writeCommit({ branch, parents, message, entries }) {
  const importer = spawn("git", ["fast-import", "--quiet", "--force"], {
    stdio: ["pipe", "inherit", "inherit"],
  });
  const write = async (chunk) => {
    if (!importer.stdin.write(chunk)) await once(importer.stdin, "drain");
  };
  const ident = git(["var", "GIT_COMMITTER_IDENT"]).toString().trim();
  const body = Buffer.from(message, "utf8");
  await write(`commit refs/heads/${branch}\ncommitter ${ident}\ndata ${body.length}\n`);
  await write(body);
  await write(`\nfrom ${parents[0]}\n`);
  for (const parent of parents.slice(1)) await write(`merge ${parent}\n`);
  await write("deleteall\n");
  for (const entry of entries) {
    const path = JSON.stringify(entry.path);
    if (entry.content) {
      await write(`M ${entry.mode} inline ${path}\ndata ${entry.content.length}\n`);
      await write(entry.content);
      await write("\n");
    } else {
      await write(`M ${entry.mode} ${entry.sha} ${path}\n`);
    }
  }
  importer.stdin.end("done\n");
  const [code] = await once(importer, "exit");
  if (code !== 0) throw new Error(`git fast-import exited with ${code}`);
}

function parseArgs(argv) {
  const args = { source: "upstream/main", branch: "upstream-agentlink", report: false };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (flag === "--report") args.report = true;
    else if (flag === "--source") args.source = argv[(index += 1)];
    else if (flag === "--branch") args.branch = argv[(index += 1)];
    else throw new Error(`Unknown argument ${flag}`);
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const source = resolveCommit(args.source);
  if (!source) throw new Error(`Cannot find commit ${args.source}`);

  const entries = rebrandCommit(source);
  const changed = entries.filter((entry) => entry.content).length;
  const moved = entries.filter((entry) => entry.path !== entry.sourcePath).length;
  process.stdout.write(`${entries.length} files: ${changed} rewritten, ${moved} moved\n`);
  if (args.report) return;

  const previous = resolveCommit(`refs/heads/${args.branch}`);
  await writeCommit({
    branch: args.branch,
    parents: previous ? [previous, source] : [source],
    message: `Rename upstream ${source.slice(0, 12)} to AgentLink\n`,
    entries,
  });
  process.stdout.write(`${args.branch} -> ${resolveCommit(`refs/heads/${args.branch}`)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
