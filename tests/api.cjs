/* Exercise both transports against a loopback provider. No external calls or real keys. */
'use strict';
const {chromium}=require('playwright');
const {createServer}=require('../server.cjs');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');
const http=require('node:http');
const assert=require('node:assert/strict');
const listen=async server=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return 'http://127.0.0.1:'+server.address().port;
};
const key='private-placeholder-1234';
const calls=[];
const provider=http.createServer(async(req,res)=>{
  if(req.url==='/Promptcraft/'){
    res.writeHead(200,{'content-type':'text/html; charset=utf-8'});
    res.end(fs.readFileSync('docs/index.html'));
    return;
  }
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','authorization, content-type, cache-control, pragma');
  if(req.method==='OPTIONS'){res.writeHead(204);res.end();return}
  if(req.method!=='POST'){res.writeHead(404);res.end();return}
  const chunks=[];
  for await(const chunk of req)chunks.push(chunk);
  const body=JSON.parse(Buffer.concat(chunks).toString());
  calls.push({path:req.url,headers:req.headers,body});
  res.setHeader('Content-Type','application/json');
  if(body.model==='failed'){res.writeHead(401);res.end(JSON.stringify({error:{message:key}}));return}
  if(body.model==='redirect'){res.writeHead(307,{location:'/wrong-host'});res.end();return}
  if(body.model==='slow'){
    res.once('close',()=>provider.emit('cancelled'));
    res.writeHead(200);res.flushHeaders();
    provider.emit('started');
    return;
  }
  const reply=body.messages?{choices:[{message:{content:'## Objective\nRefined via Chat Completions'}}]}:
    {output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'## Objective\nGenerated via Responses'}]}]};
  res.end(JSON.stringify(reply));
});
const app=createServer({cli:null});
async function exercise(browser,url,base,edition){
  calls.length=0;
  const page=await browser.newPage({viewport:edition==='file'?{width:360,height:760}:{width:1320,height:768}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(8000);
  const click=id=>page.click('#'+id);
  const storage=()=>page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));
  const settings=async()=>{
    await click('settings');
    await page.check('input[value=api]');
  };
  const model=async value=>{
    await settings();
    await page.fill('#api-model',value);
    await click('settings-ok');
  };
  await page.goto(url);
  await settings();
  assert.equal(await page.inputValue('#api-base'),'https://api.openai.com/v1');
  assert.equal(await page.getAttribute('#api-key','type'),'password');
  assert.ok(await page.locator('#dialog').evaluate(d=>d.scrollWidth<=d.clientWidth));
  await page.fill('#api-base','http://unsafe.invalid/v1');
  await click('settings-ok');
  assert.match(await page.innerText('#api-error'),/HTTPS/);
  await page.fill('#api-base',base+'/v1/');
  await page.fill('#api-model','gateway/custom');
  await click('settings-ok');
  assert.match(await page.innerText('#api-error'),/API key/);
  await page.fill('#api-key',key);
  await click('settings-ok');
  assert.equal(await page.inputValue('#api-key'),'');
  assert.match(await page.innerText('#connection'),/API · gateway\/custom/);
  await click('new');
  await click('profile');
  await page.fill('#profile-name','Dawn');
  await page.fill('#profile-scope','src/sky.ts');
  await click('profile-use');
  await page.fill('#idea','Sunset reflections');
  await page.setInputFiles('#file',{name:'sky.md',mimeType:'text/plain',buffer:Buffer.from('private source excerpt')});
  await page.waitForSelector('#files button');
  assert.equal(calls.length,0);
  await click('generate');
  await page.waitForSelector('#source:text-is("API")',{state:'attached'});
  await page.waitForSelector('#result[aria-busy=false]');
  assert.match(await page.innerText('#output'),/Generated via Responses/);
  const first=calls[0];
  assert.equal(first.path,'/v1/responses');
  assert.equal(first.body.model,'gateway/custom');
  assert.match(first.body.instructions,/self-contained prompt/);
  const input=JSON.parse(first.body.input);
  assert.equal(input.idea,'Sunset reflections');
  assert.equal(input.profile.scope,'src/sky.ts');
  assert.deepEqual(input.files,[{name:'sky.md',text:'private source excerpt'}]);
  await click('api-target');
  assert.equal(await page.inputValue('#api-key'),'');
  await page.selectOption('#api-format','chat');
  await click('settings-ok');
  await click('refine');
  await page.fill('#feedback','Keep distant objects sharp');
  await click('revise');
  await page.waitForSelector('#versions');
  assert.match(await page.innerText('#output'),/Refined via Chat Completions/);
  assert.equal(calls[1].path,'/v1/chat/completions');
  const revision=JSON.parse(calls[1].body.messages[1].content);
  assert.equal(revision.refinement.prompt,'## Objective\nGenerated via Responses');
  assert.equal(revision.refinement.feedback,'Keep distant objects sharp');
  assert.equal(revision.profile.scope,input.profile.scope);
  assert.deepEqual(revision.files,input.files);
  for(const call of calls){
    assert.equal(call.headers.authorization,'Bearer '+key);
    assert.equal(call.headers.cookie,undefined);
    assert.equal(call.headers.referer,undefined);
    assert.equal(!call.headers.origin,edition==='desktop');
    assert.ok(!JSON.stringify(call.body).includes(key));
  }
  assert.equal(calls.length,2);
  const saved=await storage();
  assert.ok(!saved.includes(key)&&!saved.includes('private source excerpt'));
  assert.match(saved,/Refined via Chat Completions/);
  if(edition!=='file'){
    await model('slow');
    const observe=event=>new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Missing provider event '+event)),10000);
      provider.once(event,()=>{clearTimeout(timer);resolve()});
    });
    const started=observe('started');
    await click('generate');
    await started;
    const cancelled=observe('cancelled');
    await click('cancel');
    await cancelled;
    await page.waitForSelector('#result[aria-busy=false]');
    assert.match(await page.innerText('#output'),/Refined via Chat Completions/);
    await model('redirect');
    await click('generate');
    await page.waitForSelector('#alert');
    assert.match(await page.innerText('#alert'),/Cannot reach the API/);
    assert.ok(!calls.some(c=>c.path==='/wrong-host'));
    await model('failed');
    await click('generate');
    await page.waitForSelector('#alert');
    assert.match(await page.innerText('#alert'),/rejected the key/);
    assert.ok(!(await page.innerText('body')).includes(key));
    await page.click('#alert button');
    assert.equal(await page.innerText('#source'),'Local');
  }
  await settings();
  await page.fill('#api-base',base+'/other');
  await click('settings-ok');
  assert.match(await page.innerText('#api-error'),/API key/);
  await click('api-forget');
  await click('close');
  await click('generate');
  await page.waitForSelector('#api-key:focus');
  await page.fill('#api-key',key);
  await click('settings-ok');
  assert.ok(!(await storage()).includes(key));
  const count=calls.length;
  await page.reload();
  assert.equal(await page.innerText('#connection'),'API · Add key');
  await click('generate');
  assert.equal(await page.inputValue('#api-key'),'');
  assert.equal(await page.inputValue('#api-format'),'chat');
  assert.equal(await page.inputValue('#api-base'),base+'/v1');
  await page.check('input[value=local]');
  await click('settings-ok');
  await click('generate');
  assert.equal(await page.innerText('#source'),'Local');
  assert.equal(calls.length,count);
  assert.deepEqual(errors,[]);
  console.log('PASS '+edition+' API generation and refinement, project context, key isolation, settings, local mode');
  await page.close();
}
async function test(){
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const base=await listen(provider),local=await listen(app);
    await exercise(browser,local,base,'desktop');
    await exercise(browser,base.replace('127.0.0.1','localhost')+'/Promptcraft/',base,'site');
    await exercise(browser,pathToFileURL('dist/Promptcraft.html').href,base,'file');
  }finally{
    await browser.close();
    for(const server of [app,provider]){server.close();server.closeAllConnections()}
  }
}
test().catch(error=>{console.error(error);process.exitCode=1});
