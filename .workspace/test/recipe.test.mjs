import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateCatalog, resolveDependencies} from '../../scripts/import-docs.mjs';
import {parseRecipe, insertReleases, parseBlocks} from '../../scripts/recipe.mjs';

// FIXTURE recipe text only: fake repositories and commits.
const sha = c => c.repeat(40);
const recipe = `# header comment
tasks:
- action: connect_database

# @kora id: kora-theme
# @kora kind: core
# @kora group: standalone
# @kora description: Theme.
# @kora docsPath: README.md
# @kora release: 0.2.0 v0.2.0 ${sha('b')} docsPath=docs entryPage=index
# @kora release: 0.1.0 - ${sha('a')}
- action: download_github
  src: https://github.com/example/kora_theme
  ref: main
  dest: ./resources/[kora]/kora_theme

# @kora id: kora-lib
# @kora kind: core
# @kora group: framework
# @kora dependsOn: [kora-theme]
# @kora description: Library.
- action: download_github
  src: https://github.com/example/kora_lib
  ref: main
  dest: ./resources/[kora]/kora_lib

# @kora id: oxmysql
# @kora kind: default
# @kora group: compat
# @kora dependsOn: [kora-lib]
# @kora title: oxmysql (compat)
# @kora description: Shim.
# @kora release: 2.0.0 v2.0.0 ${sha('c')}
- action: download_github
  src: https://github.com/example/oxmysql
  ref: main
  dest: ./resources/[compat]/oxmysql

# @kora id: newb-bridge
# @kora kind: optional
# @kora group: bridges
# @kora dependsOn: [kora-lib, oxmysql]
# @kora requires: third-party, may need its own setup
# @kora description: Bridge.
# - action: download_github
#   src: https://github.com/example/Newb_Bridge
#   ref: dev
#   dest: ./resources/[bridges]/Newb_Bridge

# @kora id: kora-secret
# @kora kind: dev
# @kora group: tools
# @kora requires: private
# @kora description: Private.
# - action: download_github
#   src: https://github.com/example/kora_secret
#   ref: main
#   dest: ./resources/[kora]/kora_secret
`;

test('parses blocks into the catalog shape; private blocks are skipped', () => {
  const {resources} = parseRecipe(recipe);
  assert.deepEqual(resources.map(r => r.id), ['kora-theme', 'kora-lib', 'oxmysql', 'newb-bridge']);
  const theme = resources[0];
  assert.equal(theme.title, 'Kora Theme');
  assert.equal(theme.repository, 'https://github.com/example/kora_theme.git');
  assert.equal(theme.path, '[kora]/kora_theme');
  assert.equal(theme.order, 1);
  assert.equal(theme.docsPath, 'README.md');
  assert.equal(theme.entryPage, 'index');
  assert.equal(theme.latest, '0.2.0');
  assert.equal(theme.docsAvailable, true);
  assert.deepEqual(theme.versions, [
    {version: '0.2.0', tag: 'v0.2.0', commit: sha('b'), docsPath: 'docs', entryPage: 'index'},
    {version: '0.1.0', tag: null, commit: sha('a')},
  ]);
  assert.equal(resources[1].docsPath, null);
  assert.equal(resources[1].latest, null);
  assert.equal(resources[1].docsAvailable, false);
  assert.equal(resources[2].title, 'oxmysql (compat)');
  assert.equal(resources[2].docsAvailable, false);
  assert.equal(resources[3].branch, 'dev');
  assert.equal(resources[3].path, '[bridges]/Newb_Bridge');
  validateCatalog(parseRecipe(recipe));
});

test('dependsOn resolves transitively; unknown ids, cycles and bad pins are rejected', () => {
  const value = validateCatalog(parseRecipe(recipe));
  assert.deepEqual(resolveDependencies(value, 'newb-bridge').sort(), ['kora-lib', 'kora-theme', 'oxmysql']);
  for (const mutate of [
    c => { c.resources[1].dependsOn = ['missing']; },
    c => { c.resources[0].dependsOn = ['kora-lib']; },
    c => { c.resources[1].dependsOn = ['kora-lib']; },
    c => { c.resources[0].versions[0].commit = 'abc'; },
    c => { c.resources[0].versions[0].tag = 'v9.9.9'; },
    c => { c.resources[0].versions.reverse(); },
    c => { c.resources[0].repository = 'http://example.com/x'; },
    c => { c.resources[0].docsPath = '../x'; },
  ]) { const c = parseRecipe(recipe); mutate(c); assert.throws(() => validateCatalog(c)); }
});

test('malformed recipe metadata is rejected', () => {
  for (const bad of [
    recipe.replace('# @kora kind: core', '# @kora bogus: x'),
    recipe.replace('# @kora group: framework', '# @kora group: framework\n# @kora group: tools'),
    recipe.replace('[kora-theme]', 'kora-theme'),
    recipe.replace(`${sha('c')}`, 'notasha'),
  ]) assert.throws(() => parseRecipe(bad));
});

test('insertReleases adds release lines newest first and preserves every other byte', () => {
  const additions = new Map([
    ['kora-theme', [{version: '0.2.2', tag: 'v0.2.2', commit: sha('e'), docsPath: 'docs', entryPage: 'index'}, {version: '0.2.1', tag: 'v0.2.1', commit: sha('d'), docsPath: 'docs', entryPage: 'index'}]],
    ['kora-lib', [{version: '0.1.0', tag: 'v0.1.0', commit: sha('f'), docsPath: 'docs', entryPage: 'index'}]],
  ]);
  const updated = insertReleases(recipe, additions);
  const removed = recipe.split('\n'), now = updated.split('\n');
  assert.deepEqual(now.filter(line => !removed.includes(line)), [
    `# @kora release: 0.2.2 v0.2.2 ${sha('e')} docsPath=docs entryPage=index`,
    `# @kora release: 0.2.1 v0.2.1 ${sha('d')} docsPath=docs entryPage=index`,
    `# @kora release: 0.1.0 v0.1.0 ${sha('f')} docsPath=docs entryPage=index`,
  ]);
  assert.equal(now.length, removed.length + 3);
  const {resources} = parseRecipe(updated);
  assert.deepEqual(resources[0].versions.map(r => r.version), ['0.2.2', '0.2.1', '0.2.0', '0.1.0']);
  assert.equal(resources[1].latest, '0.1.0');
  assert.equal(parseBlocks(updated).length, 5);
  // Existing versions are never duplicated.
  assert.equal(insertReleases(updated, additions), updated);
});
