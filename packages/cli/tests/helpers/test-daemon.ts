/**
 * Test Daemon Helper
 *
 * Provides utilities for launching real AgentLink daemons in E2E tests.
 * Each test gets an isolated daemon on an available local port with its own AGENTLINK_HOME.
 *
 * CRITICAL RULES (from design doc):
 * 1. Port: Use an available ephemeral local port - NEVER use 6797 (production)
 * 2. Protocol: WebSocket ONLY - daemon has no HTTP endpoints
 * 3. Temp dirs: Create temp directories for AGENTLINK_HOME and agent --cwd
 * 4. Model: Always use claude provider with haiku model for fast, cheap tests
 * 5. Cleanup: Kill daemon and remove temp dirs after each test
 */

import { mkdtemp, rm, mkdir } from "fs/promises";
import { existsSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { fileURLToPath } from "url";
import { ChildProcess, spawn } from "child_process";
import { readDaemonInstance } from "@agentlink/server/daemon-control";
import { createIsolatedTestDaemonEnv } from "../../../server/src/test-utils/isolated-daemon-env.mjs";
import { envWithoutAgentLink, TEST_DAEMON_ENV_DEFAULTS } from "./daemon-env.ts";

export interface TestDaemonContext {
  /** Available local port for test daemon (never 6797) */
  port: number;
  /** WebSocket URL for connecting to daemon */
  wsUrl: string;
  /** Temp directory for AGENTLINK_HOME */
  agentLinkHome: string;
  /** Temp directory for agent working directory */
  workDir: string;
  /** Running daemon process */
  process: ChildProcess | null;
  /** Whether the daemon is ready to accept connections */
  isReady: boolean;
  /** Stop the daemon and clean up resources */
  stop: () => Promise<void>;
}

const TEST_DAEMON_HOST = "127.0.0.1";
const TSX_ENTRY = fileURLToPath(import.meta.resolve("tsx/cli"));

const DEFAULT_OUTPUT_CAPTURE_LIMIT = 256 * 1024;
const TEST_OUTPUT_CAPTURE_LIMIT = Number.parseInt(
  process.env.AGENTLINK_TEST_OUTPUT_CAPTURE_BYTES ?? `${DEFAULT_OUTPUT_CAPTURE_LIMIT}`,
  10,
);

interface OutputCapture {
  value: string;
  truncated: boolean;
}

function createOutputCapture(): OutputCapture {
  return { value: "", truncated: false };
}

function appendOutputCapture(target: OutputCapture, chunk: Buffer): void {
  const next = target.value + chunk.toString();
  if (next.length <= TEST_OUTPUT_CAPTURE_LIMIT) {
    target.value = next;
    return;
  }
  target.truncated = true;
  target.value = next.slice(next.length - TEST_OUTPUT_CAPTURE_LIMIT);
}

function formatOutputCapture(target: OutputCapture): string {
  if (!target.truncated) {
    return target.value;
  }
  return `[truncated; showing last ${TEST_OUTPUT_CAPTURE_LIMIT} chars]\n${target.value}`;
}

function readNodeErrnoCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return undefined;
  }
  return typeof (error as { code?: unknown }).code === "string"
    ? (error as { code: string }).code
    : undefined;
}

function signalProcessTree(pid: number, signal: NodeJS.Signals): boolean {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }

  if (process.platform !== "win32") {
    try {
      process.kill(-pid, signal);
      return true;
    } catch (error) {
      const code = readNodeErrnoCode(error);
      if (code === "ESRCH") {
        return false;
      }
    }
  }

  try {
    process.kill(pid, signal);
    return true;
  } catch (error) {
    const code = readNodeErrnoCode(error);
    if (code === "ESRCH") {
      return false;
    }
    throw error;
  }
}

async function terminateProcessTree(processRef: ChildProcess, timeoutMs: number): Promise<void> {
  const pid = processRef.pid;
  if (!Number.isInteger(pid) || pid <= 0) {
    return;
  }
  if (processRef.exitCode !== null || processRef.signalCode !== null) {
    return;
  }

  signalProcessTree(pid, "SIGTERM");

  await new Promise<void>((resolve) => {
    const done = () => resolve();
    const onExit = () => {
      clearTimeout(timeoutId);
      done();
    };
    const timeoutId = setTimeout(() => {
      signalProcessTree(pid, "SIGKILL");
      processRef.removeListener("exit", onExit);
      done();
    }, timeoutMs);
    processRef.once("exit", onExit);
  });
}

/**
 * Generate a random port for test daemon
 * Uses range 20000-30000 to avoid conflicts
 * NEVER uses 6797 (user's running daemon)
 */
export function getRandomPort(): number {
  return 20000 + Math.floor(Math.random() * 10000);
}

