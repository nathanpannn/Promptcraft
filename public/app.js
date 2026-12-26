'use strict';
const $ = id=>document.getElementById(id);
const {auto,types,examples,defaults}=Planner;
const storageKey='promptcraft.v1';
const read=()=>{
  try{return JSON.parse(localStorage.getItem(storageKey))||{}}catch{return {}}
};
const state={preferCodex:true,history:true,items:[],...read()};
let lastStored=JSON.stringify(read());
let online=false, attachments=[], current=null, request=null, page='builder', toastTimer, copyTimer;
let loadingFiles=null, statusReady=null;
const standalone=!['127.0.0.1','localhost'].includes(location.hostname) || document.documentElement.hasAttribute('data-standalone');
// Only public preferences go in state. Each tab must supply its own key.
let apiConnection=null;
let desktopVersion='';
let draftEpoch=0, canRefine=false, canProfile=false, comparing=false;
const feedbackDrafts=new WeakMap();
const selectedIndex=()=>current?.selected||0;
const versionAt=i=>i ? current.revisions[i-1] : current;
const selected=()=>versionAt(selectedIndex());
const versionCount=()=>1+(current?.revisions?.length||0);
const versionName=i=>i===0?'Original':'Version '+(i+1);
const refining=()=>!$('refinement').hidden;
const generator=()=>state.preferAPI?'API':online && state.preferCodex?'Codex':'Local';
const destination=()=>apiConnection?new URL(apiConnection.settings.baseUrl).host:generator();
const editing=()=>!$('editor').hidden;
const id=()=>Date.now()+'-'+Math.random().toString(36).slice(2,9);
const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label=(el,text)=>{el.title=text;el.setAttribute('aria-label',text)};
const smooth=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
function notify(text) {
  clearTimeout(toastTimer);
  $('toast').textContent=text;
  $('toast').hidden=false;
  toastTimer=setTimeout(()=>$('toast').hidden=true,3100);
}
function persist(){
  let n=0;
  state.items=state.items.filter(item=>item.saved || ++n<=40);
  try {
    if(JSON.stringify(read())!==lastStored){
      notify('Another window changed history. Download this prompt before refreshing.');
      return false;
    }
    const json=JSON.stringify(state);
    localStorage.setItem(storageKey,json);
    lastStored=json;
    return true;
  }
  catch {notify('Browser storage unavailable or full. Download a copy before leaving.');return false}
}
function syncWindows(event) {
  if(event.key!==storageKey) return;
  const next=read();
  if(!Array.isArray(next.items) || JSON.stringify(next)===lastStored) return;
  if(current && state.items.includes(current)){
    const i=next.items.findIndex(item=>item.id===current.id);
    if(i>=0 && JSON.stringify(current)===JSON.stringify(next.items[i])) next.items[i]=current;
    else {
      // Never replace a displayed version or send a different draft mid-request.
      current.id=id();
      current.saved=false;
      updateSave();
      notify('This prompt changed in another window. You’re working on a separate copy.');
    }
  }
  lastStored=JSON.stringify(next);
  state.items=next.items;
  state.history=next.history;
  showCollection();
}
function blank(symbol,title,description,action='') {
  return '<div class="blank"><span class="tile">'+icon(symbol)+'</span><strong>'+title+'</strong><p>'+description+'</p>'+action+'</div>';
}
function inline(s) {
  return escapeHTML(s).replace(/\*\*(.+?)\*\*|\x60([^\x60]+)\x60/g,(_,bold,code)=>bold?'<strong>'+bold+'</strong>':'<code>'+code+'</code>');
}
// Only render a small Markdown subset. Treat every other character as text.
function markdown(raw) {
  const rows=raw.trim().split(/\r?\n/);
  let html='',list='',fence=null;
  const closeList=()=>{if(list){html+='</li></'+list+'>';list=''}};
  for(const line of rows) {
    const s=line.trim();
    if(s.startsWith('\x60\x60\x60')) {
      closeList();
      if(fence===null) fence=[];
      else {html+='<pre>'+escapeHTML(fence.join('\n'))+'</pre>';fence=null}
      continue;
    }
    if(fence!==null){fence.push(line);continue}
    if(!s) continue;
    const heading=s.match(/^#{1,6}\s+(.+)/);
    const item=s.match(/^(\d+[.)]|[-*+])\s+(.+)/);
    if(heading) {
      closeList();
      const name=heading[1].replace(/\*\*/g,'');
      const sym=/objective|goal/i.test(name)?'target':/plan|steps|tasks/i.test(name)?'layers':/check|test|verif/i.test(name)?'list':/context|scope/i.test(name)?'box':'file';
      html+='<h3>'+icon(sym)+inline(name)+'</h3>';
    } else if(item) {
      const kind=/^\d/.test(item[1])?'ol':'ul';
      if(list!==kind){closeList();list=kind;html+='<'+kind+'>'}else html+='</li>';
      html+='<li>'+inline(item[2].replace(/^(\*\*.+?\*\*)\s*[:—-]\s+/,'$1 '));
    } else if(list) html+=' '+inline(s);
    else html+='<p>'+inline(s)+'</p>';
  }
  closeList();
  if(fence!==null) html+='<pre>'+escapeHTML(fence.join('\n'))+'</pre>';
  return html;
}

