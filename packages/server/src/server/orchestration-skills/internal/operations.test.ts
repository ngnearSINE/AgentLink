import { promises as fs } from "node:fs";
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  autoUpdateInstalledSkills,
  getSkillsStatus,
  installSkills,
  LEGACY_SKILL_NAMES,
  type SkillSelection,
  type SkillTargets,
  uninstallSkills,
  updateSkills,
} from "./operations";

const ALL_SKILLS: SkillSelection = { mode: "all" };

function only(...skills: string[]): SkillSelection {
  return { mode: "custom", skills };
}

interface TestSkillTargets extends SkillTargets {
  agentsDir: string;
  claudeDir: string;
  antigravityDir: string;
  installDirs: string[];
}

interface Sandbox {
  root: string;
  targets: TestSkillTargets;
}

async function makeSandbox(): Promise<Sandbox> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "agentlink-skills-"));
  const agentsDir = path.join(root, "home", ".agents", "skills");
  const claudeDir = path.join(root, "home", ".claude", "skills");
  const codexDir = path.join(root, "home", ".codex", "skills");
  const antigravityDir = path.join(root, "home", ".gemini", "config", "skills");
  const targets: TestSkillTargets = {
    sourceDir: path.join(root, "bundle"),
    installDirs: [agentsDir, claudeDir, antigravityDir],
    agentsDir,
    claudeDir,
    codexDir,
    antigravityDir,
  };
  await fs.mkdir(targets.sourceDir, { recursive: true });
  return { root, targets };
}

async function writeFiles(rootDir: string, files: Record<string, string>): Promise<void> {
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(rootDir, rel);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, content);
  }
}

async function writeBundleSkill(
  sourceDir: string,
  name: string,
  files: Record<string, string>,
): Promise<void> {
  await writeFiles(path.join(sourceDir, name), files);
}

async function writeOnDiskSkill(
  agentsDir: string,
  name: string,
  files: Record<string, string>,
): Promise<void> {
  await writeFiles(path.join(agentsDir, name), files);
}

async function writeOnDiskSkillToAllTargets(
  targets: TestSkillTargets,
  name: string,
  files: Record<string, string>,
): Promise<void> {
  await Promise.all([
    writeOnDiskSkill(targets.agentsDir, name, files),
    writeOnDiskSkill(targets.claudeDir, name, files),
    writeOnDiskSkill(targets.codexDir, name, files),
    writeOnDiskSkill(targets.antigravityDir, name, files),
  ]);
}

async function writeCurrentBundle(sourceDir: string): Promise<void> {
  await writeBundleSkill(sourceDir, "agentlink", { "SKILL.md": "agentlink-v1" });
  await writeBundleSkill(sourceDir, "agentlink-loop", { "SKILL.md": "loop-v1" });
}

async function pathExists(p: string): Promise<boolean> {
  return fs
    .access(p)
    .then(() => true)
    .catch(() => false);
}

async function installedIn(targets: TestSkillTargets, name: string): Promise<boolean[]> {
  return Promise.all(
    [targets.agentsDir, targets.claudeDir, targets.codexDir, targets.antigravityDir].map((dir) =>
      pathExists(path.join(dir, name)),
    ),
  );
}

