/* Explicit opt-in only. These flows send the selected inputs to the signed-in Codex account. */
const {chromium}=require('playwright');
const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {createServer}=require('../server.cjs');
const root=path.join(__dirname,'..');
const projects=process.argv[2]==='--projects';
const tailor=process.argv[2]==='--tailor';
const folders=process.argv[2]==='--folders';
const self=process.argv[2]==='--improve' || tailor || folders;
if(!self && !projects && process.argv[2]!=='--graphics') throw Error('Choose --improve, --tailor, --folders, --projects or --graphics to use your Codex account.');
const server=createServer();
async function live(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:920}});
    page.setDefaultTimeout(8000);
    page.on('pageerror',e=>console.error(e.message));
    await page.goto('http://127.0.0.1:'+server.address().port);
    await page.waitForSelector('#provider.online');
    if(self){
      await page.click('#new');
      await page.fill('#idea','Improve Promptcraft itself. Let me refine a generated prompt with follow-up feedback like "make it work on a mid-range laptop and keep the sky realistic". Preserve what I already like, let me compare revisions and return to the original. Make it clear if a prompt is out of date after I change inputs. Keep the workflow simple.');
      await page.selectOption('#project','Web app');
      await page.selectOption('#stack','HTML / CSS / JS');
      await page.locator('input[value="In-depth"]').check();
      await page.click('#options summary');
      await page.fill('#notes','Keep the existing design and privacy guarantees. Support both Codex and offline modes. No new runtime dependencies. Include test cases for context, cancellation and stale results.');
      if(folders){
        await page.fill('#idea','Improve Promptcraft so I can select a project folder and it automatically analyzes the files to create a detailed project profile. I should never have to copy or paste a project summary. Make it useful for games, web apps, backend services and mixed projects.');
        await page.fill('#notes','A local browser app with editable project profiles and offline and Codex prompt generation. Keep analysis local, automatic and read-only. No new runtime dependencies. Reuse the existing profile form for review and save. Respect privacy, handle large projects and avoid making up constraints.');
      }
      if(tailor){
        await page.fill('#idea','Improve Promptcraft itself. I want short requests to produce more detailed, specific prompts for the actual project. Let me describe the project once and reuse it. Explain what to change, where to look, the techniques to use and how to tell if it worked. Use real constraints and filenames when supplied. Avoid generic filler and invented details.');
        await page.fill('#notes','Preserve the simple two-panel UI and existing refinement, comparison, history, attachment privacy, offline and Codex modes. No new runtime dependencies. Prioritize actionable technical detail over length.');
      }
    } else if(!projects) {
      await page.selectOption('#stack','Three.js');
      await page.click('#options summary');
      await page.fill('#notes','Target 60 FPS at 1080p on an integrated GPU. Keep the current camera and collision geometry unchanged.');
    }
    async function submit(button,name){
      const start=Date.now();
      const response=page.waitForResponse(r=>r.url().endsWith('/api/generate'),{timeout:165000});
      await page.click(button);
      const r=await response, data=await r.json();
      if(!r.ok()) throw Error(data.error);
      await page.waitForSelector('#result[aria-busy="false"]');
      const [download]=await Promise.all([page.waitForEvent('download'),page.click('#download')]);
      const result=fs.readFileSync(await download.path(),'utf8').trim();
      assert.equal(result,data.result.trim());
      assert.match(result,/^## Objective/i);
      const filename=path.join(root,'examples',name+'.md');
      fs.mkdirSync(path.dirname(filename),{recursive:true});
      fs.writeFileSync(filename,result+'\n');
      console.log(name,Math.round((Date.now()-start)/1000)+'s',result.length+' characters\n',result);
      return result;
    }
    if(projects){
      for(const [name,label,expect,exclude] of [
        ['reed-lake','Browser lake · Three.js',[/Three\.js/i,/sky\.ts/i,/LakeSurface\.ts/i,/60\s*FPS/i,/canoe/i,/boathouse/i],/Godot|Fjord|90 FPS|sled/i],
        ['frozen-fjord','Desktop lake · Godot',[/Godot/i,/Fjord\.tscn/i,/FjordSky\.tres/i,/90\s*FPS/i,/sled/i,/cave/i],/Three\.js|Reed Lake|60 FPS|canoe/i]
      ]){
        await page.click('#examples');
        await page.getByRole('button',{name:label,exact:true}).click();
        assert.equal(await page.inputValue('#idea'),'Improve the sky and reflections');
        assert.ok(await page.isChecked('input[value="In-depth"]'));
        assert.equal(await page.locator('#files button').count(),0);
        const result=await submit('#generate',name);
        for(const pattern of expect)assert.match(result,pattern);
        assert.doesNotMatch(result,exclude);
      }
      console.log('PASS live project-specific generation and isolation');
      return;
    }
    const original=await submit('#generate',folders?'folder-draft':tailor?'tailoring-draft':self?'improve-promptcraft':'graphics');
    if(folders){
      await page.click('#refine');
      await page.fill('#feedback','Give concrete implementation and acceptance checks for an in-browser folder picker with a fallback, progress and cancellation. Detect stack and versions, real relative paths, architecture, entry points, tests, documented targets and conventions when available. Distinguish evidence and unknowns. Do not send raw project files or local paths to a model. Preserve existing saved profiles and support rescanning with no cross-project leaks.');
      await submit('#revise','folder-plan');
      return;
    }
    if(tailor){
      await page.click('#refine');
      await page.fill('#feedback','Make the plan concrete for a local browser app. Include optional guidance on missing project context, reusable project profiles, and distinct depth levels. Require a side-by-side test of the same sky and reflection request for a lightweight Three.js browser game and a Godot desktop game. Make the resulting implementation choices and checks demonstrably different, with no cross-project leakage. Keep it useful beyond games.');
      await submit('#revise','tailoring-plan');
      return;
    }
    if(!self){
      await page.click('#refine');
      await page.fill('#feedback','Keep the sky realistic at sunset and ensure reflections work when an object goes off-screen. Preserve my performance target and camera constraints.');
      const revision=await submit('#revise','graphics-refined');
      assert.notEqual(revision,original);
      assert.match(revision,/sunset/i);
      assert.match(revision,/60\s*(?:fps|frames)/i);
      assert.match(revision,/1080p|1920/i);
      assert.match(revision,/camera/i);
      assert.match(revision,/collision/i);
      await page.click('#compare');
      assert.ok(await page.locator('ins.diff-line').count());
      await page.click('#original');
      await page.click('#edit');
      assert.equal(await page.inputValue('#editor'),original);
      console.log('PASS live feedback, preserved constraints, comparison and exact restoration');
    }
  }finally{await browser.close()}
}
live().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>server.close());
