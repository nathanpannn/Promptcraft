const test=require('node:test');
const assert=require('node:assert/strict');
const planner=require('../public/planner.js');
const local=(idea,options={})=>planner.local({...planner.defaults,idea,...options});

test('The original request keeps its exclusions while actions and checks omit them',()=>{
  const idea='Improve my game sky without changing shadows or reflections.';
  for(const detail of Object.keys(planner.lengths)){
    const result=local(idea,{detail});
    assert.ok(result.includes(idea));
    assert.match(result,/Sky and atmosphere/);
    assert.doesNotMatch(result,/Higher-detail shadows|Realistic reflections|detached shadows|glossy and matte/);
    assert.match(result,/Implement the requested changes/);
  }
});

test('Exclusions apply to broad graphics requests and to the advanced constraints',()=>{
  const idea='Improve my game graphics.';
  for(const notes of ['Leave shadows and reflections unchanged.', 'Don’t change the shadows or reflections.', 'No changes to reflections, shadows or objects.']){
    const result=local(idea,{notes});
    assert.ok(result.includes(notes));
    assert.match(result,/Sky and atmosphere/);
    assert.doesNotMatch(result,/Higher-detail shadows|Realistic reflections/);
  }
});

test('An action after an exclusion still gets its own task',()=>{
  const result=local('Do not touch reflections, improve the game sky and add detailed shadows.');
  assert.match(result,/Sky and atmosphere/);
  assert.match(result,/Higher-detail shadows/);
  assert.doesNotMatch(result,/Realistic reflections/);
});

test('Explicit planning and review restrictions narrow implementation mode',()=>{
  for(const [idea,notes,scope] of [
    ['Plan only. Do not modify any files. Improve reflections.', '', 'Produce a plan only'],
    ['Improve reflections.', 'Do not modify files.', 'Produce a plan only'],
    ['Review the shadows.', 'Don’t edit any files.', 'Review plan'],
    ['Review only. Inspect the current sky.', '', 'Review plan'],
    ['Improve the lighting in my game.', 'Review-only.', 'Review plan']
  ]){
    const result=local(idea,{notes});
    assert.ok(result.includes(scope),idea);
    assert.match(result,/Leave the code unchanged/);
    assert.doesNotMatch(result,/Implement the requested changes|Summarize changed files/);
  }
});

test('Selected read-only modes stay in effect, and scoped exclusions allow unrelated edits',()=>{
  assert.match(local('Implement a new sky.',{mode:'plan'}),/Produce a plan only/);
  assert.match(local('Implement a new sky.',{mode:'review'}),/Review plan/);
  assert.match(local('Improve the sky. Do not modify files outside the renderer.'),/Implement the requested changes/);
  assert.match(local('Add review comments to the dashboard.',{files:[{name:'example.md',text:'Plan only.'}]}),/Implement the requested changes/);
});

const draft='## Objective\n\nMy manually edited sunset.\n\n## Project context\n\nKeep the fog shader.\n\n## Acceptance checks\n\n- Maintain 60 FPS.';
const refine=(prompt,feedback,options={})=>planner.refineLocal({
  ...planner.defaults,idea:'Improve the sky in my game.',...options,refinement:{prompt,feedback}
});
test('A later request can return to an earlier performance target',()=>{
  const first=refine(draft,'Target 30 FPS');
  const second=refine(first,'Target 60 FPS');
  const third=refine(second,'Target 30 FPS');
  assert.ok(third.lastIndexOf('Target 30 FPS')>third.lastIndexOf('Target 60 FPS'));
});

test('Offline refinement preserves the edited draft and adds hardware-specific guidance',()=>{
  const feedback='Prioritize mid-range laptops with integrated GPUs and add a more realistic sky.';
  const result=refine(draft,feedback);
  assert.ok(result.startsWith(draft));
  assert.ok(result.includes(feedback));
  assert.match(result,/## Updated requirements/);
  assert.match(result,/frame time and peak GPU memory/);
  assert.match(result,/Sky and atmosphere/);
  assert.match(result,/color banding/);
  assert.equal(refine(result,feedback),result);
});

test('Later refinements keep earlier changes, skip repeated tips and respect exclusions',()=>{
  const first=refine(draft,'Optimize for integrated graphics. Do not touch shadows.');
  assert.doesNotMatch(first,/Realistic reflections|Higher-detail shadows/);
  const second=refine(first,'Improve the sky on integrated GPUs while leaving reflections unchanged.');
  assert.ok(second.startsWith(first));
  assert.match(second,/Sky and atmosphere/);
  assert.doesNotMatch(second,/Realistic reflections|Higher-detail shadows/);
  assert.equal(second.match(/## Updated requirements/g).length,1);
  assert.equal(second.match(/peak GPU memory/g).length,1);
});

test('Offline refinement respects narrower scope and user-added Markdown',()=>{
  const feedback='Plan only. Improve shadows without changing the sky.';
  const first=refine(draft,feedback,{checks:false});
  assert.match(first,/Do not modify files/);
  assert.match(first,/Higher-detail shadows/);
  assert.doesNotMatch(first,/Sky and atmosphere|detached shadows/);
  const edited=first+'\n\n## Notes\n\nKeep this manually written ending.';
  const second=refine(edited,'Also improve object detail.',{checks:false});
  assert.match(second,/Object and material detail/);
  assert.ok(second.endsWith('## Notes\n\nKeep this manually written ending.'));
  assert.equal(second.match(/Do not modify files/g).length,1);
  assert.equal(second.match(/## Updated requirements/g).length,1);
});
