import { BuiltinPluginLoader } from "../plugins/builtin/index.js";
import path from "node:path";
import { access, mkdir, writeFile } from "node:fs/promises";
import { createTempDir, removeTempDir } from "../../test-utils/temp-dir.js";

import pino from "pino";
import {
  createAgentLinkDaemon,
  type AgentLinkDaemonConfig,
  type AgentLinkDaemonDependencies,
  type AgentLinkOpenAIConfig,
  type AgentLinkSpeechConfig,
} from "../bootstrap.js";
import { loadConfig } from "../config.js";
import type { AgentClient, AgentProvider } from "../agent/agent-sdk-types.js";
import { createTestAgentClients } from "./fake-agent-client.js";
import type { PushNotifications } from "../push/index.js";
import type { AgentProfile } from "@agentlink/protocol/messages";
import type { TailscaleNetwork } from "../listeners.js";

interface TestAgentLinkDaemonOptions {
  authenticationOptions?: NonNullable<
    Parameters<typeof createAgentLinkDaemon>[2]
  >["authenticationOptions"];
  daemonVersion?: string;
  desktopManaged?: boolean;
  downloadTokenTtlMs?: number;
  corsAllowedOrigins?: string[];
  hostnames?: AgentLinkDaemonConfig["hostnames"];
  listen?: string;
  listenPort?: number;
  getTailscaleNetwork?: () => TailscaleNetwork;
  logger?: Parameters<typeof createAgentLinkDaemon>[1];
  mcpEnabled?: boolean;
  mcpDebug?: boolean;
  isDev?: boolean;
  relayEnabled?: boolean;
  relayEndpoint?: string;
  relayUseTls?: boolean;
  relayPublicUseTls?: boolean;
  /** Launch environment for the relay settings. It overrides them and locks them, as at a real start. */
  relayEnv?: NodeJS.ProcessEnv;
  relayRequireProtectedSecurity?: boolean;
  daemonStatusRpcCapability?: boolean;
  relayConfigCapability?: boolean;
  agentClients?: Partial<Record<AgentProvider, AgentClient>>;
  providerOverrides?: AgentLinkDaemonConfig["providerOverrides"];
  providerCatalogRefreshTimeoutMs?: AgentLinkDaemonConfig["providerCatalogRefreshTimeoutMs"];
  agentLinkHomeRoot?: string;
  workDir?: string;
  cleanup?: boolean;
  openai?: AgentLinkOpenAIConfig;
  // localModelsDir defaults to the local provider's modelsDir, then to a dir under agentLinkHome.
  speech?: Omit<AgentLinkSpeechConfig, "localModelsDir"> & { localModelsDir?: string };
  voiceLlmProvider?: AgentLinkDaemonConfig["voiceLlmProvider"];
  voiceLlmProviderExplicit?: boolean;
  voiceLlmModel?: string | null;
  dictationFinalTimeoutMs?: number;
  auth?: AgentLinkDaemonConfig["auth"];
  pushNotifications?: PushNotifications;
  webUi?: AgentLinkDaemonConfig["webUi"];
  trustedProxies?: AgentLinkDaemonConfig["trustedProxies"];
  agentProfiles?: AgentProfile[];
  autoArchiveAfterMerge?: boolean;
  resumeOnStartup?: boolean;
  resumePrompt?: string;
  pluginsEnabled?: AgentLinkDaemonConfig["pluginsEnabled"];
  pluginRegistryUrl?: AgentLinkDaemonConfig["pluginRegistryUrl"];
  builtinPlugins?: BuiltinPluginLoader;
  lazyTerminalWorker?: boolean;
  plugins?: AgentLinkDaemonConfig["plugins"];
  onLifecycleIntent?: AgentLinkDaemonConfig["onLifecycleIntent"];
  startOwnerListener?: AgentLinkDaemonDependencies["startOwnerListener"];
}

export interface TestAgentLinkDaemon {
  config: AgentLinkDaemonConfig;
  daemon: Awaited<ReturnType<typeof createAgentLinkDaemon>>;
  port: number;
  ownerEndpoint: string | undefined;
  agentLinkHome: string;
  workDir: string;
  close: () => Promise<void>;
}

const TEST_DAEMON_START_TIMEOUT_MS = 20_000;