describe("getSkillsStatus", () => {
  let sandbox: Sandbox;

  beforeEach(async () => {
    sandbox = await makeSandbox();
  });

  afterEach(async () => {
    await fs.rm(sandbox.root, { recursive: true, force: true });
  });

  it("returns not-installed with add ops for every bundled skill when nothing is on disk", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);

    const status = await getSkillsStatus(sandbox.targets, ALL_SKILLS);

    expect(status.state).toBe("not-installed");
    expect(status.ops).toEqual([
      { kind: "add", name: "agentlink" },
      { kind: "add", name: "agentlink-loop" },
    ]);
  });

  it("reports every bundled skill as available", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await writeBundleSkill(sandbox.targets.sourceDir, "agentlink-advisor", {
      "SKILL.md": "advisor-v1",
    });

    const status = await getSkillsStatus(sandbox.targets, only("agentlink"));

    expect(status.available).toEqual(["agentlink", "agentlink-advisor", "agentlink-loop"]);
  });

  it("reports a skill present in only one target as installed", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await writeOnDiskSkill(sandbox.targets.claudeDir, "agentlink", { "SKILL.md": "agentlink-v1" });

    const status = await getSkillsStatus(sandbox.targets, ALL_SKILLS);

    // `add` means "missing from at least one target", so it cannot answer
    // "is there a directory here to delete". `installed` answers that.
    expect(status.installed).toEqual(["agentlink"]);
    expect(status.ops).toEqual([
      { kind: "add", name: "agentlink" },
      { kind: "add", name: "agentlink-loop" },
    ]);
  });

  it("reports legacy skill directories left on disk as installed", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await writeOnDiskSkill(sandbox.targets.agentsDir, "agentlink-chat", { "SKILL.md": "chat-old" });

    expect((await getSkillsStatus(sandbox.targets, ALL_SKILLS)).installed).toEqual([
      "agentlink-chat",
    ]);
  });

  it.each(["agentsDir", "claudeDir", "codexDir", "antigravityDir"] as const)(
    "reports retired agentlink-loop copies in %s for removal without making them selectable",
    async (target) => {
      await writeBundleSkill(sandbox.targets.sourceDir, "agentlink", {
        "SKILL.md": "agentlink-v1",
      });
      await installSkills(sandbox.targets, ALL_SKILLS);
      await writeOnDiskSkill(sandbox.targets[target], "agentlink-loop", { "SKILL.md": "loop-v1" });

      expect(await getSkillsStatus(sandbox.targets, ALL_SKILLS)).toEqual({
        state: "drift",
        ops: [{ kind: "delete", name: "agentlink-loop" }],
        available: ["agentlink"],
        installed: ["agentlink", "agentlink-loop"],
      });
    },
  );

  it("returns not-installed when only a retired agentlink-loop copy exists", async () => {
    await writeBundleSkill(sandbox.targets.sourceDir, "agentlink", { "SKILL.md": "agentlink-v1" });
    await writeOnDiskSkill(sandbox.targets.claudeDir, "agentlink-loop", { "SKILL.md": "loop-v1" });

    const status = await getSkillsStatus(sandbox.targets, ALL_SKILLS);

    expect(status.state).toBe("not-installed");
    expect(status.ops).toContainEqual({ kind: "delete", name: "agentlink-loop" });
  });

  it("returns not-installed when only user-personal skill dirs exist (the live bug)", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    for (const name of ["unslop", "tdd", "devbox"]) {
      await writeOnDiskSkill(sandbox.targets.agentsDir, name, { "SKILL.md": `user-${name}` });
    }

    const status = await getSkillsStatus(sandbox.targets, ALL_SKILLS);

    expect(status.state).toBe("not-installed");
    expect(status.ops).toEqual([
      { kind: "add", name: "agentlink" },
      { kind: "add", name: "agentlink-loop" },
    ]);
  });

  it("returns up-to-date when every bundled skill matches on disk", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await writeOnDiskSkillToAllTargets(sandbox.targets, "agentlink", {
      "SKILL.md": "agentlink-v1",
    });
    await writeOnDiskSkillToAllTargets(sandbox.targets, "agentlink-loop", {
      "SKILL.md": "loop-v1",
    });

    const status = await getSkillsStatus(sandbox.targets, ALL_SKILLS);

    expect(status).toEqual({
      state: "up-to-date",
      ops: [],
      available: ["agentlink", "agentlink-loop"],
      installed: ["agentlink", "agentlink-loop"],
    });
  });

  it("ignores user-added files inside current managed skill dirs in every target", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await writeOnDiskSkillToAllTargets(sandbox.targets, "agentlink", {
      "SKILL.md": "agentlink-v1",
    });
    await writeOnDiskSkillToAllTargets(sandbox.targets, "agentlink-loop", {
      "SKILL.md": "loop-v1",
    });
    await writeOnDiskSkill(sandbox.targets.agentsDir, "agentlink", {
      "SKILL.md": "agentlink-v1",
      "my-context.md": "user context",
    });
    await writeOnDiskSkill(sandbox.targets.claudeDir, "agentlink", {
      "SKILL.md": "agentlink-v1",
      "commands/local.md": "user command",
    });
    await writeOnDiskSkill(sandbox.targets.codexDir, "agentlink", {
      "SKILL.md": "agentlink-v1",
      "hooks/guard.sh": "user guard",
    });
    await writeOnDiskSkill(sandbox.targets.antigravityDir, "agentlink", {
      "SKILL.md": "agentlink-v1",
      "notes/local.md": "user notes",
    });

    const status = await getSkillsStatus(sandbox.targets, ALL_SKILLS);

    expect(status).toEqual({
      state: "up-to-date",
      ops: [],
      available: ["agentlink", "agentlink-loop"],
      installed: ["agentlink", "agentlink-loop"],
    });
  });

  it("returns drift with a single update op when one bundled file diverges", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await writeOnDiskSkill(sandbox.targets.agentsDir, "agentlink", { "SKILL.md": "stale" });
    await writeOnDiskSkill(sandbox.targets.claudeDir, "agentlink", { "SKILL.md": "agentlink-v1" });
    await writeOnDiskSkill(sandbox.targets.codexDir, "agentlink", { "SKILL.md": "agentlink-v1" });
    await writeOnDiskSkill(sandbox.targets.antigravityDir, "agentlink", {
      "SKILL.md": "agentlink-v1",
    });
    await writeOnDiskSkillToAllTargets(sandbox.targets, "agentlink-loop", {
      "SKILL.md": "loop-v1",
    });

    const status = await getSkillsStatus(sandbox.targets, ALL_SKILLS);

    expect(status.state).toBe("drift");
    expect(status.ops).toEqual([{ kind: "update", name: "agentlink" }]);
  });

  it("returns drift when a secondary agent target is stale", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await writeOnDiskSkill(sandbox.targets.agentsDir, "agentlink", { "SKILL.md": "agentlink-v1" });
    await writeOnDiskSkill(sandbox.targets.agentsDir, "agentlink-loop", { "SKILL.md": "loop-v1" });
    await writeOnDiskSkill(sandbox.targets.claudeDir, "agentlink", { "SKILL.md": "stale" });
    await writeOnDiskSkill(sandbox.targets.claudeDir, "agentlink-loop", { "SKILL.md": "loop-v1" });
    await writeOnDiskSkill(sandbox.targets.codexDir, "agentlink", { "SKILL.md": "agentlink-v1" });
    await writeOnDiskSkill(sandbox.targets.codexDir, "agentlink-loop", { "SKILL.md": "loop-v1" });
    await writeOnDiskSkill(sandbox.targets.antigravityDir, "agentlink", {
      "SKILL.md": "agentlink-v1",
    });
    await writeOnDiskSkill(sandbox.targets.antigravityDir, "agentlink-loop", {
      "SKILL.md": "loop-v1",
    });

    const status = await getSkillsStatus(sandbox.targets, ALL_SKILLS);

    expect(status.state).toBe("drift");
    expect(status.ops).toEqual([{ kind: "update", name: "agentlink" }]);
  });

  it("returns drift when Antigravity is missing or stale", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await writeOnDiskSkill(sandbox.targets.agentsDir, "agentlink", { "SKILL.md": "agentlink-v1" });
    await writeOnDiskSkill(sandbox.targets.agentsDir, "agentlink-loop", { "SKILL.md": "loop-v1" });
    await writeOnDiskSkill(sandbox.targets.claudeDir, "agentlink", { "SKILL.md": "agentlink-v1" });
    await writeOnDiskSkill(sandbox.targets.claudeDir, "agentlink-loop", { "SKILL.md": "loop-v1" });
    await writeOnDiskSkill(sandbox.targets.antigravityDir, "agentlink", { "SKILL.md": "stale" });

    const status = await getSkillsStatus(sandbox.targets, ALL_SKILLS);

    expect(status.state).toBe("drift");
    expect(status.ops).toEqual([
      { kind: "update", name: "agentlink" },
      { kind: "add", name: "agentlink-loop" },
    ]);
  });

  it("returns not-installed when only user-personal skills exist in Antigravity", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await writeOnDiskSkill(sandbox.targets.antigravityDir, "my-agy-skill", {
      "SKILL.md": "user-agy",
    });

    const status = await getSkillsStatus(sandbox.targets, ALL_SKILLS);

    expect(status.state).toBe("not-installed");
    expect(status.installed).toEqual([]);
  });

  it("returns drift with add ops for the bundled skills missing from disk", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await writeOnDiskSkillToAllTargets(sandbox.targets, "agentlink", {
      "SKILL.md": "agentlink-v1",
    });

    const status = await getSkillsStatus(sandbox.targets, ALL_SKILLS);

    expect(status.state).toBe("drift");
    expect(status.ops).toEqual([{ kind: "add", name: "agentlink-loop" }]);
  });

  it("returns drift with a delete op for a legacy skill name still on disk", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await writeOnDiskSkillToAllTargets(sandbox.targets, "agentlink", {
      "SKILL.md": "agentlink-v1",
    });
    await writeOnDiskSkillToAllTargets(sandbox.targets, "agentlink-loop", {
      "SKILL.md": "loop-v1",
    });
    await writeOnDiskSkill(sandbox.targets.agentsDir, "agentlink-chat", { "SKILL.md": "chat-old" });

    const status = await getSkillsStatus(sandbox.targets, ALL_SKILLS);

    expect(status.state).toBe("drift");
    expect(status.ops).toEqual([{ kind: "delete", name: "agentlink-chat" }]);
  });

  it("emits add + update + delete ops sorted by name when state is mixed", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await writeOnDiskSkill(sandbox.targets.agentsDir, "agentlink", { "SKILL.md": "stale" });
    await writeOnDiskSkill(sandbox.targets.claudeDir, "agentlink", { "SKILL.md": "agentlink-v1" });
    await writeOnDiskSkill(sandbox.targets.codexDir, "agentlink", { "SKILL.md": "agentlink-v1" });
    await writeOnDiskSkill(sandbox.targets.antigravityDir, "agentlink", {
      "SKILL.md": "agentlink-v1",
    });
    await writeOnDiskSkill(sandbox.targets.agentsDir, "agentlink-chat", { "SKILL.md": "chat-old" });

    const status = await getSkillsStatus(sandbox.targets, ALL_SKILLS);

    expect(status.state).toBe("drift");
    expect(status.ops).toEqual([
      { kind: "update", name: "agentlink" },
      { kind: "delete", name: "agentlink-chat" },
      { kind: "add", name: "agentlink-loop" },
    ]);
  });
});

