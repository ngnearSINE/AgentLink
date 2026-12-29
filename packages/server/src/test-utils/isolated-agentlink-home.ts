import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll } from "vitest";

export function isolateAgentLinkHome(): void {
  let previousHome: string | undefined;
  let home: string | undefined;

  beforeAll(async () => {
    previousHome = process.env.AGENTLINK_HOME;
    home = await mkdtemp(path.join(tmpdir(), "agentlink-test-home-"));
    process.env.AGENTLINK_HOME = home;
  });

  afterAll(async () => {
    if (previousHome === undefined) {
      delete process.env.AGENTLINK_HOME;
    } else {
      process.env.AGENTLINK_HOME = previousHome;
    }
    if (home) {
      await rm(home, { recursive: true, force: true, maxRetries: 3 });
    }
  });
}
