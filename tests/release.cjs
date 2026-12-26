/* Exercise the shipped standalone artifact without any GitHub or Codex credentials. */
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const http=require('node:http');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {standalone}=require('../release/browser.cjs');
const root=path.resolve(__dirname,'..');
const file=path.join(root,'dist','Promptcraft.html');
const site=fs.readFileSync(path.join(root,'docs/index.html'),'utf8');
async function test(){
  assert.equal(standalone()===site,true,'Pages artifact is stale');
  assert.equal(fs.readFileSync(file,'utf8')===site,true,'Offline artifact differs from Pages');
  const server=http.createServer((req,res)=>{
    if(req.url!=='/Promptcraft/'){res.writeHead(404);res.end();return}
    res.setHeader('Content-Type','text/html; charset=utf-8');
    res.end(site);
  });
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    for(const url of [pathToFileURL(file).href,'http://127.0.0.1:'+server.address().port+'/Promptcraft/']){
      const page=await browser.newPage({viewport:{width:1280,height:860}});
      page.setDefaultTimeout(7000);
      const errors=[],requests=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,200))});
      page.on('request',r=>{if(!r.url().startsWith('data:'))requests.push(r.url())});
      await page.addInitScript(()=>{Object.defineProperty(window,'showDirectoryPicker',{value:undefined})});
      await page.goto(url);
      assert.deepEqual(errors,[]);
      assert.equal(await page.innerText('#connection'),'Local generator');
      await page.click('#settings');
      assert.equal(await page.getAttribute('#release-notes','href'),'https://github.com/nathanpannn/Promptcraft/releases/latest');
      await page.click('#settings-ok');
      assert.ok(await page.evaluate(async()=>{
        await document.fonts.ready;
        return document.querySelector('.brand img').naturalWidth>0&&
          document.fonts.check('14px Inter')&&getComputedStyle(document.querySelector('.scenery')).backgroundImage.includes('data:image/png');
      }));
      await page.click('#new');
      await page.fill('#idea','Improve folder scanning');
      const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.click('#scan-folder')]);
      await chooser.setFiles(path.join(root,'public'));
      await page.waitForSelector('#scan-details');
      assert.equal(await page.inputValue('#profile-stack'),'HTML / CSS / JS');
      await page.click('#profile-use');
      await page.click('#generate');
      await page.waitForSelector('#edit:enabled');
      assert.match(await page.innerText('#output'),/folder\.js/);
      await page.click('#refine');
      await page.fill('#feedback','Keep the folder picker accessible.');
      await page.click('#revise');
      await page.waitForSelector('#versions');
      assert.deepEqual(errors,[]);
      assert.deepEqual(requests,[url]);
      console.log('PASS '+new URL(url).protocol+' standalone scan, local generation and revision, embedded assets, no additional requests');
      await page.close();
    }
  } finally {server.close();await browser.close()}
}
test().catch(err=>{console.error(err);process.exitCode=1});
