'use strict';
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const stable=/^v(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})$/;
const max=65534; // Both the Windows assembly and the installed updater must accept the tag.
function parts(tag) {
  const m=stable.exec(tag);
  if(!m)return null;
  const values=m.slice(1).map(Number);
  return values.every(n=>n<=max)?values:null;
}
function highest(tags) {
  return tags.filter(parts).sort((a,b)=>{
    const x=parts(a),y=parts(b);
    return y[0]-x[0]||y[1]-x[1]||y[2]-x[2];
  })[0];
}
function next(tag) {
  const v=parts(tag);
  if(!v)throw Error('A stable Windows tag is required');
  for(let i=2;i>=0;i--){
    if(v[i]<max){v[i]++;return v.join('.')}
    v[i]=0;
  }
  throw Error('Windows version range exhausted');
}
// Compare with the last release, not just the previous push. This also picks
// up changes from coalesced runs and retries after a failed build.
function plan(tags,atHead,changed){
  const previous=highest(tags);
  if(!previous) throw Error('Fetch all release tags before planning a release');
  if(atHead.some(parts))return {skip:'This commit already has a stable tag.'};
  const relevant=changed(previous).some(file=>!(/\.md$/i.test(file) ||
    /^(?:examples\/|tests\/|docs\/|Preview\.png$|\.gitignore$|\.gitattributes$)/.test(file)));
  return relevant?{version:next(previous),previous}:{skip:'No app or release changes since '+previous};
}
if(require.main===module){
  const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
  const tags=git('tag','--list').split(/\r?\n/);
  const here=git('tag','--points-at','HEAD').split(/\r?\n/);
  if(process.argv.includes('--local')){
    console.log(highest(here)?.slice(1)||next(highest(tags)));
  }else{
    const result=plan(tags,here,tag=>git('diff','--name-only','--no-renames','-z',tag,'HEAD','--').split('\0').filter(Boolean));
    console.log(result.skip||'Preparing Promptcraft v'+result.version);
    if(result.version&&process.env.GITHUB_OUTPUT)
      fs.appendFileSync(process.env.GITHUB_OUTPUT,'version='+result.version+'\nprevious='+result.previous+'\n');
  }
}
module.exports={parts,highest,next,plan};
