import { runAcpProvider } from "@agentlink/plugin/server/acp";
import type { ProviderRegistration } from "@agentlink/plugin/server/provider";
import { fileToolTransformer } from "./file-tools.js";

export function createFxProvider(): ProviderRegistration {
  return {
    requiresConfiguration: true,
    ...runAcpProvider({
      id: "fx",
      label: "fx",
      description: "Vercel Labs' native coding agent through `fx acp`",
      icon: "icon.svg",
      command: ["fx", "acp"],
      transformers: [fileToolTransformer],
    }),
    docsUrl: "https://agentlink.ngnear.dev/docs/supported-providers/fx",
  };
}
