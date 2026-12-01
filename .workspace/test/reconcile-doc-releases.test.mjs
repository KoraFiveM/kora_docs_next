import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {importDocs} from '../../scripts/import-docs.mjs';
import {parseRecipe} from '../../scripts/recipe.mjs';
import {renderRecipe} from './fixture.mjs';

const script = fileURLToPath(new URL('../../scripts/reconcile-doc-releases.mjs', import.meta.url));
const git = (directory, ...args) => execFileSync('git', ['-C', directory, ...args], {encoding:'utf8', stdio:['ignore','pipe','pipe']}).trim();

test('writes release lines into the recipe only, preserves release pins and refuses mixed code changes', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'kora-docs-release-test-'));
  try {
    const origin=path.join(tmp,'origin.git'), work=path.join(tmp,'work'), site=path.join(tmp,'site');
    await fs.mkdir(origin); await fs.mkdir(work); await fs.mkdir(site, {recursive:true});
    git(origin,'init','--bare','--quiet'); git(work,'init','--quiet');
    git(work,'config','user.name','Fixture'); git(work,'config','user.email','fixture@example.invalid');
    git(work,'checkout','-b','dev'); git(work,'remote','add','origin',origin);
    await fs.mkdir(path.join(work,'docs'));
    await fs.writeFile(path.join(work,'fxmanifest.lua'),"fx_version 'cerulean'\nversion '0.1.0'\n");
    await fs.writeFile(path.join(work,'docs/index.md'),'# Original\n');
    git(work,'add','.'); git(work,'commit','--quiet','-m','baseline');
    const baseline=git(work,'rev-parse','HEAD'); git(work,'tag','v0.1.0'); git(work,'push','--quiet','origin','dev','v0.1.0');
    const catalog={resources:[{id:'kora-demo',title:'Kora Demo',repository:origin,docsPath:'docs',entryPage:'index',docsAvailable:true,latest:'0.1.0',versions:[{version:'0.1.0',tag:'v0.1.0',commit:baseline}]}]};
    const recipe=path.join(site,'recipe.yaml'), initial=renderRecipe(catalog.resources);
    const read=async()=>parseRecipe(await fs.readFile(recipe,'utf8'));
    await fs.writeFile(recipe,initial);
    await fs.writeFile(path.join(work,'docs/index.md'),'# New documentation\n');
    git(work,'add','.'); git(work,'commit','--quiet','-m','docs'); git(work,'push','--quiet','origin','dev');
    const run=()=>spawnSync(process.execPath,[script,'--allow-local-for-tests'],{cwd:site,encoding:'utf8',timeout:60000,env:{...process.env,RECIPE_PATH:recipe}});
    let result=run(); assert.equal(result.status,0,result.stderr);
    let updated=await read();
    assert.equal(updated.resources[0].latest,'0.1.1');
    assert.deepEqual(updated.resources[0].versions[1],catalog.resources[0].versions[0]);
    // Only release lines were inserted; every other byte of the recipe is untouched.
    const kept=(await fs.readFile(recipe,'utf8')).split('\n').filter(line=>!line.startsWith('# @kora release: 0.1.1'));
    assert.deepEqual(kept,initial.split('\n'));
    assert.equal((await fs.readdir(site)).some(name=>name.startsWith('resource-')),false);
    assert.equal(git(origin,'show','refs/tags/v0.1.1:fxmanifest.lua').includes("version '0.1.1'"),true);
    result=run(); assert.equal(result.status,0,result.stderr); assert.equal(git(origin,'tag','--list').split('\n').length,2);
    // A run interrupted after creating the resource tag must publish it next time.
    await fs.writeFile(recipe,initial);
    result=run(); assert.equal(result.status,0,result.stderr);
    updated=await read();
    assert.equal(updated.resources[0].latest,'0.1.1');
    assert.equal(git(origin,'tag','--list').split('\n').length,2);
    git(work,'pull','--quiet','--ff-only','origin','dev');
    await fs.writeFile(path.join(work,'docs/index.md'),'# Later docs\n'); await fs.writeFile(path.join(work,'client.lua'),'print(1)\n');
    git(work,'add','.'); git(work,'commit','--quiet','-m','code and docs'); git(work,'push','--quiet','origin','dev');
    result=run(); assert.equal(result.status,0,result.stderr);
    assert.match(await fs.readFile(path.join(site,'docs-reconcile-errors.txt'),'utf8'),/mixed with code changes/);
    assert.equal(git(origin,'tag','--list').split('\n').length,2);
    // A separately released version can move its docs to a new source path.
    await fs.rm(path.join(work,'docs'),{recursive:true});
    await fs.writeFile(path.join(work,'README.md'),'# New location\n');
    await fs.writeFile(path.join(work,'fxmanifest.lua'),"fx_version 'cerulean'\nversion '0.1.2'\n");
    git(work,'add','-A'); git(work,'commit','--quiet','-m','manual release'); git(work,'tag','v0.1.2'); git(work,'push','--quiet','origin','dev','v0.1.2');
    result=run(); assert.equal(result.status,0,result.stderr);
    updated=await read();
    assert.equal(updated.resources[0].latest,'0.1.2');
    assert.equal(updated.resources[0].versions[0].docsPath,'README.md');
    assert.deepEqual(updated.resources[0].versions.at(-1),catalog.resources[0].versions[0]);
    assert.equal((await fs.readdir(site)).some(name=>name.startsWith('resource-')),false);
    // A fresh build can resolve every registered version using only the catalog and Git sources.
    const buildSite=path.join(tmp,'build-site'); await fs.mkdir(buildSite);
    await importDocs({siteDir:buildSite,catalog:updated,allowLocal:true});
    const docs=path.join(buildSite,'resource-kora-demo_versioned_docs');
    assert.match(await fs.readFile(path.join(docs,'version-0.1.0/index.md'),'utf8'),/Original/);
    assert.match(await fs.readFile(path.join(docs,'version-0.1.1/index.md'),'utf8'),/New documentation/);
    assert.match(await fs.readFile(path.join(docs,'version-0.1.2/index.md'),'utf8'),/New location/);
  } finally {await fs.rm(tmp,{recursive:true,force:true});}
});

