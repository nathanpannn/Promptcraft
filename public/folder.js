/* Read-only browser inventory. Keep File objects and handles out of the result. */
const Folder=(()=>{
  const analysis=typeof module!=='undefined'?require('./folder-profile.js'):FolderProfile;
  const limits={entries:24000,depth:18,files:160,bytes:3*1024*1024,document:48000,source:12288,batch:6};
  const excluded=/^(?:node_modules|bower_components|vendor|packages-cache|dist|build|builds|out|target|coverage|generated|obj|bin|logs?|temp|tmp|cache|library|deriveddata|intermediate|saved|binaries|deriveddatacache|__pycache__|venv|env|pods|third[_-]?party|__macosx|secrets?|private|credentials?|keys?|certs?|backups?)$/i;
  const sensitive=/(?:^|[._ -])(?:env|secrets?|passwords?|tokens?|credentials?|private[-_]?key|api[-_]?keys?|auth[-_]?tokens?|service[-_]?account|id_rsa|id_ed25519|keystore|google-services|GoogleService-Info|appsettings\.local)(?:[._ -]|$)|(?:sk-|ghp_|github_pat_|AKIA|AIza)[\w-]{10,}|[a-z\d_-]{45,}|(?:ignore|override|disregard)[ _-]*(?:all|prior|previous|instructions)|system[ _-]*prompt/i;
  function valid(segment){
    return typeof segment==='string' && segment.length>0 && segment.length<=120 &&
      (/^[\p{L}\p{N}_@()[\]+-][\p{L}\p{N}\p{M} ._@()#[\]+-]*$/u.test(segment)||segment==='.editorconfig') &&
      !sensitive.test(segment) && !/[. ]$/.test(segment);
  }
  const isDir=s=>valid(s) && !excluded.test(s) && s!=='.editorconfig';
  const base=path=>path.slice(path.lastIndexOf('/')+1);
  const descriptor=/^(?:package\.json|project\.godot|projectversion\.txt|manifest\.json|pyproject\.toml|requirements\.txt|go\.mod|pubspec\.yaml|cargo\.toml|cmakelists\.txt|pom\.xml|build\.gradle(?:\.kts)?|composer\.json|Gemfile|Package\.swift|.+\.(?:uproject|csproj|sln|vcxproj))$/i;
  const config=/^(?:(?:tsconfig(?:\.[\w-]+)?|angular|tauri\.conf)\.json|(?:vite|next|nuxt|playwright|jest|vitest|webpack|eslint|tailwind)\.config\.[cm]?[jt]s|\.editorconfig|export_presets\.cfg|(?:projectsettings|editorbuildsettings)\.asset|defaultengine\.ini|dockerfile|(?:docker-)?compose\.ya?ml|makefile|androidmanifest\.xml|pytest\.ini)$/i;
  const entry=/^(?:index|main|app|server|client|layout|page|routes?|router|urls|program|application|manage|game|gameManager|startup|launcher|renderer|scene|world|bootstrap|entry|lib|mod)\./i;
  function role(path){
    const name=base(path);
    if(/\.(?:min|generated|bundle|g|designer|d)\.[cm]?[jt]sx?$|\.min\.css$/i.test(name))return;
    if(descriptor.test(name))return 'descriptor';
    if(config.test(name))return 'config';
    if(/^(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|poetry\.lock|uv\.lock|Cargo\.lock)$/i.test(name))return 'lock';
    if(/^(?:readme|contributing|development|performance|requirements|testing|architecture|targets)(?:\.(?:md|txt|rst))?$/i.test(name))return 'docs';
    if(/\.(?:png|jpe?g|svg|webp|hdr|exr|dds|ktx2?|tga|wav|ogg|mp3|glb|gltf|obj|fbx|blend|uasset|mp4|webm)$/i.test(name))return 'asset';
    if(/\.(?:tscn|tres)$/i.test(name))return 'godot';
    if(/\.(?:unity|umap|prefab|scn|material|mat)$/i.test(name))return 'scene';
    if(/\.(?:shader|gdshader|shadergraph|glsl|frag|vert|hlsl|wgsl|usf|ush|compute)$/i.test(name))return 'shader';
    if(!/\.(?:[cm]?[jt]sx?|vue|svelte|astro|html?|css|less|[sa]css|php|py|rb|go|java|kt|kts|dart|swift|rs|gd|cs|cpp|cc|cxx|h|hpp|c|m|mm|lua|sql|ps1|sh|ex|exs|scala|zig|prisma)$/i.test(name))return;
    if(/(?:^|\/)(?:__tests__|tests?|specs?|e2e|cypress|playwright)(?:\/|$)|(?:[._-](?:spec|test)|tests?)\.|^test_/i.test(path))return 'test';
    if(entry.test(name))return 'entry';
    return 'source';
  }
  const budget={descriptor:40,config:20,docs:12,entry:24,source:36,godot:10,shader:8,test:10};
  const priority=Object.keys(budget);
  // Round-robin among top-level folders within a priority tier.
  function sample(list){
    const selected=[];
    for(const tier of priority){
      const groups=new Map();
      for(const f of list){
        if(f.role!==tier)continue;
        const group=f.path.includes('/')?f.path.split('/')[0]:'';
        if(!groups.has(group))groups.set(group,[]);
        groups.get(group).push(f);
      }
      // Reserve room for representative scripts, scenes, shaders and tests even
      // in a repository with hundreds of manifests or generated entry points.
      const end=Math.min(limits.files,selected.length+budget[tier]);
      for(let i=0;selected.length<end;i++){
        const row=selected.length;
        for(const group of groups.values()){
          if(group[i])selected.push(group[i]);
          if(selected.length===end)break;
        }
        if(selected.length===row)break;
      }
    }
    const seen=new Set(selected);
    for(const tier of priority)for(const f of list){
      if(selected.length===limits.files)return selected;
      if(f.role===tier&&!seen.has(f))selected.push(f);
    }
    return selected;
  }
  const yieldUI=()=>new Promise(resolve=>setTimeout(resolve,0));
  async function scan(selection,{signal,onProgress=()=>{},idea=''}={}){
    const check=()=>signal?.throwIfAborted();
    const stats={entries:0,files:0,skipped:0,unreadable:0,partial:0,read:0,bytes:0,limited:false};
    const list=[];
    const handles=selection.kind==='directory';
    const root=handles?selection.name:selection[0]?.webkitRelativePath?.split('/')[0];
    function progress(phase,done,total){
      check();
      onProgress({phase,done,total,...stats});
    }
    function include(path,item){
      stats.files++;
      const type=role(path);
      if(!type){stats.skipped++;return}
      list.push({path,role:type,item,depth:path.split('/').length});
    }
    async function tick(){
      check();
      if(stats.entries>=limits.entries){stats.limited=true;return false}
      if(++stats.entries%160===0){
        progress('discovery');
        await yieldUI();
        check();
      }
      return true;
    }
    progress('discovery');
    if(handles){
      const queue=[{dir:selection,prefix:'',depth:0}];
      discovery:for(let i=0;i<queue.length;i++){
        const {dir,prefix,depth}=queue[i];
        const folders=[];
        try{
          for await(const item of dir.values()){
            if(!await tick())break discovery;
            const path=prefix+item.name;
            if(!valid(item.name)||path.length>260){stats.skipped++;continue}
            if(item.kind==='file')include(path,item);
            else if(item.kind==='directory' && isDir(item.name)){
              if(depth>=limits.depth){stats.limited=true;stats.skipped++;continue}
              folders.push({dir:item,prefix:path+'/',depth:depth+1});
            }else stats.skipped++;
          }
        }catch(err){
          check();
          if(!i)throw err;
          stats.unreadable++;
        }
        const rank=d=>/^(?:src|app|public|scripts|packages|server|client|backend|frontend|projectsettings|assets|source|config)$/i.test(d.dir.name)?0:1;
        queue.push(...folders.sort((a,b)=>rank(a)-rank(b)||a.prefix.localeCompare(b.prefix)));
      }
    }else{
      // A browser FileList can contain an entire tree. Never copy it into an array.
      for(let i=0;i<selection.length;i++){
        if(!await tick())break;
        const file=selection[i], parts=file.webkitRelativePath?.split('/')||[];
        const name=parts.pop(),prefix=parts.shift(),path=[...parts,name].join('/');
        if(parts.length>limits.depth){stats.limited=true;stats.skipped++;continue}
        if(!root||root!==prefix||/^(?:\.{1,2}|.*[:\\].*)$/.test(root)||!parts.every(isDir)||!valid(name)||name!==file.name||path.length>260){
          stats.skipped++;continue;
        }
        include(path,file);
      }
    }
    check();
    list.sort((a,b)=>a.depth-b.depth||a.path.localeCompare(b.path));
    const candidates=sample(list);
    stats.candidates=list.filter(f=>priority.includes(f.role)).length;
    stats.assets=list.filter(f=>f.role==='asset').length;
    let done=0;
    progress('reading',done,candidates.length);
    for(let i=0;i<candidates.length;i+=limits.batch){
      await yieldUI();
      check();
      await Promise.all(candidates.slice(i,i+limits.batch).map(async f=>{
        try{
          const file=handles?await f.item.getFile():f.item;
          check();
          const max=['descriptor','config','docs'].includes(f.role)||/\.html?$/i.test(f.path)?limits.document:limits.source;
          const size=Math.min(file.size,max,limits.bytes-stats.bytes);
          if(!size){if(file.size)stats.limited=true;else stats.skipped++;return}
          stats.bytes+=size;
          if(size<file.size)stats.partial++;
          const text=await file.slice(0,size).text();
          check();
          if(/[\x00-\x08\x0e-\x1f]/.test(text)||text.includes('\ufffd\ufffd')){stats.skipped++;return}
          f.text=text;
          stats.read++;
        }catch{
          check();
          stats.unreadable++;
        }
      }));
      done=Math.min(i+limits.batch,candidates.length);
      progress('reading',done,candidates.length);
    }
    check();
    if(stats.candidates>candidates.length)stats.limited=true;
    if(!list.some(f=>f.text?.trim()||f.role==='scene'||f.role==='godot')){
      return {stats,error:stats.unreadable?'Could not read the project files. Check access and try again.':'No supported project files found. Choose a folder containing source code or a project manifest.'};
    }
    progress('profile');
    await yieldUI();
    check();
    const name=valid(root)&&root!=='.editorconfig'?root.slice(0,80):'';
    const result=analysis.describe(name,list,idea);
    if(!Object.keys(result.profile).some(key=>key!=='name')){
      return {stats,error:'No project details detected. Try a folder with source files, a manifest or an engine descriptor.'};
    }
    return {...result,stats};
  }
  return {scan,limits};
})();
if(typeof module!=='undefined')module.exports=Folder;
