import os from "node:os";
import path from "node:path";

function expandHomeDir(input: string): string {
  if (input.startsWith("~/")) {
    return path.join(os.homedir(), input.slice(2));
  }
  if (input === "~") {
    return os.homedir();
  }
  return input;
}

export function resolveAgentLinkHome(env: NodeJS.ProcessEnv = process.env): string {
  // A blank value counts as unset: path.resolve("") is the working directory.
  const configured = env.AGENTLINK_HOME?.trim() ? env.AGENTLINK_HOME : "~/.agentlink";
  return path.resolve(expandHomeDir(configured));
}
