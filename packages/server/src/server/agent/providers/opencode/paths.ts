import path from "node:path";

import { resolveAgentLinkHome } from "../../../agentlink-home.js";

const OPENCODE_HOME_DIRNAME = "opencode-home";

export function resolveOpenCodeHomeDir(env: NodeJS.ProcessEnv = process.env): string {
  return path.join(resolveAgentLinkHome(env), OPENCODE_HOME_DIRNAME);
}
