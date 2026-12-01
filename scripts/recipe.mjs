import fs from 'node:fs/promises';

// The txAdmin recipe (KoraFiveM/txAdminRecipe, recipe.yaml) is the single source of the
// resource list, release pins and docs sources. This module turns its text into the
// in-memory catalog shape the importer, checks and reconciler work with, and can insert
// new `# @kora release:` lines without touching any other byte of the file.
//
// Format spec: txAdminRecipe/README.md (validated by scripts/validate_recipe.py there).

export const DEFAULT_RECIPE_URL = 'https://raw.githubusercontent.com/KoraFiveM/txAdminRecipe/main/recipe.yaml';

const KEYS = new Set(['id', 'kind', 'group', 'dependsOn', 'conflictsWith', 'requires', 'description', 'section', 'title', 'docsPath', 'entryPage', 'release']);
const LISTS = ['dependsOn', 'conflictsWith'];
const META = /^# @kora (\S+?):[ \t]*(.*?)[ \t]*$/;
const COMMENTED_BODY = /^# (?:- |  \S)/;
const LIVE_BODY = /^(?:- |  \S)/;
const RELEASE = /^(\S+) (-|\S+) ([0-9a-f]{40})((?: (?:docsPath|entryPage)=\S+)*)$/;

/**
 * Split recipe text into `# @kora` blocks. Returns blocks with parsed metadata, live flag, the
 * uncommented task body and the line numbers (0-based) needed for in-place release insertion.
 */
export function parseBlocks(text) {
  const blocks = [];
  let current = null;
  const lines = text.split('\n').map(line => line.replace(/\r$/, ''));
  const close = () => { if (current) { blocks.push(current); current = null; } };
  lines.forEach((line, index) => {
    if (line.startsWith('# @kora')) {
      const match = META.exec(line);
      if (!match) throw new Error(`Recipe line ${index + 1}: malformed @kora line`);
      if (!current || current.body.length) { close(); current = {meta: {}, live: null, body: [], line: index, metaEnd: index, firstRelease: null}; }
      const [, key, value] = match;
      if (!KEYS.has(key)) throw new Error(`Recipe line ${index + 1}: unknown @kora key ${key}`);
      current.metaEnd = index;
      if (key === 'release') {
        (current.meta.release ??= []).push(value);
        current.firstRelease ??= index;
      } else if (Object.hasOwn(current.meta, key)) throw new Error(`Recipe line ${index + 1}: duplicate @kora key ${key}`);
      else current.meta[key] = value;
    } else if (current && COMMENTED_BODY.test(line) && current.live !== true) {
      current.live = false; current.body.push(line.slice(2));
    } else if (current && LIVE_BODY.test(line) && current.live !== false) {
      current.live = true; current.body.push(line);
    } else {
      if (current && !current.body.length) throw new Error(`Recipe line ${current.line + 1}: @kora metadata without a task`);
      close();
    }
  });
  if (current && !current.body.length) throw new Error(`Recipe line ${current.line + 1}: @kora metadata without a task`);
  close();
  return blocks;
}

