const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const {adapt}=require('../public/techniques.js');
const fallback={body:'Original action',check:'Original check'};
const run=(stack,title,options)=>adapt({...fallback,stack,title,...options});
const engines=['Three.js','Godot','Unity','Unreal Engine'];
const visuals=['Sky and atmosphere','Realistic reflections','Higher-detail shadows','Object and material detail','Lighting and exposure','Measure and remove bottlenecks'];
const search='Keep search results consistent';

test('Browser classic script and Node expose equivalent offline procedures',()=>{
  const script=fs.readFileSync(path.join(__dirname,'../public/techniques.js'),'utf8');
  const context=vm.createContext({});
  vm.runInContext(script,context);
  const output=vm.runInContext('Techniques.adapt({stack:"Three.js", title:"Realistic reflections"})',context);
  assert.deepEqual({...output},run('Three.js','Realistic reflections'));
});

test('Each engine changes the procedure and acceptance check for every visual topic',()=>{
  for(const title of visuals){
    const results=engines.map(stack=>run(stack,title,{project:'Video game'}));
    assert.equal(new Set(results.map(r=>r.body)).size,engines.length,title);
    assert.equal(new Set(results.map(r=>r.check)).size,engines.length,title);
    for(const {body,check} of results){
      assert.notEqual(body,fallback.body);
      assert.notEqual(check,fallback.check);
      assert.doesNotMatch(body+check,/\b\d+\s*(?:fps|ms|mb|gb)\b|undefined|\bnull\b/i);
    }
  }
  assert.match(run('Three.js','Realistic reflections').body,/PMREMGenerator/);
  assert.match(run('Godot','Realistic reflections').body,/ReflectionProbe/);
  assert.match(run('Unity','Realistic reflections').body,/box projection/);
  assert.match(run('Unreal Engine','Realistic reflections',{deep:true}).body,/If Lumen is already active/);
});

test('Increasing depth adds explicit actions and a tradeoff without losing the base step',()=>{
  for(const stack of engines){
    for(const title of visuals){
      const short=run(stack,title,{short:true});
      const normal=run(stack,title);
      const deep=run(stack,title,{deep:true});
      assert.ok(short.body.length<normal.body.length && normal.body.startsWith(short.body));
      assert.ok(normal.body.length<deep.body.length && deep.body.startsWith(normal.body));
      assert.equal(short.check,deep.check);
    }
  }
});

test('Different web and API stacks address distinct concerns in the same search task',()=>{
  const results=['React','Next.js','Node.js','FastAPI'].map(stack=>run(stack,search));
  assert.match(results[0].check,/reverse order/);
  assert.match(results[1].check,/Back and Forward/);
  assert.match(results[2].check,/tied values/);
  assert.match(results[3].check,/invalid query parameters/);
  assert.equal(new Set(results.map(r=>r.body)).size,4);
  assert.match(run('Next.js','Clarify the data hierarchy').body,/route/);
  assert.match(run('React','Adapt to smaller screens').body,/component tree/);
  assert.match(run('FastAPI','Preserve the service contract').body,/dependency chain/);
});

test('CSV, mobile and platformer suggestions address their concrete failure cases',()=>{
  assert.match(run('Python','Validate and normalize rows').check,/quoted newlines/);
  assert.match(run('Python','Handle duplicates explicitly').check,/input order/);
  assert.match(run('Python','Reconcile the summary').body,/Decimal/);
  assert.match(run('Flutter','Protect pending changes').check,/older write/);
  assert.match(run('Flutter','Reproduce and isolate the failure').body,/controller ownership/);
  assert.match(run('Godot','Make jumps forgiving').body,/grace window/);
});

test('Recognized labels accept version suffixes, unrelated contexts retain original guidance',()=>{
  assert.deepEqual(run('Unity (URP)',visuals[0]),run('Unity',visuals[0]));
  assert.deepEqual(run('UE5',visuals[1]),run('Unreal Engine',visuals[1]));
  assert.deepEqual(run('Godot 4',visuals[2]),run('Godot',visuals[2]));
  for(const stack of ['Auto-detect','Custom engine','React Native','constructor','__proto__',undefined]){
    assert.deepEqual(run(stack,search),fallback);
  }
  assert.deepEqual(run('Unity','constructor'),fallback);
  assert.deepEqual(run('Python','Handle duplicates explicitly',{project:'API / backend'}),fallback);
  assert.deepEqual(run('Three.js',search),fallback);
});
