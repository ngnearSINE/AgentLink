import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { buildAgentLinkToolDetailSections } from "./index.js";

describe("AgentLink tool-call detail presentation", () => {
  it.each([
    "mcp__agentlink__create_agent",
    "agentlink.create_agent",
    "agentlink_remote.create_agent",
  ])("shares one create-agent mapping for %s", (toolName) => {
    expect(
      buildAgentLinkToolDetailSections(
        toolName,
        {
          workspaceId: "wks_123",
          provider: "codex/gpt-5.4",
          title: "Greeter",
          initialPrompt: "Say hello back.\nDo nothing else.",
          notifyOnFinish: true,
        },
        { agentId: "agt_123", status: "idle" },
      ),
    ).toEqual([
      {
        kind: "prose",
        title: "Prompt",
        text: "Say hello back.\nDo nothing else.",
      },
      {
        kind: "fields",
        title: "Details",
        fields: [
          { label: "Title", value: "Greeter" },
          { label: "Provider", value: "codex/gpt-5.4" },
          { label: "Workspace", value: "wks_123" },
          { label: "Notify on finish", value: "Yes" },
        ],
      },
      {
        kind: "fields",
        title: "Result",
        fields: [
          { label: "Agent", value: "agt_123" },
          { label: "Status", value: "idle" },
        ],
      },
    ]);
  });

  it("formats schedule cadence and nested settings without JSON syntax", () => {
    const sections = buildAgentLinkToolDetailSections(
      "mcp__agentlink__create_schedule",
      {
        prompt: "Say hello back.",
        cron: "0 9 * * 1",
        timezone: "Europe/Berlin",
        provider: "codex/gpt-5.4",
        archiveOnFinish: false,
        maxRuns: 1,
      },
      {
        id: "sch_123",
        status: "active",
        nextRunAt: "2026-09-07T09:00:00.000Z",
        target: { type: "new-agent", mode: "read-only" },
      },
    );

    expect(sections?.slice(0, 2)).toMatchObject([
      { kind: "prose", title: "Prompt", text: "Say hello back." },
      {
        kind: "fields",
        title: "Details",
        fields: [
          { label: "Cron", value: "0 9 * * 1" },
          { label: "Timezone", value: "Europe/Berlin" },
          { label: "Provider", value: "codex/gpt-5.4" },
          { label: "Archive on finish", value: "No" },
          { label: "Maximum runs", value: "1" },
        ],
      },
    ]);
    expect(JSON.stringify(sections)).not.toContain('\\"new-agent\\"');
    expect(sections?.at(-1)).toEqual({
      kind: "fields",
      title: "Result",
      fields: [
        { label: "ID", value: "sch_123" },
        { label: "Status", value: "active" },
        { label: "Next run", value: "2026-09-07T09:00:00.000Z" },
      ],
    });
  });

  it("unwraps MCP result envelopes instead of exposing JSON-encoded text", () => {
    expect(
      buildAgentLinkToolDetailSections(
        "mcp__agentlink__send_agent_prompt",
        { prompt: "Say hello back." },
        {
          meta: null,
          content: [
            {
              type: "text",
              text: '{"success":true,"status":"idle","lastMessage":"Hello back."}',
            },
          ],
          structuredContent: {
            success: true,
            status: "idle",
            lastMessage: "Hello back.",
          },
        },
      )?.at(-1),
    ).toEqual({
      kind: "fields",
      title: "Result",
      fields: [
        { label: "Status", value: "idle" },
        { label: "Last message", value: "Hello back." },
      ],
    });
  });

  it("uses readable fallback fields for newly added AgentLink tools", () => {
    expect(
      buildAgentLinkToolDetailSections(
        "mcp__agentlink__future_tool",
        { opaqueThing: ["one", "two"], enabled: false },
        { success: true },
      ),
    ).toEqual([
      {
        kind: "fields",
        title: "Details",
        fields: [
          { label: "Enabled", value: "No" },
          { label: "Opaque thing", value: "• one\n• two" },
        ],
      },
      {
        kind: "fields",
        title: "Result",
        fields: [{ label: "Success", value: "Yes" }],
      },
    ]);
  });

  it("leaves non-AgentLink tools alone", () => {
    expect(buildAgentLinkToolDetailSections("mcp__github__create_issue", {}, {})).toBeNull();
  });
});

