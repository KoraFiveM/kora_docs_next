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
npm test             # Offline importer and recipe tests (.workspace/test/) with temporary local Git repositories
npm run test:build   # Build two fixture resources, each with two versions; verify output
npm run build        # Import pinned resource docs and build the actual site
npm run serve        # Serve build/ locally
```

## What belongs where

- Resource repositories own `docs/`, code, `fxmanifest.lua`, and release tags.
- The `txAdminRecipe` repository's `recipe.yaml` is the only list of resources and pins the released resource documentation included here (`# @kora release:` lines). It is read from the public recipe by default; set `RECIPE_PATH` to use a local file or `RECIPE_URL` for another URL.
- `docs/` contains shared, unversioned contributor and publishing guides.
- `src/css/custom.css` customizes the Cosmos theme with Kora neutral dark surfaces, lime `#95FF00`, and green `#22C55E`/`#4ADE80`.
- `src/pages/` contains the landing page and resource/version directory.
- `src/theme/DocVersionBadge/` wraps stock components to show a version dropdown for the active resource. Docusaurus handles version navigation and page matching.
- `.generated/`, `resource-*_versioned_docs/`, `resource-*_versioned_sidebars/`, and `resource-*_versions.json` are generated build inputs and ignored. Do not edit or commit them; they may be deleted when the site is stopped and are regenerated on the next start/build.

The favicon is a simple K monogram, not an official logo asset. Branding colours come from the original site's `src/styles.css`. Change appearance without changing the recipe or importer. Avoid replacing the stock router, sidebar, Markdown renderer, or syntax highlighter.

## Register a resource release

Releases are recorded in the resource's block in `recipe.yaml` (`KoraFiveM/txAdminRecipe`). Resources without Markdown get a clearly labelled placeholder until documentation is added.

Example block (replace the placeholder SHA with the real release commit):

```yaml
# @kora id: kora-inventory
# @kora kind: default
# @kora group: gameplay
# @kora description: Inventory.
# @kora docsPath: docs
# @kora release: 2.3.0 v2.3.0 REPLACE_WITH_FULL_40_CHARACTER_COMMIT_SHA
- action: download_github
  src: https://github.com/KoraFiveM/kora_inventory
  ref: main
  dest: ./resources/[kora]/kora_inventory
```

List `# @kora release: <version> <tag or -> <commit> [docsPath=..] [entryPage=..]` lines newest first; the first one is the latest release. Use `-` when a release has no tag (it is then fetched by commit). Each resource gets its own Docusaurus docs plugin instance. Version URLs stay explicit, including the latest version:

```text
/resources/kora-inventory/2.3.0/
/resources/kora-inventory/2.2.0/
/resources/kora-core/1.8.0/
```

`entryPage` (default `index`) is the Markdown document ID, normally `index`, without an extension. Use filename-based document IDs; do not override `id` in front matter. Relative Markdown and image links are resolved by Docusaurus. Keep assets inside the resource's `docsPath`.

The importer fetches the releases pinned in the recipe into temporary Git repositories on every start/build. It verifies available tags against the full pinned commit and checks the `fxmanifest.lua` version. If a historical tag has been removed, it fetches that exact commit SHA directly from GitHub; it never substitutes a branch or newer release. It copies committed regular files only; it rejects symlinks and submodules. It never executes resource install/build scripts or changes local resource checkouts. Only GitHub HTTPS source URLs are accepted by the CLI. Temporary Git repositories are removed after importing, and the generated Docusaurus inputs are ignored. A failed fetch or verification stops the build without replacing the last successful import; cached documentation is never used as a fallback. `npm run docs:sync` additionally requires every release tag to exist and verifies pinned compatibility resources that have no site docs.

MDX is executable build input: recipe changes are trusted-code changes and require review. Public repositories work without credentials. If a recipe source becomes private, local builds and CI need Git credentials with access to that repository; the docs repository's default token alone usually cannot read other private repos. Never put tokens in the recipe or clone URLs.

