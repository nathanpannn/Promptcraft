const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const Evidence=require('../public/evidence.js');
const scan=(name,text)=>Evidence.scan([{name,text}]);
const manifest=object=>scan('package.json',JSON.stringify(object));
const empty={stack:'',project:'',facts:[]};

test('works as a classic script without browser or Node dependencies',()=>{
  const src=fs.readFileSync(require.resolve('../public/evidence.js'),'utf8');
  const result=vm.runInNewContext(src+'\nEvidence.scan([{name:"requirements.txt",text:"fastapi==0.115.0"}]);',{});
  assert.equal(result.stack,'FastAPI');
  assert.equal(result.project,'API / backend');
  assert.ok(result.facts.includes('FastAPI ==0.115.0 in requirements.txt'));
});
test('prefers specific frameworks over generic UI dependencies and limits disclosed facts',()=>{
  const mixed=manifest({dependencies:{react:'18',next:'15',three:'^0.170.0',vue:'3','@angular/core':'18'},
    scripts:{test:'node arbitrary-script.js',build:'private-key-value',start:'not emitted','test:SECRET':'not emitted'},
    name:'secret name',private:'do not copy'});
  assert.equal(mixed.stack,'Three.js');
  assert.equal(mixed.project,'Video game');
  assert.equal(mixed.facts.length,5);
  assert.equal(mixed.facts[0],'Three.js ^0.170.0 in package.json');
  assert.ok(mixed.facts.includes('package.json defines scripts test, build'));
  assert.doesNotMatch(JSON.stringify(mixed),/secret|private|arbitrary|start/i);
  assert.equal(manifest({dependencies:{react:'18',next:'^14.1.1'}}).stack,'Next.js');
  assert.equal(manifest({dependencies:{react:'18','react-native':'0.76'}}).stack,'React Native');
  assert.equal(manifest({engines:{node:'>=20'},devDependencies:{electron:'~32.0'}}).stack,'Electron');
  assert.equal(manifest({dependencies:{express:'4.0'}}).project,'API / backend');
});
test('returns no arbitrary labels, paths, source, script bodies or unsafe version strings',()=>{
  const result=scan('secret-path\\package.json',JSON.stringify({
    dependencies:{react:'git+https://someone@example.com/private#fragment',next:'<img src=x>',three:'1.0.0-secret',unrelated:'1'},
    devDependencies:{vue:{version:'private'}},scripts:{build:'echo private',test:42,'secrets':'no'}}));
  assert.deepEqual(result.facts,['Three.js in package.json','package.json defines scripts build','Next.js in package.json','React in package.json']);
  const unreal=scan('PRIVATE.uproject','{"FileVersion":3,"EngineAssociation":"secret engine id"}');
  assert.deepEqual(unreal.facts,['Unreal Engine in .uproject']);
});
test('extracts Python version constraints and supported dependencies only in appropriate sections',()=>{
  const pep=scan('pyproject.toml','[project]\nrequires-python = ">=3.11,<4"\ndependencies = [\n"fastapi[standard]>=0.114,<1",\n"private-package"\n]');
  assert.equal(pep.stack,'FastAPI');
  assert.deepEqual(pep.facts,['FastAPI >=0.114,<1 in pyproject.toml','Python >=3.11,<4 in pyproject.toml']);
  assert.equal(scan('pyproject.toml','[tool.poetry.dependencies]\nfastapi = {version = "^0.98", extras = ["test"]}').stack,'FastAPI');
  assert.deepEqual(scan('pyproject.toml','[project]\ndescription = "fastapi"\n[other]\nfastapi = "1"'),empty);
  assert.equal(scan('requirements.txt','# fastapi\npandas>=2\n').stack,'Python');
  assert.equal(scan('requirements.txt','fastapi[all]==0.115.0 ; python_version >= "3.9"').stack,'FastAPI');
});
test('identifies game engine renderer and declared versions without assuming filenames or exposing arbitrary config',()=>{
  const godot=scan('project.godot','config_version=5\n[application]\nconfig/features=PackedStringArray("4.4", "Forward Plus")\n[rendering]\nrenderer/rendering_method="gl_compatibility"');
  assert.equal(godot.project,'Video game');
  assert.deepEqual(godot.facts,['Godot 4.4 in project.godot','Godot renderer gl_compatibility in project.godot']);
  const unity=Evidence.scan([{name:'Packages/manifest.json',text:'{"dependencies":{"com.unity.render-pipelines.universal":"17.1.0"}}'},
    {name:'ProjectVersion.txt',text:'m_EditorVersion: 6000.0.23f1\r\nm_EditorVersionWithRevision: secret'}]);
  assert.equal(unity.stack,'Unity');
  assert.deepEqual(unity.facts,['Unity 6000.0.23f1 in ProjectVersion.txt','Unity URP 17.1.0 in manifest.json']);
  assert.deepEqual(scan('game.uproject','{"EngineAssociation":"5.4"}').facts,['Unreal Engine 5.4 in .uproject']);
});
test('distinguishes Flutter from Dart and avoids inventing a backend for Go projects',()=>{
  const flutter=scan('pubspec.yaml','environment:\n  sdk: ^3.5.0\n  flutter: ">=3.24.0"\ndependencies:\n  flutter:\n    sdk: flutter');
  assert.equal(flutter.project,'Mobile app');
  assert.deepEqual(flutter.facts,['Flutter >=3.24.0 in pubspec.yaml']);
  assert.deepEqual(scan('pubspec.yaml','environment:\n  sdk: ^3.5.0\nname: flutterish'),empty);
  assert.deepEqual(scan('go.mod','module secret\ngo 1.23.2'),{stack:'Go',project:'',facts:['Go 1.23.2 in go.mod']});
});
test('empty, malformed, unrelated and oversized inputs remain inert',()=>{
  for(const bad of [null,undefined,[],[null,{},false],{name:'requirements.txt',text:'fastapi'}]) assert.deepEqual(Evidence.scan(bad),empty);
  for(const [name,text] of [['package.json','not json'],['package.json','{"description":"React"}'],['manifest.json','{}'],['broken.uproject','[]'],
    ['notes.txt','{"dependencies":{"three":"1"}}'],['requirements.txt','fastapi2==4'],['package.json',' '.repeat(48000)+'{}']]) assert.deepEqual(scan(name,text),empty);
  assert.deepEqual(manifest({scripts:{build:'secret'}}),{stack:'',project:'',facts:['package.json defines scripts build']});
});
