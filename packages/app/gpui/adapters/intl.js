import { installIntlPolyfills } from "./intl-polyfill";

installIntlPolyfills(() => require("../desktop/src/NativeAgentLinkDesktop").default.timezone());
