import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { pino } from "pino";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { createGateway, type Gateway } from "./gateway.js";
import { resolveLink } from "./links.js";

const docs = new Set(["index", "cli", "server/docker", "providers/index", "providers/codex"]);
const blob = "https://github.com/ngnearSINE/AgentLink/blob/main/public-docs";
const raw = "https://raw.githubusercontent.com/ngnearSINE/AgentLink/main";

describe("links", () => {
  it.each([
    ["/docs", `${blob}/index.md`],
    ["/docs/cli/", `${blob}/cli.md`],
    ["/docs/providers", `${blob}/providers/index.md`],
    ["/docs/providers.md", `${raw}/public-docs/providers/index.md`],
    ["/docs/supported-providers/codex", `${blob}/providers/codex.md`],
    ["/docs/docker", `${blob}/server/docker.md`],
    ["/docs/nothing-here", `${blob}/index.md`],
    [
      "/schemas/agentlink.config.v1.json",
      `${raw}/packages/website/public/schemas/agentlink.config.v1.json`,
    ],
    ["/download", "https://github.com/ngnearSINE/AgentLink/releases/latest"],
  ])("sends %s to %s", (from, to) => {
    expect(resolveLink(from, docs)).toBe(to);
  });

  it("leads nowhere else", () => {
    expect(resolveLink("/schemas/../secret", docs)).toBeNull();
    expect(resolveLink("/documents", docs)).toBeNull();
  });
});

describe("gateway", () => {
  let gateway: Gateway;
  let webAppDir: string;
  let origin: string;

  beforeAll(async () => {
    webAppDir = mkdtempSync(path.join(tmpdir(), "agentlink-gateway-"));
    writeFileSync(path.join(webAppDir, "index.html"), "<html><head></head><body>app</body></html>");
    gateway = createGateway({
      webAppDir,
      docs,
      llmsText: "# AgentLink",
      logger: pino({ level: "silent" }),
    });
    gateway.server.listen(0, "127.0.0.1");
    await once(gateway.server, "listening");
    origin = `127.0.0.1:${(gateway.server.address() as AddressInfo).port}`;
  });

  afterAll(() => {
    gateway.server.closeAllConnections();
    gateway.close();
    rmSync(webAppDir, { recursive: true, force: true });
  });

  it("serves the app on any page without telling it to connect here", async () => {
    for (const page of ["/", "/pair", "/h/some-host"]) {
      const response = await fetch(`http://${origin}${page}`);
      expect(await response.text()).toBe("<html><head></head><body>app</body></html>");
      expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    }
  });

  it("redirects links and reports health", async () => {
    const link = await fetch(`http://${origin}/docs/cli`, { redirect: "manual" });
    expect([link.status, link.headers.get("location")]).toEqual([302, `${blob}/cli.md`]);
    for (const page of ["/server", "/server/health"]) {
      const response = await fetch(`http://${origin}${page}`);
      expect(await response.json()).toEqual({ status: "ok", connections: 0 });
    }
    expect((await fetch(`http://${origin}/server/ws`)).status).toBe(426);
    expect((await fetch(`http://${origin}/server/other`)).status).toBe(404);
  });

  it("relays on /server/ws only", async () => {
    const daemon = new WebSocket(`ws://${origin}/server/ws?serverId=d1&role=server&v=2`);
    const [message] = await once(daemon, "message");
    expect(JSON.parse(String(message))).toEqual({ type: "sync", connectionIds: [] });
    daemon.close();
    for (const page of ["/ws", "/server", "/serverws"]) {
      const elsewhere = new WebSocket(`ws://${origin}${page}?serverId=d1&role=server&v=2`);
      const [, response] = await once(elsewhere, "unexpected-response");
      expect(response.statusCode).toBe(404);
    }
  });
});