describe("custom skill selection", () => {
  let sandbox: Sandbox;

  beforeEach(async () => {
    sandbox = await makeSandbox();
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await writeBundleSkill(sandbox.targets.sourceDir, "agentlink-advisor", {
      "SKILL.md": "advisor-v1",
    });
  });

  afterEach(async () => {
    await fs.rm(sandbox.root, { recursive: true, force: true });
  });

  it("installs only the selected skills", async () => {
    const status = await installSkills(sandbox.targets, only("agentlink", "agentlink-loop"));

    expect(status).toEqual({
      state: "up-to-date",
      ops: [],
      available: ["agentlink", "agentlink-advisor", "agentlink-loop"],
      installed: ["agentlink", "agentlink-loop"],
    });
    expect(await installedIn(sandbox.targets, "agentlink")).toEqual([true, true, false, true]);
    expect(await installedIn(sandbox.targets, "agentlink-loop")).toEqual([true, true, false, true]);
    expect(await installedIn(sandbox.targets, "agentlink-advisor")).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });

  it("reports up-to-date while an unselected bundled skill is absent", async () => {
    await installSkills(sandbox.targets, only("agentlink"));

    const status = await getSkillsStatus(sandbox.targets, only("agentlink"));

    expect(status).toEqual({
      state: "up-to-date",
      ops: [],
      available: ["agentlink", "agentlink-advisor", "agentlink-loop"],
      installed: ["agentlink"],
    });
  });

  it("removes a previously installed skill once it leaves the selection", async () => {
    await installSkills(sandbox.targets, ALL_SKILLS);

    const status = await installSkills(sandbox.targets, only("agentlink"));

    expect(status.state).toBe("up-to-date");
    expect(await installedIn(sandbox.targets, "agentlink")).toEqual([true, true, false, true]);
    expect(await installedIn(sandbox.targets, "agentlink-loop")).toEqual([
      false,
      false,
      false,
      false,
    ]);
    expect(await installedIn(sandbox.targets, "agentlink-advisor")).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });

  it("reports a delete op for a deselected skill before it is applied", async () => {
    await installSkills(sandbox.targets, ALL_SKILLS);

    const status = await getSkillsStatus(sandbox.targets, only("agentlink", "agentlink-advisor"));

    expect(status.state).toBe("drift");
    expect(status.ops).toEqual([{ kind: "delete", name: "agentlink-loop" }]);
  });

  it("leaves unrelated user skills untouched", async () => {
    await writeOnDiskSkill(sandbox.targets.agentsDir, "unslop", { "SKILL.md": "user-unslop" });
    await writeOnDiskSkill(sandbox.targets.antigravityDir, "custom-agy", {
      "SKILL.md": "user-agy",
    });

    await installSkills(sandbox.targets, only("agentlink"));

    expect(
      await fs.readFile(path.join(sandbox.targets.agentsDir, "unslop", "SKILL.md"), "utf-8"),
    ).toBe("user-unslop");
    expect(
      await fs.readFile(
        path.join(sandbox.targets.antigravityDir, "custom-agy", "SKILL.md"),
        "utf-8",
      ),
    ).toBe("user-agy");
  });

  it("treats an empty custom selection as no managed skills installed", async () => {
    await installSkills(sandbox.targets, ALL_SKILLS);

    const status = await installSkills(sandbox.targets, only());

    expect(status).toEqual({
      state: "not-installed",
      ops: [],
      available: ["agentlink", "agentlink-advisor", "agentlink-loop"],
      installed: [],
    });
    expect(await installedIn(sandbox.targets, "agentlink")).toEqual([false, false, false, false]);
    expect(await installedIn(sandbox.targets, "agentlink-loop")).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });

  it("ignores selected names that the bundle does not ship", async () => {
    const status = await installSkills(sandbox.targets, only("agentlink", "not-a-skill"));

    expect(status).toEqual({
      state: "up-to-date",
      ops: [],
      available: ["agentlink", "agentlink-advisor", "agentlink-loop"],
      installed: ["agentlink"],
    });
    expect(await installedIn(sandbox.targets, "not-a-skill")).toEqual([false, false, false, false]);
  });

  it("still deletes legacy skill names that are not selectable", async () => {
    await writeOnDiskSkillToAllTargets(sandbox.targets, "agentlink-orchestrator", {
      "SKILL.md": "orchestrator-old",
    });

    await installSkills(sandbox.targets, only("agentlink"));

    expect(await installedIn(sandbox.targets, "agentlink-orchestrator")).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});

describe("installSkills / updateSkills", () => {
  let sandbox: Sandbox;

  beforeEach(async () => {
    sandbox = await makeSandbox();
  });

  afterEach(async () => {
    await fs.rm(sandbox.root, { recursive: true, force: true });
  });

  it("installs into shared, Claude, and Antigravity roots without duplicating Codex discovery", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await writeOnDiskSkill(sandbox.targets.agentsDir, "unslop", { "SKILL.md": "user-unslop" });
    await writeOnDiskSkill(sandbox.targets.antigravityDir, "custom-agy", {
      "SKILL.md": "user-agy",
    });

    const status = await installSkills(sandbox.targets, ALL_SKILLS);

    expect(status).toEqual({
      state: "up-to-date",
      ops: [],
      available: ["agentlink", "agentlink-loop"],
      installed: ["agentlink", "agentlink-loop"],
    });
    for (const name of ["agentlink", "agentlink-loop"]) {
      const expected = name === "agentlink" ? "agentlink-v1" : "loop-v1";
      expect(
        await fs.readFile(path.join(sandbox.targets.agentsDir, name, "SKILL.md"), "utf-8"),
      ).toBe(expected);
      expect(await pathExists(path.join(sandbox.targets.codexDir, name, "SKILL.md"))).toBe(false);
      expect(await pathExists(path.join(sandbox.targets.claudeDir, name))).toBe(true);
      expect(
        await fs.readFile(path.join(sandbox.targets.antigravityDir, name, "SKILL.md"), "utf-8"),
      ).toBe(expected);
    }
    expect(
      await fs.readFile(path.join(sandbox.targets.agentsDir, "unslop", "SKILL.md"), "utf-8"),
    ).toBe("user-unslop");
    expect(
      await fs.readFile(
        path.join(sandbox.targets.antigravityDir, "custom-agy", "SKILL.md"),
        "utf-8",
      ),
    ).toBe("user-agy");
  });

  it("retires unchanged managed Codex copies while preserving personal files", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await installSkills(sandbox.targets, ALL_SKILLS);
    const legacy = path.join(sandbox.targets.codexDir, "agentlink");
    const managed = { "SKILL.md": "agentlink-v1", "references/old.md": "bundled reference" };
    const hashes = Object.fromEntries(
      Object.entries(managed).map(([name, content]) => [
        name,
        createHash("sha256").update(content).digest("hex"),
      ]),
    );
    await writeFiles(legacy, {
      ...managed,
      "notes/mine.md": "personal notes",
      ".agentlink-managed-files.json": JSON.stringify({ version: 1, files: hashes }),
    });
    const status = await autoUpdateInstalledSkills(sandbox.targets, ALL_SKILLS);
    expect(status.state).toBe("up-to-date");
    expect(status.ops).toEqual([]);
    expect(await pathExists(path.join(legacy, "SKILL.md"))).toBe(false);
    expect(await pathExists(path.join(legacy, "references/old.md"))).toBe(false);
    expect(await fs.readFile(path.join(legacy, "notes/mine.md"), "utf8")).toBe("personal notes");
    expect(await autoUpdateInstalledSkills(sandbox.targets, ALL_SKILLS)).toEqual(status);
  });

  it("keeps edited or untracked Codex skill definitions", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await installSkills(sandbox.targets, ALL_SKILLS);
    const originalHash = createHash("sha256").update("agentlink-v1").digest("hex");
    await writeOnDiskSkill(sandbox.targets.codexDir, "agentlink", {
      "SKILL.md": "personalized skill",
      ".agentlink-managed-files.json": JSON.stringify({
        version: 1,
        files: { "SKILL.md": originalHash },
      }),
    });
    await writeOnDiskSkill(sandbox.targets.codexDir, "agentlink-loop", {
      "SKILL.md": "untracked skill",
    });
    expect((await autoUpdateInstalledSkills(sandbox.targets, ALL_SKILLS)).state).toBe("up-to-date");
    expect(
      await fs.readFile(path.join(sandbox.targets.codexDir, "agentlink", "SKILL.md"), "utf8"),
    ).toBe("personalized skill");
    expect(
      await fs.readFile(path.join(sandbox.targets.codexDir, "agentlink-loop", "SKILL.md"), "utf8"),
    ).toBe("untracked skill");
  });

  it.each([
    { alias: "codex", target: "agents", expected: [true, true, true, true] },
    { alias: "codex", target: "claude", expected: [true, true, true, true] },
    { alias: "claude", target: "codex", expected: [true, true, true, true] },
    { alias: "codex", target: "antigravity", expected: [true, true, true, true] },
    { alias: "antigravity", target: "codex", expected: [true, true, true, true] },
    { alias: "antigravity", target: "agents", expected: [true, true, false, true] },
    { alias: "antigravity", target: "claude", expected: [true, true, false, true] },
  ] as const)(
    "keeps installed skills when the $alias root links to the $target root",
    async ({ alias, target, expected }) => {
      await writeCurrentBundle(sandbox.targets.sourceDir);
      const rootOf = {
        agents: "agentsDir",
        claude: "claudeDir",
        codex: "codexDir",
        antigravity: "antigravityDir",
      } as const;
      const aliasRoot = sandbox.targets[rootOf[alias]];
      const targetRoot = sandbox.targets[rootOf[target]];
      await fs.mkdir(targetRoot, { recursive: true });
      await fs.mkdir(path.dirname(aliasRoot), { recursive: true });
      await fs.symlink(targetRoot, aliasRoot, "dir");

      const installed = await installSkills(sandbox.targets, ALL_SKILLS);
      const updated = await autoUpdateInstalledSkills(sandbox.targets, ALL_SKILLS);

      expect(installed.state).toBe("up-to-date");
      expect(updated.state).toBe("up-to-date");
      expect((await fs.lstat(aliasRoot)).isSymbolicLink()).toBe(true);
      for (const name of ["agentlink", "agentlink-loop"]) {
        expect(await installedIn(sandbox.targets, name)).toEqual([...expected]);
      }
    },
  );

  it("keeps an installed skill when its Antigravity directory links to the shared copy", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await fs.mkdir(path.join(sandbox.targets.agentsDir, "agentlink"), { recursive: true });
    await fs.mkdir(sandbox.targets.antigravityDir, { recursive: true });
    await fs.symlink(
      path.join(sandbox.targets.agentsDir, "agentlink"),
      path.join(sandbox.targets.antigravityDir, "agentlink"),
      "dir",
    );

    const installed = await installSkills(sandbox.targets, ALL_SKILLS);
    const updated = await autoUpdateInstalledSkills(sandbox.targets, ALL_SKILLS);

    expect(installed.state).toBe("up-to-date");
    expect(updated.state).toBe("up-to-date");
    expect(
      (await fs.lstat(path.join(sandbox.targets.antigravityDir, "agentlink"))).isSymbolicLink(),
    ).toBe(true);
    expect(
      await fs.readFile(path.join(sandbox.targets.antigravityDir, "agentlink", "SKILL.md"), "utf8"),
    ).toBe("agentlink-v1");
  });

  it("keeps an installed skill when its Codex directory links to the shared copy", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await fs.mkdir(path.join(sandbox.targets.agentsDir, "agentlink"), { recursive: true });
    await fs.mkdir(sandbox.targets.codexDir, { recursive: true });
    await fs.symlink(
      path.join(sandbox.targets.agentsDir, "agentlink"),
      path.join(sandbox.targets.codexDir, "agentlink"),
      "dir",
    );

    const installed = await installSkills(sandbox.targets, ALL_SKILLS);
    const updated = await autoUpdateInstalledSkills(sandbox.targets, ALL_SKILLS);

    expect(installed.state).toBe("up-to-date");
    expect(updated.state).toBe("up-to-date");
    expect(
      await fs.readFile(path.join(sandbox.targets.agentsDir, "agentlink", "SKILL.md"), "utf8"),
    ).toBe("agentlink-v1");
  });

  it("repairs missing and edited skills without deleting a legacy directory", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await writeOnDiskSkill(sandbox.targets.agentsDir, "agentlink", { "SKILL.md": "stale" });
    await writeOnDiskSkill(sandbox.targets.agentsDir, "agentlink-chat", { "SKILL.md": "chat-old" });
    await writeOnDiskSkill(sandbox.targets.claudeDir, "agentlink-chat", { "SKILL.md": "chat-old" });
    await writeOnDiskSkill(sandbox.targets.codexDir, "agentlink-chat", { "SKILL.md": "chat-old" });

    const status = await updateSkills(sandbox.targets, ALL_SKILLS);

    expect(status).toEqual({
      state: "drift",
      ops: [{ kind: "delete", name: "agentlink-chat" }],
      available: ["agentlink", "agentlink-loop"],
      installed: ["agentlink", "agentlink-chat", "agentlink-loop"],
    });
    expect(
      await fs.readFile(path.join(sandbox.targets.agentsDir, "agentlink", "SKILL.md"), "utf-8"),
    ).toBe("agentlink-v1");
    expect(
      await fs.readFile(
        path.join(sandbox.targets.agentsDir, "agentlink-loop", "SKILL.md"),
        "utf-8",
      ),
    ).toBe("loop-v1");
    for (const dir of [
      sandbox.targets.agentsDir,
      sandbox.targets.claudeDir,
      sandbox.targets.codexDir,
    ]) {
      expect(await pathExists(path.join(dir, "agentlink-chat"))).toBe(true);
    }
  });

  it("defines updated as the state reached after preserving user files", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await writeOnDiskSkillToAllTargets(sandbox.targets, "agentlink", {
      "SKILL.md": "agentlink-v1",
    });
    await writeOnDiskSkillToAllTargets(sandbox.targets, "agentlink-loop", {
      "SKILL.md": "loop-v1",
    });
    await writeOnDiskSkill(sandbox.targets.agentsDir, "agentlink", {
      "SKILL.md": "stale",
      "hooks/guard.sh": "user guard",
    });
    await writeOnDiskSkill(sandbox.targets.claudeDir, "agentlink", {
      "SKILL.md": "agentlink-v1",
      "notes/local.md": "claude notes",
    });
    await writeOnDiskSkill(sandbox.targets.codexDir, "agentlink", {
      "SKILL.md": "agentlink-v1",
      "prompts/local.md": "codex prompt",
    });

    const status = await updateSkills(sandbox.targets, ALL_SKILLS);

    expect(status.state).toBe("up-to-date");
    expect(await getSkillsStatus(sandbox.targets, ALL_SKILLS)).toEqual({
      state: "up-to-date",
      ops: [],
      available: ["agentlink", "agentlink-loop"],
      installed: ["agentlink", "agentlink-loop"],
    });
    expect(
      await fs.readFile(
        path.join(sandbox.targets.agentsDir, "agentlink", "hooks", "guard.sh"),
        "utf-8",
      ),
    ).toBe("user guard");
    expect(
      await fs.readFile(
        path.join(sandbox.targets.claudeDir, "agentlink", "notes", "local.md"),
        "utf-8",
      ),
    ).toBe("claude notes");
    expect(
      await fs.readFile(
        path.join(sandbox.targets.codexDir, "agentlink", "prompts", "local.md"),
        "utf-8",
      ),
    ).toBe("codex prompt");
  });

  it("repairs secondary agent targets even when agents skills are current", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await writeOnDiskSkill(sandbox.targets.agentsDir, "agentlink", { "SKILL.md": "agentlink-v1" });
    await writeOnDiskSkill(sandbox.targets.agentsDir, "agentlink-loop", { "SKILL.md": "loop-v1" });
    await writeOnDiskSkill(sandbox.targets.claudeDir, "agentlink", { "SKILL.md": "agentlink-v1" });
    await writeOnDiskSkill(sandbox.targets.codexDir, "agentlink", { "SKILL.md": "agentlink-v1" });
    await writeOnDiskSkill(sandbox.targets.codexDir, "agentlink-loop", { "SKILL.md": "loop-v1" });

    const status = await updateSkills(sandbox.targets, ALL_SKILLS);

    expect(status.state).toBe("up-to-date");
    expect(
      await fs.readFile(
        path.join(sandbox.targets.claudeDir, "agentlink-loop", "SKILL.md"),
        "utf-8",
      ),
    ).toBe("loop-v1");
    expect(
      await fs.readFile(
        path.join(sandbox.targets.antigravityDir, "agentlink", "SKILL.md"),
        "utf-8",
      ),
    ).toBe("agentlink-v1");
    expect(
      await fs.readFile(
        path.join(sandbox.targets.antigravityDir, "agentlink-loop", "SKILL.md"),
        "utf-8",
      ),
    ).toBe("loop-v1");
  });

  it("auto-updates drifted installed skills", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await writeOnDiskSkill(sandbox.targets.agentsDir, "agentlink", {
      "SKILL.md": "stale",
      "hooks/guard.sh": "user guard",
    });

    const status = await autoUpdateInstalledSkills(sandbox.targets, ALL_SKILLS);

    expect(status.state).toBe("up-to-date");
    expect((await getSkillsStatus(sandbox.targets, ALL_SKILLS)).state).toBe("up-to-date");
    expect(
      await fs.readFile(path.join(sandbox.targets.agentsDir, "agentlink", "SKILL.md"), "utf-8"),
    ).toBe("agentlink-v1");
    expect(
      await fs.readFile(
        path.join(sandbox.targets.agentsDir, "agentlink", "hooks", "guard.sh"),
        "utf-8",
      ),
    ).toBe("user guard");
    expect(
      await fs.readFile(
        path.join(sandbox.targets.antigravityDir, "agentlink", "SKILL.md"),
        "utf-8",
      ),
    ).toBe("agentlink-v1");
  });

  it("does not auto-install skills on a clean machine", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);

    const status = await autoUpdateInstalledSkills(sandbox.targets, ALL_SKILLS);

    expect(status).toEqual({
      state: "not-installed",
      ops: [
        { kind: "add", name: "agentlink" },
        { kind: "add", name: "agentlink-loop" },
      ],
      available: ["agentlink", "agentlink-loop"],
      installed: [],
    });
    expect(await installedIn(sandbox.targets, "agentlink")).toEqual([false, false, false, false]);
  });

  it("is idempotent — running install twice keeps state at up-to-date", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);

    const first = await installSkills(sandbox.targets, ALL_SKILLS);
    const second = await installSkills(sandbox.targets, ALL_SKILLS);

    expect(first.state).toBe("up-to-date");
    expect(second.state).toBe("up-to-date");
  });
});

