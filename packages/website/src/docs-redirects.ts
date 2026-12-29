const LEGACY_DOCS_REDIRECTS: Record<string, string> = {
  "/docs/why": "/docs",
  "/docs/updates": "/docs/installation",
  "/docs/parallel-development": "/docs/workspaces",
  "/docs/worktrees/worktreeinclude": "/docs/worktrees",
  "/docs/supported-providers": "/docs/providers",
  "/docs/custom-providers": "/docs/providers/custom",
  "/docs/schedules-chat": "/docs/schedules",
  "/docs/schedules-cli": "/docs/schedules",
  "/docs/browser-when": "/docs/browser",
  "/docs/browser-tools": "/docs/reference/mcp",
  "/docs/metadata-generation": "/docs/configuration",
  "/docs/orchestration-workflows": "/docs/orchestration",
  "/docs/sdk/quickstart": "/docs/sdk",
  "/docs/sdk/agents": "/docs/sdk/agents-and-workspaces",
  "/docs/sdk/workspaces": "/docs/sdk/agents-and-workspaces",
  "/docs/sdk/providers": "/docs/sdk/providers-and-events",
  "/docs/sdk/events": "/docs/sdk/providers-and-events",
  "/docs/sdk/reference": "/docs/reference/sdk",
  "/docs/sdk/provider-options": "/docs/reference/sdk",
  "/docs/plugins/reference": "/docs/reference/plugins",
  "/docs/plugins/hooks": "/docs/reference/plugins",
  "/docs/plugins/migration": "/docs/plugins",
  "/docs/docker": "/docs/server/docker",
  "/docs/connectivity": "/docs/server/remote-access",
  "/docs/web-ui": "/docs/server/web-ui",
  "/docs/hub/workflows": "/docs/hub/triggers",
  "/docs/hub/configuration/hub-yml": "/docs/hub/configuration/reference",
};

export function getLegacyDocsRedirect(pathname: string): string | undefined {
  const trimmed = pathname.replace(/\/$/, "");
  const isMarkdown = trimmed.endsWith(".md");
  const base = isMarkdown ? trimmed.slice(0, -3) : trimmed;
  const ext = isMarkdown ? ".md" : "";

  const exact = LEGACY_DOCS_REDIRECTS[base];
  if (exact) {
    return `${exact}${ext}`;
  }

  // Old top-level and supported-providers paths moved under /docs/providers/<slug>.
  const topLevelProvider = /^\/docs\/(claude-code|codex|muse-code)$/.exec(base);
  if (topLevelProvider) {
    return `/docs/providers/${topLevelProvider[1]}${ext}`;
  }

  const supportedProvider =
    /^\/docs\/supported-providers\/(antigravity|claude-code|codex|fx|github-copilot|hoplite|muse-code|omp|opencode|pi)$/.exec(
      base,
    );
  if (supportedProvider) {
    return `/docs/providers/${supportedProvider[1]}${ext}`;
  }

  const pluginVersion =
    /^\/docs\/plugins\/v0\.[78](?:\/(index|reference|providers|migration))?$/.exec(base);
  if (!pluginVersion) return undefined;
  const page = pluginVersion[1];
  if (page === "reference") return `/docs/reference/plugins${ext}`;
  if (page === "providers") return `/docs/plugins/providers${ext}`;
  return `/docs/plugins${ext}`;
}