function setOptions(el,options,value){
  el.replaceChildren(...options.map(s=>new Option(s,s)));
  el.value=options.includes(value)?value:options[0];
}
function setStack(stack=auto) {
  const [symbol,stacks]=types[$('project').value];
  $('type-icon').innerHTML=icon(symbol);
  $('stack-label').textContent=$('project').value==='Video game'?'Game engine':'Tech stack';
  const choices=[auto,...(stacks.length?stacks:[...new Set(Object.values(types).flatMap(t=>t[1]))])];
  const custom=!choices.includes(stack);
  setOptions($('stack'),[...choices,'Custom…'],custom?'Custom…':stack);
  $('custom').value=custom?stack:'';
  toggleCustom();
}
function toggleCustom() {
  $('custom-row').hidden=$('stack').value!=='Custom…';
  $('custom').required=!$('custom-row').hidden;
}
function formData(){
  const profile=Profiles.profile();
  return {
    ...(profile?{profile}:{}),
    idea:$('idea').value.trim(),project:$('project').value,stack:$('custom-row').hidden?$('stack').value:$('custom').value.trim(),
    detail:$('composer').elements.detail.value,mode:$('mode').value,checks:$('checks').checked,
    notes:$('notes').value.trim(),files:attachments
  };
}
function contextStatus(){
  if(!current) return {message:'',files:[]};
  const d=formData();
  const files=current.names.map((name,i)=>attachments.find(f=>f.name===name &&
    current.fingerprints?.[i]===f.fingerprint)).filter(Boolean);
  const missing=current.names.filter(name=>!files.some(f=>f.name===name));
  const changed=Object.keys(d).some(k=>k!=='files' && k!=='profile' && d[k]!==current.data[k]) || attachments.length!==files.length ||
    !Brief.same(d.profile,current.data.profile);
  const provider=selected().provider || current.provider;
  const newProvider=provider && provider!==generator().toLowerCase();
  const messages=[];
  if(changed || missing.length) messages.push(current.data.profile?.name?
    'Showing the earlier prompt for '+current.data.profile.name+'. Generate to use your changes.':'Inputs changed. Generate a new prompt to use them.');
  if(missing.length) messages.push(current.fingerprints?'Reattach '+missing.join(', ')+' to include the original files.':'Files on this older prompt cannot be verified. Generate again to use attachments.');
  if(newProvider) messages.push('Generator changed. This version still uses the previous result.');
  return {message:messages.join(' '),files,missing};
}
function updateStatus(){
  const {message,missing}=contextStatus();
  $('stale').hidden=!message || !!request;
  $('stale').textContent=message;
  if(refining() && current) {
    $('feedback-label').textContent='Refine '+versionName(selectedIndex()).toLowerCase();
    $('feedback-note').textContent=(current.data.profile?.name?'Project · '+current.data.profile.name+'. ':'')+
      (generator()==='Local'?'Local mode adds guidance to this version without rewriting it.':
       generator()==='API'?'Refining sends this version, feedback and original inputs to '+destination()+'.':'Codex revises this version using its original inputs.')+
      (missing?.length?' Missing files will be left out.':'');
  }
}
function updateForm() {
  $('count').textContent=$('idea').value.length.toLocaleString()+' / 5,000';
  $('customized').hidden=!$('notes').value && $('checks').checked && $('mode').value==='implement';
  $('idea').setCustomValidity('');
  $('custom').setCustomValidity('');
  if(attachments.length){
    const {info,mismatch}=Planner.inspect(formData());
    $('signals').textContent=info.facts.join(' · ')+(mismatch?' · Confirm your selected stack for this task.':'');
    $('signals').hidden=!info.facts.length;
  } else $('signals').hidden=true;
  updateStatus();
}
function renderFiles(){
  $('files').hidden=!attachments.length;
  $('files').replaceChildren(...attachments.map((file,i)=>{
    const btn=document.createElement('button');
    btn.type='button';
    btn.innerHTML='<span>'+escapeHTML(file.name)+'</span>'+icon('close');
    label(btn,'Remove '+file.name);
    btn.onclick=()=>{if(!loadingFiles){attachments.splice(i,1);renderFiles()}};
    return btn;
  }));
  updateForm();
}
function fill(data){
  draftEpoch++;
  Profiles.restore(data);
  $('idea').value=data.idea;
  $('project').value=data.project;
  setStack(data.stack);
  $('composer').elements.detail.value=data.detail;
  $('mode').value=data.mode;
  $('checks').checked=data.checks;
  $('notes').value=data.notes;
  $('options').open=!!data.notes || !data.checks || data.mode!==defaults.mode;
  attachments=[...data.files];
  renderFiles();
}
function applyProject(item,switched) {
  if(switched) {
    draftEpoch++;
    attachments=[];
    $('notes').value='';
  }
  $('project').value=item?.project||auto;
  setStack(item?.stack||auto);
  renderFiles();
}
function makeItem(d,result,source) {
  // Do not persist raw uploads. Keep a reminder to reattach on a fresh session.
  return {id:id(),date:Date.now(),data:{...d,files:[]},names:d.files.map(f=>f.name),
    fingerprints:d.files.map(f=>f.fingerprint),result,source,saved:false,
    provider:source==='Example'?null:source.toLowerCase()};
}
function storeItem() {
  state.items=state.items.filter(item=>item.id!==current.id);
  if(current.saved || state.history && (current.source!=='Example' || current.revisions?.length)) state.items.unshift(current);
  return persist();
}
function updateSave(){
  $('save').setAttribute('aria-pressed',String(!!current?.saved));
  label($('save'),current?.saved?'Remove from saved':'Save prompt');
}
function indicateOverflow() {
  const a=$('output');
  a.classList.toggle('more',a.scrollHeight-a.clientHeight-a.scrollTop>4);
}
function versionOptions(el,chosen,exclude=-1) {
  const options=[];
  for(let i=0;i<versionCount();i++){
    if(i===exclude) continue;
    const v=versionAt(i);
    const title=versionName(i)+(i?' · '+(v.source==='Edited'?'Edited':v.source):'');
    options.push(new Option(title,String(i)));
  }
  el.replaceChildren(...options);
  el.value=String(chosen);
}
function renderOutput() {
  const out=$('output');
  out.classList.toggle('diff',comparing);
  $('comparison').hidden=!comparing;
  $('compare').setAttribute('aria-pressed',String(comparing));
  if(!current) {
    out.innerHTML=blank('terminal','Your prompt will appear here','Describe your idea and select Generate prompt to build a plan for Codex.');
  } else if(comparing) {
    const before=versionAt(Number($('against').value));
    const lines=Comparison.lines(before.result,selected().result);
    let adds=0,deletes=0;
    const chunk=document.createDocumentFragment();
    for(const {type,text} of lines){
      const row=document.createElement(type==='added'?'ins':type==='removed'?'del':'div');
      row.className='diff-line';
      row.textContent=text || ' ';
      if(type==='added') adds++;
      if(type==='removed') deletes++;
      chunk.append(row);
    }
    $('changes').textContent=adds || deletes?'+'+adds+' / −'+deletes+' lines':'Identical';
    out.replaceChildren(chunk);
  } else out.innerHTML=markdown(selected().result);
  out.scrollTop=0;
  indicateOverflow();
}
function showFeedback(open) {
  $('refinement').hidden=!open;
  $('foot').hidden=open;
  if(!open)return;
  comparing=false;renderOutput();
  $('feedback').value=feedbackDrafts.get(selected())||'';
  $('revise').disabled=!$('feedback').value.trim();
  updateStatus();
  $('feedback').focus();
}
function addVersion(result,source,feedback='',provider=selected().provider) {
  const v={result,source,feedback,provider,parent:selectedIndex(),date:Date.now()};
  if(!current.saved && !state.history && state.items.includes(current)) {
    current={...current,id:id(),revisions:[...(current.revisions||[])]};
  }
  (current.revisions??=[]).push(v);
  current.selected=current.revisions.length;
  showResult(current);
  return storeItem();
}
function selectVersion(i){
  if(request || !current || !versionAt(i)) return;
  current.selected=i;
  showResult(current);
  if(state.items.includes(current)) persist();
}
function showResult(item) {
  current=item;
  comparing=false;
  showFeedback(false);
  $('alert').hidden=true;
  $('editor').hidden=$('editing').hidden=true;
  $('output').hidden=$('foot').hidden=false;
  $('versions').hidden=versionCount()===1;
  if(versionCount()>1){
    versionOptions($('version'),selectedIndex());
    versionOptions($('against'),selectedIndex()===0?versionCount()-1:selected().parent,selectedIndex());
    $('original').disabled=selectedIndex()===0;
    $('version').title=selected().feedback || versionName(selectedIndex());
  }
  renderOutput();
  $('words').textContent=item?selected().result.trim().split(/\s+/).length.toLocaleString()+' words':'No prompt yet';
  $('source').textContent=selected()?.source||'';
  document.querySelector('.dot').hidden=!item;
  ['copy','save','edit','download','expand','refine'].forEach(k=>$(k).disabled=!item);
  resetCopy();
  updateSave();
  updateForm();
}
function loadExample(i) {
  const [,project,stack,idea,profile]=examples[i];
  const d={...defaults,project,stack,idea,...(profile?{profile:{...profile},detail:'In-depth'}:{})};
  fill(d);
  showResult(makeItem(d,Planner.local(d),'Example'));
}
function warn(message,button,act) {
  const line=$('alert');
  line.replaceChildren(document.createTextNode(message));
  if(button) {
    const btn=document.createElement('button');
    btn.textContent=button;
    btn.onclick=act;
    line.append(btn);
  }
  line.hidden=false;
}
function setBusy(value,isRevision=false){
  $('provider').disabled=$('settings').disabled=value;
  $('composer').querySelectorAll('button,input,select,textarea').forEach(el=>el.disabled=value);
  $('result').setAttribute('aria-busy',String(value));
  if(value) {
    ['copy','save','edit','download','expand','refine'].forEach(k=>$(k).disabled=true);
    $('versions').hidden=$('comparison').hidden=$('stale').hidden=true;
    showFeedback(false);
    $('output').classList.remove('diff','more');
    $('output').scrollTop=0;
    $('output').innerHTML=blank('spinner',isRevision?'Refining your prompt…':'Building your prompt…',
      destination()+(isRevision?' is applying your feedback to a new version.':' is turning your idea and project context into a plan.'),
      '<button id="cancel">Cancel generation</button>');
    $('output').querySelector('.tile').classList.add('loading');
    $('cancel').onclick=()=>request?.abort();
    $('alert').hidden=true;
    $('source').textContent=generator();
    $('words').textContent='Generating';
  }
  $('generate').querySelector('span').textContent=value?'Generating…':'Generate prompt';
}
function revealResult() {
  if(innerWidth<=900 || $('result').getBoundingClientRect().top<0) $('result').scrollIntoView({behavior:smooth(),block:'start'});
}
async function generateOnline(payload,connection,signal) {
  if(connection && standalone)return PromptAPI.generate(connection,Planner.instructionParts(payload),signal);
  // Only the local server handles this route. It validates the inputs and sends
  // the provider request without requiring CORS support from the model host.
  const headers={'Content-Type':'application/json'};
  if(connection)headers.Authorization='Bearer '+connection.key;
  const r=await fetch(connection?'/api/provider':'/api/generate',{
    method:'POST',headers,signal,redirect:'error',credentials:'omit',mode:'same-origin',
    body:JSON.stringify(connection?{settings:connection.settings,input:payload}:payload)
  });
  const json=await r.json();
  if(!r.ok || !json.result)throw Error(json.error||'No prompt was returned.');
  return json.result;
}
async function generate(local=false,isRevision=false) {
  const epoch=draftEpoch;
  const initial=selected();
  if(loadingFiles && !await loadingFiles) return;
  if(statusReady) await statusReady;
  if(request || epoch!==draftEpoch || initial!==selected() || page!=='builder') return;
  if(editing()) return confirmEdit(()=>generate(local));
  const feedback=isRevision?$('feedback').value.trim():'';
  if(isRevision && (!initial || !feedback || !refining())) return;
  const d=isRevision?{...current.data,files:contextStatus().files,refinement:{prompt:initial.result,feedback}}:formData();
  if(!isRevision){
    if(!d.idea) $('idea').setCustomValidity('Describe what you want to change.');
    if(!d.stack) $('custom').setCustomValidity('Enter a technology or choose Auto-detect.');
    if(!$('composer').reportValidity()) return;
  }
  const source=local?'Local':generator();
  let result;
  if(source!=='Local') {
    if(source==='API' && !apiConnection){
      settings();
      $('api-key').focus();
      return;
    }
    if(source==='Codex' && d.profile && !canProfile){
      warn('Restart Promptcraft to include the project profile in Codex.','Use local',()=>generate(true,isRevision));
      return;
    }
    if(source==='Codex' && isRevision && !canRefine){
      warn('Restart the Promptcraft server for Codex revisions.','Use local',()=>generate(true,true));
      return;
    }
    const controller=new AbortController();
    const timer=source==='API'?setTimeout(()=>controller.abort(new DOMException('API request timed out. Try less context.','TimeoutError')),150000):null;
    request=controller;
    setBusy(true,isRevision);
    revealResult();
    try {
      const payload={...d,files:d.files.map(({name,text})=>({name,text}))};
      result=await generateOnline(payload,source==='API'?apiConnection:null,controller.signal);
      controller.signal.throwIfAborted();
    } catch(e) {
      showResult(current);
      if(isRevision) showFeedback(true);
      if(controller.signal.reason?.name==='TimeoutError')warn('API request timed out. Try less context.','Use local',()=>generate(true,isRevision));
      else if(controller.signal.aborted || e.name==='AbortError') notify('Generation cancelled');
      else warn(e instanceof TypeError?'Cannot reach Promptcraft. Restart the local app.':e.message,'Use local',()=>generate(true,isRevision));
      return;
    } finally {
      clearTimeout(timer);
      request=null;
      setBusy(false);
      updateForm();
    }
  } else result=isRevision?Planner.refineLocal(d):Planner.local(d);
  if(epoch!==draftEpoch || initial!==selected()) return;
  if(result.length>40000) {
    warn('This prompt exceeds 40,000 characters. Shorten the prompt or feedback and try again.');
    return;
  }
  if(isRevision) {
    if(result===initial.result){
      showResult(current);
      showFeedback(true);
      notify('No changes to this version. Try a different instruction.');
      return;
    }
    feedbackDrafts.delete(initial);
    if(addVersion(result,source,feedback,source.toLowerCase())) notify(versionName(selectedIndex())+' ready');
  } else {
    showResult(makeItem(d,result,source));
    if(storeItem()) notify(source+' prompt ready');
  }
  revealResult();
}
function resetCopy(){
  clearTimeout(copyTimer);
  $('copy').innerHTML=icon('copy')+'<span>Copy prompt</span>';
  label($('copy'),'Copy prompt');
}
async function copyText(){
  const text=editing()?$('editor').value:selected().result;
  try{await navigator.clipboard.writeText(text)}
  catch {
    const t=document.createElement('textarea');
    t.value=text;
    document.body.append(t);
    t.select();
    const ok=document.execCommand('copy');
    t.remove();
    if(!ok) {
      if(!editing()) $('edit').click();
      $('editor').select();
      notify('Press Ctrl+C to copy the selected text.');
      return;
    }
  }
  resetCopy();
  $('copy').innerHTML=icon('check')+'<span>Copied</span>';
  notify('Prompt copied to clipboard');
  copyTimer=setTimeout(resetCopy,2000);
}
function expand(active) {
  document.body.classList.toggle('expanded',active);
  $('expand').innerHTML=icon(active?'shrink':'expand');
  label($('expand'),active?'Exit expanded view':'Expand prompt');
  for(const el of document.querySelectorAll('header,.intro,#composer,footer')) el.inert=active;
  if(active) $('expand').focus();
}
function download(){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([selected().result+'\n'],{type:'text/markdown;charset=utf-8'}));
  const name=current.data.idea.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,50).replace(/^-|-$/g,'');
  link.download=(name||'codex-prompt')+'.md';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}

