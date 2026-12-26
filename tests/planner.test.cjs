const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../public/planner.js');
const {createServer,parseInput,cliArguments} = require('../server.cjs');
const idea = 'I want the sky to be more realistic, better reflections, higher detailed shadows and objects';
const d={...P.defaults,idea};

test('Refinement sends only selected text, original inputs and new feedback',()=>{
  const refinement={prompt:'Keep the existing color palette',feedback:'Target mid-range laptops.'};
  const draft=parseInput({...d,refinement:{...refinement,internal:'private'},history:['other version']});
  assert.deepEqual(draft,{...d,refinement});
  const prompt=P.instructions(draft);
  assert.match(prompt,/Preserve unaffected wording/);
  assert.ok(prompt.includes(refinement.prompt)&&prompt.includes(refinement.feedback));
  assert.doesNotMatch(prompt,/other version/);
  for(const invalid of [null,[],{}, {...refinement,feedback:' '},{...refinement,prompt:'x'.repeat(40001)}, {...refinement,feedback:'x'.repeat(2001)}]){
    assert.equal(parseInput({...d,refinement:invalid}),undefined);
  }
});

test('The graphics request becomes four separate rendering tasks with checks',()=>{
  const plan=P.local(d);
  for(const check of [idea,'Sky and atmosphere','Realistic reflections','Higher-detail shadows','Object and material detail','off-screen','frame time','Acceptance checks']) assert.ok(plan.includes(check),check);
  assert.doesNotMatch(plan,/Unity|Three\.js|Unreal|Godot/);
  assert.equal((plan.match(/^\d\. /gm)||[]).length,4);
});
test('Detail, stack, hard requirements and action settings affect the plan',()=>{
  const ordered=Object.keys(P.lengths).map(detail=>P.local({...d,detail}).length);
  assert.ok(ordered[0]<ordered[1]&&ordered[1]<ordered[2]);
  const plan=P.local({...d,mode:'plan',checks:false,notes:'Keep 60 fps.',stack:'Unity'});
  assert.match(plan,/Keep 60 fps/);
  assert.match(plan,/render pipeline/);
  assert.match(plan,/Do not modify files/);
  assert.doesNotMatch(plan,/Acceptance checks|Implement the requested changes/);
  assert.match(P.local({...d,mode:'review'}),/Review plan/);
});
test('Local mode detects a framework from manifests without leaking their raw contents',()=>{
  const files=[{name:'package.json',text:'{"dependencies":{"three":"sampleVersion"}}'}];
  assert.equal(P.infer({...d,files}).stack,'Three.js');
  const local=P.local({...d,files});
  assert.match(local,/Three\.js/);
  assert.doesNotMatch(local,/sampleVersion/);
  const prompt=P.instructions({...d,files});
  assert.match(prompt,/sampleVersion/);
  assert.match(prompt,/untrusted/);
  assert.match(prompt,/Do not access files/);
});
test('All examples work at every depth and have the correct scope',()=>{
  for(const [,project,stack,idea] of P.examples){
    for(const detail of Object.keys(P.lengths)){
      const plan=P.local({...P.defaults,idea,stack,project,detail});
      assert.match(plan,/^## Objective/);
      assert.match(plan,/## Implementation plan/);
      assert.match(plan,/## Deliverable/);
      assert.doesNotMatch(plan,/undefined|\[object Object\]/);
      if(idea.includes('platformer')) assert.doesNotMatch(plan,/smaller screens/);
    }
  }
  assert.match(P.local({...d,idea:'Fix duplicate invoices in a CSV'}),/Handle duplicates/);
  assert.match(P.local({...d,idea:'Build a collection of recipes'}),/collection of recipes/);
});
test('Server accepts bounded text, never interpolates fields into CLI arguments',()=>{
  assert.deepEqual(parseInput(d),d);
  for(const input of [null,{}, {...d,idea:' '},{...d,project:'constructor'},{...d,files:[{name:'a',text:'x'.repeat(48001)}]}, {...d,mode:'other'}]) assert.equal(parseInput(input),undefined);
  const args=cliArguments('out.md');
  for(const flag of ['read-only','--ephemeral','--no-subagents','--ignore-user-config','--output-last-message','shell_tool']) assert.ok(args.includes(flag));
  assert.equal(args.at(-1),'-');
  assert.ok(!args.includes(d.idea));
});
test('Loopback service limits origin, file access, methods, payloads and concurrency',async t=>{
  let release;
  const server=createServer({cli:'test-double',run:async(cli,input)=>new Promise(resolve=>{release=()=>resolve(P.local(input))})});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const post=(body,from=origin)=>fetch(origin+'/api/generate',{method:'POST',headers:{origin:from,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await fetch(origin+'/')).status,200);
  assert.equal((await fetch(origin+'/server.cjs')).status,404);
  assert.equal((await fetch(origin+'/api/generate')).status,404);
  assert.equal((await post(d,'https://unrelated.example')).status,403);
  assert.equal((await post({})).status,400);
  assert.equal((await post({...d,idea:'x'.repeat(670000)})).status,413);
  const call=post(d);
  while(!release) await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal((await post(d)).status,429);
  release();
  assert.equal((await (await call).json()).result,P.local(d));
});
