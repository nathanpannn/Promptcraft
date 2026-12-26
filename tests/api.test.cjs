'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const API=require('../public/api.js');
const Planner=require('../public/planner.js');
const {createServer}=require('../server.cjs');
const key='fixture-key-for-tests';
const input={...Planner.defaults,idea:'Improve rendering in the racing game',files:[{name:'sky.md',text:'sunset'}]};
const parts=Planner.instructionParts(input);
const config=(changes={})=>API.configure({...API.defaults,...changes},key);

test('API settings normalize URLs, allow local servers and keep credentials separate',()=>{
  assert.deepEqual(config({baseUrl:' https://api.openai.com/v1/responses/ ',key}).settings,API.defaults);
  assert.equal(config({baseUrl:'http://127.0.0.1:9000/gateway/v1/chat/completions'}).settings.baseUrl,'http://127.0.0.1:9000/gateway/v1');
  assert.equal(config({baseUrl:'http://localhost:1234///'}).settings.baseUrl,'http://localhost:1234');
  assert.equal(config({model:' company/custom:latest '}).settings.model,'company/custom:latest');
  for(const baseUrl of ['','//provider.test','ftp://localhost','http://remote.test/v1','http://localhost.remote.test/v1',
    'https://user:pass@example.org/v1','https://test.invalid?key='+key,'https://test.invalid/#hash',
    'https://host.test/'+key,'https://test.invalid/sk-not-a-real-credential','https://a.test\\@wrong.test']){
    assert.throws(()=>config({baseUrl}),API.ApiError);
  }
  for(const field of [{model:''},{model:'two words'},{model:key},{format:'unsupported'}])assert.throws(()=>config(field),API.ApiError);
  for(const invalid of ['',undefined,'abc\ndef','Bearer '+key])assert.throws(()=>API.configure(API.defaults,invalid),API.ApiError);
});

test('Responses sends project-aware instructions and collects only assistant text across output items',async t=>{
  assert.equal(parts.instructions+'\n\n'+parts.input,Planner.instructions(input));
  const request=t.mock.method(globalThis,'fetch',async()=>Response.json({output:[
    {type:'reasoning',content:[{type:'output_text',text:'unrelated'}]},
    {type:'message',role:'assistant',content:[{type:'output_text',text:'## Objective'}]},
    {type:'message',role:'assistant',content:[{type:'output_text',text:'Sunset 🌅'}]}
  ]}));
  assert.equal(await API.generate(config(),parts),'## Objective\nSunset 🌅');
  const [url,options]=request.mock.calls[0].arguments;
  assert.equal(url,'https://api.openai.com/v1/responses');
  assert.equal(options.headers.Authorization,'Bearer '+key);
  assert.equal(options.credentials,'omit');
  assert.equal(options.redirect,'error');
  assert.equal(options.referrerPolicy,'no-referrer');
  assert.deepEqual(JSON.parse(options.body),{...parts,model:API.defaults.model,store:false});
  assert.ok(!options.body.includes(key));
});

test('Chat Completions sends separate system and user messages including revision context',async t=>{
  const revised=Planner.instructionParts({...input,refinement:{prompt:'First draft',feedback:'Keep 60 FPS'}});
  const request=t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{message:{content:'  New draft  '}}]}));
  assert.equal(await API.generate(config({format:'chat'}),revised),'New draft');
  const [url,options]=request.mock.calls[0].arguments;
  assert.equal(url,'https://api.openai.com/v1/chat/completions');
  assert.deepEqual(JSON.parse(options.body),{model:API.defaults.model,messages:[
    {role:'system',content:revised.instructions},{role:'user',content:revised.input}
  ]});
  assert.match(revised.instructions,/Revise the prompt/);
});

test('Provider errors, invalid output, refusals, oversized replies and echoed keys never enter a prompt',async t=>{
  const replies=[
    [new Response(key,{status:401}),/rejected the key/],[new Response(key,{status:429}),/rate limit/],
    [new Response(key,{status:500}),/HTTP 500/],[new Response(key),/JSON/],
    [Response.json({error:{message:key}}),/could not finish/],[Response.json({output:[]}),/no prompt/],
    [Response.json({status:'incomplete',output_text:key}),/partial/],
    [Response.json({output:[{type:'message',content:[{type:'refusal',refusal:key}]}]}),/declined/],
    [Response.json({output_text:'leaked '+key}),/discarded/],
    [Response.json({output_text:'x'.repeat(40001)}),/40,000/],
    [new Response('x'.repeat(2000001)),/too large/],
    [Response.json({choices:[{finish_reason:'length',message:{content:'partial'}}]}),/partial/,'chat'],
    [new Error(key),/Cannot reach/]
  ];
  let reply;
  t.mock.method(globalThis,'fetch',async()=>{if(reply instanceof Error)throw reply;return reply});
  for(const [next,pattern,format='responses'] of replies){
    reply=next;
    await assert.rejects(API.generate(config({format}),parts),err=>
      err instanceof API.ApiError && pattern.test(err.message) && !err.message.includes(key));
  }
});

test('Local API route requires same-origin JSON, validates the key and settings, and works independently of Codex',async t=>{
  const server=createServer({cli:null});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const post=(settings,headers={},data=input)=>fetch(origin+'/api/provider',{
    method:'POST',headers:{origin,'content-type':'application/json',authorization:'Bearer '+key,...headers},
    body:JSON.stringify({settings,input:data})
  });
  assert.equal((await post(API.defaults,{origin:'https://elsewhere.invalid'})).status,403);
  assert.equal((await post(API.defaults,{'content-type':'text/plain'})).status,403);
  assert.equal((await post(API.defaults,{authorization:''})).status,400);
  assert.equal((await post({...API.defaults,baseUrl:'http://remote.invalid'})).status,400);
  assert.equal((await post(API.defaults,{},{})).status,400);
});
