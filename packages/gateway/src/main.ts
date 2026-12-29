/**
 * Settings, all optional:
 *
 *   AGENTLINK_GATEWAY_LISTEN           Address and port. Default 127.0.0.1:8787.
 *   AGENTLINK_GATEWAY_ALLOWED_DAEMONS  Server IDs that may use the relay, separated by commas.
 *                                      Without it any daemon may.
 */

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pino } from "pino";
import { createGateway } from "./gateway.js";

const SHUTDOWN_MS = 3000;

// The build puts these files next to the bundle.
const root = path.dirname(fileURLToPath(import.meta.url));
const webAppDir = path.join(root, "web");
const { docs, llmsText } = JSON.parse(readFileSync(path.join(root, "docs.json"), "utf8")) as {
  docs: string[];
  llmsText: string;
};

const logger = pino({ name: "agentlink-gateway" });
const listen = process.env.AGENTLINK_GATEWAY_LISTEN?.trim() || "127.0.0.1:8787";
const separator = listen.lastIndexOf(":");
const host = listen.slice(0, separator);
const port = Number(listen.slice(separator + 1));
if (separator < 1 || !Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`AGENTLINK_GATEWAY_LISTEN must look like 127.0.0.1:8787, not ${listen}`);
}
const allowedDaemons = (process.env.AGENTLINK_GATEWAY_ALLOWED_DAEMONS ?? "")
  .split(",")
  .map((id) => id.trim())
  .filter(Boolean);

const gateway = createGateway({
  webAppDir: existsSync(path.join(webAppDir, "index.html")) ? webAppDir : null,
  docs: new Set(docs),
  llmsText,
  relay: allowedDaemons.length > 0 ? { allowedServerIds: new Set(allowedDaemons) } : {},
  logger,
});
gateway.server.listen(port, host, () => {
  logger.info({ listen, allowedDaemons: allowedDaemons.length || "any" }, "Gateway is listening");
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    gateway.close();
    setTimeout(() => process.exit(0), SHUTDOWN_MS).unref();
  });
}
