'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {plan,highest,next}=require('../release/plan.cjs');
const {publish,bundle}=require('../release/publish.cjs');

const bot={login:'github-actions[bot]'},sha='a'.repeat(40);
const hash=b=>createHash('sha256').update(b).digest('hex');
function bytes(){
  const files={
    'dist/Promptcraft-v1.1.1-Windows-x64.zip':Buffer.from('PK\x03\x04test'),
    'dist/Promptcraft.html':Buffer.from('data-standalone id="scan-folder"')
  };
  files['dist/SHA256SUMS.txt']=Buffer.from(Object.entries(files).map(([name,b])=>hash(b)+'  '+name.slice(5)+'\r\n').join(''));
  return files;
}
test('release plan uses numeric stable tags and advances the patch without manual input',()=>{
  const tags=['v1.9.8','v1.10.0','v4.0.0-beta','v1.010.1','v0.9.99','v65535.0.0'];
  assert.equal(highest(tags),'v1.10.0');
  assert.deepEqual(plan(tags,[],()=>['public/app.js']),{version:'1.10.1',previous:'v1.10.0'});
  assert.equal(next('v1.10.65534'),'1.11.0');
  assert.throws(()=>next('v65534.65534.65534'));
  assert.throws(()=>plan([],[],()=>[]));
});
test('retries skip already released commits, docs and test-only edits',()=>{
  assert.ok(plan(['v1.1.0'],['v1.1.0'],()=>['Launcher.cs']).skip);
  assert.ok(plan(['v1.1.0'],[],()=>['README.md','examples/preview.png','tests/test.cjs']).skip);
  const p=plan(['v1.1.0'],[],base=>{assert.equal(base,'v1.1.0');return ['README.md','release/build.ps1']});
  assert.equal(p.version,'1.1.1');
});
test('release rejects changed bundles before contacting GitHub',()=>{
  const files=bytes();
  files['dist/Promptcraft.html']=Buffer.from('data-standalone id="scan-folder" changed');
  assert.throws(()=>bundle('1.1.1',name=>files[name]),/changed/);
  assert.throws(()=>bundle('../1',name=>files[name]),/version/);
});
function repo(){
  const input=bytes();
  const files=bundle('1.1.1',name=>input[name]);
  const state={draft:null,uploads:0,head:sha,publications:0};
  async function request(path,method='GET',data){
    if(path==='/git/ref/heads/main')return {object:{sha:state.head}};
    if(path.startsWith('/releases?'))return state.draft?[state.draft]:[];
    if(path==='/releases'&&method==='POST'){
      assert.ok(data.draft);
      return state.draft={id:9,author:bot,assets:[],...data};
    }
    if(path.startsWith('/releases/9/assets?')){
      const name=path.split('=')[1];
      const asset={name,size:data.length,id:++state.uploads,digest:'sha256:'+hash(data),uploader:bot,state:'uploaded'};
      state.draft.assets.push(asset);
      if(state.corrupt)asset.digest='incorrect';
      if(state.supersede)state.head='b'.repeat(40);
      return asset;
    }
    if(method==='DELETE'){
      state.draft.assets=state.draft.assets.filter(a=>path!=='/releases/assets/'+a.id);
      return;
    }
    assert.equal(path,'/releases/9');
    if(method==='PATCH'){
      if(data.draft===false){
        assert.equal(data.make_latest,'true');
        assert.equal(state.draft.assets.length,3);
        state.publications++;
      }
      Object.assign(state.draft,data,{html_url:'https://github.com/nathanpannn/Promptcraft/releases/tag/v1.1.1'});
    }
    return state.draft;
  }
  state.publish=()=>publish({sha,previous:'v1.1.0',version:'1.1.1',files,summary:'Release test',request});
  return state;
}
test('publication makes a verified three-asset draft latest exactly once',async()=>{
  const r=repo();
  assert.match(await r.publish(),/releases\/tag\/v1\.1\.1$/);
  assert.equal(r.draft.target_commitish,sha);
  assert.equal(r.draft.prerelease,false);
  assert.equal(r.publications,1);
  await assert.rejects(r.publish(),/Refusing/);
  assert.equal(r.publications,1);
});
test('bad checksums block publishing and only the owned draft can be resumed',async()=>{
  const r=repo();r.corrupt=true;
  await assert.rejects(r.publish(),/checksum/);
  assert.equal(r.publications,0);
  r.draft.author={login:'someone-else'};
  await assert.rejects(r.publish(),/Refusing/);
  r.draft.author=bot;r.corrupt=false;
  await r.publish();
  assert.equal(r.publications,1);
});
test('a newer push blocks stale releases before and after the uploads',async()=>{
  const r=repo();r.head='b'.repeat(40);
  assert.equal(await r.publish(),null);
  assert.equal(r.uploads,0);
  r.head=sha;r.supersede=true;
  assert.equal(await r.publish(),null);
  assert.ok(r.draft.draft);
  assert.equal(r.publications,0);
  r.head=sha;r.supersede=false;
  await r.publish();
  assert.equal(r.uploads,3);
  assert.equal(r.publications,1);
});
