import { stripLinuxDesktopRuntimeEnv } from "./agentlink-env.js";

// Daemon configuration inputs. General provider credentials and executable/runtime
// controls remain available to managed launches and their agent processes.
export const DAEMON_SETTING_ENV_KEYS = [
  "MCP_DEBUG",
  "OPENAI_STT_BASE_URL",
  "OPENAI_TTS_BASE_URL",
  "AGENTLINK_ALLOWED_HOSTS",
  "AGENTLINK_APP_BASE_URL",
  "AGENTLINK_CORS_ORIGINS",
  "AGENTLINK_DICTATION_ENABLED",
  "AGENTLINK_DICTATION_LANGUAGE",
  "AGENTLINK_DICTATION_LOCAL_STT_MODEL",
  "AGENTLINK_DICTATION_STT_PROVIDER",
  "AGENTLINK_GIT_CONCURRENCY",
  "AGENTLINK_GIT_MAX_PROCESSES_PER_SECOND",
  "AGENTLINK_GIT_MAX_PROCESS_CONCURRENCY",
  "AGENTLINK_HOSTNAMES",
  "AGENTLINK_LISTEN",
  "AGENTLINK_LOCAL_MODELS_DIR",
  "AGENTLINK_LOG",
  "AGENTLINK_LOG_CONSOLE_FORMAT",
  "AGENTLINK_LOG_CONSOLE_LEVEL",
  "AGENTLINK_LOG_FILE_LEVEL",
  "AGENTLINK_LOG_FILE_PATH",
  "AGENTLINK_LOG_FILE_ROTATE_COUNT",
  "AGENTLINK_LOG_FILE_ROTATE_SIZE",
  "AGENTLINK_LOG_FORMAT",
  "AGENTLINK_LOG_LEVEL",
  "AGENTLINK_LOG_ROTATE_COUNT",
  "AGENTLINK_LOG_ROTATE_SIZE",
  "AGENTLINK_PASSWORD",
  "AGENTLINK_PLUGIN_REGISTRY",
  "AGENTLINK_RELAY_ENABLED",
  "AGENTLINK_RELAY_ENDPOINT",
  "AGENTLINK_RELAY_PUBLIC_ENDPOINT",
  "AGENTLINK_RELAY_PUBLIC_USE_TLS",
  "AGENTLINK_RELAY_USE_TLS",
  // COMPAT(serviceProxyRemoved): added in v0.19.0, remove after 2027-06-01.
  // Kept here so startup deprecation checks can detect and warn on legacy env vars.
  "AGENTLINK_SERVICE_PROXY_ENABLED",
  "AGENTLINK_SERVICE_PROXY_LISTEN",
  "AGENTLINK_SERVICE_PROXY_PUBLIC_BASE_URL",
  "AGENTLINK_TRUSTED_PROXIES",
  "AGENTLINK_VOICE_LANGUAGE",
  "AGENTLINK_VOICE_LLM_PROVIDER",
  "AGENTLINK_VOICE_LOCAL_STT_MODEL",
  "AGENTLINK_VOICE_LOCAL_TTS_MODEL",
  "AGENTLINK_VOICE_LOCAL_TTS_SPEAKER_ID",
  "AGENTLINK_VOICE_LOCAL_TTS_SPEED",
  "AGENTLINK_VOICE_MODE_ENABLED",
  "AGENTLINK_VOICE_STT_PROVIDER",
  "AGENTLINK_VOICE_TTS_PROVIDER",
  "AGENTLINK_VOICE_TURN_DETECTION_PROVIDER",
  "AGENTLINK_WEB_UI_DIST_DIR",
  "AGENTLINK_WEB_UI_ENABLED",
  "PORT",
  "STT_CONFIDENCE_THRESHOLD",
  "STT_MODEL",
  "TTS_MODEL",
  "TTS_VOICE",
] as const;

const CONFIG_CONTEXT_ENV_KEYS = [
  "AGENTLINK_NODE_ENV",
  "AGENTLINK_DESKTOP_MANAGED",
  "OPENAI_API_KEY",
  "OPENAI_BASE_URL",
  "OPENAI_STT_API_KEY",
  "OPENAI_TTS_API_KEY",
] as const;

export function configurationEnvironment(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(
    [...DAEMON_SETTING_ENV_KEYS, ...CONFIG_CONTEXT_ENV_KEYS].map((key) => [key, env[key]]),
  );
}

export function daemonLaunchEnvironment(input: {
  env: NodeJS.ProcessEnv;
  home: string;
  mode: "managed" | "deployment";
  desktopManaged?: boolean;
  platform?: NodeJS.Platform;
}): NodeJS.ProcessEnv {
  const env = { ...input.env };
  if (input.mode === "managed") {
    for (const key of DAEMON_SETTING_ENV_KEYS) delete env[key];
  }
  delete env.AGENTLINK_HOST;
  delete env.AGENTLINK_DESKTOP_MANAGED;
  stripLinuxDesktopRuntimeEnv(env, { platform: input.platform });
  env.AGENTLINK_HOME = input.home;
  if (input.desktopManaged) env.AGENTLINK_DESKTOP_MANAGED = "1";
  return env;
}
