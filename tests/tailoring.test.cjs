const test=require('node:test');
const assert=require('node:assert/strict');
const Planner=require('../public/planner.js');
const Brief=require('../public/brief.js');
const {parseInput}=require('../server.cjs');
const [lake,fjord,api]=Planner.examples.slice(-3).map(([,project,stack,idea,profile])=>({...Planner.defaults,project,stack,idea,profile,detail:'In-depth'}));
function sections(d) {
  const [intro,rest]=Planner.local(d).split('## Implementation plan');
  const [plan,checks]=rest.split('## Acceptance checks');
  return {intro,plan,checks};
}

test('Two identical visual requests produce independent engineering plans and acceptance checks',()=>{
  assert.equal(lake.idea,fjord.idea);
  const a=sections(lake),b=sections(fjord);
  assert.match(a.plan,/PMREMGenerator/);
  assert.match(a.plan,/src\/water\/LakeSurface\.ts/);
  assert.match(a.checks,/16\.7 ms/);
  assert.match(a.checks,/boathouse/);
  assert.match(b.plan,/ReflectionProbe/);
  assert.match(b.plan,/FjordSky\.tres/);
  assert.match(b.checks,/11\.1 ms/);
  assert.match(b.checks,/probe boundary/i);
  assert.doesNotMatch(Planner.local(lake),/Godot|sled|Fjord|90 FPS/);
  assert.doesNotMatch(Planner.local(fjord),/PMREMGenerator|canoe|Reed Lake|60 FPS/);
});
test('Non-game API profile links investigation, query design, test fixture and supplied checks',()=>{
  const {plan,checks}=sections(api);
  assert.match(plan,/catalog\/search\.py/);
  assert.match(plan,/FastAPI/);
  assert.match(plan,/stable tie-breaker/);
  assert.match(checks,/pytest tests\/test_catalog.py/);
  assert.match(checks,/p95 latency below 250 ms/);
  assert.doesNotMatch(plan,/renderer|sky|frame time/i);
});
test('Task-specific measurements override saved defaults without modifying a saved profile',()=>{
  const d={...lake,idea:lake.idea+' at 30 FPS instead of 60 FPS',notes:'Use 720p for this test.'};
  const result=Planner.local(d);
  assert.match(result,/33\.3 ms/);
  assert.doesNotMatch(result,/16\.7 ms|1080p/);
  assert.match(Planner.local(lake),/16\.7 ms/);
  const input=JSON.parse(Planner.instructions(d).split('\n\n').at(-1));
  assert.match(input.profile.target,/720p/);
  assert.match(input.profile.success,/30 FPS/);
  assert.match(lake.profile.success,/60 FPS/);
  assert.equal(Brief.resolve({...lake,refinement:{feedback:'Try 120 FPS instead.'}}).budget,'120 FPS (about 8.3 ms per frame)');
});
test('When project information is missing, suggest targeted questions and avoid invented paths or budgets',()=>{
  const d={...Planner.defaults,idea:'Improve the sky and reflections',detail:'In-depth'};
  const result=Planner.local(d);
  assert.ok(Planner.inspect(d).hints.length);
  assert.match(result,/Locate the scene setup/);
  assert.doesNotMatch(result,/Three\.js|Godot|\d+ FPS|sky\.ts|Fjord/);
  assert.equal(Planner.inspect(lake).hints.length,0);
});
test('Depth changes technique and risks, plan-only and check preference remain intact',()=>{
  const plans=Object.keys(Planner.lengths).map(detail=>Planner.local({...lake,detail}));
  assert.ok(plans[0].length<plans[1].length && plans[1].length<plans[2].length);
  assert.ok(!plans[0].includes('PMREMGenerator') && plans[1].includes('PMREMGenerator'));
  assert.ok(!plans[1].includes('Isolate regressions') && plans[2].includes('Isolate regressions'));
  const plan=Planner.local({...lake,mode:'plan',checks:false});
  assert.match(plan,/Do not modify files/);
  assert.doesNotMatch(plan,/## Acceptance checks|Implement the requested changes/);
});
test('Server allowlists bounded profile fields, preserving backward compatibility and excluding unrelated data',()=>{
  const profile={...lake.profile,storedId:'secret-id',files:[{text:'sensitive'}]};
  const d=parseInput({...lake,profile});
  assert.deepEqual(d.profile,lake.profile);
  assert.doesNotMatch(Planner.instructions(d),/secret-id|sensitive/);
  for(const profile of [null,[],true,'not an object',{name:'x'.repeat(81)},{current:42},{scope:'a'.repeat(1001)}])assert.equal(parseInput({...lake,profile}),undefined);
  assert.deepEqual(parseInput({...Planner.defaults,idea:lake.idea}),{...Planner.defaults,idea:lake.idea});
});
test('Manifest evidence is explicit, conflicting selections are flagged, and raw commands stay out of local plans',()=>{
  const d={...Planner.defaults,idea:'Improve product search',files:[{name:'requirements.txt',text:'fastapi==0.115.0\n# unrelated private input'}]};
  assert.equal(Planner.infer(d).stack,'FastAPI');
  assert.match(Planner.local(d),/FastAPI ==0\.115\.0/);
  assert.doesNotMatch(Planner.local(d),/private input/);
  assert.equal(Planner.inspect({...d,stack:'Node.js'}).mismatch,true);
  assert.equal(Planner.inspect({...d,stack:'Node.js'}).stack,'Node.js');
});