/**
 * Create isolated temp directories for testing
 */
export async function createTempDirs(): Promise<{ agentLinkHome: string; workDir: string }> {
  const agentLinkHome = await mkdtemp(join(tmpdir(), "agentlink-e2e-home-"));
  const workDir = await mkdtemp(join(tmpdir(), "agentlink-e2e-work-"));

  // Create the agents directory that the daemon expects
  const agentsDir = join(agentLinkHome, "agents");
  await mkdir(agentsDir, { recursive: true });

  return { agentLinkHome, workDir };
}

/**
 * Wait for daemon to be ready by running `agentlink agent ls`
 * This connects via WebSocket and ensures the daemon is responsive
 */
async function probeDaemonReady(
  port: number,
  agentLinkHome: string,
  env?: NodeJS.ProcessEnv,
  viaHome = false,
): Promise<boolean> {
  try {
    const { exitCode } = await runAgentLinkCli(
      { agentLinkHome, workDir: "" },
      viaHome
        ? ["agent", "ls", "--home", agentLinkHome]
        : ["agent", "ls", "--host", `${TEST_DAEMON_HOST}:${port}`],
      { env },
    );
    return exitCode === 0;
  } catch {
    return false;
  }
}

async function waitForDaemonReady(
  agentLinkHome: string,
  timeout = 30000,
  env?: NodeJS.ProcessEnv,
  viaHome = false,
): Promise<number> {
  const deadline = Date.now() + timeout;

  async function poll(): Promise<number> {
    const instance = await readDaemonInstance(agentLinkHome);
    if (instance?.listen) {
      const port = Number(new URL(`http://${instance.listen}`).port);
      if (await probeDaemonReady(port, agentLinkHome, env, viaHome)) return port;
    }
    if (Date.now() >= deadline) {
      throw new Error(`Daemon failed to publish a ready endpoint within ${timeout}ms`);
    }
    await sleep(100);
    return poll();
  }

  return poll();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Start a test daemon programmatically using the server's bootstrap API
 *
 * This starts the daemon in a separate process using the CLI's daemon start command
 * with isolated AGENTLINK_HOME and AGENTLINK_LISTEN environment variables.
 */
export async function startTestDaemon(options?: {
  port?: number;
  agentLinkHome?: string;
  workDir?: string;
  cwd?: string;
  timeout?: number;
  /** Probe readiness over the owner socket, for daemons that reject unpaired remote clients. */
  probeViaHome?: boolean;
  /** Environment to inherit before applying test defaults and explicit overrides. */
  baseEnv?: NodeJS.ProcessEnv;
  env?: NodeJS.ProcessEnv;
}): Promise<TestDaemonContext> {
  // Let the listening process allocate its port, without a reserve/release race.
  const requestedPort = options?.port ?? 0;
  const { agentLinkHome, workDir } =
    options?.agentLinkHome && options?.workDir
      ? { agentLinkHome: options.agentLinkHome, workDir: options.workDir }
      : await createTempDirs();
  const timeout = options?.timeout ?? 30000;

  // Find the CLI entry point - use the source file directly with tsx
  const cliDir = join(import.meta.dirname, "..", "..");
  const cliSrcPath = join(cliDir, "src", "index.ts");

  // Start daemon process using tsx to run TypeScript directly
  const daemonProcess = spawn(process.execPath, [TSX_ENTRY, cliSrcPath, "daemon", "run"], {
    cwd: options?.cwd,
    env: {
      ...createIsolatedTestDaemonEnv(envWithoutAgentLink(options?.baseEnv), agentLinkHome),
      ...TEST_DAEMON_ENV_DEFAULTS,
      AGENTLINK_HOME: agentLinkHome,
      AGENTLINK_LISTEN: `${TEST_DAEMON_HOST}:${requestedPort}`,
      // Force no TTY to prevent QR code output
      CI: "true",
      ...options?.env,
      HOME: agentLinkHome,
      USERPROFILE: agentLinkHome,
    },
    stdio: ["ignore", "pipe", "pipe"],
    detached: process.platform !== "win32",
  });

  const stdout = createOutputCapture();
  const stderr = createOutputCapture();

  daemonProcess.stdout?.on("data", (data) => {
    appendOutputCapture(stdout, data);
  });

  daemonProcess.stderr?.on("data", (data) => {
    appendOutputCapture(stderr, data);
  });

  const cleanup = async () => {
    if (daemonProcess) {
      await terminateProcessTree(daemonProcess, 5000);
    }

    // Clean up temp directories
    try {
      if (existsSync(agentLinkHome)) {
        await rm(agentLinkHome, { recursive: true, force: true });
      }
    } catch {
      // Ignore cleanup errors
    }

    try {
      if (existsSync(workDir)) {
        await rm(workDir, { recursive: true, force: true });
      }
    } catch {
      // Ignore cleanup errors
    }
  };

  // Handle process errors
  daemonProcess.on("error", (err) => {
    console.error("Daemon process error:", err);
  });

  daemonProcess.on("exit", (code) => {
    if (code !== 0 && code !== null) {
      console.error(`Daemon process exited with code ${code}`);
      const stderrText = formatOutputCapture(stderr);
      if (stderrText) {
        console.error("Daemon stderr:", stderrText);
      }
    }
  });

  // Wait for daemon to be ready
  try {
    const port = await waitForDaemonReady(
      agentLinkHome,
      timeout,
      options?.env,
      options?.probeViaHome,
    );
    return {
      port,
      wsUrl: `ws://${TEST_DAEMON_HOST}:${port}`,
      agentLinkHome,
      workDir,
      process: daemonProcess,
      isReady: true,
      stop: cleanup,
    };
  } catch (err) {
    // Daemon failed to start - clean up and rethrow
    await cleanup();
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Failed to start test daemon: ${message}\nStdout: ${formatOutputCapture(stdout)}\nStderr: ${formatOutputCapture(stderr)}`,
      { cause: err },
    );
  }
}

/**
 * Run an agentlink CLI command against a test daemon
 *
 * This is a helper that sets the correct environment variables
 * to point at the test daemon.
 */
export async function runAgentLinkCli(
  ctx: Pick<TestDaemonContext, "agentLinkHome" | "workDir">,
  args: string[],
  options?: {
    timeout?: number;
    cwd?: string;
    env?: NodeJS.ProcessEnv;
    /** Close the reading end of the CLI's stdout, as a launcher that discards output does. */
    closedStdout?: boolean;
    /** Observe captured stdout when a streaming command reports readiness. */
    onStdout?: (output: string) => void;
    /** Observe captured stderr when a streaming command reports readiness. */
    onStderr?: (output: string) => void;
  },
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const timeout = options?.timeout ?? 60000;
  const cwd = options?.cwd ?? ctx.workDir;

  const cliDir = join(import.meta.dirname, "..", "..");
  const cliSrcPath = join(cliDir, "src", "index.ts");

  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, [TSX_ENTRY, cliSrcPath, ...args], {
      env: {
        ...createIsolatedTestDaemonEnv(envWithoutAgentLink(), ctx.agentLinkHome),
        ...TEST_DAEMON_ENV_DEFAULTS,
        AGENTLINK_HOME: ctx.agentLinkHome,
        ...options?.env,
        HOME: ctx.agentLinkHome,
        USERPROFILE: ctx.agentLinkHome,
      },
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
      detached: process.platform !== "win32",
    });

    const stdout = createOutputCapture();
    const stderr = createOutputCapture();

    if (options?.closedStdout) {
      proc.stdout?.destroy();
    }

    proc.stdout?.on("data", (data) => {
      appendOutputCapture(stdout, data);
      options?.onStdout?.(formatOutputCapture(stdout));
    });

    proc.stderr?.on("data", (data) => {
      appendOutputCapture(stderr, data);
      options?.onStderr?.(formatOutputCapture(stderr));
    });

    const timeoutId = setTimeout(() => {
      if (proc.pid) {
        signalProcessTree(proc.pid, "SIGKILL");
      }
      reject(new Error(`CLI command timed out after ${timeout}ms: agentlink ${args.join(" ")}`));
    }, timeout);

    proc.on("exit", (code) => {
      clearTimeout(timeoutId);
      resolve({
        exitCode: code ?? 1,
        stdout: formatOutputCapture(stdout),
        stderr: formatOutputCapture(stderr),
      });
    });

    proc.on("error", (err) => {
      clearTimeout(timeoutId);
      reject(err);
    });
  });
}

/**
 * Create a test context that includes a started daemon
 * and a helper to run CLI commands against it.
 *
 * This is the main entry point for E2E tests.
 */
export async function createE2ETestContext(options?: {
  timeout?: number;
  baseEnv?: NodeJS.ProcessEnv;
  env?: NodeJS.ProcessEnv;
}): Promise<
  TestDaemonContext & {
    /** Run an agentlink CLI command against this daemon */
    agentlink: (
      args: string[],
      opts?: { timeout?: number; cwd?: string; env?: NodeJS.ProcessEnv },
    ) => Promise<{
      exitCode: number;
      stdout: string;
      stderr: string;
    }>;
  }
> {
  const ctx = await startTestDaemon(options);

  const agentlink = (
    args: string[],
    opts?: { timeout?: number; cwd?: string; env?: NodeJS.ProcessEnv },
  ) => runAgentLinkCli(ctx, args, opts);

  return {
    ...ctx,
    agentlink,
  };
}
