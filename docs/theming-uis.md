---
title: Theming resource UIs
sidebar_position: 8
---

# Theming resource UIs

Every player-facing Kora UI takes its colours and fonts from `kora_theme`. Changing `theme.json`, a player's `/theme` colour, or a font in `/config` updates open UIs live, without a restart. A UI that hardcodes either one stops following those changes, so do not.

## Integration

In the page's `<head>`:

```html
<link rel="stylesheet" href="https://cfx-nui-kora_theme/theme.css" />
<script src="https://cfx-nui-kora_theme/theme.js?v=5" defer></script>
```

Vite projects use the `kora_theme/vite-plugin.mjs` helper and the `__KORA_THEME_BASE__` placeholder instead of the literal URL; the plugin writes the versioned URL.

In `fxmanifest.lua`:

```lua
dependency 'kora_theme'
client_script '@kora_theme/client/bridge.lua'
```

Use one `dependency` line per resource. The plural `dependencies { ... }` form does not guarantee load order.

The bridge forwards the player colour (`kora_theme:override`), font changes (`kora_theme:fonts`) and refreshes to the UI frame. Pages with no persistent frame, such as the loading screen, only follow `theme.json` and keep a synced copy of the theme files (`tools/sync-theme.mjs`).

## Rules

- Colours: `hsl(var(--primary))`, `hsl(var(--foreground))`, `hsl(var(--success))` and the other tokens listed in `kora_theme/theme.js`. Use `--brand-soft`, `--brand-border` and `--primary-foreground` instead of computing tints from a hex value. In Tailwind, map colours to the variables, as `kora_lib`, `kora_hud` and `kora_chat` do.
- Fonts: `var(--font-sans)`, `var(--font-heading)`, `var(--font-mono)`. Never set a literal `font-family`, ship `@font-face` rules or bundle font files. To offer another typeface, add it to the `kora_theme` font catalog.
- Allowed literals: neutral black or white `rgb(0 0 0 / x)` overlays and shadows, colours that carry data (dispatch priority colours, a user-picked colour, status artwork) and artwork or mock data such as `kora_phone` cover art.
- Do not redefine the reserved global tokens (`--background`, `--primary`, `--radius` and so on) in a resource's CSS.

`kora_theme/.workspace/test/consumers.sh` enforces the manifest, bridge and page-link rules for every UI resource, and fails when a consumer stylesheet contains a hex colour, an `@font-face` or a literal `font-family`.

## Committed bundles

FiveM serves the committed output (`web/build`, `ui/dist`), so a source change must ship with a rebuilt bundle. Rebuild with the repository lockfile (`pnpm install --frozen-lockfile` or `npm ci`, then the build script) and commit the result. The `Build up to date` workflow in `kora_lib`, `kora_multichar` and `kora_emotemenu` rebuilds on every pull request and fails if the committed output differs.

## Exempt tools

`fft` and `kora_image_maker` are developer tools, not player UIs, and are not themed. They are not part of the release recipe.
