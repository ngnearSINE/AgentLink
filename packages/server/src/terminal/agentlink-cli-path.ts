import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve as resolvePath } from "node:path";

// Where the AgentLink CLI lives, for the PATH entry every terminal gets. Kept apart from terminal.ts
// so the daemon can resolve it without loading node-pty.

const require = createRequire(import.meta.url);
const AGENTLINK_CLI_BIN_ENTRY = "@agentlink/cli/bin/agentlink";

export function resolveExternalProcessPath(filePath: string): string {
  return filePath.replace(/\.asar(?=[/\\]|$)/, ".asar.unpacked");
}

export function resolveAgentLinkCliBinDir(): string | null {
  const cliExecutable = resolveAgentLinkCliExecutablePath();
  return cliExecutable ? dirname(cliExecutable) : null;
}

export function resolveAgentLinkCliExecutablePath(): string | null {
  const configuredCli = process.env.AGENTLINK_CLI?.trim();
  if (configuredCli) {
    return resolvePath(configuredCli);
  }

  const cliEntrypoint = resolveAgentLinkCliBinEntrypoint();
  if (!cliEntrypoint) {
    return null;
  }

  const externalCliEntrypoint = resolveExternalProcessPath(cliEntrypoint);
  const npmBinDir = findNpmBinDir(dirname(externalCliEntrypoint));
  if (npmBinDir) {
    const shim = resolveAgentLinkCliShim(npmBinDir);
    if (shim) {
      return shim;
    }
  }

  return externalCliEntrypoint;
}

function resolveAgentLinkCliBinEntrypoint(): string | null {
  try {
    return require.resolve(AGENTLINK_CLI_BIN_ENTRY);
  } catch {
    return null;
  }
}

function findNpmBinDir(startPath: string): string | null {
  let current = startPath;
  while (true) {
    const candidate = join(current, "node_modules", ".bin");
    if (hasAgentLinkCliShim(candidate)) {
      return candidate;
    }

    const parent = dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
}

function hasAgentLinkCliShim(binDir: string): boolean {
  return resolveAgentLinkCliShim(binDir) !== null;
}

function resolveAgentLinkCliShim(binDir: string): string | null {
  for (const name of agentLinkCliShimNames()) {
    const candidate = join(binDir, name);
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function agentLinkCliShimNames(): string[] {
  return process.platform === "win32"
    ? ["agentlink.cmd", "agentlink.exe", "agentlink"]
    : ["agentlink"];
}
