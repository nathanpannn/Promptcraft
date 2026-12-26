/* Shared schema and conservative facts used in the form, local planner and CLI request. */
const Brief=(()=>{
  const limits={name:80,current:1600,scope:1000,target:500,limits:1000,success:650,verify:500};
  function clean(value){
    if(!value || typeof value!=='object'||Array.isArray(value))return;
    const result={};
    for(const [key,size] of Object.entries(limits)){
      const v=value[key];
      if(v===undefined)continue;
      if(typeof v!=='string'||v.length>size)return;
      if(v.trim())result[key]=v.trim();
    }
    return result;
  }
  const same=(a,b)=>JSON.stringify(clean(a)||{})===JSON.stringify(clean(b)||{});
  const frame=/\b(\d{1,3}(?:\.\d+)?)\s*(?:fps|frames per second)\b/ig;
  const pixels=/\b(?:\d{3,4}p|\d{3,5}\s*[x×]\s*\d{3,5})\b/ig;
  const metric=(str,pattern)=>{
    const found=[...str.matchAll(pattern)].filter(m=>!/\b(?:from|currently|current|now|drops to|below average of|baseline|was|running at|instead of|rather than|not)\s+$/i.test(str.slice(0,m.index)));
    return found.length===1?found[0]:null;
  };
  function resolve(d){
    const p=clean(d.profile)||{};
    const tasks=[d.refinement?.feedback,d.idea,d.notes].filter(Boolean);
    const preferred=pattern=>tasks.map(s=>metric(s,pattern)).find(Boolean);
    const fps=preferred(frame), resolution=preferred(pixels);
    // Override matching saved targets without altering a baseline or a module name.
    for(const key of ['target','success','limits']){
      if(!p[key])continue;
      for(const [pattern,override] of [[frame,fps],[pixels,resolution]]){
        const previous=metric(p[key],pattern);
        if(override && previous && previous[0]!==override[0]){
          p[key]=p[key].slice(0,previous.index)+override[0]+p[key].slice(previous.index+previous[0].length);
        }
      }
    }
    const saved=[p.success,p.target,p.limits].filter(Boolean);
    const rate=Number((fps||saved.map(t=>metric(t,frame)).find(Boolean))?.[1]);
    const budget=rate>0 && rate<=500?rate+' FPS (about '+(1000/rate).toFixed(1)+' ms per frame)':'';
    return {p,budget};
  }
  function anchors(p,files,idea,notes){
    const locations=[p.scope,p.current,idea,notes].filter(Boolean).join('\n');
    const paths=locations.match(/(?:res:\/\/|\.\/)?(?:[\w@-]+\/)*[\w-]+\.(?:[jt]sx?|mjs|cjs|vue|svelte|html|css|scss|py|gd|tscn|tres|cs|cpp|c|h|hpp|go|java|kt|swift|dart|rs|rb|sql|php|shader|gdshader|glsl|wgsl|unity|prefab|yml|yaml|json|toml|godot)\b/gi)||[];
    const sources=files.map(f=>f.name).filter(n=>/\.(?:[jt]sx?|vue|svelte|py|gd|tscn|cs|cpp|dart|swift|rs|glsl|gdshader)$/i.test(n));
    return [...new Set([...paths,...sources])].filter(s=>! /^(three|next|node|vue|react|babylon|angular|express)\.js$/i.test(s)).slice(0,12);
  }
  const routes=[
    [/Sky|Lighting/i,/sky|atmos|light|sun|enviro|weather/i],
    [/reflection/i,/water|lake|ocean|reflect|probe|mirror/i],
    [/shadow/i,/shadow|light|cascad/i],
    [/material/i,/material|model|mesh|terrain/i],
    [/search/i,/search|quer|filter|catalog|result/i],
    [/data hierarchy|visual hierarchy|small/i,/dash|chart|layout|view|grid|page/i],
    [/jump|player/i,/player|move|jump|controller/i],
    [/service/i,/controller|router|api|server|service/i],
    [/normalize|duplicate|summary/i,/import|sales|csv|summary|data/i]
  ];
  function relevant(title,paths){
    const r=routes.find(([topic])=>topic.test(title))?.[1];
    return r?paths.find(s=>r.test(s.split('/').at(-1))):null;
  }
  function hints(d,{project,stack},info){
    const p=clean(d.profile)||{};
    const game=project==='Video game';
    const api=project==='API / backend';
    const text=[d.idea,d.notes,p.current].join(' ');
    const hints=[];
    if(stack==='Auto-detect')hints.push(game?'Which engine and rendering pipeline are you using?':'Which framework or runtime should the agent work with?');
    if(!p.target && !/\b(android|ios|windows|mobile|browser|desktop|users?|players?|GPU|cpu)\b/i.test(text)) hints.push(game?'Which device and quality level should it run on?':api?'What workload or clients should this support?':'Who uses this, and on what device?');
    if(!p.scope && !anchors(p,d.files,d.idea,d.notes).length)hints.push(game?'Which scene, script or material owns this effect?':api?'Which route and service handle the request?':'Which files or components are involved?');
    if(!p.success && !/\d+\s*(?:fps|ms|seconds?|%|px)\b/i.test(text))hints.push(game?'What visual change or frame rate counts as success?':'What result would prove the change works?');
    if(!p.limits && !/keep|preserve|without|unchanged/i.test(text))hints.push('What should stay unchanged?');
    if(!p.verify && !info.facts.some(s=>s.includes('scripts')))hints.push('Is there a trusted test command or a reproducible scenario?');
    return hints.slice(0,2);
  }
  return {limits,clean,same,resolve,anchors,relevant,hints};
})();
if(typeof module!=='undefined')module.exports=Brief;