## Recipe format

`recipe.yaml` in `KoraFiveM/txAdminRecipe` is parsed by `scripts/recipe.mjs`; its README is the format spec. Each resource is a `# @kora` block followed by one `download_github` task. This site reads `id`, `kind`, `group`, `title`, `dependsOn`, `conflictsWith`, `description`, `docsPath`, `entryPage` and `release`, plus the task's `src`, `ref`, `dest` and optional `subpath`. Blocks marked `requires: private` are skipped.

- `dependsOn` is resolved transitively; unknown ids and cycles are rejected.
- Resources in the `compat` and `bridges` groups are third-party and are not docs plugins. `docs:sync` verifies that each pinned compat tag resolves to its commit and that the manifest version matches.
- Resources with no `release` lines are unreleased and are skipped by the importer.
- The reconciler inserts new `# @kora release:` lines without touching any other byte of the recipe.

The recipe is the only resource list. This repository has no catalog file and nothing generates the recipe. To add a resource, add its block to `recipe.yaml` in `KoraFiveM/txAdminRecipe`. The format of the `# @kora` blocks is in the txAdminRecipe README and in [txAdmin recipe or installer](./docs/installer/txadmin-recipe.md#the-official-recipe-file).

## Publication

CI runs offline tests, the multi-resource fixture build, and the actual site build from GitHub sources. Resource Markdown and Docusaurus version files are never committed by CI or release automation. GitHub Pages deploys the built site on pushes to `main`. The site and source repository are public.

Publish `build/` to your preferred static host. Set `DOCS_URL` to the real origin and `DOCS_BASE_URL` to the hosting path before building. The production site is served from the custom domain `https://docs.koraframe.work` at the root path, which is the default and what the deploy workflow sets (`DOCS_URL=https://docs.koraframe.work`, `DOCS_BASE_URL=/`). Only use `DOCS_BASE_URL=/kora_docs_next/` when publishing to a GitHub project Pages URL without the custom domain.

`.workspace/tools/check-recipe.mjs` checks the recipe, and with `RECIPE_PREVIOUS_PATH` (the recipe before a change) enforces append-only published entries: old releases cannot be removed or repinned, and their repository/docs path stays fixed. Protect release tags upstream too. Correct released documentation through the owning resource's release policy. Establish an archive policy before retaining large numbers of versions; every retained page participates in the site build.

## Release automation boundary

This repository imports already released resource versions. Automated version bumps to `fxmanifest.lua`, changelogs, and release tags belong in each resource repository's release workflow. Those workflows are not installed or changed here.

Next integrations can propose recipe-update PRs when resources release, and add a Kora-wide selector using the central deployment manifest. Neither requires reimplementing resource versioning. Existing hash URLs and JavaScript content from the original site need a separate migration and redirect map before replacing it.

## Site integrations

Local search indexes the guides and resource documentation. The graph links guides and the latest release of each resource. Markdown versions of pages and `llms.txt` are generated at build time.

Structured data is generated before `start` and `build`. The structured-data plugin currently supplies generic website and page metadata; its automatic front-matter discovery does not cover the versioned resource routes.

## Dependency maintenance

Docusaurus and direct dependencies are pinned in package.json, with a committed npm lockfile. Explicit overrides select patched `tinypool`, `serialize-javascript`, and `sockjs`'s `uuid`; remove them when upstream constraints adopt patched versions. Run the fixture build when updating these dependencies.

`npm audit` may still report the upstream `deepmerge` prototype-poisoning advisory through Docusaurus's SVG tooling; there is no patched published version in the current dependency line. Only reviewed repository content participates in builds. Recheck upstream fixes during dependency updates.

Automatic documentation patch releases are configured in `docs/publishing-resources.md`. They are disabled until the GitHub App secrets and repository variable are configured.
