import type { PluginServerContext } from "@agentlink/plugin/server";
import { registerSource } from "./server/source.js";
export default function contribute(server: PluginServerContext) {
  registerSource(server);
  return () => {};
}
