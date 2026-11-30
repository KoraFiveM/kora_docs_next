import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
const git = (repo, ...args) => execFileSync('git', ['-C', repo, ...args], {encoding: 'utf8'}).trim();
export async function fixture(directory) {
  const resources = [];
  for (const id of ['kora-inventory', 'kora-core']) {
    const repository = path.join(directory, id);
    await fs.mkdir(path.join(repository, 'docs/images'), {recursive: true});
    git(repository, 'init', '--quiet');
    git(repository, 'config', 'user.email', 'fixture@example.invalid');
    git(repository, 'config', 'user.name', 'Docs fixture');
    const versions = [];
    for (const version of ['1.0.0', '1.1.0']) {
      await fs.writeFile(path.join(repository, 'fxmanifest.lua'), `fx_version 'cerulean'\nversion '${version}'\n`);
      await fs.writeFile(path.join(repository, 'docs/index.md'), `---\ntitle: ${id}\n---\n\n# ${id} ${version}\n\n[Configuration](./configuration.md)\n\n![Mark](./images/mark.svg)\n`);
      await fs.writeFile(path.join(repository, 'docs/configuration.md'), `# Configuration\n\nFixture ${version}.\n`);
      await fs.writeFile(path.join(repository, 'docs/images/mark.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16"/></svg>');
      git(repository, 'add', '.'); git(repository, 'commit', '--quiet', '-m', version); git(repository, 'tag', `v${version}`);
      versions.unshift({version, tag: `v${version}`, commit: git(repository, 'rev-parse', 'HEAD')});
    }
    resources.push({id, title: id, repository, path: `[kora]/${id}`, group: 'gameplay', kind: 'default', docsPath: 'docs', entryPage: 'index', latest: '1.1.0', versions});
  }
  return {resources};
}

/**
 * Render resources (catalog shape) as recipe.yaml text, using the `# @kora` block format of
 * txAdminRecipe. FIXTURES only: callers pass fake repositories and commits.
 */
export function renderRecipe(resources) {
  const blocks = resources.map(r => {
    const lines = [`# @kora id: ${r.id}`, `# @kora kind: ${r.kind ?? 'default'}`, `# @kora group: ${r.group ?? 'gameplay'}`];
    if (r.dependsOn) lines.push(`# @kora dependsOn: [${r.dependsOn.join(', ')}]`);
    if (r.conflictsWith) lines.push(`# @kora conflictsWith: [${r.conflictsWith.join(', ')}]`);
    if (r.title) lines.push(`# @kora title: ${r.title}`);
    lines.push(`# @kora description: ${r.description ?? 'Fixture.'}`);
    if (r.docsPath) lines.push(`# @kora docsPath: ${r.docsPath}`);
    if (r.entryPage) lines.push(`# @kora entryPage: ${r.entryPage}`);
    for (const v of r.versions ?? []) lines.push(`# @kora release: ${v.version} ${v.tag ?? '-'} ${v.commit}${v.docsPath ? ` docsPath=${v.docsPath}` : ''}${v.entryPage ? ` entryPage=${v.entryPage}` : ''}`);
    lines.push('- action: download_github', `  src: ${r.repository}`, `  ref: ${r.branch ?? 'main'}`, `  dest: ./resources/${r.path ?? `[kora]/${r.id}`}`);
    if (r.subpath) lines.push(`  subpath: ${r.subpath}`);
    return lines.join('\n');
  });
  return `# fixture recipe\ntasks:\n- action: connect_database\n\n${blocks.join('\n\n')}\n`;
}
