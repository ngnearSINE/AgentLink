// The Paseo -> AgentLink rename rules. Everything here is a pure string function.
//
// Order matters: names that must survive are masked first, then the specific identifiers
// (hosts, repository, bundle id) are rewritten, and the bare word goes last.

export const PRODUCT = {
  // The web app and the links are at the root of this host, the relay at `relayPath`.
  host: "agent.ngnear.dev",
  relayPath: "/server",
  repository: "ngnearSINE/AgentLink",
  // Container image names must be lowercase.
  image: "ghcr.io/ngnearsine/agentlink",
  bundleId: "dev.ngnear.agentlink",
  daemonPort: "6797",
  devDaemonPort: "6798",
};

const [REPOSITORY_OWNER, REPOSITORY_NAME] = PRODUCT.repository.split("/");

// Files that state who wrote the original. The license requires them to stay as they are.
const UNTOUCHED = /(^|\/)LICENSE[^/]*$/;
const LOCKFILE = /(^|\/)(package-lock\.json|Cargo\.lock|flake\.lock)$/;
const CHANGELOG = /(^|\/)CHANGELOG[^/]*\.md$/;
const TEST =
  /(\.(test|spec|fixtures?|e2e|electron)\.[^/]+$|(^|\/)(e2e|tests?|fixtures|test-utils|test-support|__tests__)\/)/;
// "a Paseo" is an English article here, but a preposition in Spanish and Portuguese.
const TRANSLATED =
  /((^|\/)i18n\/(?!resources\/en\.ts$)|README\.[a-z-]+\.md$|CHANGELOG\.[a-zA-Z-]+\.md$|fastlane\/metadata\/android\/(?!en-US\/)|public-docs\/[a-z]{2}(-[A-Z]{2})?\/)/;

// Repositories AgentLink still downloads from or talks to. They keep their real names.
const EXTERNAL_REPOSITORIES =
  "gpui-fast|react-native-gpui|zod-aot|hub|plugins|paseo-relay|claude-code-entrypoint-env";

