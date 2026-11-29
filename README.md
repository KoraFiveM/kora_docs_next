# Kora Docs Next

A minimal Docusaurus site for Kora guides and independently versioned resource documentation. The existing `KoraFiveM/kora_docs` site is untouched. This is a fresh foundation; existing JavaScript reference content has not been migrated.

## Run locally

Use Node 22 (see `.nvmrc`) and Git:

```sh
npm ci
npm start
```

`npm start` fetches resource documentation directly from the pinned GitHub releases, then starts Docusaurus. Starting or building the site requires internet access; the public resource repositories need no credentials. No resource checkout or committed documentation cache is needed.

```sh
npm test             # Offline importer tests with temporary local Git repositories
npm run test:build   # Build two fixture resources, each with two versions; verify output
npm run build        # Import pinned resource docs and build the actual site
npm run serve        # Serve build/ locally
```

## What belongs where

- Resource repositories own `docs/`, code, `fxmanifest.lua`, and release tags.
- `catalog/resources.json` pins the released resource documentation included here and is published as raw JSON at `/resources.json`.
- `docs/` contains shared, unversioned contributor and publishing guides.
- `src/css/custom.css` customizes the Cosmos theme with Kora neutral dark surfaces, lime `#95FF00`, and green `#22C55E`/`#4ADE80`.
- `src/pages/` contains the landing page and resource/version directory.
- `src/theme/DocVersionBadge/` wraps stock components to show a version dropdown for the active resource. Docusaurus handles version navigation and page matching.
- `.generated/`, `resource-*_versioned_docs/`, `resource-*_versioned_sidebars/`, and `resource-*_versions.json` are generated build inputs and ignored. Do not edit or commit them; they may be deleted when the site is stopped and are regenerated on the next start/build.

The favicon is a simple K monogram, not an official logo asset. Branding colours come from the original site's `src/styles.css`. Change appearance without changing the catalog or importer. Avoid replacing the stock router, sidebar, Markdown renderer, or syntax highlighter.

## Register a resource release

The catalog lists every Kora resource at `v0.1.0`. Resources without Markdown get a clearly labelled placeholder until documentation is added.

Example structure (replace the placeholder SHA with the real release commit):

```json
{
  "schemaVersion": 3,
  "resources": [
    {
      "id": "kora_inventory",
      "title": "Kora Inventory",
      "repository": "https://github.com/KoraFiveM/kora_inventory.git",
      "docsPath": "docs",
      "entryPage": "index",
      "latest": "2.3.0",
      "versions": [
        {
          "version": "2.3.0",
          "tag": "v2.3.0",
          "commit": "REPLACE_WITH_FULL_40_CHARACTER_COMMIT_SHA"
        }
      ]
    }
  ]
}
```

List versions newest first; `latest` explicitly selects a stable release. Each resource gets its own Docusaurus docs plugin instance. Version URLs stay explicit, including the latest version:

```text
/resources/kora_inventory/2.3.0/
/resources/kora_inventory/2.2.0/
/resources/kora_core/1.8.0/
```

`entryPage` is the Markdown document ID, normally `index`, without an extension. Use filename-based document IDs; do not override `id` in front matter. Relative Markdown and image links are resolved by Docusaurus. Keep assets inside the resource's `docsPath`.

The importer fetches the catalogued releases into temporary Git repositories on every start/build. It verifies available tags against the full pinned commit and checks the `fxmanifest.lua` version. If a historical tag has been removed, it fetches that exact commit SHA directly from GitHub; it never substitutes a branch or newer release. It copies committed regular files only; it rejects symlinks and submodules. It never executes resource install/build scripts or changes local resource checkouts. Only GitHub HTTPS source URLs are accepted by the CLI. Temporary Git repositories are removed after importing, and the generated Docusaurus inputs are ignored. A failed fetch or verification stops the build without replacing the last successful import; cached documentation is never used as a fallback. `npm run docs:sync` additionally requires every release tag to exist and verifies pinned compatibility resources that have no site docs.

MDX is executable build input: catalog changes are trusted-code changes and require review. Public repositories work without credentials. If a catalog source becomes private, local builds and CI need Git credentials with access to that repository; the docs repository's default token alone usually cannot read other private repos. Never put tokens in the catalog or clone URLs.

## Catalog schema v3: types, creators, subpaths

`schemaVersion` 3 (v2 files still read) adds optional fields; `kind`/`group` are unchanged:

