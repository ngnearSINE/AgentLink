# Brand assets

Canonical marks, lockups, and wordmark font for **AgentLink** and **AgentLink Hub**. These are the source assets for the icons across the app, desktop client, website, docs, and Hub.

## Brand architecture

- **AgentLink** (one-line A mark): the local client, daemon, CLI, SDK, and small account features (sign-in, share links, tunnels).
- **AgentLink Hub** (flower mark): the software factory, team features, hosted service, and paid plans (`Hub Free`, `Hub Solo`, `Hub Team`).
- **Hub** (flower mark + `Hub`): used only where AgentLink is already on screen, such as inside the Hub dashboard header.

## Specifications

### Marks

Both marks are single-line stroked paths on a `700 × 700` viewBox with `stroke-linecap="round"` and `stroke-linejoin="round"`. Both are centered to a `527`-unit ink footprint:

- **AgentLink (`marks/agentlink-*.svg`)**: the letter A drawn as one line that climbs the left leg, comes down the right one, turns at the foot, and links back into the leg it started from. Uniform `60` stroke width.
- **AgentLink Hub (`marks/agentlink-hub-*.svg`)**: five-petal looped flower (variant A) with a `12°` clockwise petal lean, sized to the same `527` footprint with a `50` stroke.

Colors:

- `white` (`#FFFFFF`) for dark surfaces (`#101615`, `#101010`, `#000000`)
- `black` (`#000000`) for light surfaces
- `green` (`#20744A`) brand accent

### Lockups

All lockups (`lockups/*.svg`) share a `156`-unit height (`140`-unit flower ink height with `8` units above and below, room for the `g` in AgentLink) so stacked lockups align cleanly:

- **Font**: Plus Jakarta Sans SemiBold (`600`), bundled in `fonts/PlusJakartaSans-SemiBold.ttf` under the SIL Open Font License 1.1 (`fonts/OFL.txt`).
- **Outlined text**: lockup SVGs outline the wordmark to `<path>` elements so they render identically everywhere without the font installed.
- **Proportions**: marks are `15%` larger against text and `20%` closer than the original website header baseline (`24 px` box, `12 px` gap, `18 px` text).
- **Optical balance**: in the `agentlink` lockup, the mark is scaled to `94%` (`stroke-width` proportional) so `AgentLink`, `AgentLink Hub`, and `Hub` sit at equal visual weight when shown together.

## Files

```text
assets/brand/
  build.mjs                     Regenerates all marks and lockups
  build-app-icons.mjs           Regenerates the app icons, favicons, and share image
  app-icons/
    agentlink-lit.png
    agentlink-dev-lit.png
  fonts/
    PlusJakartaSans-SemiBold.ttf
    OFL.txt
  marks/
    agentlink-white.svg
    agentlink-black.svg
    agentlink-green.svg
    agentlink-hub-white.svg
    agentlink-hub-black.svg
    agentlink-hub-green.svg
  lockups/
    agentlink-white.svg
    agentlink-black.svg
    agentlink-hub-white.svg
    agentlink-hub-black.svg
    hub-white.svg
    hub-black.svg
```

## Regenerate

```sh
node assets/brand/build.mjs
```

The app draws the mark and the AgentLink lockup from path constants in `packages/app/src/components/icons/agentlink-logo.tsx`; copy the new paths there. Its test fails until they match.

## App icons

`build-app-icons.mjs` renders every desktop and mobile app icon, the favicons, and the website's share image from `marks/agentlink-white.svg`: the white mark on a black tile, and a blueprint tile for desktop development builds. Regenerate them after changing the mark:

```sh
node assets/brand/build-app-icons.mjs
```

The icons that ship are flat. Each platform masks and lights its own icons, so lit artwork ends up lit twice. `app-icons/` keeps a lit version of the two desktop icons, a baked approximation of macOS Liquid Glass. Nothing uses them.

The packaged Mac app (`packages/desktop/assets/icon.icon`) and the iOS app (`packages/app/assets/images/AgentLink.icon`) take their icons from Icon Composer documents the script writes. Xcode's `actool` (26 or later) compiles them into live Liquid Glass layers plus dark, tinted, clear, and pre-26 fallback assets. iOS builds use only `AgentLink.icon`; `packages/app/assets/images/icon.png` serves the root Expo `icon` field and Android legacy icons, and the Nix desktop build uses `icon.icns` because it has no Xcode.

Android uses separate `android-icon-foreground.png` and `android-icon-monochrome.png` layers sized to keep the mark inside the `66 dp` circular safe zone on a `108 dp` adaptive canvas, plus a full-bleed opaque `512 × 512` store icon at `fastlane/metadata/android/en-US/images/icon.png` for Google Play and F-Droid. The web manifest splits rounded `purpose: "any"` icons from full-bleed opaque `purpose: "maskable"` icons sized inside the central `80%` safe circle.

To see what Apple renders from either Icon Composer document without packaging the app, export it with Icon Composer's command line tool on a Mac:

```sh
"/Applications/Xcode.app/Contents/Applications/Icon Composer.app/Contents/Executables/ictool" \
  packages/app/assets/images/AgentLink.icon --export-image --output-file icon.png \
  --platform iOS --rendition Default --width 1024 --height 1024 --scale 1
```

`--rendition` also takes `Dark`, `TintedLight`, `TintedDark`, `ClearLight`, and `ClearDark`.