function modal(title,html) {
  $('dialog-title').textContent=title;
  $('dialog-body').innerHTML=html;
  $('dialog').showModal();
}
function confirmAction(title,description,button,fn){
  modal(title,'<p>'+description+'</p><div class="actions"><button id="no">Cancel</button><button class="primary danger" id="yes">'+button+'</button></div>');
  $('no').onclick=()=>$('dialog').close();
  $('yes').onclick=()=>{$('dialog').close();fn()};
}
function confirmEdit(fn) {
  if(!editing()) return fn();
  const proceed=()=>{showResult(current);fn()};
  if($('editor').value===selected().result) return proceed();
  confirmAction('Discard edits?','You have unapplied changes to the prompt.','Discard edits',proceed);
}
function settings() {
  modal('Settings',$('settings-template').innerHTML);
  const provider=()=>document.querySelector('input[name=provider]:checked').value;
  const choose=name=>document.querySelector('input[name=provider][value="'+name+'"]');
  choose(generator().toLowerCase()).checked=true;
  choose('codex').disabled=!online;
  choose('codex').parentElement.title=online?'Use your signed-in Codex CLI':'Open the local app with the Codex CLI signed in';
  const prefs=state.api || PromptAPI.defaults;
  const key=$('api-key'),base=$('api-base'),error=$('api-error');
  base.value=prefs.baseUrl;
  $('api-model').value=prefs.model;
  $('api-format').value=prefs.format;
  $('remember').checked=state.history;
  $('clear').hidden=!state.items.some(i=>!i.saved);
  const releases=$('release-notes');
  releases.href='https://github.com/nathanpannn/Promptcraft/releases/'+(desktopVersion?'tag/v'+encodeURIComponent(desktopVersion):'latest');
  releases.textContent=desktopVersion?'What’s new in v'+desktopVersion:'View the latest release';
  releases.insertAdjacentHTML('beforeend',icon('right'));
  if(desktopVersion){
    $('desktop-note').hidden=false;
    $('desktop-note').textContent='Promptcraft v'+desktopVersion+' for Windows checks for updates on startup. Hold Shift at launch to use the bundled version.';
  }
  // Never put the active key back in the DOM or reuse it after a URL edit.
  let reuse=!!apiConnection;
  function updateKey(){
    key.placeholder=reuse?'Key set in this tab · Type to replace':apiConnection?'URL changed · Enter a key for this URL':'Paste your API key';
    $('api-forget').hidden=!apiConnection;
  }
  function clearError(){
    error.hidden=true;
    $('api-fields').querySelector('[aria-invalid]')?.removeAttribute('aria-invalid');
  }
  function updateGenerator(){
    const mode=provider();
    $('api-fields').hidden=mode!=='api';
    $('generator-note').textContent={
      local:'Builds a prompt offline with templates and project details. '+(online?'Your files stay on this device.':'For Codex, open the local app with the Codex CLI signed in.'),
      codex:'Uses your signed-in Codex CLI and account allowance. Generation sends your idea, constraints, applied profile and attached text to Codex.',
      api:'Use an OpenAI-compatible provider you trust. '+(standalone?'This browser sends requests directly. Use a restricted key on a private device.':'Requests go through the local Promptcraft server.')
    }[mode];
    clearError();
  }
  updateKey();
  updateGenerator();
  $('generators').onchange=updateGenerator;
  $('api-fields').oninput=clearError;
  base.oninput=()=>{
    reuse=false;
    key.value='';
    updateKey();
  };
  $('api-forget').onclick=()=>{
    apiConnection=null;
    reuse=false;
    key.value='';
    clearError();
    updateKey();
    showConnection();
    key.focus();
  };
  $('dialog').addEventListener('close',()=>{key.value=''},{once:true});
  $('settings-ok').onclick=()=>{
    const mode=provider();
    if(mode==='api'){
      try {
        const options={baseUrl:base.value,model:$('api-model').value,format:$('api-format').value};
        const previous=reuse && base.value===apiConnection?.settings.baseUrl?apiConnection.key:'';
        apiConnection=PromptAPI.configure(options,key.value || previous);
        state.api=apiConnection.settings;
      } catch(e) {
        const field=$('api-'+e.field);
        field.setAttribute('aria-invalid','true');
        field.setAttribute('aria-errormessage','api-error');
        (field.closest('.selectors') || field.closest('.field')).after(error);
        error.textContent=e.message;
        error.hidden=false;
        field.focus();
        error.scrollIntoView({block:'nearest'});
        return;
      }
    } else apiConnection=null;
    key.value='';
    state.history=$('remember').checked;
    state.preferAPI=mode==='api';
    if(online)state.preferCodex=mode==='codex';
    persist();showConnection();$('dialog').close();
  };
  $('clear').onclick=()=>{
    $('dialog').close();
    confirmAction('Clear history?','This removes all unsaved entries. Saved prompts will stay available.','Clear history',()=>{
      state.items=state.items.filter(i=>i.saved);persist();showCollection();notify('History cleared');
    });
  };
}
function showConnection(){
  updateStatus();
  const mode=generator(),api=mode==='API';
  $('provider').classList.toggle('online',mode==='Codex' || !!apiConnection);
  $('connection').textContent=api?(apiConnection?'API · '+apiConnection.settings.model:'API · Add key'):
    mode==='Codex'?'Codex · Your account':'Local generator';
  $('api-target').hidden=!api;
  $('api-target').textContent=apiConnection?'API · '+destination()+' · '+apiConnection.settings.model:'Add your API key in Settings';
  $('api-target').title='Change API settings';
  $('provider').title=api?$('api-target').textContent:mode==='Codex'?'Using your signed-in Codex account. Change generator':'Using built-in templates. Change generator';
  $('attach').title=mode==='Local'?'Attach project files for local stack detection':'Attach text for '+destination()+'. Avoid private keys and passwords.';
}
function showCollection() {
  if(page==='builder')return;
  const q=$('search').value.trim().toLowerCase();
  const saved=page==='saved';
  const items=state.items.filter(i=>(!saved||i.saved)&&(!q||[i.result,i.data.idea,i.data.project,i.data.stack,i.data.profile?.name,...(i.revisions||[]).flatMap(v=>[v.result,v.feedback])].some(s=>s?.toLowerCase().includes(q))));
  $('total').textContent=items.length+' prompt'+(items.length===1?'':'s');
  $('entries').replaceChildren();
  if(!items.length){
    $('entries').innerHTML=blank(q?'search':saved?'bookmark':'history',q?'No matches':saved?'No saved prompts yet':'No recent prompts',q?'Try a different word or phrase.':saved?'Use the bookmark on a prompt to keep it here.':'Generated prompts appear here when history is enabled.','<button id="back">Back to builder</button>');
    $('back').onclick=()=>location.hash='builder';
    return;
  }
  for(const item of items){
    const row=document.createElement('div');
    row.className='entry';
    const d=item.data;
    const stamp=new Date(item.date).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
    row.innerHTML='<button><span class="tile">'+icon(types[d.project][0])+'</span><div><strong>'+escapeHTML(d.idea)+'</strong><small>'+escapeHTML([stamp,d.project===auto?item.source:d.project,d.detail].join(' · '))+'</small></div></button><button class="icon" aria-pressed="'+item.saved+'">'+icon('bookmark')+'</button><button class="icon">'+icon('trash')+'</button>';
    const [open,save,remove]=row.children;
    if(d.profile?.name)open.querySelector('small').prepend(d.profile.name+' · ');
    if(item.revisions?.length) open.querySelector('small').append(' · '+(item.revisions.length+1)+' versions');
    label(save,item.saved?'Remove from saved':'Save prompt');
    if(item.saved) save.classList.add('marked');
    label(remove,'Delete prompt');
    open.onclick=()=>{
      fill(d);showResult(item);location.hash='builder';
    };
    save.onclick=()=>{
      item.saved=!item.saved;
      if(!item.saved && (!state.history || item.source==='Example' && !item.revisions?.length)) state.items=state.items.filter(i=>i!==item);
      persist();showCollection();updateSave();
    };
    remove.onclick=()=>confirmAction('Delete prompt?','This will remove the prompt from Saved and History in this browser.','Delete',()=>{
      state.items=state.items.filter(i=>i!==item);
      if(item===current) showResult(null);
      persist();showCollection();
    });
    $('entries').append(row);
  }
}
function navigate(){
  const next=['saved','history'].includes(location.hash.slice(1))?location.hash.slice(1):'builder';
  if(next!==page && (request || editing())) {
    history.replaceState(null,'','#'+page);
    if(request) return notify('Wait for the prompt or cancel generation first.');
    return confirmEdit(()=>location.hash=next);
  }
  page=next;
  expand(false);
  $('search').value='';
  const [title,sub]={
    builder:['Prompt builder','Turn rough ideas into detailed, ready-to-use prompts for Codex.'],
    saved:['Saved prompts','Revisit your bookmarked prompts and adapt them to a new task.'],
    history:['Prompt history','Open a recent prompt to reuse its idea, settings and plan.']
  }[page];
  $('title').textContent=title;$('subtitle').textContent=sub;
  $('workspace').hidden=page!=='builder';
  $('collection').hidden=page==='builder';
  document.querySelectorAll('[data-tab]').forEach(el=>el.dataset.tab===page?el.setAttribute('aria-current','page'):el.removeAttribute('aria-current'));
  showCollection();
  window.scrollTo(0,0);
}
function toggleExamples(v){
  $('examples-list').hidden=!v;
  $('examples').setAttribute('aria-expanded',String(v));
}
function init(){
  $('output').onscroll=indicateOverflow;
  new ResizeObserver(indicateOverflow).observe($('output'));
  document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
  if(/Mac/.test(navigator.platform)) document.querySelector('kbd').textContent='⌘ ↵';
  setOptions($('project'),Object.keys(types),auto);
  Profiles.init({inputs:formData,onApply:applyProject});
  examples.forEach(([name,project],i)=>{
    const btn=document.createElement('button');
    if(examples[i][4]&&!examples[i-1]?.[4]){
      const caption=document.createElement('div');
      caption.textContent='With project profiles';
      $('examples-list').append(caption);
    }
    btn.type='button';
    btn.innerHTML=icon(types[project][0])+name;
    btn.onclick=()=>{toggleExamples(false);confirmEdit(()=>loadExample(i))};
    $('examples-list').append(btn);
  });
  $('examples').onclick=()=>toggleExamples($('examples-list').hidden);
  document.addEventListener('click',e=>{
    if(!e.target.closest('.popup-anchor')) toggleExamples(false);
    if(document.body.classList.contains('expanded') && e.target===document.body) expand(false);
  });
  $('new').onclick=()=>{
    if(request) return notify('Cancel generation before starting a new prompt.');
    confirmEdit(()=>{
      fill(Profiles.withActive(defaults));showResult(null);
      if(page!=='builder') {history.pushState(null,'','#builder');navigate()}
      $('idea').focus();
    });
  };
  $('project').onchange=()=>{setStack();updateForm()};
  $('stack').onchange=()=>{toggleCustom();updateForm();if(!$('custom-row').hidden)$('custom').focus()};
  $('composer').oninput=updateForm;
  $('composer').onsubmit=e=>{e.preventDefault();generate()};
  $('refine').onclick=()=>showFeedback(true);
  $('dismiss').onclick=()=>{showFeedback(false);$('alert').hidden=true;$('refine').focus()};
  $('feedback').oninput=()=>{
    feedbackDrafts.set(selected(),$('feedback').value);
    $('revise').disabled=!$('feedback').value.trim();
  };
  $('refinement').onsubmit=e=>{e.preventDefault();generate(false,true)};
  $('compare').onclick=()=>{
    showFeedback(false);
    comparing=!comparing;
    renderOutput();
  };
  $('against').onchange=renderOutput;
  $('original').onclick=()=>selectVersion(0);
  $('version').onchange=()=>selectVersion(Number($('version').value));
  $('attach').onclick=()=>$('file').click();
  const readFiles=async()=>{
    const epoch=draftEpoch;
    const incoming=Array.from($('file').files);$('file').value='';
    if(attachments.length+incoming.length>5) return notify('Attach up to five text files.');
    const next=[...attachments];
    try{
      for(const file of incoming) {
        if(file.size>192000 || /(^\.env($|\.)|\.(pem|key|pfx|p12)$|^id_rsa)/i.test(file.name)) return notify('Choose a small, non-secret text or source file.');
        if(next.some(f=>f.name===file.name)) return notify('A file with that name is already attached.');
        const text=await file.text();
        if(!text.trim() || /[\u0000\ufffd]/.test(text)) return notify('Choose a non-empty UTF-8 text, Markdown or source file.');
        const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
        const fingerprint=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
        next.push({name:file.name,text,fingerprint});
      }
      if(epoch!==draftEpoch) return false;
      if(next.reduce((n,f)=>n+f.text.length,0)>48000)return notify('Attach up to 48,000 characters of context in total.');
      attachments=next;renderFiles();
      if(attachments.length) notify(generator()==='Local'?'Local mode checks recognized project files on this device.':'Attached text will go to '+destination()+' when you generate.');
      return true;
    }catch{notify('Could not read this file.')}
  };
  $('file').onchange=()=>{
    $('attach').disabled=true;
    loadingFiles=readFiles().finally(()=>{
      loadingFiles=null;
      $('attach').disabled=false;
    });
  };
  $('save').onclick=()=>{
    current.saved=!current.saved;
    updateSave();
    if(storeItem()) notify(current.saved?'Added to Saved':'Removed from Saved');
  };
  $('copy').onclick=copyText;
  $('download').onclick=download;
  $('expand').onclick=()=>expand(!document.body.classList.contains('expanded'));
  $('edit').onclick=()=>{
    comparing=false;
    $('comparison').hidden=$('versions').hidden=true;
    $('editor').value=selected().result;
    $('output').hidden=$('foot').hidden=true;
    $('editor').hidden=$('editing').hidden=false;
    $('save').disabled=true;
    $('editor').focus();$('editor').setSelectionRange(0,0);
  };
  $('discard').onclick=()=>showResult(current);
  $('apply').onclick=()=>{
    const text=$('editor').value.trim();
    if(!text) return notify('The prompt cannot be empty.');
    if(text===selected().result) return showResult(current);
    if(addVersion(text,'Edited')) notify('Edits applied as '+versionName(selectedIndex()).toLowerCase());
  };
  $('search').oninput=showCollection;
  $('help').onclick=()=>modal('How it works',
    '<p><strong>1. Describe the change</strong>Try an example or start a new prompt. Mention what you want to see, what is wrong now and what should stay the same.</p>'+
    '<p><strong>2. Add context</strong>Choose Scan folder to build a project profile locally. Review the findings, edit any fields and save to reuse them in new prompts. Scanned files stay on this device. Attach context separately to include up to five text files (48,000 characters total). Leave out keys and passwords.</p>'+
    '<p><strong>3. Generate and review</strong>Press Ctrl + Enter. Choose your signed-in Codex account, an OpenAI-compatible API or the offline local generator in Settings. Online modes send the applied profile and attached text with your idea.</p>'+
    '<p><strong>4. Refine or edit</strong>Refine uses the displayed prompt, its original inputs and your feedback. Select any version to compare it, copy it or start another revision. Generate starts a fresh prompt from the form.</p>'+
    '<p><strong>5. Hand off to Codex</strong>Copy the selected prompt into the Codex chat working on your project. This app does not change your project files.</p>');
  $('settings').onclick=$('provider').onclick=$('api-target').onclick=settings;
  $('close').onclick=()=>$('dialog').close();
  $('dialog').onclick=e=>{
    const box=$('dialog').getBoundingClientRect();
    if(e.target===$('dialog') && (e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom)) $('dialog').close();
  };
  document.addEventListener('keydown',e=>{
    if($('dialog').open||$('profile-dialog').open) return;
    if(e.key==='Escape') {
      if(!$('examples-list').hidden){toggleExamples(false);$('examples').focus()}
      else if(refining()) $('dismiss').click();
      else if(comparing) $('compare').click();
      else if(document.body.classList.contains('expanded')) expand(false);
      else if(editing()) confirmEdit(()=>{});
    } else if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&page==='builder') {
      e.preventDefault();
      if(editing()) $('apply').click();
      else if(refining()) $('revise').click();
      else if(!document.body.classList.contains('expanded')) generate();
    }
  });
  window.addEventListener('hashchange',navigate);
  window.addEventListener('storage',syncWindows);
  window.addEventListener('pagehide',()=>{
    apiConnection=null;
    if($('api-key')){$('api-key').value='';$('dialog').close()}
  });
  window.addEventListener('pageshow',e=>{if(e.persisted)showConnection()});
  if(Profiles.hasActive()){fill(Profiles.withActive(defaults));showResult(null)}
  else loadExample(0);
  navigate();
  showConnection();
  if(!standalone) statusReady=fetch('/api/status').then(r=>r.json()).then(data=>{
    online=data.app==='Promptcraft'&&data.codex;
    canRefine=!!data.refinement;
    canProfile=!!data.profiles;
    showConnection();
    if(data.desktop) {
      desktopVersion=data.version||'';
      if(desktopVersion)document.title='Promptcraft v'+desktopVersion+' · Codex prompt builder';
      const keepAlive=setInterval(()=>fetch('/api/status').catch(()=>clearInterval(keepAlive)),45000);
    }
  }).catch(()=>{});
}
init();
