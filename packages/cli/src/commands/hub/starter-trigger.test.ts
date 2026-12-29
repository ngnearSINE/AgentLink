import { describe, expect, it } from "vitest";
import { availableStarterTriggerConnections } from "./starter-trigger.js";

describe("starter trigger connections", () => {
  it("returns only concrete connections that can back the generated trigger", () => {
    expect(
      availableStarterTriggerConnections(
        {
          github: [
            {
              slug: "github-agentlink",
              accountLogin: "ngnearSINE",
              accountType: "Organization",
              repositories: ["ngnearSINE/AgentLink"],
            },
          ],
          slack: [{ slug: "agentlink", teamName: "AgentLink" }],
          discord: [{ slug: "agentlink-discord", guildName: "AgentLink Discord" }],
          daemons: [],
          linear: [],
        },
        "ngnearSINE/AgentLink",
      ),
    ).toEqual([
      {
        id: "github:ngnearSINE/AgentLink",
        label: "GitHub — ngnearSINE/AgentLink",
        provider: "github",
        filters: { connection: "github-agentlink", repo: "ngnearSINE/AgentLink" },
      },
      {
        id: "slack:agentlink",
        label: "Slack — AgentLink",
        provider: "slack",
        filters: { connection: "agentlink" },
      },
      {
        id: "discord:agentlink-discord",
        label: "Discord — AgentLink Discord",
        provider: "discord",
        filters: { connection: "agentlink-discord" },
      },
    ]);
  });

  it("does not offer GitHub when the current repository is not connected", () => {
    expect(
      availableStarterTriggerConnections(
        {
          github: [
            {
              slug: "github-agentlink",
              accountLogin: "ngnearSINE",
              accountType: "Organization",
              repositories: ["getpaseo/hub"],
            },
          ],
          slack: [],
          discord: [],
          daemons: [],
          linear: [],
        },
        "ngnearSINE/AgentLink",
      ),
    ).toEqual([]);
  });
});
