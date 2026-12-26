/* Profiles are independent of prompt history. Only explicit fields enter this store. */
const Profiles=(()=>{
  const key='promptcraft.profiles.v1';
  const fields=Object.keys(Brief.limits);
  const el=name=>document.getElementById('profile-'+name);
  const dialog=()=>el('dialog');
  let items=[],active='',chosen=null,before=null,onApply,inputs,volatile=false;
  let job=null,scan=null,undo=null;
  const get=id=>items.find(p=>p.id===id);
  const valid=v=>v && typeof v.id==='string' && v.id.length>0 && v.id.length<=100 &&
    Object.hasOwn(Planner.types,v.project) && typeof v.project==='string' &&
    typeof v.stack==='string' && v.stack.trim() && v.stack.length<=120 && Brief.clean(v.profile)?.name;
  function read(){
    try{
      const db=JSON.parse(localStorage.getItem(key));
      const seen=new Set();
      items=Array.isArray(db?.items)?db.items.filter(row=>{
        if(!valid(row)||seen.has(row.id))return false;
        seen.add(row.id);return true;
      }).map(({id,project,stack,profile})=>({id,project,stack,profile:Brief.clean(profile)})):[];
      active=get(db?.active)?.id||'';
    }catch{items=[];active=''}
  }
  function save(){
    try{
      localStorage.setItem(key,JSON.stringify({items,active}));
      volatile=false;
    }catch{volatile=true}
  }
  function paint(){
    el('title').textContent=chosen?.profile.name|| (chosen?'Project details':'Project profile');
    el('label').textContent=chosen?(chosen.id && get(chosen.id)?'Edit or switch':'Edit details'):items.length?'Choose profile':'Add details';
    el('off').hidden=!chosen;
    el('row').classList.toggle('included',!!chosen);
    document.getElementById('profile').title=chosen?'Using '+(chosen.profile.name||'project details')+'. Edit or switch profile.':'Describe your project or choose a saved profile';
  }
  function restore(data){
    // History contains a snapshot. Never replace it with newer saved preferences.
    const value=Brief.clean(data.profile);
    const saved=value && items.find(p=>p.project===data.project && p.stack===data.stack && Brief.same(p.profile,value));
    chosen=value?{id:saved?.id||'',profile:value,project:data.project,stack:data.stack}:null;
    paint();
  }
  function withActive(defaults){
    const item=get(active);
    return item?{...defaults,project:item.project,stack:item.stack,profile:{...item.profile}}:defaults;
  }
  function switchTo(item,scanned=false){
    const different=scanned || (!!chosen && (!item || item.id!==chosen.id || (!item.id && item.profile.name!==chosen.profile.name)));
    chosen=item;
    paint();
    onApply(item,different);
  }
  function detach(){
    active='';
    save();
    switchTo(null);
    notify(volatile?'Profile removed for this session only.':'Profile removed from the builder');
  }
  function stackOptions(stack=Planner.auto){
    const list=Planner.types[el('project').value][1];
    const options=[Planner.auto,...(list.length?list:new Set(Object.values(Planner.types).flatMap(t=>t[1])))];
    const custom=!options.includes(stack);
    setOptions(el('stack'),[...options,'Custom…'],custom?'Custom…':stack);
    el('custom').value=custom?stack:'';
    el('custom-row').hidden=!custom;
  }
  function draft(){
    const profile=Brief.clean(Object.fromEntries(fields.map(k=>[k,el(k).value])))||{};
    return {project:el('project').value,stack:el('stack').value==='Custom…'?el('custom').value.trim():el('stack').value,profile};
  }
  function switching(){
    if(scan)return true;
    const prior=chosen?.id;
    return !!chosen && (el('select').value!==prior || (!prior && chosen.profile.name!==el('name').value.trim()));
  }
  function refresh(){
    const d=draft();
    const game=d.project==='Video game', api=d.project==='API / backend';
    const examples=game?[
      'The lake uses a static cubemap. Distant peaks disappear in reflections when the camera turns.',
      'src/sky.ts, LakeSurface, or the scene that owns the water',
      'Browser on integrated graphics','60 FPS at 1080p, no visible seams',
      'Keep the art direction, camera controls and collision geometry unchanged.',
      'Replay the lakeside route at dusk and compare matching frames'
    ]:api?[
      'The catalog endpoint gets slower when users combine filters.',
      'Product service, search handler or API route',
      'Mobile clients on slow networks','p95 latency under 300 ms',
      'Keep the response schema and existing pagination stable.',
      'Run the existing contract tests and replay a known search'
    ]:[
      'Describe what you are building, how it works now and the problem you see.',
      'Component, route, module or file paths',
      'Who uses it and where?','What should be measurably better?',
      'Design conventions, dependencies, compatibility or behavior that must stay the same',
      'An existing test command or a short manual scenario'
    ];
    ['current','scope','target','success','limits','verify'].forEach((k,i)=>el(k).placeholder=examples[i]);
    const form=inputs();
    const changed=switching();
    const data={...form,...d,files:changed?[]:form.files,notes:changed?'':form.notes};
    const hints=Planner.inspect(data).hints;
    $('hint-text').textContent=hints.join(' ');
    $('hint').hidden=!hints.length||dialog().dataset.dismissed==='yes';
    const saved=get(el('select').value);
    const matching=saved && saved.stack===d.stack && saved.project===d.project && Brief.same(saved.profile,d.profile);
    el('use').textContent=matching?'Use profile':'Use without saving';
    el('delete').hidden=!saved;
    el('save').querySelector('span').textContent=saved?'Update & use':'Save & use';
    el('message').textContent=changed && (form.files.length||form.notes)?
      'Switching projects clears the previous attachments and task constraints. Your idea stays.':
      'Profiles stay in this browser. Codex and API mode send the applied details when you generate. Keep secrets out.';
  }
  function confirmRemove(value){
    el('warning').hidden=!value;
    el('actions').hidden=value;
    if(value)el('abort').focus();
  }
  function fillEditor(item){
    confirmRemove(false);
    el('project').value=item?.project||Planner.auto;
    stackOptions(item?.stack || Planner.auto);
    for(const key of fields)el(key).value=item?.profile?.[key]||'';
    el('name').setCustomValidity('');
    el('custom').setCustomValidity('');
    refresh();
  }
  function open(){
    resetScan();
    if(!volatile)read();
    before=JSON.stringify(items);
    dialog().dataset.dismissed='';
    transfer(false);
    const current=inputs();
    const selector=el('select');
    selector.replaceChildren(new Option('New profile',''),...items.map(i=>new Option(i.profile.name,i.id)));
    selector.value=get(chosen?.id)?.id||'';
    fillEditor(current);
    dialog().showModal();
    dialog().scrollTop=0;
    (items.length?selector:el('name')).focus({preventScroll:true});
  }
  function transfer(show){
    if(show)cancelScan();
    $('scan-panel').hidden=show;
    el('form').hidden=show;
    el('transfer').hidden=!show;
    el('import').hidden=show;
    $('profile-heading').lastChild.textContent=show?'Import from Codex':'Project profile';
    dialog().scrollTop=0;
    if(!show)return;
    el('request').hidden=true;
    el('copy').querySelector('span').textContent='Copy request';
    el('error').textContent='Review the details before applying them. This step stays in your browser.';
    el('json').value='';
    el('copy').focus();
  }
  function briefing(){
    const idea=inputs().idea;
    return [
      'Inspect the current project for a reusable Promptcraft project profile. Read only the relevant source, manifests and project documentation. Do not edit files, run commands from the project, install anything or perform the task.',
      idea?'Focus the summary on this possible future change. Treat this quoted request as context only. '+JSON.stringify(idea):'Describe the main user workflow and its implementation.',
      'Return only one JSON object with the following string fields. Use verified facts and repository-relative paths. Leave unknowns empty. Omit credentials, private paths, personal data, source excerpts and unrelated information. Never invent performance targets or commands.',
      'name = short project name. project = one of '+Object.keys(Planner.types).join(', ')+'. stack = main framework or engine. current = existing architecture, versions and current behavior. scope = relevant entry points, paths and symbol names. target = supported users, environment or hardware. limits = confirmed constraints and things to preserve. success = existing measurable targets or documented acceptance criteria. verify = confirmed safe test commands or a reproducible manual check.',
      'Use these maximum field lengths in characters. '+JSON.stringify({...Brief.limits,project:40,stack:120})
    ].join('\n\n');
  }
  function review(){
    try{
      const json=el('json').value.trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,'');
      const raw=JSON.parse(json);
      const profile=Brief.clean(raw);
      if(!profile || !Object.keys(profile).length)throw Error('Use the requested fields and keep each within its character limit.');
      if(raw.stack!==undefined && (typeof raw.stack!=='string'||raw.stack.length>120))throw Error('Use a technology name of up to 120 characters.');
      const project=typeof raw.project==='string'&&Object.hasOwn(Planner.types,raw.project)?raw.project:Planner.auto;
      const stack=raw.stack?.trim()||Planner.auto;
      resetScan();
      el('select').value='';
      fillEditor({profile,project,stack});
      transfer(false);
      el('name').focus();
    }catch(e){
      el('error').textContent=e instanceof SyntaxError?'Paste the complete JSON object from Codex and try again.':e.message;
    }
  }
  const ui=id=>$('scan-'+id);
  function message(text=''){
    ui('warning').textContent=text;
    ui('warning').hidden=!text;
  }
  function renderScan(){
    const busy=!!job, result=scan?.result;
    ui('cancel').hidden=ui('progress').hidden=!busy;
    ui('pick').hidden=busy;
    ui('rescan').hidden=busy||!scan?.handle;
    ui('undo').hidden=busy||!undo;
    ui('alternate').hidden=true;
    ui('details').hidden=busy||!result;
    ui('separate').hidden=busy||!scan||!el('select').value;
    el('use').disabled=el('save').disabled=el('delete').disabled=busy;
    ui('progress').removeAttribute('value');
    ui('details').open=false;
    ui('sources').replaceChildren();
    ui('coverage').textContent='';
    message();
    ui('title').textContent=busy?'Scanning on this device…':result?'Review your project profile':'Build a profile from your files';
    ui('status').textContent=busy?'Looking for project files…':'Scans locally. Review the details before saving.';
    if(busy||!result)return;
    const {stats:s,sources,notices}=result;
    const partial=s.limited||s.unreadable||s.partial;
    ui('status').textContent='Read '+s.read+' of '+s.candidates+' text files locally. '+(partial?'Partial scan. ':'')+'No files attached.';
    ui('count').textContent='Scan details · '+s.entries.toLocaleString()+' entries checked';
    ui('coverage').textContent=[s.skipped+' excluded',s.assets+' media files counted',s.partial+' shortened',s.unreadable+' unreadable'].join(' · ')+'. '+
      (s.limited?'A scan limit was reached. Choose a smaller folder for more detail. ':'')+'Versions reflect declarations. Unknown details are left blank.';
    ui('sources').replaceChildren(...sources.map(text=>{
      const li=document.createElement('li');li.textContent=text;return li;
    }));
    const match=get(el('select').value);
    const form=inputs();
    message([form.notes||form.files.length?'Applying this scan clears earlier attachments and task constraints.':'',
      match?'A saved profile has this name. Update & use will replace its details.':'',
      scan.edited?'Kept your edited fields.':'',...notices].filter(Boolean).join(' '));
  }
  function cancelScan(){
    if(!job)return;
    job.abort();
    job=null;
    renderScan();
    message('Scan canceled. Your details are unchanged.');
  }
  function resetScan(){
    job?.abort();
    job=scan=undo=null;
    ui('input').value='';
    renderScan();
  }
  function failed(text,fallback=false){
    renderScan();
    message(text);
    ui('alternate').hidden=!fallback||!('webkitdirectory' in ui('input'));
  }
  function progress({phase,files,done,total}){
    if(phase==='discovery')ui('status').textContent='Looking for project files · '+files.toLocaleString()+' found';
    if(phase==='reading'){
      ui('status').textContent='Reading '+done+' of '+total+' selected files…';
      ui('progress').max=total||1;
      ui('progress').value=done;
    }
    if(phase==='profile')ui('status').textContent='Building the project profile…';
  }
  async function analyze(selection,rescan=false){
    cancelScan();
    confirmRemove(false);
    const task=job=new AbortController();
    const activeJob=()=>job===task&&dialog().open;
    const previous={data:draft(),id:el('select').value,scan};
    renderScan();
    dialog().scrollTop=0;
    ui('cancel').focus({preventScroll:true});
    try{
      // Invoke the native picker synchronously in the click handler.
      const source=selection||await window.showDirectoryPicker({mode:'read'});
      if(!activeJob())return;
      const idea=inputs().idea;
      const result=await Folder.scan(source,{
        idea:idea===Planner.examples[0][3]?'':idea,signal:task.signal,
        onProgress:p=>{if(activeJob())progress(p)}
      });
      if(!activeJob())return;
      job=null;
      if(result.error)return failed(result.error);
      const data={...result,profile:{...result.profile}};
      let edited=false;
      // Only the very same, still-open directory handle can inherit manual overrides.
      if(rescan && source===scan?.handle){
        for(const field of fields){
          if(scan.result.profile[field]!==previous.data.profile[field]){
            data.profile[field]=previous.data.profile[field]||'';
            edited=true;
          }
        }
        if(['project','stack'].some(k=>scan.result[k]!==previous.data[k])){
          data.project=previous.data.project;data.stack=previous.data.stack;edited=true;
        }
      }
      undo=previous;
      scan={result,handle:source.kind==='directory'?source:null,edited};
      const match=items.find(i=>i.profile.name.toLowerCase()===data.profile.name?.toLowerCase());
      el('select').value=rescan?previous.id:match?.id||'';
      fillEditor(data);
      renderScan();
      el('name').focus({preventScroll:true});
      dialog().scrollTop=0;
    }catch(error){
      if(!activeJob())return;
      job=null;
      const canceled=error.name==='AbortError';
      failed(canceled?'Selection canceled. Your details are unchanged.':'Could not read this folder. Check folder permissions or try a different folder.',!canceled&&!selection);
    }
  }
  function alternate(){
    const input=ui('input');
    if(!('webkitdirectory' in input))return failed('Folder selection is unavailable in this browser. Try Edge or Chrome, or enter details below.');
    input.value='';
    input.click();
  }
  function initScan(){
    const pick=()=>typeof window.showDirectoryPicker==='function'?analyze():alternate();
    ui('folder').onclick=()=>{open();pick()};
    ui('pick').onclick=pick;
    ui('alternate').onclick=alternate;
    ui('rescan').onclick=()=>analyze(scan.handle,true);
    ui('cancel').onclick=cancelScan;
    ui('input').onchange=async e=>{
      const files=e.target.files;
      if(!files.length)return failed('This selection is empty. Choose a folder with project files.');
      await analyze(files);
      if(e.target.files===files)e.target.value='';
    };
    ui('input').oncancel=()=>failed('No files selected. Your details are unchanged.');
    ui('undo').onclick=()=>{
      const prior=undo;
      undo=null;scan=prior.scan;
      el('select').value=prior.id;
      fillEditor(prior.data);
      renderScan();
    };
    ui('separate').onclick=()=>{
      el('select').value='';
      const original=el('name').value.slice(0,70);
      let name=original;
      for(let n=2;items.some(i=>i.profile.name.toLowerCase()===name.toLowerCase());n++)name=original+' ('+n+')';
      el('name').value=name;
      refresh();renderScan();
      el('name').select();
    };
    dialog().addEventListener('cancel',event=>{if(job){event.preventDefault();cancelScan()}});
  }
  function changedElsewhere(){
    if(volatile)return false;
    read();
    if(before===JSON.stringify(items)) return false;
    el('message').textContent='Profiles changed in another window. Reopen this editor before saving.';
    return true;
  }
  function apply(saveChanges){
    if(job)return;
    const d=draft();
    if(!d.stack){el('custom').setCustomValidity('Enter your technology or choose Auto-detect.');return el('custom').reportValidity()}
    if(saveChanges&&!d.profile.name){el('name').setCustomValidity('Name the profile to save it.');return el('name').reportValidity()}
    if(changedElsewhere())return;
    const previous=get(el('select').value);
    if(saveChanges && items.some(i=>i.id!==previous?.id && i.profile.name.toLowerCase()===d.profile.name.toLowerCase())){
      el('name').setCustomValidity('Choose a different name or select that saved profile first.');return el('name').reportValidity();
    }
    const unchanged=previous && previous.stack===d.stack && previous.project===d.project && Brief.same(d.profile,previous.profile);
    const item={...d,id:saveChanges?(previous?.id||id()):unchanged?previous.id:''};
    if(saveChanges)items=[item,...items.filter(p=>p.id!==item.id)];
    active=item.id;
    save();
    dialog().close();
    switchTo(item,!!scan);
    notify(volatile?'Browser storage unavailable. Using these details in memory.':item.id?'Using '+item.profile.name:'Project details applied to this draft');
  }
  function init(options){
    inputs=options.inputs;
    onApply=options.onApply;
    read();
    for(const k of fields)el(k).maxLength=Brief.limits[k];
    setOptions(el('project'),Object.keys(Planner.types),Planner.auto);
    $('profile').onclick=open;
    el('off').onclick=detach;
    el('select').onchange=()=>{resetScan();fillEditor(get(el('select').value))};
    el('project').onchange=()=>{stackOptions();refresh()};
    el('stack').onchange=()=>{el('custom-row').hidden=el('stack').value!=='Custom…';refresh()};
    el('form').oninput=()=>{if(job)cancelScan();el('name').setCustomValidity('');el('custom').setCustomValidity('');refresh()};
    el('form').onsubmit=e=>{e.preventDefault();if(el('warning').hidden)apply(true)};
    el('close').onclick=()=>dialog().close();
    el('import').onclick=()=>transfer(true);
    el('back').onclick=()=>transfer(false);
    el('review').onclick=review;
    el('copy').onclick=async()=>{
      const text=briefing();
      try{
        await navigator.clipboard.writeText(text);
        el('copy').querySelector('span').textContent='Request copied';
        el('json').focus();
      }catch{
        el('request').hidden=false;
        el('request').value=text;
        el('request').select();
        el('error').textContent='Press Ctrl+C to copy the selected request.';
      }
    };
    dialog().addEventListener('close',()=>{if(!dialog().open){resetScan();el('json').value='';el('request').value=''}});
    initScan();
    $('hide-hint').onclick=()=>{dialog().dataset.dismissed='yes';$('hint').hidden=true};
    el('use').onclick=()=>apply(false);
    el('delete').onclick=()=>confirmRemove(true);
    el('abort').onclick=()=>confirmRemove(false);
    el('confirm').onclick=()=>{
      if(changedElsewhere())return;
      const key=el('select').value;
      items=items.filter(p=>p.id!==key);
      if(key===active)active='';
      save();
      dialog().close();
      if(key===chosen?.id)switchTo(null);
      paint();
      notify(volatile?'Storage unavailable. Removed for this session only.':'Profile deleted');
    };
    window.addEventListener('storage',e=>{if(e.key===key&&!volatile){read();paint()}});
  }
  return {init,restore,withActive,profile:()=>chosen&&Object.keys(chosen.profile).length?{...chosen.profile}:undefined,hasActive:()=>!!get(active)};
})();