describe("uninstallSkills", () => {
  let sandbox: Sandbox;

  beforeEach(async () => {
    sandbox = await makeSandbox();
  });

  afterEach(async () => {
    await fs.rm(sandbox.root, { recursive: true, force: true });
  });

  it("removes every AgentLink skill from all targets and preserves user dirs and symlinks", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    await installSkills(sandbox.targets, ALL_SKILLS);
    for (const name of ["unslop", "tdd", "devbox"]) {
      await writeOnDiskSkill(sandbox.targets.agentsDir, name, { "SKILL.md": `user-${name}` });
    }
    await writeOnDiskSkill(sandbox.targets.antigravityDir, "user-agy-skill", {
      "SKILL.md": "user-agy",
    });
    const linkedSource = path.join(sandbox.root, "external-user-skill");
    await writeFiles(linkedSource, { "SKILL.md": "linked-user-skill" });
    await fs.symlink(
      linkedSource,
      path.join(sandbox.targets.antigravityDir, "linked-user-skill"),
      "dir",
    );

    const status = await uninstallSkills(sandbox.targets, ALL_SKILLS);

    expect(status.state).toBe("not-installed");
    for (const name of ["agentlink", "agentlink-loop", ...LEGACY_SKILL_NAMES]) {
      expect(await installedIn(sandbox.targets, name)).toEqual([false, false, false, false]);
    }
    for (const name of ["unslop", "tdd", "devbox"]) {
      expect(
        await fs.readFile(path.join(sandbox.targets.agentsDir, name, "SKILL.md"), "utf-8"),
      ).toBe(`user-${name}`);
    }
    expect(
      await fs.readFile(
        path.join(sandbox.targets.antigravityDir, "user-agy-skill", "SKILL.md"),
        "utf-8",
      ),
    ).toBe("user-agy");
    expect(
      (
        await fs.lstat(path.join(sandbox.targets.antigravityDir, "linked-user-skill"))
      ).isSymbolicLink(),
    ).toBe(true);
    expect(
      await fs.readFile(
        path.join(sandbox.targets.antigravityDir, "linked-user-skill", "SKILL.md"),
        "utf-8",
      ),
    ).toBe("linked-user-skill");
  });

  it("is a no-op when nothing is installed", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);

    const status = await uninstallSkills(sandbox.targets, ALL_SKILLS);

    expect(status.state).toBe("not-installed");
  });

  it("cleans up legacy skill names that linger in agents, claude, codex, and antigravity", async () => {
    await writeCurrentBundle(sandbox.targets.sourceDir);
    for (const dir of [
      sandbox.targets.agentsDir,
      sandbox.targets.claudeDir,
      sandbox.targets.codexDir,
      sandbox.targets.antigravityDir,
    ]) {
      await writeOnDiskSkill(dir, "agentlink-chat", { "SKILL.md": "chat-old" });
    }

    const status = await uninstallSkills(sandbox.targets, ALL_SKILLS);

    expect(status.state).toBe("not-installed");
    expect(await installedIn(sandbox.targets, "agentlink-chat")).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});
