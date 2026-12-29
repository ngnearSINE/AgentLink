import type { McpToolIdentity, ToolCallDetail } from "../agent-types.js";
import { parseProviderModel, type ProviderModelReference } from "../provider-model.js";
import { getAgentLinkToolLeafName, isAgentLinkToolName } from "../tool-name-normalization.js";
import {
  getAgentLinkToolEntry,
  AGENTLINK_TOOL_CATALOG,
  type AgentLinkToolName,
} from "./catalog.js";
import { toSummaryText } from "./summary-text.js";

export { legacyAgentNotificationToolCall } from "./agent-message.js";
export {
  buildAgentLinkToolDetailSections,
  type AgentLinkToolDetailField,
  type AgentLinkToolDetailSection,
} from "./detail-sections.js";
export { MAX_SUMMARY_CHARS } from "./summary-text.js";
export type { AgentLinkToolName };

export interface AgentLinkToolDisplayInput {
  toolName: string;
  mcp?: McpToolIdentity;
  detail: ToolCallDetail;
  /** Title of the agent named by the call's `agentId`, when the caller knows it. */
  targetAgentTitle?: string;
}

export interface AgentLinkToolDisplay {
  displayName: string;
  summary?: string;
}

export const AGENTLINK_TOOL_NAMES = Object.keys(
  AGENTLINK_TOOL_CATALOG,
) as readonly AgentLinkToolName[];

/** Returns null for tools outside the AgentLink namespace. */
export function buildAgentLinkToolDisplay(
  input: AgentLinkToolDisplayInput,
): AgentLinkToolDisplay | null {
  // Canonical details own internal lifecycle rows such as worktree setup.
  if (input.detail.type !== "unknown") return null;
  const leafName = agentLinkLeafName(input.toolName, input.mcp);
  if (!leafName) return null;
  const entry = getAgentLinkToolEntry(leafName);
  if (!entry) return { displayName: humanizeLeafName(leafName) };

  const toolInput = readToolInput(input.detail);
  const targetAgent = input.targetAgentTitle ?? readString(toolInput.agentId);
  const summary = formatContext(entry.context?.(toolInput, targetAgent));
  return { displayName: entry.label, ...(summary ? { summary } : {}) };
}

/** A semantic action label for summaries, sharing the tool presentation catalog. */
export function getAgentLinkToolActionLabel(
  toolName: string,
  mcp?: McpToolIdentity,
): string | null {
  const leafName = agentLinkLeafName(toolName, mcp);
  if (!leafName) return null;
  return getAgentLinkToolEntry(leafName)?.completedLabel ?? humanizeLeafName(leafName);
}

/** The agent an AgentLink call acts on, so callers can resolve its title. */
export function getAgentLinkToolTargetAgentId(
  toolName: string,
  detail: ToolCallDetail | undefined,
  mcp?: McpToolIdentity,
): string | null {
  if (!detail || !agentLinkLeafName(toolName, mcp)) return null;
  return readString(readToolInput(detail).agentId) ?? null;
}

export interface AgentLinkToolAgentModel extends ProviderModelReference {
  /** The host the agent runs on. Null when it is the calling agent's own. */
  serverId: string | null;
}

/** The provider and model a call creates an agent with, so callers can resolve their names. */
export function getAgentLinkToolCreatedAgentModel(
  toolName: string,
  detail: ToolCallDetail | undefined,
  mcp?: McpToolIdentity,
): AgentLinkToolAgentModel | null {
  if (!detail || agentLinkLeafName(toolName, mcp) !== "create_agent") return null;
  const toolInput = readToolInput(detail);
  const agentModel = parseProviderModel(readString(toolInput.provider) ?? "");
  return agentModel && { ...agentModel, serverId: readString(toolInput.serverId) ?? null };
}

function agentLinkLeafName(toolName: string, mcp: McpToolIdentity | undefined): string | null {
  if (isAgentLinkToolName(toolName, mcp)) return getAgentLinkToolLeafName(toolName, mcp);
  if (mcp) return null;
  const normalized = toolName.trim().toLowerCase();
  return normalized.startsWith("agentlink_") && !normalized.startsWith("agentlink__")
    ? normalized.slice("agentlink_".length)
    : null;
}

function readToolInput(detail: ToolCallDetail): Readonly<Record<string, unknown>> {
  if (detail.type !== "unknown") return {};
  const value = detail.input;
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function readString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function formatContext(value: unknown): string | undefined {
  if (typeof value === "string") return toSummaryText(value);
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) {
    const [first, ...rest] = value;
    const head = typeof first === "string" ? toSummaryText(first) : undefined;
    if (!head) return undefined;
    return rest.length > 0 ? `${head} +${rest.length}` : head;
  }
  return undefined;
}

function humanizeLeafName(leafName: string): string {
  const sentence = leafName
    .replace(/[._-]+/g, " ")
    .trim()
    .toLowerCase();
  return `${sentence[0]?.toUpperCase() ?? ""}${sentence.slice(1)}`;
}
