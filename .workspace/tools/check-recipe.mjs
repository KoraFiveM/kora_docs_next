import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateCatalog} from '../../scripts/import-docs.mjs';
import {loadCatalog} from '../../scripts/recipe.mjs';

// Mirrors KINDS / GROUPS in txAdminRecipe/scripts/recipe_blocks.py.
export const KINDS = ['core', 'default', 'optional', 'dev'];
export const GROUPS = ['framework', 'gameplay', 'standalone', 'maps', 'compat', 'bridges', 'peds', 'tools'];

/** Structural checks on a parsed recipe catalog. Returns a list of error messages. */
export function checkRecipe(catalog) {
  const errors = [];
  const ids = new Set(), paths = new Set(), repos = new Set();
  for (const r of catalog.resources ?? []) {
    if (ids.has(r.id)) errors.push(`duplicate id ${r.id}`); ids.add(r.id);
    if (paths.has(r.path)) errors.push(`duplicate path ${r.path}`); paths.add(r.path);
    // Several resources may share a repository when each has its own subpath.
    const repoKey = `${r.repository}#${r.subpath ?? ''}`;
    if (repos.has(repoKey)) errors.push(`duplicate repository ${r.repository}${r.subpath ? ` (subpath ${r.subpath})` : ''}`); repos.add(repoKey);
    if (!GROUPS.includes(r.group)) errors.push(`${r.id}: group must be one of ${GROUPS.join(', ')}`);
    if (!KINDS.includes(r.kind)) errors.push(`${r.id}: kind must be one of ${KINDS.join(', ')}`);
  }
  try { validateCatalog(catalog); } catch (error) { errors.push(error.message); }
  return errors;
}

/** Published releases are append-only: they can be added to, never removed, repinned or moved. */
export function checkPublishedPins(previous, current) {
  for (const resource of previous.resources) {
    const next = current.resources.find(item => item.id === resource.id);
    if (!next) {
      if (resource.versions.length === 0) continue; // nothing was published
      throw new Error(`Cannot remove published resource ${resource.id}`);
    }
    if (resource.versions.length === 0) continue;
    for (const field of ['repository', 'docsPath', 'entryPage', 'path', 'subpath']) {
      if (resource[field] !== next[field]) throw new Error(`Cannot change published ${resource.id}.${field}`);
    }
    for (const release of resource.versions) {
      const match = next.versions.find(item => item.version === release.version);
      if (!match || match.tag !== release.tag || match.commit !== release.commit || match.docsPath !== release.docsPath || match.entryPage !== release.entryPage) throw new Error(`Cannot replace published ${resource.id} ${release.version}`);
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const current = await loadCatalog();
    const errors = checkRecipe(current);
    if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
    console.log(`Recipe OK (${current.resources.length} public resources).`);
    // RECIPE_PREVIOUS_PATH: the recipe before the change (for example the base branch of the recipe repository).
    if (process.env.RECIPE_PREVIOUS_PATH) {
      checkPublishedPins(await loadCatalog({path: process.env.RECIPE_PREVIOUS_PATH}), current);
      console.log('Published resource pins are unchanged.');
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
