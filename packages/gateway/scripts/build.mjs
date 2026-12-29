// Builds a folder that runs with nothing but Node: `node dist/gateway.mjs`.
//
//   npm run build:gateway                                    relay and links
//   npm run build:web --workspace=@agentlink/app             first, to include the web app

import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { precompressAssets } from "../../../scripts/precompress-assets.mjs";

const packageDir = fileURLToPath(new URL("..", import.meta.url));
const repoRoot = path.resolve(packageDir, "../..");
const outDir = path.join(packageDir, "dist");
const webExport = path.join(repoRoot, "packages/app/dist");
const docsDir = path.join(repoRoot, "public-docs");
const RAW_DOCS = "https://raw.githubusercontent.com/ngnearSINE/AgentLink/main/public-docs";

function readDocs() {
  return readdirSync(docsDir, { recursive: true, encoding: "utf8" })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => file.endsWith(".md") && !file.endsWith(".zh-CN.md"))
    .sort()
    .map((file) => {
      const text = readFileSync(path.join(docsDir, file), "utf8");
      const field = (name) => new RegExp(`^${name}: *(.*)$`, "m").exec(text)?.[1] ?? "";
      const [title, description] = [field("title"), field("description")].map((value) =>
        value.replace(/^"(.*)"$/, "$1"),
      );
      return { page: file.slice(0, -3), line: `- [${title}](${RAW_DOCS}/${file}): ${description}` };
    });
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

await build({
  entryPoints: [path.join(packageDir, "src/main.ts")],
  outfile: path.join(outDir, "gateway.mjs"),
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  conditions: ["source"],
  // Bundled CommonJS packages call require().
  banner: {
    js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
  },
});

const docs = readDocs();
writeFileSync(
  path.join(outDir, "docs.json"),
  JSON.stringify({
    docs: docs.map(({ page }) => page),
    llmsText: `# AgentLink\n\n> Run and manage coding agents from desktop, mobile, web, and the command line.\n\n## Docs\n\n${docs.map(({ line }) => line).join("\n")}\n`,
  }),
);

if (existsSync(path.join(webExport, "index.html"))) {
  cpSync(webExport, path.join(outDir, "web"), { recursive: true });
  await precompressAssets(path.join(outDir, "web"));
  console.log("Included the web app");
} else {
  console.log("No web app in packages/app/dist: this build serves the relay and the links only");
}
