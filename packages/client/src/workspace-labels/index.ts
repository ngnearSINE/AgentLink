import type { SessionOutboundMessage } from "@agentlink/protocol/messages";
import type {
  WorkspaceLabelColor,
  WorkspaceLabelDefinition,
} from "@agentlink/protocol/workspace-labels";
import type { DaemonClient } from "../daemon-client.js";
import type { Own, OwnedResource } from "../connection/index.js";
import { followSubscription, type FollowedSubscription } from "../followed-subscription/index.js";
import { requireHostFeature } from "../host-features/index.js";
import { toRequestOptions, type AgentLinkRequestOptions } from "../request-options/index.js";

export type AgentLinkWorkspaceLabelColor = WorkspaceLabelColor;
export type AgentLinkWorkspaceLabel = WorkspaceLabelDefinition;
export type AgentLinkWorkspaceLabelsSubscription = FollowedSubscription;

export type AgentLinkWorkspaceLabelUpdate =
  | {
      readonly type: "upsert";
      readonly label: AgentLinkWorkspaceLabel;
      /** Set when the label was renamed. */
      readonly previousName?: string;
    }
  | { readonly type: "remove"; readonly name: string }
  /** Live delivery resumed after a reconnect; `labels` is the fresh full catalog. */
  | { readonly type: "subscription_restored"; readonly labels: readonly AgentLinkWorkspaceLabel[] }
  /** The subscription failed and was released. */
  | { readonly type: "error"; readonly error: string };

export interface AgentLinkWorkspaceLabelActions {
  list(options?: AgentLinkRequestOptions): Promise<{ labels: AgentLinkWorkspaceLabel[] }>;
  /** Renames or recolors a label everywhere it is used. */
  update(
    input: AgentLinkRequestOptions & {
      name: string;
      newName?: string;
      color?: AgentLinkWorkspaceLabelColor;
    },
  ): Promise<{ label: AgentLinkWorkspaceLabel; affectedWorkspaceCount: number }>;
  inspectDelete(
    name: string,
    options?: AgentLinkRequestOptions,
  ): Promise<{ affectedWorkspaceCount: number }>;
  delete(
    name: string,
    options?: AgentLinkRequestOptions,
  ): Promise<{ affectedWorkspaceCount: number }>;
  /**
   * Delivers catalog changes, not the current catalog. Await `ready` before `list()` so no change
   * falls between them.
   */
  subscribe(
    listener: (update: AgentLinkWorkspaceLabelUpdate) => void,
  ): AgentLinkWorkspaceLabelsSubscription;
}

export function createWorkspaceLabelActions(input: {
  client: DaemonClient;
  own: Own;
}): AgentLinkWorkspaceLabelActions {
  const { client, own } = input;
  return {
    list: async (options) => {
      requireWorkspaceLabels(client);
      const { labels } = await client.listWorkspaceLabels(toRequestOptions(options));
      return { labels };
    },
    update: async ({ name, newName, color, ...options }) => {
      requireWorkspaceLabels(client);
      const { label, affectedWorkspaceCount } = await client.updateWorkspaceLabel({
        name,
        newName,
        color,
        ...toRequestOptions(options),
      });
      return { label, affectedWorkspaceCount };
    },
    inspectDelete: async (name, options) => {
      requireWorkspaceLabels(client);
      const { affectedWorkspaceCount } = await client.inspectWorkspaceLabelDelete({
        name,
        ...toRequestOptions(options),
      });
      return { affectedWorkspaceCount };
    },
    delete: async (name, options) => {
      requireWorkspaceLabels(client);
      const { affectedWorkspaceCount } = await client.deleteWorkspaceLabel({
        name,
        ...toRequestOptions(options),
      });
      return { affectedWorkspaceCount };
    },
    subscribe: (listener) => {
      requireWorkspaceLabels(client);
      return own(() => subscribe(client, listener));
    },
  };
}

/** The host keeps an existing label's color, so `color` applies only to a name new to its catalog. */
export async function assignWorkspaceLabel(input: {
  client: DaemonClient;
  workspaceId: string;
  name: string;
  assigned: boolean;
  color?: AgentLinkWorkspaceLabelColor;
}): Promise<{ labels: string[] }> {
  const { client, workspaceId, name, assigned, color = "violet" } = input;
  requireWorkspaceLabels(client);
  const result = await client.setWorkspaceLabel({
    workspaceId,
    label: { name, color },
    assigned,
  });
  return { labels: result.workspaceLabels };
}

function requireWorkspaceLabels(client: DaemonClient): void {
  // COMPAT(workspaceLabels): added in v0.5.0, remove gate after 2027-08-14.
  requireHostFeature(client, "workspaceLabels", "Update the host to use workspace labels.");
}

function subscribe(
  client: DaemonClient,
  listener: (update: AgentLinkWorkspaceLabelUpdate) => void,
): OwnedResource<AgentLinkWorkspaceLabelsSubscription> {
  return followSubscription<
    { labels: readonly AgentLinkWorkspaceLabel[] },
    AgentLinkWorkspaceLabelUpdate
  >({
    observation: client.observeWorkspaceLabels(),
    events: {
      restored: ({ labels }) => ({ type: "subscription_restored", labels }),
      update: (message) =>
        message.type === "workspace.label.update" ? toLabelUpdate(message.payload) : null,
      failed: (error) => ({ type: "error", error }),
    },
    handler: listener,
    reportError: (error) => console.error("Workspace label subscription failed", error),
  });
}

function toLabelUpdate(
  change: Extract<SessionOutboundMessage, { type: "workspace.label.update" }>["payload"],
): AgentLinkWorkspaceLabelUpdate {
  if (change.kind === "remove") return { type: "remove", name: change.name };
  const { label, previousName } = change;
  return previousName === undefined
    ? { type: "upsert", label }
    : { type: "upsert", label, previousName };
}
