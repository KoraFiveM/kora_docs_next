import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const script = fileURLToPath(new URL('../tools/generate.py', import.meta.url));
// FIXTURE only: a fake creator, never part of the real catalog.
const entry = (id, order, extra) => ({id, title: id, repository: `https://github.com/example/${id}.git`, branch: 'main', order, docsPath: null, entryPage: 'index', latest: null, docsAvailable: false, versions: [], ...extra});

test('creator folders keep brackets in manifest and bash output', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gen-test-'));
  try {
    const catalog = {schemaVersion: 3, creators: [{id: 'mrnewb', name: 'Fake', url: 'https://github.com/example'}], resources: [
      entry('kora-thing', 1, {path: '[kora]/kora_thing', group: 'kora', kind: 'dependency'}),
      entry('fakecreatorscript', 2, {type: 'creator', creator: 'mrnewb', path: '[creators]/[mrnewb]/x', group: 'creators', kind: 'optional'}),
      entry('fakecreatordefault', 3, {type: 'creator', creator: 'mrnewb', path: '[creators]/[mrnewb]/y', group: 'creators', kind: 'dependency'}),
    ]};
    const file = path.join(dir, 'resources.json'), out = path.join(dir, 'out');
    await fs.writeFile(file, JSON.stringify(catalog));
    const run = spawnSync('python3', ['-I', script, '--catalog', file, '--out', out], {encoding: 'utf8'});
    assert.equal(run.status, 0, run.stderr);
    const read = name => fs.readFile(path.join(out, name), 'utf8');
    assert.match(await read('resources.manifest'), /^resources\/\[creators\]\/\[mrnewb\]\/y\t/m);
    assert.match(await read('resources.sh'), /\$'resources\/\[creators\]\/\[mrnewb\]\/y\\t/);
    assert.match(await read('resources.manifest'), /^resources\/kora\/kora_thing\t/m); // other folders unchanged
    assert.doesNotMatch(await read('resources.manifest'), /\[mrnewb\]\/x/); // optional is not default
  } finally { await fs.rm(dir, {recursive: true, force: true}); }
});

test('optional resources install by default only with defaultOn (retired never)', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gen-default-on-'));
  try {
    const catalog = {schemaVersion: 3, resources: [
      entry('kora-thing', 1, {path: '[kora]/kora_thing', group: 'kora', kind: 'dependency'}),
      entry('opt-on', 2, {path: '[peds]/opt_on', group: 'other', kind: 'optional', defaultOn: true}),
      entry('opt-off', 3, {path: '[peds]/opt_off', group: 'other', kind: 'optional'}),
      entry('opt-retired', 4, {path: '[peds]/opt_retired', group: 'other', kind: 'optional', defaultOn: true, retired: true}),
    ]};
    const file = path.join(dir, 'resources.json'), out = path.join(dir, 'out');
    await fs.writeFile(file, JSON.stringify(catalog));
    const run = spawnSync('python3', ['-I', script, '--catalog', file, '--out', out], {encoding: 'utf8'});
    assert.equal(run.status, 0, run.stderr);
    const manifest = await fs.readFile(path.join(out, 'resources.manifest'), 'utf8');
    assert.match(manifest, /opt_on\t/);
    assert.doesNotMatch(manifest, /opt_off|opt_retired/);
  } finally { await fs.rm(dir, {recursive: true, force: true}); }
});

test('the generator no longer emits a txAdmin recipe (txAdminRecipe/recipe.yaml is the source of truth)', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gen-no-recipe-'));
  try {
    const file = path.join(dir, 'resources.json'), out = path.join(dir, 'out');
    await fs.writeFile(file, JSON.stringify({schemaVersion: 3, resources: [entry('kora-thing', 1, {path: '[kora]/kora_thing', group: 'kora', kind: 'dependency'})]}));
    const run = spawnSync('python3', ['-I', script, '--catalog', file, '--out', out], {encoding: 'utf8'});
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual((await fs.readdir(out)).sort(), ['resources.manifest', 'resources.sh']);
  } finally { await fs.rm(dir, {recursive: true, force: true}); }
});
