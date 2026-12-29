import type {
  ProjectListRequestMessage,
  ProjectListResponseMessage,
  ProjectRemoveBlockedWorkspace,
  SessionOutboundMessage,
  WorkspaceProjectDescriptorPayload,
} from "@agentlink/protocol/messages";
// The core module, not `daemon-client.js`: that one carries the strict codec, which lean entry
// points must not load.
import { ProjectRemoveBlockedError, type DaemonClientCore } from "../daemon-client-core.js";
import { requireHostFeature } from "../host-features/index.js";
import { toRequestOptions, type AgentLinkRequestOptions } from "../request-options/index.js";

export type AgentLinkProject = WorkspaceProjectDescriptorPayload;
export type AgentLinkProjectListOptions = Omit<ProjectListRequestMessage, "type" | "requestId"> & {
  requestId?: string;
};
export type AgentLinkProjectListResult = ProjectListResponseMessage["payload"];
export type AgentLinkProjectUpdate = Extract<
  SessionOutboundMessage,
  { type: "project.update" }
>["payload"];
export type AgentLinkProjectUpdateHandler = (update: AgentLinkProjectUpdate) => void;

/** A workspace that stopped a project removal, and what archiving it would destroy or interrupt. */
export type AgentLinkProjectRemoveBlockedWorkspace = ProjectRemoveBlockedWorkspace;

export interface AgentLinkProjectRemoveOptions extends AgentLinkRequestOptions {
  /** Remove even when AgentLink or a plugin warns. Plugin checks do not run. */
  force?: boolean;
}

export type AgentLinkProjectRemoveResult =
  | { readonly status: "removed"; readonly removedWorkspaceIds: string[] }
  | {
      /** The project was kept. */
      readonly status: "blocked";
      readonly blocked: AgentLinkProjectRemoveBlockedWorkspace[];
      /** Usually empty. A warning raised during the removal leaves some already archived. */
      readonly removedWorkspaceIds: string[];
    };

export interface AgentLinkProjectActions {
  list(options?: AgentLinkProjectListOptions): Promise<AgentLinkProjectListResult>;
  subscribe(handler: AgentLinkProjectUpdateHandler): () => void;
  /** Registers a directory on the host as a project. */
  add(cwd: string, options?: AgentLinkRequestOptions): Promise<AgentLinkProject>;
  /** `null` returns to the name AgentLink derives. */
  rename(
    projectId: string,
    customName: string | null,
    options?: AgentLinkRequestOptions,
  ): Promise<{ customName: string | null }>;
  /**
   * Removes the project and archives its workspaces. Resolves to `blocked` when AgentLink or a plugin
   * warns about a workspace. Waits without a deadline unless `timeoutMs` is set.
   */
  remove(
    projectId: string,
    options?: AgentLinkProjectRemoveOptions,
  ): Promise<AgentLinkProjectRemoveResult>;
}

/** @package */
export function createProjectActions(input: {
  client: DaemonClientCore;
  subscribeEvent: (
    event: "project.update",
    update: (message: SessionOutboundMessage) => void,
  ) => () => void;
}): AgentLinkProjectActions {
  const { client, subscribeEvent } = input;
  return {
    list: (options) => client.listProjects(options),
    subscribe: (handler) =>
      subscribeEvent("project.update", (message) => {
        if (message.type === "project.update") handler(message.payload);
      }),
    add: async (cwd, options) => {
      // COMPAT(projectAdd): added in v0.1.97, drop the gate when floor >= v0.1.97.
      requireHostFeature(client, "projectAdd", "Update the host to add projects.");
      const { requestId, timeout } = toRequestOptions(options);
      const { project } = await client.addProject(cwd, requestId, timeout);
      return project;
    },
    rename: async (projectId, customName, options) => {
      const { requestId, timeout } = toRequestOptions(options);
      return client.renameProject(projectId, customName, requestId, timeout);
    },
    remove: async (projectId, options) => {
      // COMPAT(projectRemove): added in v0.1.97, drop the gate when floor >= v0.1.97.
      requireHostFeature(client, "projectRemove", "Update the host to remove projects.");
      try {
        const { removedWorkspaceIds } = await client.removeProject(projectId, {
          ...toRequestOptions(options),
          force: options?.force,
        });
        return { status: "removed", removedWorkspaceIds };
      } catch (error) {
        // Warnings are an answer, as in `workspaces.archive()`. Plugins cannot name the class.
        if (error instanceof ProjectRemoveBlockedError) {
          const { blocked, removedWorkspaceIds } = error;
          return { status: "blocked", blocked, removedWorkspaceIds };
        }
        throw error;
      }
    },
  };
}
