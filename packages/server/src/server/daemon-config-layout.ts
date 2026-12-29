import path from "node:path";

/** Default local daemon port and listen address when config.json omits `daemon.listen`. */
export const DEFAULT_DAEMON_PORT = 6797;
export const DEFAULT_DAEMON_LISTEN = `127.0.0.1:${DEFAULT_DAEMON_PORT}`;

export const DAEMON_CONFIG_FILENAME = "config.json";
export const DEFAULT_DAEMON_LOG_FILENAME = "daemon.log";

export function getDaemonConfigPath(agentLinkHome: string): string {
  return path.join(agentLinkHome, DAEMON_CONFIG_FILENAME);
}

export function getDefaultDaemonLogPath(agentLinkHome: string): string {
  return path.join(agentLinkHome, DEFAULT_DAEMON_LOG_FILENAME);
}

/** Resolve the daemon log path from config.log.file.path, defaulting to `<home>/daemon.log`. */
export function resolveDaemonLogPath(
  agentLinkHome: string,
  configuredPath?: string | null,
): string {
  if (typeof configuredPath === "string" && configuredPath.length > 0) {
    return path.isAbsolute(configuredPath)
      ? configuredPath
      : path.resolve(agentLinkHome, configuredPath);
  }
  return getDefaultDaemonLogPath(agentLinkHome);
}

/** Editors such as Windows Notepad save UTF-8 with a byte order mark, which JSON.parse rejects. */
export function parseConfigText(raw: string): unknown {
  return JSON.parse(raw.replace(/^\uFEFF/, ""));
}