test('refuses to run without RECIPE_PATH, immediately and without touching the network', () => {
  const env={...process.env}; delete env.RECIPE_PATH; env.RECIPE_URL='http://127.0.0.1:9/never-fetched';
  const started=Date.now();
  const result=spawnSync(process.execPath,[script],{encoding:'utf8',timeout:10000,env});
  assert.equal(result.status,2);
  assert.match(result.stderr,/RECIPE_PATH/);
  assert.ok(Date.now()-started<5000);
});

for (const hint of ['.workspace/docs', 'docs', null]) {
  test(`releases docs kept in .workspace/docs (recipe docsPath ${hint ?? 'absent'})`, async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'kora-docs-workspace-test-'));
    try {
      const origin=path.join(tmp,'origin.git'), work=path.join(tmp,'work'), site=path.join(tmp,'site');
      await fs.mkdir(origin); await fs.mkdir(work); await fs.mkdir(site, {recursive:true});
      git(origin,'init','--bare','--quiet'); git(work,'init','--quiet');
      git(work,'config','user.name','Fixture'); git(work,'config','user.email','fixture@example.invalid');
      git(work,'checkout','-b','dev'); git(work,'remote','add','origin',origin);
      await fs.mkdir(path.join(work,'docs'));
      await fs.writeFile(path.join(work,'fxmanifest.lua'),"fx_version 'cerulean'\nversion '0.1.0'\n");
      await fs.writeFile(path.join(work,'docs/index.md'),'# Old layout\n');
      git(work,'add','.'); git(work,'commit','--quiet','-m','baseline');
      const baseline=git(work,'rev-parse','HEAD'); git(work,'tag','v0.1.0'); git(work,'push','--quiet','origin','dev','v0.1.0');
      // docs move to .workspace/docs, then a docs-only commit is released automatically.
      await fs.mkdir(path.join(work,'.workspace'));
      git(work,'mv','docs','.workspace/docs');
      git(work,'commit','--quiet','-am','move docs');
      await fs.writeFile(path.join(work,'.workspace/docs/index.md'),'# Moved docs\n');
      git(work,'add','.'); git(work,'commit','--quiet','-m','docs'); git(work,'push','--quiet','origin','dev');
      const resource={id:'kora-demo',title:'Kora Demo',repository:origin,docsPath:hint,entryPage:'index',docsAvailable:true,latest:'0.1.0',versions:[{version:'0.1.0',tag:'v0.1.0',commit:baseline,docsPath:'docs'}]};
      const recipe=path.join(site,'recipe.yaml');
      await fs.writeFile(recipe,renderRecipe([resource]));
      const run=()=>spawnSync(process.execPath,[script,'--allow-local-for-tests'],{cwd:site,encoding:'utf8',timeout:60000,env:{...process.env,RECIPE_PATH:recipe}});
      const result=run(); assert.equal(result.status,0,result.stderr);
      const updated=parseRecipe(await fs.readFile(recipe,'utf8'));
      assert.equal(updated.resources[0].latest,'0.1.1');
      assert.equal(updated.resources[0].versions[0].docsPath,'.workspace/docs');
      assert.equal(updated.resources[0].versions[1].docsPath,'docs');
      const buildSite=path.join(tmp,'build-site'); await fs.mkdir(buildSite);
      await importDocs({siteDir:buildSite,catalog:updated,allowLocal:true});
      const docs=path.join(buildSite,'resource-kora-demo_versioned_docs');
      assert.match(await fs.readFile(path.join(docs,'version-0.1.0/index.md'),'utf8'),/Old layout/);
      assert.match(await fs.readFile(path.join(docs,'version-0.1.1/index.md'),'utf8'),/Moved docs/);
    } finally {await fs.rm(tmp,{recursive:true,force:true});}
  });
}