describe("published AgentLink tool-call detail entry", () => {
  it("preserves the 0.11.4 runtime export and types at the old subpath", () => {
    const packageRoot = fileURLToPath(new URL("../../", import.meta.url));
    const compiler = fileURLToPath(
      new URL("../../../../node_modules/typescript/bin/tsc", import.meta.url),
    );
    const fixture = mkdtempSync(path.join(tmpdir(), "agentlink-tool-call-detail-"));
    try {
      copyFileSync(path.join(packageRoot, "package.json"), path.join(fixture, "package.json"));
      symlinkSync(
        path.join(packageRoot, "../../node_modules"),
        path.join(fixture, "node_modules"),
        "junction",
      );
      // Build only the two entries and what they import, with the package's own
      // compiler options, so the published layout under dist/ stays the same.
      writeFileSync(
        path.join(fixture, "tsconfig.json"),
        JSON.stringify({
          extends: path.join(packageRoot, "tsconfig.json"),
          compilerOptions: { outDir: path.join(fixture, "dist"), incremental: false },
          files: [
            path.join(packageRoot, "src/agentlink-tool-call-detail.ts"),
            path.join(packageRoot, "src/agentlink-tool-presentation/index.ts"),
          ],
          include: [],
        }),
      );
      execFileSync(process.execPath, [compiler, "-p", path.join(fixture, "tsconfig.json")], {
        stdio: "pipe",
      });
      writeFileSync(
        path.join(fixture, "consumer.mts"),
        `
import { strict as assert } from "node:assert";
import {
  buildAgentLinkToolDetailSections,
  type AgentLinkToolDetailField,
  type AgentLinkToolDetailSection,
} from "@agentlink/protocol/agentlink-tool-call-detail";
import { buildAgentLinkToolDetailSections as current } from "@agentlink/protocol/agentlink-tool-presentation/index";
const field: AgentLinkToolDetailField = { label: "Agent", value: "agt_123" };
const sections: AgentLinkToolDetailSection[] = [
  { kind: "prose", title: "Prompt", text: "Hello" },
  { kind: "fields", title: "Details", fields: [field] },
];
const build: (toolName: string, input: unknown, output: unknown) => AgentLinkToolDetailSection[] | null = buildAgentLinkToolDetailSections;
assert.equal(build, current);
assert.deepEqual(build("mcp__agentlink__send_agent_prompt", { prompt: "Hello", agentId: "agt_123" }, undefined), sections);
`,
      );
      execFileSync(
        process.execPath,
        [
          compiler,
          path.join(fixture, "consumer.mts"),
          "--module",
          "NodeNext",
          "--moduleResolution",
          "NodeNext",
          "--target",
          "ES2020",
          "--strict",
          "--skipLibCheck",
        ],
        { stdio: "inherit" },
      );
      expect(
        execFileSync(process.execPath, [path.join(fixture, "consumer.mjs")], { encoding: "utf8" }),
      ).toBe("");
    } finally {
      rmSync(fixture, { recursive: true, force: true });
    }
  }, 30_000);

  it("formats detached/subscribe create_agent fields and subscription management tools", () => {
    expect(
      buildAgentLinkToolDetailSections(
        "mcp__agentlink__create_agent",
        {
          title: "Independent Worker",
          provider: "codex/gpt-5.4",
          detached: true,
          subscribe: true,
        },
        { agentId: "agt_999", status: "idle", detached: true, subscribed: true },
      ),
    ).toEqual([
      {
        kind: "fields",
        title: "Details",
        fields: [
          { label: "Title", value: "Independent Worker" },
          { label: "Provider", value: "codex/gpt-5.4" },
          { label: "Detached", value: "Yes" },
          { label: "Subscribe", value: "Yes" },
        ],
      },
      {
        kind: "fields",
        title: "Result",
        fields: [
          { label: "Agent", value: "agt_999" },
          { label: "Status", value: "idle" },
          { label: "Detached", value: "Yes" },
          { label: "Subscribed", value: "Yes" },
        ],
      },
    ]);

    expect(
      buildAgentLinkToolDetailSections(
        "mcp__agentlink__subscribe_agent",
        { agentId: "agt_999", serverId: "srv_remote" },
        { targetStatus: "running", targetWaitingOn: 1 },
      ),
    ).toEqual([
      {
        kind: "fields",
        title: "Details",
        fields: [
          { label: "Agent", value: "agt_999" },
          { label: "Host", value: "srv_remote" },
        ],
      },
      {
        kind: "fields",
        title: "Result",
        fields: [
          { label: "Status", value: "running" },
          { label: "Waiting on", value: "1" },
        ],
      },
    ]);

    expect(
      buildAgentLinkToolDetailSections(
        "mcp__agentlink__unsubscribe_agent",
        { agentId: "agt_999", serverId: "srv_remote" },
        { unsubscribed: true, agentId: "agt_999", serverId: "srv_remote" },
      ),
    ).toEqual([
      {
        kind: "fields",
        title: "Details",
        fields: [
          { label: "Agent", value: "agt_999" },
          { label: "Host", value: "srv_remote" },
        ],
      },
      {
        kind: "fields",
        title: "Result",
        fields: [
          { label: "Agent", value: "agt_999" },
          { label: "Host", value: "srv_remote" },
          { label: "Unsubscribed", value: "Yes" },
        ],
      },
    ]);
  });
});
