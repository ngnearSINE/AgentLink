import type { ToolCallDetail, McpToolIdentity } from "@agentlink/protocol/agent-types";
import { getAgentLinkToolTargetAgentId } from "@agentlink/protocol/agentlink-tool-presentation/index";
import { useSessionStore } from "@/stores/session-store";

/** Title of the agent an AgentLink tool call acts on, when this host knows it. */
export function useTargetAgentTitle(input: {
  serverId: string | undefined;
  toolName: string;
  mcp?: McpToolIdentity;
  detail: ToolCallDetail | undefined;
}): string | undefined {
  const agentId = getAgentLinkToolTargetAgentId(input.toolName, input.detail, input.mcp);
  const { serverId } = input;
  return useSessionStore((state) => {
    if (!serverId || !agentId) return undefined;
    const session = state.sessions[serverId];
    const agent = session?.agents.get(agentId) ?? session?.agentDetails.get(agentId);
    return agent?.title ?? undefined;
  });
}
