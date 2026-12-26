/* Run with Playwright and Chrome installed. Does not call a live model. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {createServer,generate}=require('../server.cjs');
let pending, calls=0;
const fixture=(cli,args,options)=>{
  calls++;
  assert.equal(cli,'mock');
  assert.equal(args.at(-1),'-');
  assert.ok(args.includes('read-only') && !options.shell);
  const mock=`
    const fs=require('node:fs');
    const text=fs.readFileSync(0,'utf8');
    const d=JSON.parse(text.slice(text.lastIndexOf('\\n\\n')+2));
    if(d.idea==='cancel') setTimeout(()=>process.exit(0),15000);
    else if(d.idea==='error') {console.error('usage limit');process.exitCode=1}
    else {
      if(!d.files[0].text.includes('private detail'))process.exit(2);
      fs.writeFileSync(process.argv[1],'## Objective\\n\\n'+[d.idea,d.notes,d.stack,d.detail,d.mode,d.files[0].name].join(' ')+'\\n\\n<img src=x onerror="alert(1)">');
    }
`;
  return spawn(process.execPath,['-e',mock,...args.slice(-2,-1)],options);
};
const server=createServer({cli:'mock',run:(cli,input,signal)=>{
  pending=signal;
  return generate(cli,input,signal,fixture);
}});
async function test(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const errors=[];
    const page=await browser.newPage({permissions:['clipboard-read','clipboard-write'],viewport:{width:1366,height:768}});
    page.setDefaultTimeout(5000);
    page.on('pageerror',e=>errors.push(e.message));
    const $=s=>page.locator('#'+s);
    const click=s=>$(s).click();
    const text=s=>$(s).innerText();
    const ready=async()=>{await page.waitForSelector('#result[aria-busy="false"] #source:text-is("Codex")')};
    await page.goto('http://127.0.0.1:'+server.address().port);
    await page.waitForSelector('#provider.online');
    assert.match(await text('output'),/Realistic reflections/);
    assert.equal(calls,0);
    await click('new');
    assert.equal(await $('idea').inputValue(),'');
    assert.ok(await $('copy').isDisabled());
    await $('idea').fill('Make a dusk sky with better shadows');
    await $('project').selectOption('Video game');
    await $('stack').selectOption('Custom…');
    await $('custom').fill('Custom GPU renderer');
    await page.locator('input[value="In-depth"]').check();
    await page.locator('#options summary').click();
    await $('notes').fill('Stay over 60 FPS.');
    await $('mode').selectOption('plan');
    await $('file').setInputFiles({name:'render.md',mimeType:'text/plain',buffer:Buffer.from('private detail: sky is procedural')});
    await page.keyboard.press('Control+Enter');
    await ready();
    assert.equal(calls,1);
    for(const phrase of ['Stay over 60 FPS.','Custom GPU renderer','In-depth','plan','render.md','dusk sky']) assert.ok((await text('output')).includes(phrase),phrase);
    assert.equal(await page.locator('#output img').count(),0);
    assert.ok(!(await page.evaluate(()=>localStorage.getItem('promptcraft.v1'))).includes('private detail'));
    await click('save');
    await click('expand');
    assert.ok(await page.locator('body.expanded').count());
    await page.keyboard.press('Escape');
    await click('edit');
    const md=(await $('editor').inputValue())+'\n\n## New section\n\nAn extra instruction.';
    await $('editor').fill(md);
    await click('apply');
    await click('copy');
    assert.equal((await page.evaluate(()=>navigator.clipboard.readText())).replace(/\r\n/g,'\n'),md);
    const [download]=await Promise.all([page.waitForEvent('download'),click('download')]);
    assert.equal(require('node:fs').readFileSync(await download.path(),'utf8'),md+'\n');
    await page.click('[data-tab="saved"]');
    await page.waitForSelector('.entry');
    await $('search').fill('nothing matches');
    assert.match(await text('entries'),/No matches/);
    await $('search').fill('extra instruction');
    await page.reload();
    await page.click('.entry button:first-child');
    await page.waitForSelector('#editor[hidden]',{state:'attached'});
    assert.match(await text('output'),/An extra instruction/);
    assert.match(await text('stale'),/Reattach render.md/);
    await click('new');
    await $('idea').fill('cancel');
    await click('generate');
    await click('cancel');
    await page.waitForSelector('#generate:enabled');
    await page.waitForTimeout(170);
    assert.ok(pending.aborted);
    await $('idea').fill('error');
    await click('generate');
    await page.waitForSelector('#alert button');
    assert.match(await text('alert'),/usage limit/);
    await page.click('#alert button');
    assert.equal(await text('source'),'Local');
    await click('settings');
    await page.locator('input[value="local"]').check();
    await click('settings-ok');
    await click('examples');
    await page.locator('#examples-list button').nth(1).click();
    await click('generate');
    assert.match(await text('output'),/React/);
    assert.equal(calls,3);
    await page.click('[data-tab="history"]');
    await page.waitForSelector('.entry');
    assert.equal(await page.locator('.entry').count(),3);
    await page.locator('.entry').first().getByLabel('Delete prompt').click();
    await click('yes');
    assert.equal(await page.locator('.entry').count(),2);
    await click('new');
    await page.setViewportSize({width:375,height:800});
    await $('idea').fill('A sky with more realistic clouds and shadows');
    await click('generate');
    assert.match(await text('output'),/Sky and atmosphere/);
    for(const width of [320,375,390,768,900,901,1024,1280,1440,1920]) {
      await page.setViewportSize({width,height:800});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Horizontal overflow at '+width);
    }
    await page.goto(pathToFileURL(path.resolve('public/index.html')).href);
    await click('generate');
    assert.equal(await text('source'),'Local');
    assert.deepEqual(errors,[]);
    console.log('PASS browser flows: CLI bridge with stub child, privacy, cancel, fallback, bookmark, edit, copy, download, restore, history, search, delete, responsive widths, file mode');
  }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
