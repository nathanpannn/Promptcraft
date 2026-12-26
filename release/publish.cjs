'use strict';
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {parts,next}=require('./plan.cjs');

const repo='nathanpannn/Promptcraft';
const bot='github-actions[bot]';
const marker='<!-- promptcraft-release-workflow-v1 -->';
const item=(name,bytes)=>({name,bytes,digest:'sha256:'+createHash('sha256').update(bytes).digest('hex')});

function bundle(version,read=fs.readFileSync){
  if(!parts('v'+version))throw Error('Invalid Windows version');
  const files=['Promptcraft-v'+version+'-Windows-x64.zip','Promptcraft.html','SHA256SUMS.txt']
    .map(name=>item(name,read('dist/'+name)));
  const [zip,html,checks]=files;
  if(zip.bytes.length>120*1024*1024 || zip.bytes.readUInt32LE(0)!==0x04034b50)
    throw Error('Invalid Windows ZIP or too large for the installed updater');
  if(!html.bytes.includes('data-standalone') || !html.bytes.includes('id="scan-folder"'))
    throw Error('Incomplete standalone HTML');
  const expected=[zip,html].map(f=>f.digest.slice(7)+'  '+f.name).join('\n');
  if(checks.bytes.toString('ascii').trimEnd().replaceAll('\r\n','\n')!==expected)
    throw Error('Release files changed after the Windows tests');
  return files;
}
function notes(tag,previous,files,summary){
  const base='https://github.com/'+repo;
  const link=f=>base+'/releases/download/'+tag+'/'+f.name;
  return [
    '**[Download for Windows x64]('+link(files[0])+')** · [Open the web app](https://nathanpannn.github.io/Promptcraft/) · [Offline HTML]('+link(files[1])+') · [Checksums]('+link(files[2])+')',
    '## What changed',summary,
    '[Compare '+previous+' with '+tag+']('+base+'/compare/'+previous+'...'+tag+')',
    '## Updating',
    'Windows v1.1.0 and later check for updates when you open Promptcraft.exe. For a first install or an upgrade from v1.0.0, extract the entire Windows ZIP and open Promptcraft.exe. This unsigned build includes Node.js.',
    'Reload the website for the latest web app. The standalone HTML file stays offline, so download a fresh copy for this version.',
    marker
  ].join('\n\n');
}
const matches=(asset,file)=>asset.name===file.name && asset.state==='uploaded' &&
  asset.size===file.bytes.length && asset.digest===file.digest && asset.uploader?.login===bot;
function ownedDraft(draft,tag){
  return draft?.draft===true && draft.tag_name===tag && draft.author?.login===bot && draft.body?.endsWith(marker);
}
async function publish({sha,previous,version,files,summary,request}){
  const tag='v'+version;
  if(!/^[a-f0-9]{40}$/.test(sha)||next(previous)!==version)throw Error('Unexpected release plan');
  const current=async()=>(await request('/git/ref/heads/main')).object.sha===sha;
  if(!await current())return null;
  const releases=await request('/releases?per_page=100');
  const existing=releases.find(r=>r.tag_name===tag);
  if(existing && !ownedDraft(existing,tag))throw Error('Refusing to change existing release '+tag);
  const data={tag_name:tag,target_commitish:sha,name:'Promptcraft '+tag,draft:true,prerelease:false,
    body:notes(tag,previous,files,summary)};
  // Only resume our own unpublished draft, including after an interrupted upload.
  const draft=existing?await request('/releases/'+existing.id,'PATCH',data):await request('/releases','POST',data);
  if(!ownedDraft(draft,tag)||draft.target_commitish!==sha)throw Error('Unexpected draft');
  const path='/releases/'+draft.id;
  for(const file of files){
    const asset=draft.assets.find(a=>a.name===file.name);
    if(asset&&matches(asset,file))continue;
    if(asset){
      if(asset.uploader?.login!==bot)throw Error('Unknown uploader in draft');
      await request('/releases/assets/'+asset.id,'DELETE');
    }
    const uploaded=await request(path+'/assets?name='+encodeURIComponent(file.name),'POST',file.bytes);
    if(!matches(uploaded,file))throw Error('Unexpected upload or checksum for '+file.name);
  }
  const ready=await request(path);
  if(!ownedDraft(ready,tag)||ready.target_commitish!==sha||ready.assets.length!==files.length||
    !files.every(file=>ready.assets.some(a=>matches(a,file))))throw Error('Incomplete release');
  if(!await current())return null;
  const published=await request(path,'PATCH',{draft:false,prerelease:false,make_latest:'true'});
  if(published.draft!==false||published.prerelease!==false||published.tag_name!==tag||
    published.author?.login!==bot||published.html_url!=='https://github.com/'+repo+'/releases/tag/'+tag)
    throw Error('Could not confirm stable publication');
  return published.html_url;
}
async function run(){
  const {GITHUB_REPOSITORY,GITHUB_REF,GITHUB_SHA:sha,GITHUB_TOKEN:token,VERSION:version,PREVIOUS:previous}=process.env;
  if(!token||GITHUB_REPOSITORY!==repo||GITHUB_REF!=='refs/heads/main'||next(previous)!==version)
    throw Error('Publishing requires a verified main branch build');
  const files=bundle(version);
  const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
  if(git('rev-parse','HEAD')!==sha)throw Error('Checkout changed');
  const file='release/v'+version+'.md';
  const summary=fs.existsSync(file)?fs.readFileSync(file,'utf8').trim():
    git('log','-12','--no-merges','--format=%s',previous+'..HEAD')
      .split('\n').filter(Boolean).map(s=>'- '+s.replace(/[<>\x60@*_~[\]\\]/g,'').slice(0,180)).join('\n') ||
    'The latest changes on main are included in this build.';
  async function request(path,method='GET',payload){
    const upload=Buffer.isBuffer(payload);
    const host=upload?'uploads.github.com':'api.github.com';
    const result=await fetch('https://'+host+'/repos/'+repo+path,{
      method,redirect:'error',signal:AbortSignal.timeout(180000),
      headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json',
        'Content-Type':upload?'application/octet-stream':'application/json'},
      body:upload?payload:JSON.stringify(payload)
    });
    if(!result.ok)throw Error(method+' '+path+' returned '+result.status+' '+(await result.text()).slice(0,400));
    if(result.status!==204)return result.json();
  }
  const url=await publish({sha,previous,version,files,summary,request});
  console.log(url||'Superseded by a newer push to main. Skipping publication.');
  if(url && process.env.GITHUB_OUTPUT)fs.appendFileSync(process.env.GITHUB_OUTPUT,'published=true\n');
  if(url && process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,'[Promptcraft v'+version+']('+url+') published with three verified downloads.\n');
}
if(require.main===module)run().catch(error=>{console.error(error.message);process.exitCode=1});
module.exports={publish,bundle};
