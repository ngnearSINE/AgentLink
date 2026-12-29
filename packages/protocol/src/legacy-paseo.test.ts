import { describe, expect, it } from "vitest";
import {
  isProtocolTypeSpecifier,
  renameLegacyPluginSource,
  upgradeLegacyRequirements,
  usesLegacyPluginSdk,
  withLegacyScriptEnv,
} from "./legacy-paseo.js";

describe("plugin source written for Paseo", () => {
  it.each([
    [
      'import { usePaseo } from "@getpaseo/plugin/client";',
      'import { useAgentLink } from "@agentlink/plugin/client";',
    ],
    [
      "import{definePlugin}from'@getpaseo/plugin/server'",
      "import{definePlugin}from'@agentlink/plugin/server'",
    ],
    ['const sdk = require("@getpaseo/plugin");', 'const sdk = require("@agentlink/plugin");'],
    [
      "export default ({ paseo }: PaseoContext) => paseo.agents;",
      "export default ({ agentlink }: AgentLinkContext) => agentlink.agents;",
    ],
    ["paseoVersion ?? process.env.PASEO_HOME", "agentLinkVersion ?? process.env.AGENTLINK_HOME"],
  ])("renames %s", (before, after) => {
    expect(renameLegacyPluginSource(before)).toBe(after);
  });

  it("keeps a dataset key and its attribute the same name", () => {
    const page = "document.documentElement.dataset.paseoPlatform; [data-paseo-platform=ios]";
    expect(renameLegacyPluginSource(page)).toBe(
      "document.documentElement.dataset.agentlinkPlatform; [data-agentlink-platform=ios]",
    );
  });

  it.each([
    'import { chip } from "./paseo-chip";',
    'import type { Agent } from "@getpaseo/protocol/messages";',
    'import helper from "paseo-plugin-helper";',
    'const page = "https://github.com/someone/paseo-tools";',
    'const repository = "getpaseo/plugins";',
  ])("keeps the names of files, packages and addresses in %s", (source) => {
    expect(renameLegacyPluginSource(source)).toBe(source);
  });

  it("recognizes the SDK and protocol packages of both products", () => {
    expect(usesLegacyPluginSdk('require("@getpaseo/plugin/client")')).toBe(true);
    expect(usesLegacyPluginSdk('require("@agentlink/plugin/client")')).toBe(false);
    expect(isProtocolTypeSpecifier("@getpaseo/protocol/messages")).toBe(true);
    expect(isProtocolTypeSpecifier("@agentlink/protocol/messages")).toBe(true);
    expect(isProtocolTypeSpecifier("@getpaseo/client")).toBe(false);
  });
});

describe("plugin requirements written for Paseo", () => {
  it("reads requirements.paseo as requirements.agentlink", () => {
    expect(
      upgradeLegacyRequirements({
        id: "review",
        requirements: { paseo: ">=0.8.0", app: ">=0.9.0" },
      }),
    ).toEqual({ id: "review", requirements: { agentlink: ">=0.8.0", app: ">=0.9.0" } });
  });

  it("prefers requirements.agentlink when a plugin declares both", () => {
    expect(
      upgradeLegacyRequirements({ requirements: { paseo: ">=0.8.0", agentlink: ">=0.20.0" } }),
    ).toEqual({ requirements: { agentlink: ">=0.20.0" } });
  });

  it.each([null, "text", [], {}, { requirements: null }, { requirements: { app: "1" } }])(
    "returns %j unchanged",
    (document) => {
      expect(upgradeLegacyRequirements(document)).toBe(document);
    },
  );
});

it("gives project scripts both names of a variable", () => {
  expect(withLegacyScriptEnv({ HOST: "127.0.0.1", AGENTLINK_PORT: "5173" })).toEqual({
    HOST: "127.0.0.1",
    AGENTLINK_PORT: "5173",
    PASEO_PORT: "5173",
  });
});
