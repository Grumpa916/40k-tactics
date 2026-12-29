import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {getRulesDataRevisionForFaction} from '../../src/data/rules-data-revisions.js';

const root=new URL('../../',import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('docs/army-data-integrity-manifest.json',root),'utf8'));
const scope=/^(adeptus-custodes|space-marine|tyranid|necrons|deathwatch)|army-unit-catalog|rules-data-revisions|official-rules-source-index|mfm-points|faction-detachments/;
const blobSha=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');

test('All tracked army source files are pinned and unreviewed local data drift fails CI',()=>{
 const paths=readdirSync(new URL('src/data/',root)).filter(name=>scope.test(name)&&name.endsWith('.js')).map(name=>'src/data/'+name).sort();
 assert.deepEqual(manifest.files.map(f=>f.path).sort(),paths,'Army data inventory changed; review additions/removals and record a new baseline.');
 const changed=[];
 for(const f of manifest.files){
  const actual=blobSha(readFileSync(new URL(f.path,root)));
  if(actual!==f.gitBlobSha1)changed.push(f.path);
 }
 assert.deepEqual(changed,[],'Army data changed; review source, affected fields, loadout/attachment/combat tests and update the manifest explicitly.');
});
test('Local baseline integrity must not be confused with current official rules certification',()=>{
 assert.equal(manifest.schemaVersion,1);
 assert.equal(manifest.edition,'11th');
 assert.equal(manifest.sourcePolicy.automaticRefresh,false);
 assert.equal(manifest.sourcePolicy.upstreamCommitKnown,false);
 assert.equal(manifest.sourcePolicy.officialCurrentNumericCertification,'pending');
 assert.deepEqual(manifest.factions.map(f=>f.name).sort(),['Adeptus Custodes','Space Marines','Tyranids','Necrons'].sort());
 for(const {name} of manifest.factions){
  const revision=getRulesDataRevisionForFaction(name);
  assert.equal(revision.edition,'11th');
  assert.ok(revision.revisionId);
  if(name!=='Necrons') assert.equal(revision.points.officialOctoberPriceRowsCertified,0);
 }
});
test('The project retains a local build without an upstream runtime dependency',()=>{
 const p=JSON.parse(readFileSync(new URL('package.json',root),'utf8'));
 assert.equal(Object.keys(p.dependencies??{}).length,0);
 assert.match(p.scripts.verify,/npm test/);
 assert.doesNotMatch(p.scripts.build,/bsdata|openhammer|curl|wget|https?:/i);
});