// The task body is a flat list of `key: value` pairs under one `- action:` item.
function parseTask(body, id) {
  const task = {};
  for (const line of body) {
    const match = /^(?:- |  )([A-Za-z_]+):[ \t]*(.*?)[ \t]*$/.exec(line);
    if (!match) throw new Error(`${id}: unsupported task line ${JSON.stringify(line)}`);
    task[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return task;
}

const words = id => id.split(/[-_]+/).filter(Boolean).map(word => word[0].toUpperCase() + word.slice(1)).join(' ');

function parseRelease(id, text) {
  const match = RELEASE.exec(text);
  if (!match) throw new Error(`${id}: release must be "<version> <tag or -> <40-hex commit> [docsPath=..] [entryPage=..]", got ${JSON.stringify(text)}`);
  const release = {version: match[1], tag: match[2] === '-' ? null : match[2], commit: match[3]};
  for (const option of match[4].trim().split(' ').filter(Boolean)) {
    const [key, ...value] = option.split('=');
    release[key] = value.join('=');
  }
  return release;
}

const repositoryUrl = src => /^https:\/\/github\.com\//.test(src) && !src.endsWith('.git') ? `${src.replace(/\/$/, '')}.git` : src;

/** Parse recipe text into `{resources}` in recipe (install) order. Private blocks are skipped. */
export function parseRecipe(text) {
  const resources = [];
  for (const block of parseBlocks(text)) {
    const {meta} = block;
    const id = meta.id;
    if (!id) throw new Error(`Recipe line ${block.line + 1}: @kora block without an id`);
    if (meta.requires === 'private') continue;
    const task = parseTask(block.body, id);
    if (task.action !== 'download_github' || !task.src || !task.dest) throw new Error(`${id}: task must be download_github with src and dest`);
    const resource = {
      id,
      title: meta.title ?? words(id),
      repository: repositoryUrl(task.src),
      path: task.dest.replace(/^\.\/resources\//, ''),
      group: meta.group,
      kind: meta.kind,
      branch: task.ref,
      order: resources.length + 1,
      docsPath: meta.docsPath ?? null,
      entryPage: meta.entryPage ?? 'index',
      latest: null,
      docsAvailable: false,
      versions: [],
      description: meta.description,
    };
    if (task.subpath) resource.subpath = task.subpath;
    for (const key of LISTS) {
      if (meta[key] === undefined) continue;
      const match = /^\[(.*)\]$/.exec(meta[key]);
      if (!match) throw new Error(`${id}: ${key} must be a flow list like [a, b]`);
      resource[key] = match[1].split(',').map(item => item.trim()).filter(Boolean);
    }
    if (meta.requires !== undefined) resource.requires = meta.requires;
    for (const text of meta.release ?? []) resource.versions.push(parseRelease(id, text));
    resource.latest = resource.versions[0]?.version ?? null;
    resource.docsAvailable = resource.docsPath !== null || resource.versions.some(release => release.docsPath !== undefined);
    resources.push(resource);
  }
  return {resources};
}

/** Recipe text from RECIPE_PATH (local file, used by tests and CI checkouts) else RECIPE_URL / the public recipe. */
export async function loadRecipeText({path = process.env.RECIPE_PATH, url = process.env.RECIPE_URL || DEFAULT_RECIPE_URL} = {}) {
  if (path) return fs.readFile(path, 'utf8');
  const response = await fetch(url, {signal: AbortSignal.timeout(30_000)});
  if (!response.ok) throw new Error(`Could not fetch recipe ${url}: HTTP ${response.status}`);
  return response.text();
}

export async function loadCatalog(options) {
  return parseRecipe(await loadRecipeText(options));
}

export const releaseLine = release => `# @kora release: ${release.version} ${release.tag ?? '-'} ${release.commit}` +
  (release.docsPath ? ` docsPath=${release.docsPath}` : '') + (release.entryPage ? ` entryPage=${release.entryPage}` : '');

/**
 * Insert new release lines (newest first) for the given resource ids. Every other byte of the
 * recipe is preserved. `additions` maps id -> releases, newest first.
 */
export function insertReleases(text, additions) {
  const lines = text.split('\n');
  const edits = [];
  for (const block of parseBlocks(text)) {
    const releases = additions.get(block.meta.id);
    if (!releases?.length) continue;
    const known = new Set((block.meta.release ?? []).map(item => item.split(' ')[0]));
    const fresh = releases.filter(release => !known.has(release.version));
    if (!fresh.length) continue;
    // Before the current newest release, otherwise after the last metadata line.
    const at = block.firstRelease ?? block.metaEnd + 1;
    edits.push({at, lines: fresh.map(releaseLine)});
  }
  for (const edit of edits.sort((a, b) => b.at - a.at)) lines.splice(edit.at, 0, ...edit.lines);
  return lines.join('\n');
}
