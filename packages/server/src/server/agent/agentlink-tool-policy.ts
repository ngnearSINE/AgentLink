import type { ProviderAgentLinkToolsPolicy } from "@agentlink/protocol/provider-config";
import type { BuiltInToolGroup } from "@agentlink/protocol/tool-groups";

import type { ResolvedDaemonToolsConfig } from "../tools-config.js";
import {
  BUILTIN_TOOL_METADATA,
  isBuiltInToolGroup,
  isToolAllowedInScope,
  type BuiltInToolName,
} from "./tools/tool-metadata.js";

interface ProviderAgentLinkToolSettings {
  agentLinkTools?: ProviderAgentLinkToolsPolicy;
}

export function resolveAgentLinkToolPolicy(
  providerId: string,
  providerSettings: Readonly<Record<string, ProviderAgentLinkToolSettings>> | undefined,
): ProviderAgentLinkToolsPolicy | undefined {
  return providerSettings?.[providerId]?.agentLinkTools;
}

export function isAgentLinkToolEnabled(
  policy: ProviderAgentLinkToolsPolicy | undefined,
  toolName: string,
): boolean {
  if (toolName === "speak") {
    return true;
  }
  if (!isAgentLinkToolPolicyEnabled(policy)) {
    return false;
  }
  return !policy?.disabledTools?.includes(toolName);
}

export function isAgentLinkToolPolicyEnabled(
  policy: ProviderAgentLinkToolsPolicy | undefined,
): boolean {
  return policy?.enabled !== false;
}

/**
 * Whether a catalog carries a built-in tool. Tool registration and the default system prompt both
 * ask here, so the prompt cannot name a tool group the catalog left out.
 */
export function offersBuiltinTool(
  name: BuiltInToolName,
  catalog: {
    scope: "agent" | "top-level";
    toolsConfig: ResolvedDaemonToolsConfig;
    policy: ProviderAgentLinkToolsPolicy | undefined;
  },
): boolean {
  const { scope, toolsConfig, policy } = catalog;
  const metadata = BUILTIN_TOOL_METADATA[name];
  if (!isToolAllowedInScope(metadata.scope, scope)) return false;
  // Voice mode delivers `speak` on its own, whether or not agent tools are enabled.
  if (scope === "agent" && !toolsConfig.enabled && metadata.group !== "voice") return false;
  if (isBuiltInToolGroup(metadata.group) && !toolsConfig.groups[metadata.group]) return false;
  return isAgentLinkToolEnabled(policy, name);
}

/** Whether an agent's catalog carries at least one of the group's tools. */
export function offersAnyAgentToolInGroup(
  group: BuiltInToolGroup,
  catalog: {
    toolsConfig: ResolvedDaemonToolsConfig;
    policy: ProviderAgentLinkToolsPolicy | undefined;
  },
): boolean {
  return (Object.keys(BUILTIN_TOOL_METADATA) as BuiltInToolName[]).some(
    (name) =>
      BUILTIN_TOOL_METADATA[name].group === group &&
      offersBuiltinTool(name, { scope: "agent", ...catalog }),
  );
}
