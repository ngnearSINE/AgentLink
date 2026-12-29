import { getLegacyDocsRedirect } from "../../website/src/docs-redirects.js";

const REPOSITORY = "ngnearSINE/AgentLink";
const PAGES = `https://github.com/${REPOSITORY}/blob/main`;
const RAW = `https://raw.githubusercontent.com/${REPOSITORY}/main`;

const FIXED_LINKS: Record<string, string> = {
  "/changelog": `${PAGES}/CHANGELOG.md`,
  "/download": `https://github.com/${REPOSITORY}/releases/latest`,
};

/**
 * Where a link printed by AgentLink leads. The product links to a documentation site, and AgentLink
 * publishes none, so the same pages are read in the repository.
 *
 * `docs` holds every page under public-docs without its extension, such as `server/docker`.
 */
export function resolveLink(pathname: string, docs: ReadonlySet<string>): string | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  const fixed = FIXED_LINKS[path];
  if (fixed) return fixed;
  if (/^\/schemas\/[\w.-]+\.json$/.test(path)) return `${RAW}/packages/website/public${path}`;
  if (path !== "/docs" && !path.startsWith("/docs/")) return null;

  const current = getLegacyDocsRedirect(path) ?? path;
  // Agents ask for the Markdown itself, people for a page.
  const wantsMarkdown = current.endsWith(".md");
  const slug = current.replace(/\.md$/, "").replace(/^\/docs\/?/, "");
  const page = [slug, slug ? `${slug}/index` : "index"].find((name) => docs.has(name));
  if (page) return `${wantsMarkdown ? RAW : PAGES}/public-docs/${page}.md`;
  return `${PAGES}/public-docs/index.md`;
}
