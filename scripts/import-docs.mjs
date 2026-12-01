import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadCatalog} from './recipe.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const semver = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/;
const safePath = value => typeof value === 'string' && value.length > 0 &&
  !value.startsWith('/') && !value.includes('\\') &&
  value.split('/').every(part => part !== '' && part !== '.' && part !== '..');
async function hasEntry(directory, entryPage) {
  const target = path.join(directory, entryPage);
  try {
    const basename = path.basename(target);
    const files = await fs.readdir(path.dirname(target));
    return files.some(file => file.startsWith(`${basename}.`) && /^\.mdx?$/i.test(file.slice(basename.length)));
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}
const git = (directory, args, encoding = 'utf8') => execFileSync('git', ['-C', directory, ...args], {
  encoding, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
  env: {...process.env, GIT_TERMINAL_PROMPT: '0'},
});

// Resource docs use several Markdown extensions (for example MkDocs attribute
// lists and Jinja URL variables). Normalize those into plain Markdown before
// Docusaurus's MDX parser sees them. Code blocks and inline code stay untouched.
function normalizeMarkdown(input) {
  const output = [];
  const inlineCode = [];
  let fence = null;
  for (const line of input.split('\n')) {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (marker) {
      if (!fence) fence = marker[0];
      else if (marker[0] === fence) fence = null;
      output.push(line);
      continue;
    }
    if (fence) { output.push(line); continue; }
    if (/^\s*\{:\s*[^}]+\}\s*$/.test(line)) continue;
    let text = line.replace(/<((?:https?:\/\/)[^ >]+)>/g, '[$1]($1)');
    text = text.replace(/`+[^`]*`+/g, code => `\0${inlineCode.push(code) - 1}\0`);
    text = text.replace(/\{\{\s*site\.baseurl\s*\}\}/g, '');
    text = text.replaceAll('{', '&#123;').replaceAll('}', '&#125;');
    text = text.replace(/<(?=[A-Za-z/!])/g, '&lt;');
    text = text.replace(/\0(\d+)\0/g, (_, index) => inlineCode[Number(index)]);
    output.push(text);
  }
  return output.join('\n');
}

const idPattern = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;
function validateGraph(catalog) {
  const byId = new Map(catalog.resources.map(resource => [resource.id, resource]));
  for (const resource of catalog.resources) {
    if (resource.dependsOn === undefined) continue;
    if (!Array.isArray(resource.dependsOn) || new Set(resource.dependsOn).size !== resource.dependsOn.length) throw new Error(`Invalid dependsOn: ${resource.id}`);
    for (const dependency of resource.dependsOn) {
      if (dependency === resource.id) throw new Error(`Resource cannot depend on itself: ${resource.id}`);
      if (!byId.has(dependency)) throw new Error(`Unknown dependency ${dependency} for ${resource.id}`);
    }
  }
  const state = new Map();
  const visit = (id, trail) => {
    if (state.get(id) === 'done') return;
    if (state.get(id) === 'active') throw new Error(`Dependency cycle: ${[...trail, id].join(' -> ')}`);
    state.set(id, 'active');
    for (const dependency of byId.get(id).dependsOn ?? []) visit(dependency, [...trail, id]);
    state.set(id, 'done');
  };
  for (const id of byId.keys()) visit(id, []);
}
// Transitive dependencies of a resource id (excluding itself), in discovery order.
export function resolveDependencies(catalog, id) {
  const byId = new Map(catalog.resources.map(resource => [resource.id, resource]));
  const seen = new Set();
  const walk = current => { for (const dependency of byId.get(current)?.dependsOn ?? []) if (!seen.has(dependency)) { seen.add(dependency); walk(dependency); } };
  walk(id);
  return [...seen];
}
// Third-party groups (compat shims, bridges) never have docs on this site and are not docs plugins.
export const THIRD_PARTY_GROUPS = ['compat', 'bridges'];
export const hasDocs = resource => !THIRD_PARTY_GROUPS.includes(resource.group) && resource.versions.length > 0;

const compareVersions = (a, b) => {
  const left = a.split(/[-.]/).slice(0, 3).map(Number), right = b.split(/[-.]/).slice(0, 3).map(Number);
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
};

/** Structural validation of a catalog parsed from the recipe (see recipe.mjs). */
export function validateCatalog(catalog, {allowLocal = false} = {}) {
  if (!Array.isArray(catalog?.resources)) throw new Error('Expected a catalog with a resources array');
  const ids = new Set();
  for (const resource of catalog.resources) {
    if (!idPattern.test(resource.id ?? '') || ids.has(resource.id)) throw new Error('Invalid or duplicate resource id');
    ids.add(resource.id);
    if (resource.subpath !== undefined && !safePath(resource.subpath)) throw new Error(`Unsafe subpath: ${resource.id}`);
    if (typeof resource.title !== 'string' || !resource.title.trim()) throw new Error(`Missing title: ${resource.id}`);
    const github = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\.git$/;
    if (!github.test(resource.repository ?? '') && !(allowLocal && path.isAbsolute(resource.repository ?? ''))) throw new Error('Repository must be a GitHub HTTPS .git URL');
    if ((resource.docsPath !== null && !safePath(resource.docsPath)) || !safePath(resource.entryPage) || /[?#\s]/.test(resource.entryPage)) throw new Error('Unsafe docsPath or entryPage');
    if (!Array.isArray(resource.versions)) throw new Error(`Invalid versions: ${resource.id}`);
    if (resource.versions.length === 0) {
      if (resource.latest !== null) throw new Error(`latest must be null without releases: ${resource.id}`);
      continue; // unreleased resources have no pinned docs
    }
    const versions = new Set();
    let previous = null;
    for (const release of resource.versions) {
      if (!semver.test(release.version ?? '') || versions.has(release.version)) throw new Error('Invalid or duplicate version');
      versions.add(release.version);
      if (previous && compareVersions(previous, release.version) <= 0) throw new Error(`Releases must be listed newest first: ${resource.id}`);
      previous = release.version;
      if (!/^[a-f0-9]{40}$/.test(release.commit ?? '')) throw new Error('Commit must be a full lowercase SHA');
      if (release.tag !== null && release.tag !== `v${release.version}`) throw new Error('Tag must match v<version> or be -');
      if (Object.hasOwn(release, 'docsPath') && release.docsPath !== null && !safePath(release.docsPath)) throw new Error('Unsafe release docsPath');
      if (Object.hasOwn(release, 'entryPage') && (!safePath(release.entryPage) || /[?#\s]/.test(release.entryPage))) throw new Error('Unsafe release entryPage');
    }
    if (resource.latest !== resource.versions[0].version || resource.latest.includes('-')) throw new Error('latest must be the newest stable release');
    const latestRelease = resource.versions[0];
    const latestPath = Object.hasOwn(latestRelease, 'docsPath') ? latestRelease.docsPath : resource.docsPath;
    if (!latestPath && resource.docsAvailable !== false) throw new Error('Available docs require a source path');
  }
  validateGraph(catalog);
  return catalog;
}

// Compat entries are tagged third-party shims without docs (not docs plugins). In sync mode confirm each
// tag resolves to the pinned commit and that its manifest declares the catalogued version.
async function verifyPinnedCompat(catalog) {
  const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'kora-compat-verify-'));
  try {
    for (const resource of catalog.resources.filter(item => item.group === 'compat' && item.versions.length > 0)) {
      const repository = path.join(scratch, resource.id);
      await fs.mkdir(repository);
      git(repository, ['init', '--quiet']);
      git(repository, ['remote', 'add', 'origin', resource.repository]);
      for (const release of resource.versions) {
        if (release.tag === null) git(repository, ['fetch', '--quiet', '--depth=1', 'origin', release.commit]);
        else git(repository, ['fetch', '--quiet', '--depth=1', 'origin', `refs/tags/${release.tag}:refs/tags/${release.tag}`]);
        if (git(repository, ['rev-parse', release.tag === null ? 'FETCH_HEAD^{commit}' : `refs/tags/${release.tag}^{commit}`]).trim() !== release.commit) throw new Error(`Tag/commit mismatch: ${resource.id} ${release.version}`);
        const manifest = git(repository, ['show', `${release.commit}:${resource.subpath ? `${resource.subpath}/` : ''}fxmanifest.lua`]);
        const declarations = [...manifest.matchAll(/^\s*version\s*(?:\(\s*)?['"]([^'"]+)['"]/gm)];
        if (declarations.length !== 1 || declarations[0][1] !== release.version) throw new Error(`Manifest version mismatch: ${resource.id} ${release.version}`);
      }
    }
  } finally { await fs.rm(scratch, {recursive: true, force: true}); }
}

function fetchRelease(repository, resource, release, tags, requireTag) {
  const tagRef = `refs/tags/${release.tag}`; // release.tag is null for commit-only pins
  // Historical tags may be removed while their immutable commits remain on GitHub.
  // Existing tags must still match; --sync additionally requires the tag to exist.
  const useTag = release.tag !== null && (requireTag || tags.has(tagRef));
  git(repository, ['fetch', '--quiet', '--depth=1', 'origin', useTag ? `${tagRef}:${tagRef}` : release.commit]);
  const resolved = git(repository, ['rev-parse', 'FETCH_HEAD^{commit}']).trim();
  if (resolved !== release.commit) throw new Error(`Tag/commit mismatch: ${resource.id} ${release.version}`);
  return resolved;
}

export async function importDocs({siteDir = root, catalog, allowLocal = false, sync = false} = {}) {
  // The txAdmin recipe (RECIPE_PATH, RECIPE_URL or the public recipe) is the only source of the resource list.
  catalog ??= await loadCatalog();
  validateCatalog(catalog, {allowLocal});
  if (sync) await verifyPinnedCompat(catalog);
  // The docs site only consumes released, non-third-party resources.
  catalog = {...catalog, resources: catalog.resources.filter(hasDocs)};
  const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'kora-docs-import-'));
  const staged = path.join(scratch, 'output');
  await fs.mkdir(path.join(staged, '.generated/current'), {recursive: true});
  try {
    for (const resource of catalog.resources) {
      console.log(`Importing ${resource.id}`);
      const repository = path.join(scratch, resource.id);
      await fs.mkdir(repository);
      git(repository, ['init', '--quiet']);
      git(repository, ['remote', 'add', 'origin', resource.repository]);
      const tags = new Set(git(repository, ['ls-remote', '--tags', 'origin']).trim().split('\n').map(line => line.split('\t')[1]));
      const plugin = `resource-${resource.id}`;
      await fs.mkdir(path.join(staged, '.generated/current', resource.id), {recursive: true});
      for (const release of resource.versions) {
        const rawDocsPath = Object.hasOwn(release, 'docsPath') ? release.docsPath : resource.docsPath;
        const docsPath = rawDocsPath === null || !resource.subpath ? rawDocsPath : `${resource.subpath}/${rawDocsPath}`;
        const entryPage = release.entryPage ?? resource.entryPage;
        const resolved = fetchRelease(repository, resource, release, tags, sync);
        const manifest = git(repository, ['show', `${resolved}:${resource.subpath ? `${resource.subpath}/` : ''}fxmanifest.lua`]);
        const declarations = [...manifest.matchAll(/^\s*version\s*(?:\(\s*)?['"]([^'"]+)['"]/gm)];
        if (declarations.length !== 1 || declarations[0][1] !== release.version) throw new Error(`Manifest version mismatch: ${resource.id} ${release.version}`);
        const output = path.join(staged, `${plugin}_versioned_docs`, `version-${release.version}`);
        await fs.mkdir(output, {recursive: true});
        let markdownCount = 0;
        if (docsPath === null) {
          const title = resource.title.replaceAll('\\', '\\\\').replaceAll('"', '\\"');
          await fs.writeFile(path.join(output, 'index.md'), `---\ntitle: ${title}\n---\n\n# ${title}\n\nDocumentation for this resource is coming soon. This page records the v${release.version} release.\n`);
          markdownCount = 1;
        } else if (/\.mdx?$/i.test(docsPath)) {
          const bytes = git(repository, ['show', `${resolved}:${docsPath}`], null);
          await fs.writeFile(path.join(output, 'index.md'), normalizeMarkdown(bytes.toString('utf8')));
          markdownCount = 1;
        } else {
          const entries = git(repository, ['ls-tree', '-rz', `${resolved}:${docsPath}`]).split('\0').filter(Boolean);
          for (const entry of entries) {
            const match = /^(\d+) (\w+) ([a-f0-9]+)\t([\s\S]+)$/.exec(entry);
            if (!match || !['100644', '100755'].includes(match[1]) || match[2] !== 'blob' || !safePath(match[4])) throw new Error('Docs must contain only regular files; symlinks and submodules are rejected');
            const filename = match[4];
            const target = path.join(output, filename);
            await fs.mkdir(path.dirname(target), {recursive: true});
            const bytes = git(repository, ['cat-file', 'blob', match[3]], null);
            await fs.writeFile(target, /\.mdx?$/i.test(filename) ? normalizeMarkdown(bytes.toString('utf8')) : bytes);
            if (/\.mdx?$/i.test(filename)) markdownCount++;
          }
        }
        if (!markdownCount) throw new Error(`No Markdown found: ${resource.id} ${release.version}`);
        if (!await hasEntry(output, entryPage)) throw new Error(`Entry page missing: ${entryPage}`);
        const sidebarDirectory = path.join(staged, `${plugin}_versioned_sidebars`);
        await fs.mkdir(sidebarDirectory, {recursive: true});
        await fs.writeFile(path.join(sidebarDirectory, `version-${release.version}-sidebars.json`), JSON.stringify({docs: [{type: 'autogenerated', dirName: '.'}]}, null, 2));
      }
      await fs.writeFile(path.join(staged, `${plugin}_versions.json`), JSON.stringify(resource.versions.map(release => release.version), null, 2));
    }
    await fs.writeFile(path.join(staged, '.generated/catalog.json'), JSON.stringify(catalog, null, 2) + '\n');
    // Publish only after the complete catalog has imported successfully.
    const owned = name => name === '.generated' || /^resource-[a-z0-9][a-z0-9_-]*_(versions\.json|versioned_docs|versioned_sidebars)$/.test(name);
    for (const name of await fs.readdir(siteDir)) if (owned(name)) await fs.rm(path.join(siteDir, name), {recursive: true, force: true});
    for (const name of await fs.readdir(staged)) await fs.cp(path.join(staged, name), path.join(siteDir, name), {recursive: true});
    return catalog;
  } finally {
    await fs.rm(scratch, {recursive: true, force: true});
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const catalog = await importDocs({sync: process.argv.includes('--sync')});
    console.log(`Imported ${catalog.resources.length} resource(s).`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
