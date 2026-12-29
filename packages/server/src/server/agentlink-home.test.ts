import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";

import { resolveAgentLinkHome } from "./agentlink-home.js";
describe("resolveAgentLinkHome", () => {
  test.each([
    ["unset", {}],
    ["empty", { AGENTLINK_HOME: "" }],
    ["whitespace", { AGENTLINK_HOME: " \t\n " }],
  ])("uses the default home when AGENTLINK_HOME is %s", (_label, env) => {
    expect(resolveAgentLinkHome(env)).toBe(path.join(homedir(), ".agentlink"));
  });

  test("resolves an explicit relative AGENTLINK_HOME against the working directory", () => {
    expect(resolveAgentLinkHome({ AGENTLINK_HOME: "." })).toBe(process.cwd());
  });

  test("resolves AGENTLINK_HOME without creating it", () => {
    const parent = mkdtempSync(path.join(tmpdir(), "agentlink-home-parent-"));
    const agentLinkHome = path.join(parent, "home");
    try {
      expect(resolveAgentLinkHome({ AGENTLINK_HOME: agentLinkHome })).toBe(agentLinkHome);
      expect(existsSync(agentLinkHome)).toBe(false);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });
});
