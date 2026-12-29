// Single namespace for temporary GitHub repos created by AgentLink tests.
// Bulk cleanup relies on this prefix being unmistakable — never reuse `agentlink-`
// (collides with real repos like `agentlink`, `agentlink-website`).
export const TEMP_GITHUB_REPO_PREFIX = "agentlinktmp-";

export function createTempGithubRepoName(category: string): string {
  const rand = Math.random().toString(16).slice(2, 8);
  return `${TEMP_GITHUB_REPO_PREFIX}${category}-${Date.now()}-${rand}`;
}
