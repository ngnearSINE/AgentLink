import { describe, expect, test } from "vitest";

import { MutableDaemonConfigPatchSchema, MutableDaemonConfigSchema } from "./messages.js";
import { ProviderOverrideSchema, ProviderAgentLinkToolsPolicySchema } from "./provider-config.js";

describe("provider AgentLink-tool policy", () => {
  test("accepts arbitrary tool IDs and leaves an empty policy enabled by default", () => {
    expect(
      ProviderAgentLinkToolsPolicySchema.parse({
        disabledTools: ["future_tool", "browser_future_tool"],
      }),
    ).toEqual({
      disabledTools: ["future_tool", "browser_future_tool"],
    });
    expect(ProviderAgentLinkToolsPolicySchema.parse({})).toEqual({});
    expect(ProviderOverrideSchema.parse({}).agentLinkTools).toBeUndefined();
  });

  test("accepts agentLinkTools on persisted provider overrides", () => {
    expect(
      ProviderOverrideSchema.parse({
        extends: "claude",
        agentLinkTools: {
          enabled: false,
          disabledTools: ["create_workspace"],
        },
      }).agentLinkTools,
    ).toEqual({
      enabled: false,
      disabledTools: ["create_workspace"],
    });
  });

  test("accepts agentLinkTools when reading and patching mutable daemon providers", () => {
    expect(
      MutableDaemonConfigSchema.parse({
        mcp: { injectIntoAgents: true },
        providers: {
          codex: {
            agentLinkTools: { enabled: false, disabledTools: ["future_tool"] },
          },
        },
      }).providers.codex?.agentLinkTools,
    ).toEqual({
      enabled: false,
      disabledTools: ["future_tool"],
    });

    expect(
      MutableDaemonConfigPatchSchema.parse({
        providers: {
          codex: {
            agentLinkTools: { disabledTools: ["browser_future_tool"] },
          },
        },
      }).providers?.codex?.agentLinkTools,
    ).toEqual({ disabledTools: ["browser_future_tool"] });
  });
});
