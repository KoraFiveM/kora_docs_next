---
title: Publishing resources
sidebar_position: 3
---

# Publishing resources

Resource documentation is published from tagged commits. The automatic reconciler checks `dev` every ten minutes and can also be run manually. When only documentation and contributor instructions have changed since the latest release, it increments the resource patch version, commits `fxmanifest.lua`, creates the matching tag, and records its pinned GitHub commit as a new `# @kora release:` line in `recipe.yaml` of the `KoraFiveM/txAdminRecipe` repository, and starts the Pages workflow to publish it.

If code changes are mixed in with documentation changes, the reconciler reports the resource for a deliberate release instead of guessing that a patch bump is safe. Existing released recipe entries and tags stay pinned. A version commit to `dev` triggers the existing shared-dev deployment workflow.

For manual publication, release the resource in its own repository, add a `# @kora release: <version> <tag> <full commit SHA> docsPath=.workspace/docs` line (newest first, above the older ones) to the resource's block in `recipe.yaml` in the `txAdminRecipe` repository, then run `RECIPE_PATH=/path/to/recipe.yaml npm run build` with access to the resource repos to check it. Submit only the recipe change. Resource docs live in `.workspace/docs/` from the next release; older releases keep `docs/`. Set the block's `# @kora docsPath:` to `.workspace/docs` and give every existing release line an explicit `docsPath=docs`, so published versions still import from their old path.

Start/build reads the resource list and release pins from the public recipe (`RECIPE_PATH` points it at a local file) and imports the pinned docs directly from GitHub. Generated Markdown, sidebars and version lists are ignored build inputs; do not include them in publication commits. `npm run docs:sync` is an additional tag audit that requires all historical release tags to remain available.

## Adding a resource to a Kora server

The recipe in the [txAdminRecipe](https://github.com/KoraFiveM/txAdminRecipe) repository (`recipe.yaml`) is the only list of Kora resources. It defines what a server installs and carries each resource's title, description, docs source (`docsPath`, `entryPage`) and release pins (`# @kora release:` lines). This site reads it; there is no separate catalog file.

To add a resource, open a txAdminRecipe pull request that adds a `# @kora` block (see [the official recipe file](./installer/txadmin-recipe.md#the-official-recipe-file)) after the blocks it depends on, then run `python3 scripts/validate_recipe.py` and `python3 scripts/check_resources.py` there. Resources that are not ready for everyone use `kind: optional` or `kind: dev` and stay commented out. The repository must be public unless the block is marked `@kora requires: private`.

To check the recipe from this repository, run `node .workspace/tools/check-recipe.mjs`. Set `RECIPE_PATH` to a local `recipe.yaml` to build or check an unmerged recipe change.

## Enable automatic releases

An organisation administrator must install a GitHub App on the docs repository, the `txAdminRecipe` repository and the Kora resource repositories with **Contents: read and write** permission. Store its app ID as `KORA_DOCS_APP_ID` and private key as `KORA_DOCS_APP_PRIVATE_KEY` in the docs repository’s Actions secrets. Permit the app to push to the resources’ `dev` branches and the recipe repository’s `main` branch under any branch rules. Set the repository Actions variable `DOCS_RELEASE_AUTOMATION_ENABLED` to `true`, then run **Reconcile resource documentation releases** once using Actions. Until then, the workflow is disabled.

The app token is scoped to Contents permission. After a recipe commit the reconciler starts the Pages workflow itself. A failed push is retried on the next reconciliation; successfully created tags are imported on the next run if publication was interrupted.
