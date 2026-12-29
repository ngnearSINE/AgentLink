import { rm } from "node:fs/promises";
import { createIsolatedTestDaemonEnv } from "../../../server/src/test-utils/isolated-daemon-env.mjs";

/** What every test daemon runs with: no relay, and speech off unless the shell turns it on. */
export const TEST_DAEMON_ENV_DEFAULTS: Record<string, string> = {
  AGENTLINK_RELAY_ENABLED: "false",
  AGENTLINK_LOCAL_SPEECH_AUTO_DOWNLOAD: process.env.AGENTLINK_LOCAL_SPEECH_AUTO_DOWNLOAD ?? "0",
  AGENTLINK_DICTATION_ENABLED: process.env.AGENTLINK_DICTATION_ENABLED ?? "0",
  AGENTLINK_VOICE_MODE_ENABLED: process.env.AGENTLINK_VOICE_MODE_ENABLED ?? "0",
};

/** `base` without inherited daemon settings, so a child only gets what a test passes. */
export function envWithoutAgentLink(base: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(base).filter(([key]) => !key.startsWith("AGENTLINK_")));
}

/** Environment for a daemon process that owns `agentLinkHome`. */
export function isolatedDaemonEnv(input: {
  agentLinkHome: string;
  listen: string;
}): NodeJS.ProcessEnv {
  return {
    ...createIsolatedTestDaemonEnv(envWithoutAgentLink(), input.agentLinkHome),
    ...TEST_DAEMON_ENV_DEFAULTS,
    AGENTLINK_HOME: input.agentLinkHome,
    AGENTLINK_LISTEN: input.listen,
    CI: "true",
  };
}

/**
 * Removes a daemon's home. A provider CLI probed by that daemon can still be unpacking into it
 * after the daemon exits, so a directory that refills is retried.
 */
export async function removeDaemonHome(agentLinkHome: string): Promise<void> {
  await rm(agentLinkHome, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
