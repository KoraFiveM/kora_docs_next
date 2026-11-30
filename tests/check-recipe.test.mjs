import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {renderRecipe} from './fixture.mjs';
import {checkPublishedPins, checkRecipe} from '../scripts/check-recipe.mjs';
import {parseRecipe} from '../scripts/recipe.mjs';

const script = fileURLToPath(new URL('../scripts/check-recipe.mjs', import.meta.url));
// FIXTURES only: fake repos/commits.
const resource = (id, extra = {}) => ({id, title: id, repository: `https://github.com/example/${id}.git`, path: `[kora]/${id}`, docsPath: 'docs', entryPage: 'index', versions: [{version: '1.0.0', tag: 'v1.0.0', commit: 'a'.repeat(40)}], ...extra});
const parse = resources => parseRecipe(renderRecipe(resources));

test('CI permits new versions but rejects replacing published versions', () => {
  const previous = parse([resource('core')]);
  const added = structuredClone(previous);
  added.resources[0].versions.unshift({version: '1.1.0', tag: 'v1.1.0', commit: 'b'.repeat(40)}); added.resources[0].latest = '1.1.0';
  assert.doesNotThrow(() => checkPublishedPins(previous, added));
  for (const mutate of [
    value => { value.resources = []; },
    value => { value.resources[0].docsPath = 'other'; },
    value => { value.resources[0].path = '[pre]/core'; },
    value => { value.resources[0].versions[0].commit = 'b'.repeat(40); },
    value => { value.resources[0].versions[0].tag = null; },
    value => { value.resources[0].versions[0].docsPath = 'other'; },
    value => { value.resources[0].versions = []; },
  ]) {
    const changed = structuredClone(previous); mutate(changed);
    assert.throws(() => checkPublishedPins(previous, changed), /Cannot/);
  }
  // Unreleased entries may be dropped.
  assert.doesNotThrow(() => checkPublishedPins(parse([resource('draft', {versions: []})]), {resources: []}));
});

test('recipe checks reject duplicates and bad fields', () => {
  assert.deepEqual(checkRecipe(parse([resource('a'), resource('b')])), []);
  const bad = [
    [v => { v.resources[1].id = v.resources[0].id; }, /duplicate id/],
    [v => { v.resources[1].path = v.resources[0].path; }, /duplicate path/],
    [v => { v.resources[1].repository = v.resources[0].repository; }, /duplicate repository/],
    [v => { v.resources[0].group = 'nope'; }, /group/],
    [v => { v.resources[0].kind = 'nope'; }, /kind/],
    [v => { v.resources[0].repository = 'http://example.com/x'; }, /Repository/],
  ];
  for (const [mutate, pattern] of bad) {
    const value = parse([resource('a'), resource('b')]); mutate(value);
    assert.match(checkRecipe(value).join('\n'), pattern);
  }
});

test('the CLI reads RECIPE_PATH and compares against RECIPE_PREVIOUS_PATH', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'recipe-guard-'));
  try {
    const previous = path.join(directory, 'previous.yaml'), current = path.join(directory, 'current.yaml');
    await fs.writeFile(previous, renderRecipe([resource('core')]));
    const run = () => spawnSync(process.execPath, [script], {encoding: 'utf8', env: {...process.env, RECIPE_PATH: current, RECIPE_PREVIOUS_PATH: previous}});
    await fs.writeFile(current, renderRecipe([resource('core', {versions: [{version: '1.1.0', tag: 'v1.1.0', commit: 'b'.repeat(40)}, {version: '1.0.0', tag: 'v1.0.0', commit: 'a'.repeat(40)}]})]));
    let result = run(); assert.equal(result.status, 0, result.stderr); assert.match(result.stdout, /unchanged/);
    await fs.writeFile(current, renderRecipe([resource('core', {versions: [{version: '1.0.0', tag: 'v1.0.0', commit: 'c'.repeat(40)}]})]));
    result = run(); assert.equal(result.status, 1); assert.match(result.stderr, /Cannot replace/);
  } finally { await fs.rm(directory, {recursive: true, force: true}); }
});
