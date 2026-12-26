/* Run with Chrome + Playwright in a disposable context. Never uses a live account. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {createServer}=require('../server.cjs');

const idea='Improve the sky and reflections';
const lake={
  name:'Reed Lake',project:'Video game',stack:'Three.js',
  current:'A browser game with a static sky and a reflective lake.',
  scope:'src/ReedWater.ts',target:'Browser on integrated graphics at 1080p.',
  limits:'Keep the canoe controls unchanged.',success:'Maintain 60 FPS.',
  verify:'npm run reed-check'
};
const fjord={
  name:'Frozen Fjord',project:'Video game',stack:'Godot',
  current:'A desktop game using a scene environment.',
  scope:'res://Fjord.tscn',target:'Windows desktop at 1440p.',
  limits:'Keep the sled controls unchanged.',success:'Maintain 90 FPS.',
  verify:'Run the Fjord route in the desktop build.'
};
const marker='private-attachment-body-4af784';
const errors=[];

async function session(browser,server,denyStorage=false){
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
  if(denyStorage) await page.addInitScript(()=>{
    Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Disabled','SecurityError')}});
  });
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.click('#new');
  const open=async name=>{
    await page.click('#profile');
    await page.waitForSelector('#profile-dialog');
    if(name) await page.selectOption('#profile-select',{label:name});
    else if(await page.inputValue('#profile-select')) await page.selectOption('#profile-select','');
  };
  const apply=async(action='save')=>{
    await page.click('#profile-'+action);
    await page.waitForSelector('#profile-dialog',{state:'hidden'});
  };
  const create=async(profile,action)=>{
    await open();
    for(const [key,value] of Object.entries(profile)){
      const selector='#profile-'+key;
      if(key==='stack'||key==='project') await page.selectOption(selector,value);
      else await page.fill(selector,value);
    }
    await apply(action);
  };
  const generate=async()=>{
    await page.fill('#idea',idea);
    await page.click('#generate');
    await page.waitForSelector('#edit:enabled');
    return page.innerText('#output');
  };
  return {page,open,apply,create,generate};
}

async function localFlow(browser,server){
  const {page,open,apply,create,generate}=await session(browser,server);
  await create(lake);
  const first=await generate();
  assert.match(first,/ReedWater\.ts/);
  assert.match(first,/60 FPS/i);
  await page.click('#save');
  await page.reload();
  await page.click('#new');
  assert.equal(await page.inputValue('#stack'),lake.stack);
  assert.equal(await generate(),first,'Active profile survives reload and New prompt');

  await open(lake.name);
  for(const [field,value] of Object.entries(lake)) assert.equal(await page.inputValue('#profile-'+field),value);
  await page.fill('#profile-scope','src/MarshWater.ts');
  await apply();
  assert.ok(await page.isVisible('#stale'),'Changed project should mark the last result stale');
  assert.equal(await page.innerText('#output'),first,'Editing a profile never rewrites the previous result');
  const edited=await generate();
  assert.match(edited,/MarshWater\.ts/);
  assert.doesNotMatch(edited,/ReedWater\.ts/);

  await create(fjord);
  const second=await generate();
  assert.match(second,/Fjord\.tscn/);
  assert.match(second,/90 FPS/i);
  assert.doesNotMatch(second,/Three\.js|ReedWater|MarshWater|60 FPS|canoe|reed-check/i);
  assert.notEqual(first.split('Implementation plan').at(-1),second.split('Implementation plan').at(-1));
  await open(lake.name);
  await apply('use');
  assert.equal(await generate(),edited,'Switching profiles restores its own project facts');
  await page.click('#profile-off');
  const plain=await generate();
  assert.doesNotMatch(plain,/ReedWater|MarshWater|Fjord|canoe|sled|reed-check/i);

  await page.setViewportSize({width:360,height:780});
  await open(fjord.name);
  assert.ok(await page.evaluate(()=>{
    const dialog=document.getElementById('profile-dialog');
    return document.documentElement.scrollWidth<=innerWidth && dialog.scrollWidth<=dialog.clientWidth+1;
  }),'Profile editor should fit narrow screens');
  await apply('use');
  await open(fjord.name);
  await page.click('#profile-delete');
  await page.click('#profile-confirm');
  if(await page.isVisible('#profile-dialog')) await page.keyboard.press('Escape');
  await page.reload();
  await page.click('#new');
  assert.doesNotMatch(await generate(),/Fjord|sled/i);
  await open(lake.name);
  assert.ok(!(await page.locator('#profile-select option').allTextContents()).includes(fjord.name));
  await apply('use');
  await page.setInputFiles('#file',{name:'project.txt',mimeType:'text/plain',buffer:Buffer.from(marker)});
  await page.waitForSelector('#files button');
  await open(lake.name);
  await apply();
  await generate();
  assert.ok(!(await page.evaluate(()=>JSON.stringify(localStorage))).includes(marker),'No raw file content in storage');
  await page.click('[data-tab=saved]');
  await page.click('.entry button:first-child');
  await page.waitForSelector('#output');
  assert.equal(await page.innerText('#output'),first,'Opening saved work preserves the original project snapshot');
  await page.close();

  const ephemeral=await session(browser,server,true);
  await ephemeral.create(lake,'use');
  assert.match(await ephemeral.generate(),/ReedWater\.ts/,'One-off profiles work with storage disabled');
  await ephemeral.page.close();

  const imported=await session(browser,server);
  await imported.page.fill('#idea',idea);
  await imported.open();
  const tab=imported.page;
  await tab.click('#profile-import');
  await tab.fill('#profile-json','not JSON');
  await tab.click('#profile-review');
  assert.match(await tab.innerText('#profile-error'),/complete JSON/);
  await tab.fill('#profile-json',JSON.stringify({...lake,ignored:'private-extra-data'}));
  await tab.click('#profile-review');
  assert.equal(await tab.inputValue('#profile-scope'),lake.scope);
  assert.ok(!(await tab.evaluate(()=>JSON.stringify(localStorage))).includes(lake.scope));
  await imported.apply();
  assert.match(await imported.generate(),/ReedWater/);
  assert.ok(!(await tab.evaluate(()=>JSON.stringify(localStorage))).includes('private-extra-data'));
  await tab.close();
}

async function refinementFlow(browser,server,calls){
  const {page,create,generate}=await session(browser,server);
  await page.waitForSelector('#provider.online');
  await create(lake);
  await generate();
  assert.equal(calls[0].profile.scope,lake.scope);
  await create(fjord);
  await page.click('#refine');
  await page.fill('#feedback','Keep the dusk lighting.');
  await page.click('#revise');
  await page.waitForSelector('#versions');
  assert.ok(calls[1].refinement);
  assert.deepEqual(calls[1].profile,calls[0].profile,'Refinement uses the displayed result’s original context');
  assert.doesNotMatch(JSON.stringify(calls[1]),/Fjord|sled|Godot/);
  await generate();
  assert.equal(calls[2].profile.scope,fjord.scope);
  assert.doesNotMatch(JSON.stringify(calls[2]),/ReedWater|canoe|Three\.js/);
  await page.close();
}

async function run(){
  const calls=[];
  const local=createServer({cli:null});
  const stub=createServer({cli:'test',run:async(_,d)=>{
    calls.push(d);
    return '## Objective\n\n'+d.idea+'\n\n'+(d.refinement?.feedback||'Initial prompt');
  }});
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const server of [local,stub]) await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    await localFlow(browser,local);
    await refinementFlow(browser,stub,calls);
    assert.deepEqual(errors,[]);
    console.log('PASS profiles: save, reload, edit, switch, detach, delete, mobile layout, private attachments, unavailable storage, history snapshots and revision isolation');
  }finally{
    await browser.close();
    local.close();
    stub.close();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1});
