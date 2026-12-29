import type { PluginAgentLinkApi } from "./reference-api.js";
import { createContext, useContext, type ReactNode } from "react";

const AgentLinkApiContext = createContext<PluginAgentLinkApi | null>(null);

export function useAgentLinkContextValue(): PluginAgentLinkApi | null {
  return useContext(AgentLinkApiContext);
}

export function AgentLinkApiProvider({
  children,
  agentlink,
}: {
  children: ReactNode;
  agentlink: PluginAgentLinkApi;
}) {
  return <AgentLinkApiContext.Provider value={agentlink}>{children}</AgentLinkApiContext.Provider>;
}

export function useAgentLink(): PluginAgentLinkApi {
  const agentlink = useAgentLinkContextValue();
  if (!agentlink) throw new Error("useAgentLink must run inside a contributed plugin surface");
  return agentlink;
}
