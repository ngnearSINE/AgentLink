import { describe, expect, it } from "vitest";

import {
  getAgentLinkToolLeafName,
  isAgentLinkToolName,
} from "@agentlink/protocol/tool-name-normalization";

describe("isAgentLinkToolName", () => {
  it("detects Claude Code format", () => {
    expect(isAgentLinkToolName("mcp__agentlink__create_agent")).toBe(true);
    expect(isAgentLinkToolName("mcp__agentlink__list_agents")).toBe(true);
  });

  it("detects agentlink_voice variant", () => {
    expect(isAgentLinkToolName("mcp__agentlink_voice__create_agent")).toBe(true);
    expect(isAgentLinkToolName("agentlink_voice.create_agent")).toBe(true);
  });

  it("excludes speak tools", () => {
    expect(isAgentLinkToolName("mcp__agentlink_voice__speak")).toBe(false);
    expect(isAgentLinkToolName("mcp__agentlink__speak")).toBe(false);
    expect(isAgentLinkToolName("agentlink.speak")).toBe(false);
  });

  it("detects Codex dot format", () => {
    expect(isAgentLinkToolName("agentlink.create_agent")).toBe(true);
  });

  it("rejects non-agentlink tools", () => {
    expect(isAgentLinkToolName("Bash")).toBe(false);
    expect(isAgentLinkToolName("Read")).toBe(false);
    expect(isAgentLinkToolName("mcp__other_server__some_tool")).toBe(false);
  });
});

describe("getAgentLinkToolLeafName", () => {
  it("extracts leaf from Claude Code format", () => {
    expect(getAgentLinkToolLeafName("mcp__agentlink__create_agent")).toBe("create_agent");
  });

  it("extracts leaf from Codex format", () => {
    expect(getAgentLinkToolLeafName("agentlink.create_agent")).toBe("create_agent");
    expect(getAgentLinkToolLeafName("agentlink.list_agents")).toBe("list_agents");
  });

  it("returns null for non-agentlink tools", () => {
    expect(getAgentLinkToolLeafName("Bash")).toBeNull();
  });
});
