/* Static, local manifest hints. Emit only known labels and bounded numeric versions.
   A dependency declaration is evidence of a constraint, not proof of an installed version. */
const Evidence = (() => {
  const game='Video game', web='Web app', api='API / backend', mobile='Mobile app', desktop='Desktop app';
  const packages=[
    ['three','Three.js',game,90],['@babylonjs/core','Babylon.js',game,90],['babylonjs','Babylon.js',game,90],
    ['react-native','React Native',mobile,85],['electron','Electron',desktop,85],['@tauri-apps/api','Tauri',desktop,85],
    ['next','Next.js',web,80],['@angular/core','Angular',web,75],['svelte','Svelte',web,70],
    ['vue','Vue',web,70],['react','React',web,70],
    ['express','Node.js',api,65,'Express'],['fastify','Node.js',api,65,'Fastify'],['@nestjs/core','Node.js',api,65,'NestJS']
  ];
  const scripts=['test','build','lint','typecheck','type-check','check','test:unit','test:e2e','test:integration'];
  const json=text=>{
    try{
      const parsed=JSON.parse(text);
      return parsed && typeof parsed==='object' && !Array.isArray(parsed)?parsed:null;
    } catch {return null}
  };
  function version(raw){
    if(typeof raw!=='string' || raw.length>64) return '';
    const value=raw.trim().replace(/\s+/g,' ');
    const parts=value.split(/\s*,\s*|\s*\|\|\s*| (?=[><~=^])/);
    return parts.length<=3 && parts.every(p=>/^(?:[~^]|[=<>~]=?|==)? ?v?\d{1,4}(?:\.\d{1,5}){0,3}(?:[abfp]\d{1,3}|-(?:rc|alpha|beta)(?:\.\d{1,3})?)?$/.test(p))?value:'';
  }
  function scan(files){
    const found=[];
    function record(stack,project,priority,source,raw,label=stack){
      const constraint=version(raw);
      found.push({stack,project,priority,fact:label+(constraint?' '+constraint:'')+' in '+source});
    }
    function inspectPackage(text){
      const pkg=json(text);
      if(!pkg) return;
      for(const [name,stack,project,priority,label] of packages){
        const declared=[pkg.dependencies,pkg.optionalDependencies,pkg.peerDependencies,pkg.devDependencies]
          .map(group=>group?.[name]).find(v=>typeof v==='string' && v.trim());
        if(declared) record(stack,project,priority,'package.json',declared,label);
      }
      if(version(pkg.engines?.node)) record('Node.js','',15,'package.json',pkg.engines.node);
      const checks=scripts.filter(name=>typeof pkg.scripts?.[name]==='string' && pkg.scripts[name].trim());
      if(checks.length) found.push({stack:'',project:'',priority:95,fact:'package.json defines scripts '+checks.slice(0,5).join(', ')});
    }
    function inspectPython(name,text){
      const py=(raw)=>record('Python','',20,name,raw);
      const fastapi=(raw)=>record('FastAPI',api,78,name,raw);
      function dependency(line){
        const m=line.match(/^fastapi(?:\[[\w,.-]+\])?\s*(?:(?:([=~<>^].*)|@.*))?$/i);
        if(m) fastapi(m[1]);
        else if(/^(?:pandas|numpy|pytest|requests|uvicorn|pydantic)\b/i.test(line)) py();
      }
      if(name==='requirements.txt'){
        for(const line of text.split('\n')) dependency(line.split(/[;#]/,1)[0].trim());
        return;
      }
      // Understand the common simple PEP 621 and Poetry forms. Ignore other TOML fields.
      let section='',inArray=false;
      for(const raw of text.split('\n')){
        const line=raw.split('#',1)[0].trim();
        if(/^\[[\w.-]+\]$/.test(line)){section=line;inArray=false;continue}
        if(section==='[project]'){
          const python=line.match(/^requires-python\s*=\s*["']([^"']+)["']/);
          if(python) py(python[1]);
          if(/^dependencies\s*=\s*\[/.test(line)) inArray=true;
          if(inArray){
            for(const match of line.matchAll(/["']([^"']+)["']/g)) dependency(match[1].split(';',1)[0].trim());
            if(/\]\s*$/.test(line)) inArray=false;
          }
        } else if(section==='[tool.poetry.dependencies]'){
          const dep=line.match(/^(python|fastapi)\s*=\s*(?:\{\s*version\s*=\s*)?["']([^"']+)["']/i);
          if(dep) (dep[1].toLowerCase()==='python'?py:fastapi)(dep[2]);
        }
      }
    }
    for(const file of Array.isArray(files)?files:[]){
      if(typeof file?.name!=='string' || typeof file.text!=='string' || file.text.length>48000) continue;
      const name=file.name.toLowerCase().split(/[\\/]/).pop();
      const text=file.text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
      if(name==='package.json') inspectPackage(text);
      else if(name==='requirements.txt' || name==='pyproject.toml') inspectPython(name,text);
      else if(name==='project.godot'){
        const features=text.match(/^\s*config\/features\s*=\s*(?:PackedStringArray|PoolStringArray)\s*\(\s*"(\d+\.\d+(?:\.\d+)?)"/m);
        if(features || /^\s*config_version\s*=\s*\d+\s*$/m.test(text)) record('Godot',game,100,name,features?.[1]);
        const renderer=text.match(/^\s*renderer\/rendering_method\s*=\s*"(gl_compatibility|mobile|forward_plus)"/m);
        if(renderer) record('Godot',game,98,name,'','Godot renderer '+renderer[1]);
      } else if(name==='projectversion.txt'){
        const editor=text.match(/^\s*m_EditorVersion:\s*(\S+)/m);
        if(version(editor?.[1])) record('Unity',game,100,'ProjectVersion.txt',editor[1]);
      } else if(name==='manifest.json'){
        const deps=json(text)?.dependencies;
        for(const [key,label] of [['render-pipelines.universal','Unity URP'],['render-pipelines.high-definition','Unity HDRP'],['render-pipelines.core','Unity rendering core'],['inputsystem','Unity Input System']]){
          const v=deps?.['com.unity.'+key];
          if(typeof v==='string' && v.trim()) record('Unity',game,97,'manifest.json',v,label);
        }
      } else if(name.endsWith('.uproject')){
        const descriptor=json(text);
        if(descriptor && (Number.isInteger(descriptor.FileVersion) || typeof descriptor.EngineAssociation==='string')){
          record('Unreal Engine',game,100,'.uproject',descriptor.EngineAssociation);
        }
      } else if(name==='pubspec.yaml'){
        const sdk=text.match(/^environment:\s*\n((?:[ \t]+[^\n]*\n?)*)/m)?.[1];
        const flutter=sdk?.match(/^\s*flutter:\s*["']?([^"'\n#]+)/m);
        if(flutter || /^\s+sdk:\s*flutter\s*(?:#.*)?$/m.test(text)) record('Flutter',mobile,90,name,flutter?.[1]);
      } else if(name==='go.mod'){
        const go=text.match(/^go\s+(\d+\.\d+(?:\.\d+)?)\s*$/m);
        if(go) record('Go','',30,name,go[1]);
      }
    }
    found.sort((a,b)=>b.priority-a.priority);
    const best=found.find(item=>item.stack);
    const facts=[...new Set([best?.fact,...found.map(item=>item.fact)].filter(Boolean))].slice(0,5);
    return {stack:best?.stack||'',project:best?.project||'',facts};
  }
  return {scan};
})();
if(typeof module!=='undefined') module.exports=Evidence;
