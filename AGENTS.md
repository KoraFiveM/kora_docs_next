# Kora Docs Next

Read README.md before editing. This repository is a Docusaurus documentation site, separate from the Docker setup and the original kora_docs.

Resource Markdown belongs in the owning resource repository. Register released docs as `# @kora release:` lines in the txAdminRecipe `recipe.yaml` (the only resource list; set RECIPE_PATH to use a local copy) with exact full commit SHAs and tags; never replace an already published version's commit. Start/build imports directly from these pinned GitHub sources. Generated resource docs, sidebars, version lists and build output are ignored and must not be committed. Release automation commits recipe release lines only.

Keep styling in src/css/custom.css and presentational pages. Prefer stock Docusaurus behaviour and plain Markdown. The only theme wrapper provides an active-resource version dropdown. Keep importer and recipe changes independent of cosmetic work.

Dev-only checks live in `.workspace/`: tests in `.workspace/test/`, the recipe check and fixture build in `.workspace/tools/`. Run `node .workspace/tools/check-recipe.mjs`, npm test and npm run build. Importer tests use temporary local Git repositories and must not fetch or modify real resource repositories. Do not enable hosting, change resource repositories, or publish releases merely to validate the site.

## Shared contributor guides

Read docs/contributing.md, docs/lua-tooling.md and docs/architecture-standards.md
for the shared human/agent standards. The Docker setup repository owns the canonical
CONTRIBUTING.md and tooling templates; keep these explanatory guides consistent.
Do not change released resource pins to publish shared contributor guidance.

Copyright © 2026 Kora Framework (new contribution guidance).
