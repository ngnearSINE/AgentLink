import { z } from "zod";

const TCP_PORT_RANGE_PATTERN = /^(\d{1,5})-(\d{1,5})$/;

export const AgentLinkServicePortAllocationSchema = z
  .object({
    range: z.string().trim().regex(TCP_PORT_RANGE_PATTERN).optional(),
    portScript: z.string().trim().min(1).optional(),
  })
  .refine(
    (value) => value.range !== undefined || value.portScript !== undefined,
    "Expected range or portScript",
  )
  .refine((value) => {
    if (!value.range) return true;
    const match = TCP_PORT_RANGE_PATTERN.exec(value.range);
    if (!match) return false;
    const start = Number(match[1]);
    const end = Number(match[2]);
    return start >= 1 && end <= 65_535 && start <= end;
  }, "Expected an inclusive TCP port range from 1-65535");

export function normalizeLifecycleCommands(commands: unknown): string[] {
  if (typeof commands === "string") {
    return commands.trim().length > 0 ? [commands] : [];
  }
  if (!Array.isArray(commands)) {
    return [];
  }
  return commands.filter((command): command is string => {
    return typeof command === "string" && command.trim().length > 0;
  });
}

export const AgentLinkLifecycleCommandRawSchema = z.union([z.string(), z.array(z.string())]);

export const AgentLinkScriptEntryRawSchema = z
  .object({
    type: z.unknown().optional(),
    command: z.unknown().optional(),
    port: z.unknown().optional(),
  })
  .passthrough();

export const AgentLinkWorktreeConfigRawSchema = z
  .object({
    setup: AgentLinkLifecycleCommandRawSchema.optional(),
    teardown: AgentLinkLifecycleCommandRawSchema.optional(),
    // Checked by WorktreeConfigSchema, where an invalid value falls back to the default, so it
    // never stops agentlink.json from being edited or sent to the app.
    teardownTimeoutMs: z.unknown().optional(),
    terminals: z.unknown().optional(),
    servicePorts: AgentLinkServicePortAllocationSchema.optional(),
  })
  .passthrough();

export const AgentLinkMetadataGenerationEntrySchema = z
  .object({
    instructions: z.string().optional(),
  })
  .passthrough()
  .catch({});

export const AgentLinkMetadataGenerationSchema = z
  .object({
    title: AgentLinkMetadataGenerationEntrySchema.optional(),
    branchName: AgentLinkMetadataGenerationEntrySchema.optional(),
    commitMessage: AgentLinkMetadataGenerationEntrySchema.optional(),
    pullRequest: AgentLinkMetadataGenerationEntrySchema.optional(),
  })
  // COMPAT(projectMetadataAgentTitle): `agentTitle` project metadata prompts were removed
  // in v0.1.96; keep legacy agentlink.json parseable until 2026-12-16.
  .passthrough()
  .catch({});

export const AgentLinkConfigRawSchema = z
  .object({
    worktree: AgentLinkWorktreeConfigRawSchema.optional(),
    scripts: z.record(z.string(), AgentLinkScriptEntryRawSchema).optional(),
    metadataGeneration: AgentLinkMetadataGenerationSchema.optional(),
  })
  .passthrough();

// Node timers can't wait longer than this; a longer delay fires at once.
const MAX_TIMER_DELAY_MS = 2_147_483_647;

export const WorktreeConfigSchema = AgentLinkWorktreeConfigRawSchema.extend({
  setup: z.unknown().optional().transform(normalizeLifecycleCommands),
  teardown: z.unknown().optional().transform(normalizeLifecycleCommands),
  // Its own catch, so an invalid limit doesn't drop the commands with the rest of the worktree.
  teardownTimeoutMs: z
    .number()
    .int()
    .positive()
    .max(MAX_TIMER_DELAY_MS)
    .optional()
    .catch(undefined),
})
  .passthrough()
  .catch({ setup: [], teardown: [] });

export const ScriptEntrySchema = AgentLinkScriptEntryRawSchema.catch({});

export const AgentLinkConfigSchema = AgentLinkConfigRawSchema.extend({
  worktree: WorktreeConfigSchema.optional(),
  scripts: z.record(z.string(), ScriptEntrySchema).optional().catch({}),
  metadataGeneration: AgentLinkMetadataGenerationSchema.optional(),
})
  .passthrough()
  .catch({});

export const AgentLinkConfigRevisionSchema = z.object({
  mtimeMs: z.number(),
  size: z.number(),
});

export const ProjectConfigRpcErrorSchema = z.discriminatedUnion("code", [
  z.object({ code: z.literal("project_not_found") }),
  z.object({ code: z.literal("invalid_project_config") }),
  z.object({
    code: z.literal("stale_project_config"),
    currentRevision: AgentLinkConfigRevisionSchema.nullable(),
  }),
  z.object({ code: z.literal("write_failed") }),
]);

export type AgentLinkScriptEntryRaw = z.infer<typeof AgentLinkScriptEntryRawSchema>;
export type AgentLinkMetadataGenerationEntry = z.infer<
  typeof AgentLinkMetadataGenerationEntrySchema
>;
export type AgentLinkMetadataGeneration = z.infer<typeof AgentLinkMetadataGenerationSchema>;
export type AgentLinkServicePortAllocation = z.infer<typeof AgentLinkServicePortAllocationSchema>;
export type AgentLinkConfigRaw = z.infer<typeof AgentLinkConfigRawSchema>;
export type AgentLinkConfig = z.infer<typeof AgentLinkConfigSchema>;
export type AgentLinkConfigRevision = z.infer<typeof AgentLinkConfigRevisionSchema>;
export type ProjectConfigRpcError = z.infer<typeof ProjectConfigRpcErrorSchema>;
