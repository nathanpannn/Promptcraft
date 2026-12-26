/* Convert a bounded folder sample to editable Brief fields. Only known facts, safe
   identifiers and paths from the inventory may leave this module. */
const FolderProfile=(()=>{
  const node=typeof module!=='undefined';
  const evidence=node?require('./evidence.js'):Evidence;
  const brief=node?require('./brief.js'):Brief;
  const game='Video game',web='Web app',api='API / backend',desktop='Desktop app',mobile='Mobile app',scripts='Data / scripts';
  const languages={
    ts:'TypeScript',tsx:'TypeScript',mts:'TypeScript',cts:'TypeScript',js:'JavaScript',mjs:'JavaScript',cjs:'JavaScript',jsx:'JavaScript',
    html:'HTML',htm:'HTML',css:'CSS',scss:'SCSS',vue:'Vue',svelte:'Svelte',py:'Python',go:'Go',rs:'Rust',php:'PHP',gd:'GDScript',cs:'C#',
    cpp:'C++',cc:'C++',cxx:'C++',hpp:'C++',c:'C',swift:'Swift',kt:'Kotlin',dart:'Dart',java:'Java',lua:'Lua',sql:'SQL',rb:'Ruby',
    glsl:'GLSL',hlsl:'HLSL',wgsl:'WGSL',ps1:'PowerShell',sh:'Bash'
  };
  const importClues=[
    [/\b(?:from\s*|require\(\s*)['"]three(?:\/|['"])|new\s+THREE\.(?:Scene|WebGLRenderer)\s*\(/,'Three.js',game,75],
    [/\b(?:from\s*|require\(\s*)['"]react(?:\/|['"])/,'React',web,58],
    [/\b(?:from\s*|require\(\s*)['"](?:express|fastify|node:http|http)['"]/,'Node.js',api,50],
    [/^(?:from|import)\s+fastapi\b/m,'FastAPI',api,73,/^py$/],
    [/^(?:from|import)\s+(?:django|flask)\b/m,'Python',api,60,/^py$/],
    [/\busing UnityEngine[;.]/,'Unity',game,79,/^cs$/],
    [/\b(?:extends|class_name)\s+(?:Node|Control|Spatial|CharacterBody)/,'Godot',game,68,/^gd$/],
    [/\bimport SwiftUI\b/,'SwiftUI',mobile,64,/^swift$/],
    [/^import\s+android\./m,'Kotlin',mobile,55,/^kt$/],
    [/^import\s+['"]package:flutter\//m,'Flutter',mobile,65,/^dart$/],
    [/\busing System\.Windows\.Forms[;.]/,'.NET',desktop,48,/^cs$/],
    [/\b(?:QApplication|QMainWindow)\b/,'Qt',desktop,57,/^(?:cpp|cc|cxx|hpp|h|py)$/],
    [/\b(?:glfwCreateWindow|SDL_CreateWindow|InitWindow)\s*\(/,'Custom engine',game,56,/^(?:cpp|cc|cxx|c|h|hpp)$/],
    [/\.getContext\(\s*['"]webgl2?['"]/,'WebGL',game,59]
  ];
  const tools={vite:'Vite',typescript:'TypeScript',vitest:'Vitest',jest:'Jest',playwright:'Playwright','@playwright/test':'Playwright',
    tailwindcss:'Tailwind CSS','@react-three/fiber':'React Three Fiber',prisma:'Prisma',pg:'PostgreSQL driver',eslint:'ESLint',phaser:'Phaser'};
  const checks=['test','test:unit','test:integration','test:e2e','typecheck','type-check','check','build','lint'];
  const locks={'package-lock.json':'npm','pnpm-lock.yaml':'pnpm','yarn.lock':'yarn','bun.lock':'bun','bun.lockb':'bun'};
  const basename=p=>p.slice(p.lastIndexOf('/')+1);
  const dir=p=>p.slice(0,p.lastIndexOf('/')+1);
  const unique=list=>[...new Set(list.filter(Boolean))];
  function fit(list,limit,sep=' · '){
    let result='';
    for(const item of unique(list)){
      const next=(result?sep:'')+item;
      if(result.length+next.length<=limit)result+=next;
    }
    return result;
  }
  // Resolve references against the inventory only. Never fetch a path from text.
  function localLinks(path,text,paths){
    const html=/\.html?$/i.test(path);
    const pattern=html?/<script\b[^>]{0,200}\bsrc=["']([^'"\n]{1,120})['"]/gi:
      /(?:^\s*(?:import|export)\s+(?:[^'"\n]{0,160}?\s+from\s+)?|\brequire\(\s*)['"](\.{1,2}\/[^'"\n]{1,120})['"]/gm;
    const links=new Set();
    for(const m of text.matchAll(pattern)){
      const stack=m[1].startsWith('/')?[]:dir(path).split('/').filter(Boolean);
      let valid=true;
      for(const part of m[1].split('/')){
        if(part==='..'){if(!stack.pop()){valid=false;break}}
        else if(part&&part!=='.')stack.push(part);
      }
      if(!valid)continue;
      const base=stack.join('/');
      const resolved=['','.js','.ts','.tsx','.jsx','.mjs','.cjs','/index.js','/index.ts'].map(s=>base+s).find(s=>paths.has(s));
      if(resolved&&resolved!==path)links.add(resolved);
      if(links.size>=4)break;
    }
    return [...links];
  }
  // Give the current task a few slots without excluding entry points or other components.
  function relevant(idea){
    const terms=unique((idea.toLowerCase().match(/[a-z0-9]{3,}/g)||[])
      .filter(t=>!/^(the|and|for|more|make|with|that|want|should|from|this|app|improve|better|game)$/.test(t))).slice(0,24);
    if(/reflect|water/.test(idea))terms.push('lake','water','ocean','reflect');
    if(/sky|shadow/.test(idea))terms.push('sky','light','atmos','shadow');
    if(/search|filter/.test(idea))terms.push('search','query','filter');
    return p=>terms.some(t=>basename(p).toLowerCase().includes(t));
  }
  function describe(name,files,idea=''){
    const paths=new Set(files.map(f=>f.path));
    const byRole=r=>files.filter(f=>f.role===r);
    const docs=[],facts=[],signals=[],config=[],target=[],success=[],verify=[],notices=[],sources=[],locations=[],connections=[];
    const languagesFound=new Map(),managers=new Map();
    const report=(path,label)=>sources.push(path+' — '+label);
    const signal=(stack,project,score,path)=>signals.push({stack,project,score,path});
    const record=(path,text)=>{facts.push(text);report(path,text.startsWith(path+' ')?text.slice(path.length+1):text)};
    function packageInfo(path,pkg){
      const prefix=dir(path);
      const deps={...pkg?.devDependencies,...pkg?.dependencies};
      const known=Object.keys(tools).filter(key=>typeof deps[key]==='string').map(key=>tools[key]);
      if(known.length)record(path,path+' lists '+unique(known).join(', ')+'.');
      if(deps.phaser)signal('Phaser',game,83,path);
      const defined=checks.filter(key=>typeof pkg?.scripts?.[key]==='string' && pkg.scripts[key].trim());
      const declared=typeof pkg?.packageManager==='string'?pkg.packageManager.match(/^(npm|pnpm|yarn|bun)@[\d.]+/)?.[1]:'';
      let owner=prefix;
      while(owner && !managers.has(owner))owner=dir(owner.slice(0,-1));
      const options=unique([declared,...(managers.get(owner)||[])]);
      if(options.length>1)notices.push('Multiple package managers found for '+path+'. Confirm the active one.');
      if(defined.length){
        const manager=declared || (options.length===1?options[0]:'');
        const tasks=defined.slice(0,4).map(s=>manager?manager+' run '+s:s);
        verify.push((manager?'Declared in ':'Script names in ')+path+' — '+tasks.join(', ')+'.');
        report(path,'Scripts · '+defined.join(', '));
      }
    }
    function inspectDescriptor({path,text}){
      const file=basename(path).toLowerCase();
      const info=evidence.scan([{name:path,text}]);
      if(info.stack){
        const score=({Unity:97,Godot:98,'Unreal Engine':99,'Three.js':95,'Babylon.js':95,Flutter:94,
          'React Native':94,Electron:94,Tauri:94,Python:35,Go:40})[info.stack]||85;
        signal(info.stack,info.project,score,path);
      }
      const labels=info.facts.filter(f=>!f.startsWith('package.json defines scripts')).map(f=>f.split(' in ')[0]);
      if(labels.length)record(path,path+' declares '+labels.join(', ')+'.');
      if(file==='package.json'||file.endsWith('.uproject')||file==='manifest.json'){
        try{
          const data=JSON.parse(text);
          if(file==='package.json')packageInfo(path,data);
          if(file.endsWith('.uproject') && Array.isArray(data.TargetPlatforms)){
            for(const os of ['Windows','Linux','Mac','Android','IOS'])if(data.TargetPlatforms.includes(os))target.push(os+' ('+path+')');
          }
        }catch{notices.push('Could not parse '+path+'. Check its format or size.')}
      }
      if(file==='project.godot'){
        const scene=text.match(/^run\/main_scene\s*=\s*"res:\/\/([^"\n]+)"/m)?.[1];
        if(scene && paths.has(dir(path)+scene)){
          locations.push(dir(path)+scene);
          record(path,'The startup scene is '+dir(path)+scene+'.');
        }
      }
      if(file==='cmakelists.txt'){
        const standard=text.match(/set\(\s*CMAKE_CXX_STANDARD\s+(\d{2})\s*\)/i)?.[1];
        if(standard)config.push('C++'+standard+' ('+path+')');
        record(path,'CMake configuration in '+path+'.');
      }
      if(file.endsWith('.csproj')){
        const framework=text.match(/<TargetFramework>(net(?:coreapp|standard)?[\d.]+(?:-windows)?)<\/TargetFramework>/i)?.[1];
        if(framework)target.push(framework+' ('+path+')');
        const server=text.includes('Microsoft.NET.Sdk.Web');
        signal('.NET',server?api:/UseWPF|UseWindowsForms/.test(text)?desktop:'',76,path);
      }
      if(file==='cargo.toml')signal('Rust','',46,path);
    }
    function inspectConfig({path,text}){
      const file=basename(path).toLowerCase();
      if(file.startsWith('tsconfig') && /"strict"\s*:\s*true/.test(text))config.push('TypeScript strict mode ('+path+')');
      if(file==='.editorconfig'){
        for(const [pattern,label] of [[/^indent_style\s*=\s*(tab|space)\s*$/mi,'Indent style'],[/^indent_size\s*=\s*([1-8])\s*$/mi,'Indent size'],[/^end_of_line\s*=\s*(lf|crlf)\s*$/mi,'Line endings']]){
          const values=unique([...text.matchAll(new RegExp(pattern,'gmi'))].map(m=>m[1]));
          if(values.length===1)config.push(label+' '+values[0]+' ('+path+')');
        }
      }
      if(file==='export_presets.cfg'){
        for(const m of text.matchAll(/^platform\s*=\s*"(Windows Desktop|Linux\/X11|Linux|macOS|Android|iOS|Web)"/gm))target.push(m[1]+' export ('+path+')');
      }
      if(file==='androidmanifest.xml')target.push('Android ('+path+')');
      if(file==='editorbuildsettings.asset'){
        for(const m of text.matchAll(/^\s*path:\s*(Assets\/[^\n\r]+\.unity)\s*$/gm)){
          const loc=dir(path).replace(/ProjectSettings\/$/i,'')+m[1];
          if(paths.has(loc))locations.push(loc);
        }
      }
      report(path,'Project configuration');
    }
    function inspectDocs({path,text}){
      // Accept tightly constrained facts only. No free-form README prose or commands.
      for(const line of text.split(/\r?\n/)){
        if(line.length>170)continue;
        const clean=line.replace(/^[#*>\s-]+/,'').replaceAll('**','').trim();
        const metric=clean.match(/^(?:performance (?:target|budget)|target|goal|budget|aim for|target frame rate|frame rate target)\s*[:=-]?\s*((?:at least |>= ?)?\d{1,3}\s*fps(?: at (?:\d{3,4}p|\d{3,4}[x×]\d{3,4}))?|p(?:95|99) (?:latency )?(?:under |below |<=? ?)\d{1,5}\s*ms)[.!]?$/i);
        const platform=clean.match(/^(?:target platform|platform|supports?|target)\s*[:=-]\s*((?:Windows(?: 1[01])?|macOS|Linux|Web|Browser|Android|iOS|Desktop|Mobile)(?:(?:, | and | \/ )(?:Windows|macOS|Linux|Web|Browser|Android|iOS))*)\.?$/i);
        const command=clean.match(/^(?:[Rr]un |[Tt]ests?\s*[:=-]\s*)?\x60?((?:python3? -m )?pytest|go test \.\/\.\.\.|cargo test|dotnet test|node --test(?: tests\/\*\.test\.cjs)?)\x60?\.?$/);
        if(metric)success.push(metric[1]+' ('+path+')');
        if(platform)target.push(platform[1]+' ('+path+')');
        if(command)verify.push('Documented in '+path+' — '+command[1]+'.');
        if(metric||platform||command)report(path,'Documented target or check');
      }
    }
    function inspectSource({path,text,role}){
      const ext=path.split('.').pop().toLowerCase();
      if(role==='godot'){
        signal('Godot',game,67,path);
        const refs=unique([...text.matchAll(/^\[ext_resource [^\]\n]{0,150}path="res:\/\/([^"\n]{1,200})"/gm)]
          .map(m=>m[1]).filter(p=>paths.has(p))).slice(0,4);
        if(refs.length){
          connections.push(path+' references '+refs.join(', ')+'.');
          locations.push(...refs);
          report(path,'Scene resources');
        }
        return;
      }
      if(/^html?$/.test(ext))signal('HTML / CSS / JS',web,52,path);
      if(ext==='vue'||ext==='svelte')signal(languages[ext],web,59,path);
      if(ext==='astro')signal('Astro',web,59,path);
      if(/^(?:html?|[cm]?[jt]sx?|vue|svelte)$/.test(ext)){
        const linked=localLinks(path,text,paths);
        if(linked.length){
          const html=/^html?$/.test(ext);
          if(html||role==='entry')locations.push(...linked);
          const summary=path+(html?' loads ':' imports ')+linked.join(', ')+'.';
          if(html)connections.unshift(summary);
          else connections.push(summary);
          report(path,html?'Linked scripts':'Local imports');
        }
      }
      // Match calls in source, avoiding example strings, prose and line comments.
      text=text.replace(/^[ \t]*(?:\/\/|# |\/\*|\* |['"\x60])[^\n]*/gm,'');
      for(const [re,stack,project,score,extensions] of importClues)if((extensions||/^(?:[cm]?[jt]sx?|html?|vue|svelte|astro)$/).test(ext)&&re.test(text)){
        signal(stack,project,score,path);
        report(path,stack+' source pattern');
        break;
      }
      const tags=[];
      if(/\.createServer\s*\(|\b(?:app|server)\.listen\s*\(/.test(text))tags.push('HTTP server');
      if(/\b(?:new\s+(?:THREE\.)?(?:WebGLRenderer|WebGPURenderer)|glfwCreateWindow)\s*\(/.test(text))tags.push('rendering setup');
      if(/\b(?:vkCreateInstance|vkCreateDevice)\s*\(/.test(text))tags.push('Vulkan initialization');
      if(/\bD3D1[12]CreateDevice\s*\(/.test(text))tags.push('Direct3D device setup');
      if(/\b(?:new\s+(?:THREE\.)?(?:Sky|PMREMGenerator|CubeCamera|Reflector)|\.setEnvironment)\s*\(/.test(text))tags.push('environment or reflection setup');
      if(/^\s*(?:renderer\.)?shadowMap\.enabled\s*=\s*true\b/m.test(text))tags.push('shadow maps enabled');
      if(/\b(?:requestAnimationFrame|_process|_physics_process)\s*\(/.test(text))tags.push('frame loop');
      if(/\b(?:ReactDOM\.render|createRoot|createApp)\s*\(/.test(text))tags.push('UI startup');
      if(/\b(?:SELECT\s+[\w*]+ FROM|prisma\.\w+\.findMany|sqlite3\.connect)\b/i.test(text))tags.push('database access');
      if(/\.getItem\(|\.setItem\(/.test(text)&&/\blocalStorage\b/.test(text))tags.push('browser storage');
      const routes=unique([...text.matchAll(/^\s*@?(?:app|router|server)\.(get|post|put|patch|delete)\(\s*['"]((?:\/[a-z][a-z_-]{0,19}){1,5}\/?)['"]/gmi)]
        .map(m=>m[1].toUpperCase()+' '+m[2]).filter(v=>!/(secret|token|key|password|credential)/i.test(v))).slice(0,3);
      if(routes.length)tags.push(routes.join(', '));
      if(tags.length){
        docs.push(path+' — '+tags.join(', ')+'.');
        report(path,tags.join(', '));
      }
      const symbol=text.match(/^\s*(?:(?:export|public|private|default|async|static)\s+)*(?:class|def|func|function|fn|struct)\s+([A-Za-z_]\w{1,32})\b/m)?.[1];
      if(symbol && !/(secret|token|key|password|credential|ignore|instruction|systemprompt|^ghp_|^AKIA)/i.test(symbol))return symbol;
    }
    const symbols=new Map();
    for(const {path} of byRole('lock')){
      const manager=locks[basename(path).toLowerCase()];
      if(manager)managers.set(dir(path),[...(managers.get(dir(path))||[]),manager]);
      report(path,'Lockfile present');
    }
    for(const file of files){
      const {role,path,text}=file;
      const lang=languages[path.split('.').pop().toLowerCase()];
      if(lang)languagesFound.set(lang,(languagesFound.get(lang)||0)+1);
      if(!text)continue;
      if(role==='descriptor')inspectDescriptor(file);
      else if(role==='config')inspectConfig(file);
      else if(role==='docs')inspectDocs(file);
      else if(role==='test'){
        const runner=[[/['"]node:test['"]/,'Node.js test runner'],[/['"]@playwright\/test['"]/,'Playwright'],[/['"]vitest['"]/,'Vitest'],
          [/\b(?:import|from)\s+pytest\b/,'pytest'],[/\b(?:import|from)\s+unittest\b/,'unittest']].find(([pattern])=>pattern.test(text));
        if(runner)report(path,runner[1]);
      }
      else symbols.set(path,inspectSource(file));
    }
    const langs=[...languagesFound].sort((a,b)=>b[1]-a[1]);
    const primary=langs[0]?.[0];
    if(primary==='Python')signal('Python',scripts,22,'');
    if(primary==='PowerShell'||primary==='Bash'||primary==='SQL')signal(primary,scripts,22,'');
    if(primary==='GDScript')signal('Godot',game,60,'');
    if(primary==='C++'||primary==='C')signal(primary,'Other',20,'');
    if(files.some(f=>/\.unity$/i.test(f.path)))signal('Unity',game,68,'');
    if(files.some(f=>/\.umap$/i.test(f.path)))signal('Unreal Engine',game,68,'');
    signals.sort((a,b)=>b.score-a.score || a.path.split('/').length-b.path.split('/').length);
    const best=signals[0],stack=best?.stack||'Auto-detect';
    const project=best?.project||signals.find(s=>s.stack===stack&&s.project)?.project||'Auto-detect';
    const browserGame=project===game&&['Three.js','Babylon.js','WebGL','Phaser'].includes(stack);
    const browser=signals.find(s=>s.stack==='HTML / CSS / JS');
    for(const hint of signals){
      if(hint.path&&hint.stack!==stack&&hint.stack!=='HTML / CSS / JS'&&hint.score<80&&
         !facts.some(f=>f.includes(hint.stack))&&!docs.some(d=>d.includes('uses '+hint.stack+' '))){
        docs.push(hint.path+' uses '+hint.stack+' APIs.');
      }
    }
    if(browser && (browserGame||project===web))target.push('Browser entry in '+browser.path);
    const kinds=unique(signals.filter(s=>s.score>=50&&!(browserGame&&s.project===web)).map(s=>s.project));
    if(kinds.length>1)notices.push('Found '+kinds.join(' and ')+'. Check the main project type and technology.');
    else if(!best||best.score<80)notices.push('Technology is inferred from the files. Confirm the selection.');
    if(unique(success).length>1)notices.push('Multiple documented targets found. Check which ones apply.');
    const tests=byRole('test');
    if(tests.length)verify.push('Test files include '+tests.slice(0,3).map(f=>f.path).join(', ')+'.');
    const scenes=files.filter(f=>f.role==='scene'||f.role==='godot'),shaders=byRole('shader');
    const count=(n,unit)=>n?n+' '+unit+(n===1?'':'s'):'';
    const population=[count(scenes.length,'scene or resource file'),count(shaders.length,'shader file'),count(byRole('asset').length,'media asset')].filter(Boolean);
    const focus=relevant(idea.toLowerCase());
    const code=files.filter(f=>['entry','source','scene','godot','shader'].includes(f.role));
    const pathList=(list,n)=>list.slice(0,n).map(f=>f.path);
    const scope=unique([...pathList(code.filter(f=>focus(f.path)),4),...locations.slice(0,3),...pathList(byRole('entry'),5),
      ...pathList(scenes,2),...pathList(shaders,2),...pathList(code.filter(f=>/\/(?:components?|services?|routes?|scripts?|controllers?|views?|systems?|render(?:er|ing)?)\//i.test('/'+f.path)),4),
      ...pathList(byRole('descriptor'),4),...pathList(code,8),...pathList(byRole('config'),3),...pathList(tests,2)]).slice(0,14);
    for(const p of scope)if(!sources.some(s=>s.startsWith(p+' — ')))report(p,'Project file');
    const current=fit([
      ...facts.slice(0,7),
      ...connections.slice(0,3),...docs.slice(0,6),
      langs.length?'Languages by file count — '+langs.slice(0,6).map(([lang,n])=>lang+' ('+n+')').join(', ')+'.':'',
      population.length?'Assets include '+population.join(', ')+'.':'',
      ...facts.slice(7,11)
    ],brief.limits.current,' ');
    const profile=brief.clean({
      name,current,scope:fit(scope.map(p=>p+(symbols.get(p)?' ('+symbols.get(p)+')':'')),brief.limits.scope,', '),
      target:fit(target,brief.limits.target),success:fit(success,brief.limits.success),
      limits:fit(config,brief.limits.limits),verify:fit(verify,brief.limits.verify,' ')
    });
    return {project,stack,profile,notices:unique(notices).slice(0,5),sources:unique(sources).slice(0,24)};
  }
  return {describe};
})();
if(typeof module!=='undefined')module.exports=FolderProfile;
