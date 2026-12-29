import { describe, expect, it } from "vitest";
import {
  buildInternalLink,
  buildInternalLinkRoute,
  isAgentLinkInternalLinkTarget,
  parseInternalLink,
  type AgentLinkInternalLinkTarget,
} from "./internal-link.js";

describe("internal AgentLink links", () => {
  it("round-trips agent, workspace, and static top-level targets", () => {
    const cases: Array<{ target: AgentLinkInternalLinkTarget; link: string; route: string }> = [
      {
        target: { kind: "agent", serverId: "server/main", agentId: "agent 123" },
        link: "agentlink://h/server%2Fmain/agent/agent%20123",
        route: "/h/server%2Fmain/agent/agent%20123",
      },
      {
        target: { kind: "workspace", serverId: "srv-1", workspaceId: "ws-42" },
        link: "agentlink://h/srv-1/workspace/ws-42",
        route: "/h/srv-1/workspace/ws-42",
      },
      {
        target: { kind: "route", route: "/settings" },
        link: "agentlink://settings",
        route: "/settings",
      },
      {
        target: { kind: "route", route: "/settings/general" },
        link: "agentlink://settings/general",
        route: "/settings/general",
      },
      {
        target: { kind: "route", route: "/settings/notifications" },
        link: "agentlink://settings/notifications",
        route: "/settings/notifications",
      },
      {
        target: { kind: "route", route: "/sessions" },
        link: "agentlink://sessions",
        route: "/sessions",
      },
      {
        target: { kind: "route", route: "/schedules" },
        link: "agentlink://schedules",
        route: "/schedules",
      },
      {
        target: { kind: "route", route: "/open-project" },
        link: "agentlink://open-project",
        route: "/open-project",
      },
      {
        target: { kind: "route", route: "/new" },
        link: "agentlink://new",
        route: "/new",
      },
    ];

    for (const entry of cases) {
      expect(buildInternalLink(entry.target)).toBe(entry.link);
      expect(buildInternalLinkRoute(entry.target)).toBe(entry.route);
      expect(parseInternalLink(entry.link)).toEqual(entry.target);
      expect(isAgentLinkInternalLinkTarget(entry.target)).toBe(true);
    }
  });

  it("normalizes uppercase scheme, host, trailing slashes, and settings section casing", () => {
    expect(parseInternalLink("AGENTLINK://SETTINGS/GENERAL/")).toEqual({
      kind: "route",
      route: "/settings/general",
    });
    expect(parseInternalLink("AGENTLINK://SESSIONS/")).toEqual({
      kind: "route",
      route: "/sessions",
    });
    expect(parseInternalLink("AGENTLINK://H/srv-1/agent/a-1")).toEqual({
      kind: "agent",
      serverId: "srv-1",
      agentId: "a-1",
    });
  });

  it("rejects Electron bundle origin, pairing links, query/hash mutations, and unknown routes", () => {
    const rejected = [
      "agentlink://app/",
      "agentlink://app/h/srv/agent/a1",
      "agentlink://app/settings",
      "agentlink://pair#offer=abc",
      "agentlink://pair#connect=abc",
      "agentlink://pair",
      "agentlink://h/srv/agent/a1?message=hello",
      "agentlink://h/srv/agent/a1#frag",
      "agentlink://h/srv/agent/a1/extra",
      "agentlink://h/srv/workspace/ws1?open=terminal:t1",
      "agentlink://h/srv/unknown/id",
      "agentlink://h/srv",
      "agentlink://settings/unknown-section",
      "agentlink://settings/general/extra",
      "agentlink://new?dir=/tmp",
      "agentlink://sessions/extra",
      "agentlink://unknown",
      "agentlink://user@settings",
      "agentlink://settings:8080",
      "https://h/srv/agent/a1",
      "agentlink://h/%E0%A4%A/agent/a1",
      "not-a-url",
    ];

    for (const candidate of rejected) {
      expect(parseInternalLink(candidate), `expected null for ${candidate}`).toBeNull();
    }
  });

  it("validates runtime target payloads with isAgentLinkInternalLinkTarget", () => {
    expect(isAgentLinkInternalLinkTarget(null)).toBe(false);
    expect(isAgentLinkInternalLinkTarget({})).toBe(false);
    expect(isAgentLinkInternalLinkTarget({ kind: "agent", serverId: "", agentId: "a" })).toBe(
      false,
    );
    expect(
      isAgentLinkInternalLinkTarget({ kind: "workspace", serverId: "s", workspaceId: " " }),
    ).toBe(false);
    expect(isAgentLinkInternalLinkTarget({ kind: "route", route: "/pair" })).toBe(false);
    expect(isAgentLinkInternalLinkTarget({ kind: "route", route: "/settings/evil" })).toBe(false);
  });
});