async function startDaemonWithTimeout(
  daemon: Awaited<ReturnType<typeof createAgentLinkDaemon>>,
  timeoutMs: number,
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const timeoutHandle = setTimeout(() => {
      const timeoutError = new Error(
        `Timed out starting test daemon after ${timeoutMs}ms`,
      ) as Error & { code?: string };
      timeoutError.code = "TEST_DAEMON_START_TIMEOUT";
      reject(timeoutError);
    }, timeoutMs);

    daemon.start().then(
      () => {
        clearTimeout(timeoutHandle);
        resolve();
        return;
      },
      (error) => {
        clearTimeout(timeoutHandle);
        reject(error);
      },
    );
  });
}

/**
 * Start an isolated in-process daemon for tests only. Executable daemon
 * processes must boot through `scripts/supervisor-entrypoint.ts`.
 */
export async function createTestAgentLinkDaemon(
  options: TestAgentLinkDaemonOptions = {},
): Promise<TestAgentLinkDaemon> {
  const maxAttempts = 8;
  let lastError: unknown;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const { config, agentLinkHomeRoot, agentLinkHome, workDir, createdDirs } =
      await prepareTestDaemonConfig(options);
    const logger = options.logger ?? pino({ level: "silent" });
    const daemon = await createAgentLinkDaemon(config, logger, {
      getTailscaleNetwork: options.getTailscaleNetwork,
      authenticationOptions: options.authenticationOptions,
      builtinPlugins: options.builtinPlugins ?? new BuiltinPluginLoader(undefined, []),
      lazyTerminalWorker: options.lazyTerminalWorker ?? true,
      startOwnerListener: options.startOwnerListener,
      serverFeatureOverrides: {
        daemonStatusRpc: options.daemonStatusRpcCapability,
        relayConfig: options.relayConfigCapability,
      },
    });
    try {
      await startDaemonWithTimeout(daemon, TEST_DAEMON_START_TIMEOUT_MS);
      const listenTarget = daemon.getListenTarget();
      if (!listenTarget || listenTarget.type !== "tcp") {
        throw new Error("Test daemon did not expose a bound TCP listen target");
      }

      const close = async (): Promise<void> => {
        await daemon.stop().catch(() => undefined);
        await daemon.agentManager.flush().catch(() => undefined);
        if (options.cleanup ?? true) {
          await new Promise((r) => setTimeout(r, 50));
          await removeDirs([agentLinkHomeRoot, workDir]);
        }
      };

      return {
        config,
        daemon,
        port: listenTarget.port,
        ownerEndpoint: daemon.getOwnerEndpoint(),
        agentLinkHome,
        workDir,
        close,
      };
    } catch (error) {
      lastError = error;
      await daemon.stop().catch(() => undefined);
      // A failed attempt removes only what it created: a caller-supplied home keeps its serverId.
      await removeDirs(createdDirs);

      if (
        (!isAddressInUseError(error) && !isStartupTimeoutError(error)) ||
        attempt === maxAttempts - 1
      ) {
        throw error;
      }
    }
  }

  throw lastError ?? new Error("Failed to start test daemon");
}

interface PreparedTestDaemonConfig {
  config: AgentLinkDaemonConfig;
  agentLinkHomeRoot: string;
  agentLinkHome: string;
  workDir: string;
  createdDirs: string[];
}

async function removeDirs(dirs: string[]): Promise<void> {
  await Promise.all(dirs.map((dir) => removeTempDir(dir)));
}

async function createTrackedTempDir(prefix: string, createdDirs: string[]): Promise<string> {
  const dir = await createTempDir(prefix, { cleanup: "manual" });
  createdDirs.push(dir);
  return dir;
}

/** The relay settings a test passes are saved ones, so a later relay change builds on them. */
async function saveRelayOptions(
  agentLinkHome: string,
  options: TestAgentLinkDaemonOptions,
): Promise<void> {
  if (options.relayEndpoint === undefined) return;
  const configPath = path.join(agentLinkHome, "config.json");
  const alreadySaved = await access(configPath).then(
    () => true,
    () => false,
  );
  if (alreadySaved) return;
  const relay = {
    enabled: options.relayEnabled ?? false,
    endpoint: options.relayEndpoint,
    useTls: options.relayUseTls,
    publicUseTls: options.relayPublicUseTls,
    requireProtectedSecurity: options.relayRequireProtectedSecurity,
  };
  await writeFile(configPath, JSON.stringify({ version: 1, daemon: { relay } }));
}

