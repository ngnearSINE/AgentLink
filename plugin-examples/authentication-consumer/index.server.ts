import type { PluginServerContext } from "@agentlink/plugin/server";
import { registerConsumer } from "./server/consumer";
export default function contribute(server: PluginServerContext) {
  return registerConsumer(server);
}
