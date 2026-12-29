import type { z } from "zod";
import type { BuiltInToolGroup, DaemonPermission } from "@agentlink/protocol/messages";
import type { ProviderAgentLinkToolsPolicy } from "@agentlink/protocol/provider-config";

export type AgentLinkToolGroup = BuiltInToolGroup | "voice" | "plugin";
export type AgentLinkToolScope = "agent" | "top-level" | "both";

export class AgentLinkToolInputError extends Error {
  readonly status = 400;

  constructor(
    message: string,
    readonly issues?: z.ZodError["issues"],
  ) {
    super(message);
    this.name = "AgentLinkToolInputError";
  }
}

export interface AgentLinkToolExecutionContext {
  signal?: AbortSignal;
  sendUpdate?: (update: AgentLinkToolResult) => void;
  /** Tells the caller the tool is still working. Absent when the caller did not ask for progress. */
  notifyProgress?: () => void;
}

export interface AgentLinkToolResult {
  content: Array<{ type: string; text?: string; [key: string]: unknown }>;
  structuredContent?: unknown;
  isError?: boolean;
}

export type AgentLinkToolOutputSchema = z.ZodRawShape | z.ZodType<Record<string, unknown>>;

export interface AgentLinkToolInlineImageOutput {
  /** Schema advertised to hosts whose script runtime reads only structuredContent. */
  outputSchema: AgentLinkToolOutputSchema;
  /** Returns structuredContent with image content block(s) projected; cannot alter content or isError. */
  projectStructuredContent(input: {
    readonly content: ReadonlyArray<AgentLinkToolResult["content"][number]>;
    readonly structuredContent: unknown;
  }): unknown;
}

export interface AgentLinkToolConfig {
  title?: string;
  description?: string;
  inputSchema?: z.ZodRawShape | z.ZodType;
  outputSchema?: AgentLinkToolOutputSchema;
  inlineImageOutput?: AgentLinkToolInlineImageOutput;
}

export interface AgentLinkToolDefinition extends AgentLinkToolConfig {
  name: string;
  description: string;
  group: AgentLinkToolGroup;
  scope: AgentLinkToolScope;
  permission: DaemonPermission;
  handler: (input: unknown, context: AgentLinkToolExecutionContext) => Promise<AgentLinkToolResult>;
}

export interface AgentLinkToolCatalog {
  tools: ReadonlyMap<string, AgentLinkToolDefinition>;
  getTool(name: string): AgentLinkToolDefinition | undefined;
  executeTool(
    name: string,
    input: unknown,
    context?: AgentLinkToolExecutionContext,
  ): Promise<AgentLinkToolResult>;
}

export interface AgentLinkToolRuntimeContext {
  callerAgentId?: string;
  agentLinkToolPolicy?: ProviderAgentLinkToolsPolicy;
  enableVoiceTools?: boolean;
  voiceOnly?: boolean;
}

export type AgentLinkToolCatalogFactory = (
  context: AgentLinkToolRuntimeContext,
) => AgentLinkToolCatalog | Promise<AgentLinkToolCatalog>;