function resolveRelayLaunch(
  agentLinkHome: string,
  listen: string,
  env: NodeJS.ProcessEnv,
): Partial<AgentLinkDaemonConfig> {
  const launched = loadConfig(agentLinkHome, { env: { ...env, AGENTLINK_LISTEN: listen } });
  return {
    relayEnabled: launched.relayEnabled,
    relayEndpoint: launched.relayEndpoint,
    relayPublicEndpoint: launched.relayPublicEndpoint,
    relayUseTls: launched.relayUseTls,
    relayPublicUseTls: launched.relayPublicUseTls,
    configReload: launched.configReload,
  };
}

async function prepareTestDaemonConfig(
  options: TestAgentLinkDaemonOptions,
): Promise<PreparedTestDaemonConfig> {
  const createdDirs: string[] = [];
  const agentLinkHomeRoot =
    options.agentLinkHomeRoot ?? (await createTrackedTempDir("agentlink-home-", createdDirs));
  const agentLinkHome = path.join(agentLinkHomeRoot, ".agentlink");
  await mkdir(agentLinkHome, { recursive: true });
  await saveRelayOptions(agentLinkHome, options);
  const workDir = options.workDir ?? (await createTrackedTempDir("agentlink-work-", createdDirs));
  const listenHost = options.listen ?? "127.0.0.1";
  const listenPort = options.listenPort ?? 0;
  const listen = `${listenHost}:${listenPort}`;
  const config: AgentLinkDaemonConfig = {
    listen,
    agentLinkHome,
    daemonVersion: options.daemonVersion,
    desktopManaged: options.desktopManaged,
    corsAllowedOrigins: options.corsAllowedOrigins ?? [],
    hostnames: options.hostnames ?? true,
    mcpEnabled: options.mcpEnabled ?? true,
    mcpDebug: options.mcpDebug ?? false,
    isDev: options.isDev,
    agentClients: options.agentClients ?? createTestAgentClients(),
    providerOverrides: options.providerOverrides,
    providerCatalogRefreshTimeoutMs: options.providerCatalogRefreshTimeoutMs,
    agentStoragePath: path.join(agentLinkHome, "agents"),
    relayEnabled: options.relayEnabled ?? false,
    relayEndpoint: options.relayEndpoint ?? "agentlink.ngnear.dev:443",
    relayUseTls: options.relayUseTls,
    relayPublicUseTls: options.relayPublicUseTls,
    relayRequireProtectedSecurity: options.relayRequireProtectedSecurity,
    appBaseUrl: "https://agentlink.ngnear.dev",
    auth: options.auth,
    pushNotifications: options.pushNotifications,
    webUi: options.webUi,
    trustedProxies: options.trustedProxies,
    openai: options.openai,
    speech: options.speech
      ? {
          ...options.speech,
          localModelsDir:
            options.speech.localModelsDir ??
            options.speech.local?.modelsDir ??
            path.join(agentLinkHome, "models", "local-speech"),
        }
      : undefined,
    voiceLlmProvider: options.voiceLlmProvider ?? null,
    voiceLlmProviderExplicit: options.voiceLlmProviderExplicit ?? false,
    voiceLlmModel: options.voiceLlmModel ?? null,
    dictationFinalTimeoutMs: options.dictationFinalTimeoutMs,
    downloadTokenTtlMs: options.downloadTokenTtlMs,
    agentProfiles: options.agentProfiles,
    autoArchiveAfterMerge: options.autoArchiveAfterMerge,
    resumeOnStartup: options.resumeOnStartup,
    resumePrompt: options.resumePrompt,
    pluginsEnabled: options.pluginsEnabled,
    plugins: options.plugins,
    pluginRegistryUrl: options.pluginRegistryUrl,
    onLifecycleIntent: options.onLifecycleIntent,
    ...(options.relayEnv ? resolveRelayLaunch(agentLinkHome, listen, options.relayEnv) : {}),
  };
  return { config, agentLinkHomeRoot, agentLinkHome, workDir, createdDirs };
}

function isAddressInUseError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const record = error as { code?: string };
  return record.code === "EADDRINUSE";
}

function isStartupTimeoutError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const record = error as { code?: string };
  return record.code === "TEST_DAEMON_START_TIMEOUT";
}
