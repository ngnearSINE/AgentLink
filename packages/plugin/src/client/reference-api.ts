import type {
  AgentLinkApi,
  AgentLinkAgent,
  AgentLinkAgentHandle,
  AgentLinkWorkspace,
  AgentLinkWorkspaceHandle,
  AgentLinkWorkspaceCreateOptions,
} from "@agentlink/client";
import type { AgentLinkTerminal, AgentLinkTerminalHandle } from "@agentlink/client";
import type { PluginProjectSnapshot } from "../contracts.js";
import type { AgentRef, ProjectRef, TerminalRef, WorkspaceRef } from "../refs.js";
import type { PluginSidebarViewProps } from "./contracts.js";

export interface PluginProjectHandle {
  readonly ref: ProjectRef;
  open(): void;
  createWorkspace(
    input?: Omit<AgentLinkWorkspaceCreateOptions, "source"> & {
      source?: AgentLinkWorkspaceCreateOptions["source"];
    },
  ): Promise<AgentLinkWorkspaceHandle>;
}
export interface PluginTerminalHandle extends AgentLinkTerminalHandle {
  focus(): void;
}
export interface PluginAgentLinkApi extends AgentLinkApi {
  workspaces: Omit<AgentLinkApi["workspaces"], "ref"> & {
    ref(workspace: string | AgentLinkWorkspace | WorkspaceRef): AgentLinkWorkspaceHandle;
  };
  agents: Omit<AgentLinkApi["agents"], "ref"> & {
    ref(agent: string | AgentLinkAgent | AgentRef): AgentLinkAgentHandle;
  };
  projects: AgentLinkApi["projects"] & { ref(project: ProjectRef): PluginProjectHandle };
  terminals: Omit<AgentLinkApi["terminals"], "ref"> & {
    ref(terminal: TerminalRef): PluginTerminalHandle;
    ref(terminal: string | AgentLinkTerminal): AgentLinkTerminalHandle;
  };
}

/** Host adapter; the installation retains its single API identity across every surface. */
export function createPluginReferenceApi(input: {
  agentlink: AgentLinkApi;
  resolveHost(hostId: string): AgentLinkApi;
  readProject(ref: ProjectRef): PluginProjectSnapshot | null;
  navigation: PluginSidebarViewProps["navigation"];
}): PluginAgentLinkApi {
  const { agentlink } = input;
  const workspaceRef = agentlink.workspaces.ref;
  const agentRef = agentlink.agents.ref;
  const terminalRef = agentlink.terminals.ref;
  function refWorkspace(workspace: string | AgentLinkWorkspace | WorkspaceRef) {
    if (typeof workspace !== "string" && "hostId" in workspace)
      return input.resolveHost(workspace.hostId).workspaces.ref(workspace.id);
    return workspaceRef(workspace);
  }
  function refAgent(agent: string | AgentLinkAgent | AgentRef) {
    if (typeof agent !== "string" && "hostId" in agent)
      return input.resolveHost(agent.hostId).agents.ref(agent.id);
    return agentRef(agent);
  }
  function terminal(ref: TerminalRef): PluginTerminalHandle;
  function terminal(ref: string | AgentLinkTerminal): AgentLinkTerminalHandle;
  function terminal(ref: TerminalRef | string | AgentLinkTerminal): AgentLinkTerminalHandle {
    if (typeof ref !== "string" && "hostId" in ref) {
      const handle = input.resolveHost(ref.hostId).terminals.ref(ref.id);
      return Object.assign(handle, { focus: () => input.navigation.openTerminal(ref) });
    }
    return terminalRef(ref);
  }
  function project(ref: ProjectRef): PluginProjectHandle {
    return {
      ref,
      open: () => input.navigation.openProject(ref),
      async createWorkspace(options = {}) {
        const snapshot = input.readProject(ref);
        if (!snapshot) throw new Error("Project is no longer available");
        const source = options.source ?? { kind: "directory", path: snapshot.rootPath };
        return input.resolveHost(ref.hostId).workspaces.create({ ...options, source });
      },
    };
  }
  return Object.assign(agentlink, {
    workspaces: Object.assign(agentlink.workspaces, { ref: refWorkspace }),
    agents: Object.assign(agentlink.agents, { ref: refAgent }),
    projects: Object.assign(agentlink.projects, { ref: project }),
    terminals: Object.assign(agentlink.terminals, { ref: terminal }),
  });
}