- `type`: `compat` | `bridge` | `creator`. Omitted = default Kora resource. Typed entries use these folders: compat `[compat]/<name>`, bridge `[bridges]/<name>`, creator `[creators]/[<creatorId>]/<name>` (the creator folder is bracketed so FiveM scans it).
- top-level `creators`: `[{id, name, url, description}]`; resources of `type: creator` carry `"creator": "<id>"`.
- `dependsOn` works across types and is resolved transitively (creator -> bridge -> compat `ox-lib`); unknown ids and cycles are rejected.
- `subpath`: folder inside `repository` holding the resource (currently unused: the compat entries now each have their own repository with the manifest at the root, but the importer still supports it).
- `compat` entries are third-party shims with their own tagged repositories (`KoraFiveM/ox_lib`, `oxmysql`, `qb-core`, `PolyZone`, `mysql-async`), folder `[compat]/<name>`. Like every resource they pin `tag` and `commit`; `docs:sync` verifies the tag resolves to the commit and the manifest version matches. They have `docsAvailable: false` and are not docs plugins.
- `kind: optional` entries (e.g. `ox-lib`) are excluded from the legacy default manifest/arrays.
- Third-party bridge/creator entries must pin real verified tags/commits.

## txAdmin recipe and frozen catalog membership

`txAdminRecipe/recipe.yaml` is hand-authored and is the source of truth for which resources make up a Kora server (kind, group, dependencies, conflicts, default selection, repository, folder and ref). Nothing generates it any more: the catalog sync workflow, `notify-recipe.yml` and the recipe output of `tools/generate.py` were removed. The format of the `# @kora` blocks is documented in [txAdmin recipe or installer](./docs/installer/txadmin-recipe.md#the-official-recipe-file) and in the txAdminRecipe README.

The catalog keeps what only it can provide: docs data (`docsPath`, `entryPage`, `title`, `description`) and the release pins (`versions[]`, `latest`) used by prod installs, joined to the recipe by `id`. The membership fields (`kind`, `defaultOn`, `type`, `group`, `order`, `dependsOn`, `repository`, `path`, `branch`) are **frozen legacy data**: installers up to 0.8.x still read this file, so they are not deleted in this release. Do not edit them to change what a server installs; edit the recipe. CI runs `node scripts/check-catalog.mjs --recipe <recipe url>`, which fails when the ids of catalog resources of kind `kora`/`dependency` differ from the recipe's `core`/`default` blocks. Removing the legacy fields is post-release work.

To add a resource: add its block to `recipe.yaml` (txAdminRecipe PR), then add its catalog entry here with the same `id` if it is a default resource or has docs.

`tools/generate.py` only keeps the old `resources.manifest` / `resources.sh` outputs for the archived `kora_install` setup script (`python3 tools/generate.py --include-internal`; CI uses `--check`).

## Publication

CI runs offline tests, the multi-resource fixture build, and the actual site build from GitHub sources. Resource Markdown and Docusaurus version files are never committed by CI or release automation. GitHub Pages deploys the built site on pushes to `main`. The site and source repository are public.

Publish `build/` to your preferred static host. Set `DOCS_URL` to the real origin and `DOCS_BASE_URL` to the hosting path before building. The production site is served from the custom domain `https://docs.koraframe.work` at the root path, which is the default and what the deploy workflow sets (`DOCS_URL=https://docs.koraframe.work`, `DOCS_BASE_URL=/`). Only use `DOCS_BASE_URL=/kora_docs_next/` when publishing to a GitHub project Pages URL without the custom domain.

CI enforces append-only published catalog entries: old releases cannot be removed or repinned, and their repository/docs path stays fixed. Protect release tags upstream too. Correct released documentation through the owning resource's release policy. Establish an archive policy before retaining large numbers of versions; every retained page participates in the site build.

## Release automation boundary

This repository imports already released resource versions. Automated version bumps to `fxmanifest.lua`, changelogs, and release tags belong in each resource repository's release workflow. Those workflows are not installed or changed here.

Next integrations can propose catalog-update PRs when resources release, and add a Kora-wide selector using the central deployment manifest. Neither requires reimplementing resource versioning. Existing hash URLs and JavaScript content from the original site need a separate migration and redirect map before replacing it.

## Site integrations

Local search indexes the guides and resource documentation. The graph links guides and the latest release of each resource. Markdown versions of pages and `llms.txt` are generated at build time.

Structured data is generated before `start` and `build`. The structured-data plugin currently supplies generic website and page metadata; its automatic front-matter discovery does not cover the versioned resource routes.

## Dependency maintenance

Docusaurus and direct dependencies are pinned in package.json, with a committed npm lockfile. Explicit overrides select patched `tinypool`, `serialize-javascript`, and `sockjs`'s `uuid`; remove them when upstream constraints adopt patched versions. Run the fixture build when updating these dependencies.

`npm audit` may still report the upstream `deepmerge` prototype-poisoning advisory through Docusaurus's SVG tooling; there is no patched published version in the current dependency line. Only reviewed repository content participates in builds. Recheck upstream fixes during dependency updates.

Automatic documentation patch releases are configured in `docs/publishing-resources.md`. They are disabled until the GitHub App secrets and repository variable are configured.
