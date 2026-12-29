import { describe, expect, test } from "vitest";
import type { ProviderAgentLinkToolsPolicy } from "@agentlink/protocol/provider-config";

import { isAgentLinkToolEnabled, resolveAgentLinkToolPolicy } from "./agentlink-tool-policy.js";

describe("AgentLink tool policy", () => {
  test("defaults to all AgentLink tools and resolves only the exact provider ID", () => {
    const customPolicy = {
      enabled: true,
      disabledTools: ["list_agents"],
    } satisfies ProviderAgentLinkToolsPolicy;

    expect(
      resolveAgentLinkToolPolicy("custom-claude", {
        claude: { agentLinkTools: { enabled: false } },
        "custom-claude": { agentLinkTools: customPolicy },
      }),
    ).toBe(customPolicy);
    expect(
      resolveAgentLinkToolPolicy("other-custom", { claude: { agentLinkTools: customPolicy } }),
    ).toBe(undefined);
    expect(isAgentLinkToolEnabled(undefined, "list_agents")).toBe(true);
  });

  test("applies the provider gate and sparse disabled tools without filtering speak", () => {
    expect(isAgentLinkToolEnabled({ enabled: false }, "list_agents")).toBe(false);
    expect(isAgentLinkToolEnabled({ enabled: false }, "speak")).toBe(true);
    expect(
      isAgentLinkToolEnabled({ enabled: true, disabledTools: ["list_agents"] }, "list_agents"),
    ).toBe(false);
    expect(
      isAgentLinkToolEnabled({ enabled: true, disabledTools: ["list_agents"] }, "create_agent"),
    ).toBe(true);
  });
});
