const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createServer,version,isNewer}=require('../server.cjs');
const {defaults}=require('../public/planner.js');

test('desktop versions compare numerically and reject malformed upgrades',()=>{
  assert.ok(isNewer('1.10.0','1.9.0'));
  assert.ok(isNewer('2.0.0','1.9.99'));
  for(const tag of ['0.1.2','1.0.0','1.1.0-beta','2.0','3.0.0.0','1.0.2\n',null,version])
    assert.equal(isNewer(tag),false);
});
async function start(t,options,port=0){
  const server=createServer({cli:null,...options});
  await new Promise((resolve,reject)=>server.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(()=>{if(server.listening)server.close()});
  return 'http://127.0.0.1:'+server.address().port;
}
const handoff=(base,v='99.0.1',headers={})=>fetch(base+'/api/handoff',{method:'POST',headers:{'X-Promptcraft-Version':v,...headers}});
test('only a newer local launcher can take over a desktop listener',async t=>{
  const manual=await start(t,{});
  assert.equal((await handoff(manual)).status,404);
  const base=await start(t,{idleMs:30000});
  assert.equal((await handoff(base,version)).status,403);
  assert.equal((await handoff(base,'0.1.0')).status,403);
  assert.equal((await handoff(base,'99.0.0',{Origin:base})).status,403);
  assert.equal((await handoff(base,'99.0.0',{Origin:'https://example.org'})).status,403);
  assert.equal((await (await fetch(base+'/api/status')).json()).version,version);
});
test('desktop handoff preserves an in-flight generation and the original browser origin',async t=>{
  let finish,entered;
  const running=new Promise(resolve=>{entered=resolve});
  const base=await start(t,{idleMs:30000,cli:'fake',run:()=>new Promise(resolve=>{finish=resolve;entered()})});
  const pending=fetch(base+'/api/generate',{method:'POST',headers:{origin:base,'content-type':'application/json'},
    body:JSON.stringify({...defaults,idea:'Keep this prompt.'})});
  await running;
  try {
    assert.deepEqual(await (await handoff(base)).json(),{released:true});
    assert.equal(await start(t,{idleMs:30000},Number(new URL(base).port)),base);
    assert.equal((await (await fetch(base+'/api/status')).json()).codex,false);
  } finally {finish('Complete')}
  assert.equal((await (await pending).json()).result,'Complete');
});
