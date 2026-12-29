/**
 * AgentLink is a fork of Paseo, and this is the only file that still knows the old product name.
 * It lets AgentLink use what was written for Paseo: published plugins, the public plugin registry,
 * and a project's `paseo.json`. AgentLink reads those files and never writes them.
 */

/** Read when a plugin has no `agentlink-plugin.json`. */
export const LEGACY_PLUGIN_MANIFEST_FILENAME = "paseo-plugin.json";

/** Read when a project has no `agentlink.json`. */
export const LEGACY_CONFIG_FILE_NAME = "paseo.json";

const LEGACY_SDK_PACKAGE = "@getpaseo/plugin";
const LEGACY_PROTOCOL_PREFIX = "@getpaseo/protocol/";

/** Whether an import names the protocol types, which a plugin does not have to install. */
export function isProtocolTypeSpecifier(specifier: string): boolean {
  return (
    specifier.startsWith("@agentlink/protocol/") || specifier.startsWith(LEGACY_PROTOCOL_PREFIX)
  );
}

/** Whether a dependency's source uses the old plugin SDK and so needs `renameLegacyPluginSource`. */
export function usesLegacyPluginSdk(source: string): boolean {
  return source.includes(LEGACY_SDK_PACKAGE);
}

/** Renames `requirements.paseo` in a plugin manifest or registry listing. Returns other input as is. */
export function upgradeLegacyRequirements(document: unknown): unknown {
  if (!isRecord(document) || !isRecord(document.requirements)) return document;
  const { paseo, ...requirements } = document.requirements;
  if (paseo === undefined) return document;
  return { ...document, requirements: { agentlink: paseo, ...requirements } };
}

// Import specifiers name files and packages, URLs name other people's servers, and `getpaseo/…`
// names a repository. None of them moved, so they keep their names.
const MODULE_SPECIFIER = /(?<=\b(?:from|import|require)\s*\(?\s*)(?<quote>["'])[^"'\n]*\k<quote>/;
const FOREIGN_ADDRESS = /\bhttps?:\/\/[^\s"'`<>)]+|(?<![\w@/])getpaseo\/[\w./#-]+/;
const KEPT_OR_NAME = new RegExp(
  `(${MODULE_SPECIFIER.source}|${FOREIGN_ADDRESS.source})|paseo(?=[A-Z])|paseo|Paseo|PASEO`,
  "g",
);

/**
 * Rewrites the source of a plugin written for Paseo to the names its SDK has in AgentLink, such as
 * `usePaseo` to `useAgentLink`. Line numbers stay the same.
 */
export function renameLegacyPluginSource(source: string): string {
  return source.replace(KEPT_OR_NAME, (match, kept: string | undefined, _quote, offset: number) => {
    if (kept !== undefined) return renameSdkSpecifier(kept);
    if (match === "PASEO") return "AGENTLINK";
    if (match === "Paseo") return "AgentLink";
    // `dataset.paseoPlatform` is the `data-paseo-platform` attribute, so its first word stays whole.
    if (source.endsWith("dataset.", offset)) return "agentlink";
    return /[A-Z]/.test(source[offset + match.length] ?? "") ? "agentLink" : "agentlink";
  });
}

function renameSdkSpecifier(kept: string): string {
  const quote = kept[0];
  if (quote !== '"' && quote !== "'") return kept;
  const specifier = kept.slice(1, -1);
  if (specifier !== LEGACY_SDK_PACKAGE && !specifier.startsWith(`${LEGACY_SDK_PACKAGE}/`)) {
    return kept;
  }
  return `${quote}@agentlink/plugin${specifier.slice(LEGACY_SDK_PACKAGE.length)}${quote}`;
}

/** Adds the `PASEO_*` name of every `AGENTLINK_*` variable that project scripts can read. */
export function withLegacyScriptEnv<T extends Record<string, string>>(env: T): T {
  const legacy: Record<string, string> = {};
  for (const [name, value] of Object.entries(env)) {
    if (name.startsWith("AGENTLINK_")) legacy[name.replace("AGENTLINK_", "PASEO_")] = value;
  }
  return { ...legacy, ...env };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
