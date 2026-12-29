import type { AgentSessionConfig, McpServerConfig } from "./agent-sdk-types.js";

export const AGENTLINK_MCP_SERVER_NAME = "agentlink";
const AGENTLINK_MCP_PATHNAMES = new Set(["/_internal/mcp/agents", "/mcp/agents"]);

export function hasInternalAgentLinkMcpServer(config: AgentSessionConfig): boolean {
  const agentLinkServer = config.mcpServers?.[AGENTLINK_MCP_SERVER_NAME];
  return agentLinkServer !== undefined && isInternalAgentLinkMcpServer(agentLinkServer);
}

export function stripInternalAgentLinkMcpServer(config: AgentSessionConfig): AgentSessionConfig {
  const mcpServers = config.mcpServers;
  if (!mcpServers) {
    return config;
  }

  const agentLinkServer = mcpServers[AGENTLINK_MCP_SERVER_NAME];
  if (!agentLinkServer || !isInternalAgentLinkMcpServer(agentLinkServer)) {
    return config;
  }

  const nextMcpServers = { ...mcpServers };
  delete nextMcpServers[AGENTLINK_MCP_SERVER_NAME];

  const next = { ...config };
  if (Object.keys(nextMcpServers).length > 0) {
    next.mcpServers = nextMcpServers;
  } else {
    delete next.mcpServers;
  }
  return next;
}

export function withRuntimeAgentLinkMcpServer(params: {
  config: AgentSessionConfig;
  mcpBaseUrl: string | null;
  /**
   * Per-agent capability token authenticating the injected connection to the
   * daemon's `/_internal/mcp/agents` endpoint and binding the caller identity server-side.
   */
  mcpAuthToken: string | null;
}): AgentSessionConfig {
  const storedConfig = stripInternalAgentLinkMcpServer(params.config);
  if (!params.mcpBaseUrl || storedConfig.mcpServers?.[AGENTLINK_MCP_SERVER_NAME]) {
    return storedConfig;
  }

  return {
    ...storedConfig,
    mcpServers: {
      [AGENTLINK_MCP_SERVER_NAME]: {
        type: "http",
        url: params.mcpBaseUrl,
        ...(params.mcpAuthToken
          ? { headers: { Authorization: `Bearer ${params.mcpAuthToken}` } }
          : {}),
      },
      ...storedConfig.mcpServers,
    },
  };
}

function isInternalAgentLinkMcpServer(config: McpServerConfig): boolean {
  if (config.type !== "http" && config.type !== "sse") {
    return false;
  }

  try {
    return AGENTLINK_MCP_PATHNAMES.has(new URL(config.url).pathname);
  } catch {
    return false;
  }
}