const KEEP_EVERYWHERE = [
  new RegExp(
    `(?:git\\+)?https?://github\\.com/getpaseo/(?:${EXTERNAL_REPOSITORIES})(?![\\w-])[^\\s"'\`)>\\]]*`,
    "g",
  ),
  new RegExp(`(?<![@\\w])getpaseo/(?:${EXTERNAL_REPOSITORIES})(?![\\w-])`, "g"),
  // The public plugin directory, the hosted Hub and the author's sponsor page are Paseo's.
  /(?:https?:\/\/)?(?:hub|plugins)\\?\.paseo\\?\.sh/g,
  /https?:\/\/paseo\.sh\/(?:plugins|sponsor)(?![\w-])[^\s"'`)>\]]*/g,
  // Version suffixes and tags of the external packages above.
  /\d-paseo\.\d+/g,
];

// A numbered link in prose or a comment points at a real upstream discussion. In tests the
// same URL is fixture data that has to agree with the rest of the fixture.
const UPSTREAM_REFERENCE =
  /https:\/\/github\.com\/getpaseo\/paseo\/(?:issues|pull|discussions|commit|compare)\/(?!new\b)[\w.#-]+/g;
const UPSTREAM_LINK = /https:\/\/github\.com\/getpaseo\/paseo\/(?!releases)[^\s"'`)>\]]*/g;

const REPLACEMENTS = [
  // Distinct names that would otherwise become the same as another one.
  [/relay-next\.paseo\.sh/g, `relay-next.${PRODUCT.host}`],
  [/@paseo\/plugin(?![\w-])/g, "@agent-link/plugin"],
  // A `data-paseo-…` attribute as a dataset key. An inner capital would become another hyphen.
  [/(?<=dataset\.)paseo(?=[A-Z])/g, "agentlink"],
  [/\bpaseo(?=Markdown(?:Tag|Language|ImageSources|Ignore)\b)/g, "agentlink"],
  [/ghcr\.io\/getpaseo\/paseo/g, PRODUCT.image],
  [/(?<!@)\bgetpaseo\/paseo(?![\w-])/g, PRODUCT.repository],
  [/(?<!@)\bGetPaseo\/Paseo(?![\w-])/g, PRODUCT.repository],
  // Inside a regular expression literal.
  [/(?<!@)\bgetpaseo\\\/paseo(?![\w-])/g, PRODUCT.repository.replace("/", "\\/")],
  // The same repository written as an owner and a name, such as `owner: "getpaseo", repo: "paseo"`.
  // The updater downloads from it, so a missed one would trust somebody else's releases.
  [
    /(?<![\w@./-])getpaseo((?:["',}\s]|\\n)+(?:repo|repoName|name)["']?\s*[:=]\s*["']?)paseo(?![\w-])/g,
    (_match, between) => `${REPOSITORY_OWNER}${between}${REPOSITORY_NAME}`,
  ],
  [/(?<![\w@./-])getpaseo(?![\w.-])(?!\/\w)/g, REPOSITORY_OWNER],
  [/(?<=github\.com\/)getpaseo(?![\w/-])/g, REPOSITORY_OWNER],
  [/@getpaseo(?=\/|\b)/g, "@agentlink"],
  // `relay.paseo.sh:443`, with the slash of the path escaped inside a regular expression literal.
  [
    /(?<![\w-])relay(\\*)\.paseo\\*\.sh(:\d+)?(?![\w-])/g,
    (_match, escape, port = "") =>
      `${PRODUCT.host.replaceAll(".", `${escape}.`)}${port}${PRODUCT.relayPath.replaceAll("/", `${escape}/`)}`,
  ],
  [
    /(?<![\w-])(?:app(\\*)\.)?paseo(\\*)\.sh(?![\w-])/g,
    (_match, first, second) =>
      PRODUCT.host.replaceAll(".", `${first || second ? (first ?? second) : ""}.`),
  ],
  [
    /(?<![\w-])sh(\\*)\.paseo(?![\w-])/g,
    (_match, escape) => PRODUCT.bundleId.replaceAll(".", `${escape}.`),
  ],
  [/(?<![\w-])sh\/paseo(?![\w-])/g, PRODUCT.bundleId.replaceAll(".", "/")],
  [/(?<=Java_|\b)sh_paseo(?=_)/g, PRODUCT.bundleId.replaceAll(".", "_")],
];

const WORD_REPLACEMENTS = [
  [/getpaseo/g, "agentlink"],
  [/GetPaseo/g, "AgentLink"],
  [/PASEO/g, "AGENTLINK"],
  [/Paseo/g, "AgentLink"],
  [/paseo(?=[A-Z])/g, "agentLink"],
  [/paseo/g, "agentlink"],
];

const ARTICLE = /\b([Aa]) ((?:[`"'(*[]+)?(?:@getpaseo|paseo|Paseo|PASEO))/g;
const FRENCH_ELISION = /\b(d|qu|lorsqu|puisqu)e Paseo/gi;
const FRENCH = /i18n\/resources\/fr\.ts$/;

const MASK_OPEN = "\uE000";
const MASK_CLOSE = "\uE001";

function replacePort(text) {
  return text.replace(/(?<![\w.])676([78])(?![\w])/g, (_match, digit) =>
    digit === "7" ? PRODUCT.daemonPort : PRODUCT.devDaemonPort,
  );
}

export function createRebrander() {
  function applyNames(input) {
    let text = input;
    for (const [pattern, replacement] of REPLACEMENTS) text = text.replace(pattern, replacement);
    for (const [pattern, replacement] of WORD_REPLACEMENTS) {
      text = text.replace(pattern, replacement);
    }
    return text;
  }

  function renameText(input, path) {
    if (UNTOUCHED.test(path)) return input;

    const kept = [];
    const keep = [...KEEP_EVERYWHERE];
    if (CHANGELOG.test(path)) keep.unshift(UPSTREAM_LINK);
    else if (!TEST.test(path)) keep.unshift(UPSTREAM_REFERENCE);

    let text = input;
    for (const pattern of keep) {
      text = text.replace(pattern, (match) => {
        kept.push(match);
        return `${MASK_OPEN}${kept.length - 1}${MASK_CLOSE}`;
      });
    }

    if (FRENCH.test(path)) text = text.replace(FRENCH_ELISION, "$1’Paseo");
    if (!TRANSLATED.test(path)) text = text.replace(ARTICLE, "$1n $2");
    text = applyNames(text);
    if (!LOCKFILE.test(path) && !CHANGELOG.test(path) && !path.endsWith(".svg")) {
      text = replacePort(text);
    }

    // Masks can nest when one kept pattern contains another, so unwrap from the outside in.
    const mask = new RegExp(`${MASK_OPEN}(\\d+)${MASK_CLOSE}`, "g");
    while (mask.test(text)) text = text.replace(mask, (_match, index) => kept[Number(index)]);
    return text;
  }

  return { renamePath: applyNames, renameText };
}
