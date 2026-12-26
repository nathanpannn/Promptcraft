const http = require('node:http');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const { readFile, mkdtemp, unlink, rmdir } = fs.promises;
const { spawn, execFileSync } = require('node:child_process');
const planner = require('./public/planner.js');
const PromptAPI = require('./public/api.js');
const Brief = require('./public/brief.js');
const version='1.1.0';

function isNewer(candidate,installed=version) {
  const valid=v=>typeof v==='string' && /^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(v);
  if(!valid(candidate)||!valid(installed)) return false;
  const a=candidate.split('.').map(Number), b=installed.split('.').map(Number);
  for(let i=0;i<3;i++) if(a[i]!==b[i])return a[i]>b[i];
  return false;
}

const host = '127.0.0.1';
const port = Number(process.env.PROMPTCRAFT_PORT || 47321);
const baseURL = 'http://' + host + ':' + port;
const assets = new Map([
  ...['api.js','profiles.js','brief.js','techniques.js','evidence.js','folder.js','folder-profile.js'].map(file=>['/'+file,[file,'text/javascript']]),
  ['/', ['index.html','text/html; charset=utf-8']],
  ...Object.entries({'index.html':'text/html; charset=utf-8','app.js':'text/javascript','planner.js':'text/javascript','icons.js':'text/javascript','comparison.js':'text/javascript',
    'style.css':'text/css','mark.svg':'image/svg+xml','dawn.png':'image/png','inter.woff2':'font/woff2',
    'Inter-LICENSE.txt':'text/plain; charset=utf-8'}).map(([file,mime])=>['/'+file,[file,mime]])
]);
const processOptions = {windowsHide:true, encoding:'utf8', timeout:8000, cwd:os.tmpdir()};
function findCLI() {
  const windows=process.platform==='win32';
  let candidates=[process.env.PROMPTCRAFT_CODEX];
  for(const folder of (process.env.PATH||'').split(path.delimiter)) {
    if(path.isAbsolute(folder)) candidates.push(path.join(folder,windows?'codex.exe':'codex'));
  }
  if(windows && !candidates.some(f=>f && fs.existsSync(f))) {
    try {
      const ps=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
      const root=execFileSync(ps,['-NoProfile','-NonInteractive','-Command','(Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1).InstallLocation'],processOptions).trim();
      if(root) candidates.push(path.join(root,'app','resources','codex.exe'));
    } catch {}
  }
  for(const exe of new Set(candidates)) {
    if(!exe || !path.isAbsolute(exe) || !fs.existsSync(exe)) continue;
    try {
      const version=execFileSync(exe,['--version'],{...processOptions,stdio:['ignore','pipe','pipe']}).trim();
      if(!/codex-cli/i.test(version)) continue;
      execFileSync(exe,['login','status'],{...processOptions,stdio:'ignore'});
      return exe;
    } catch {}
  }
  return null;
}

function parseInput(data) {
  if(!data || typeof data!=='object') return;
  const {idea,project,stack,detail,mode,notes,files,checks}=data;
  const fits = (value,max)=>typeof value==='string' && value.length<=max;
  if(!fits(idea,5000) || !idea.trim() || !fits(stack,120) || !stack.trim() || !fits(notes,3000) ||
    !fits(project,40) || !fits(detail,20) || !fits(mode,20) ||
    !Object.hasOwn(planner.types,project) || !Object.hasOwn(planner.lengths,detail) ||
    !Object.hasOwn(planner.modes,mode) || typeof checks!=='boolean') return;
  if(!Array.isArray(files) || files.length>5 ||
    !files.every(f=>f && fits(f.name,255) && fits(f.text,48000)) ||
    files.reduce((len,f)=>len+f.text.length,0)>48000) return;
  const clean={idea,project,stack,detail,mode,notes,checks,files:files.map(({name,text})=>({name,text}))};
  if(data.profile!==undefined){
    const profile=Brief.clean(data.profile);
    if(!profile) return;
    if(Object.keys(profile).length) clean.profile=profile;
  }
  if(data.refinement!==undefined){
    const {prompt,feedback}=data.refinement || {};
    if(!fits(prompt,40000) || !prompt.trim() || !fits(feedback,2000) || !feedback.trim()) return;
    clean.refinement={prompt,feedback:feedback.trim()};
  }
  return clean;
}

function cliArguments(output) {
  return ['exec','--ephemeral','--ignore-user-config','--no-subagents','--no-read-memories',
    '--web-search','disabled','--disable','apps','--disable','plugins','--disable','hooks','--disable','shell_tool',
    '--sandbox','read-only','--skip-git-repo-check','--color','never','--output-last-message',output,'-'];
}

async function generate(cli,request,signal,spawnProcess=spawn) {
  const dir=await mkdtemp(path.join(os.tmpdir(),'promptcraft-'));
  const target=path.join(dir,'prompt.md');
  try {
    await new Promise((resolve,reject)=>{
      const env={...process.env,NO_COLOR:'1'};
      delete env.CODEX_THREAD_ID;
      delete env.CODEX_INTERNAL_ORIGINATOR_OVERRIDE;
      const child=spawnProcess(cli,cliArguments(target),{cwd:dir,windowsHide:true,stdio:['pipe','ignore','pipe'],signal,env});
      let log='';
      child.stderr.setEncoding('utf8');
      child.stderr.on('data',data=>{log=(log+data).slice(-3000)});
      child.stdin.on('error',()=>{}); // close supplies the CLI status on a broken pipe.
      child.on('error',()=>reject(new Error('Could not run Codex. Check your installation and sign-in.')));
      child.on('close',code=>{
        if(code===0) return resolve();
        if(/usage limit|rate.limit|quota/i.test(log)) return reject(new Error('Codex usage limit reached. Try again later or use the local generator.'));
        if(/unauthorized|invalid token|sign in|not logged/i.test(log)) return reject(new Error('Sign in to Codex again, then restart Promptcraft.'));
        if(/unexpected argument|unknown feature/i.test(log)) return reject(new Error('This Codex CLI needs an update to run Promptcraft.'));
        reject(new Error('Codex could not finish. Check your connection and Codex sign-in.'));
      });
      child.stdin.end(planner.instructions(request),'utf8');
    });
    const result=(await readFile(target,'utf8')).trim();
    if(!result || result.length>40000) throw new Error('Codex returned an empty or oversized prompt. Try again with less context.');
    return result;
  } finally {
    await unlink(target).catch(()=>{});
    await rmdir(dir).catch(()=>{});
  }
}
function createServer({cli=findCLI(),run=generate,idleMs=0}={}) {
  let active=false;
  let idle;
  function keepAlive() {
    if(!idleMs || !server.listening) return;
    clearTimeout(idle);
    idle=setTimeout(()=>active ? keepAlive() : server.close(),idleMs);
    idle.unref();
  }
  const server=http.createServer(async (req,res)=>{
    const origin='http://'+host+':'+req.socket.localPort;
    const headers={
      'Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
      'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
      'Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin'
    };
    const send=(status,body,mime='application/json; charset=utf-8')=>{
      if(res.destroyed) return;
      res.writeHead(status,{...headers,'Content-Type':mime});
      res.end(Buffer.isBuffer(body)?body:JSON.stringify(body));
    };
    if(req.headers.host!==origin.slice(7) || (req.headers.origin && req.headers.origin!==origin)) return send(403,{error:'Local requests only.'});
    if(req.method==='GET') {
      if(req.url==='/api/status') {
        keepAlive();
        return send(200,{app:'Promptcraft',version,codex:!!cli,desktop:!!idleMs,refinement:true,profiles:true});
      }
      const asset=assets.get(req.url.split('?')[0]);
      if(!asset) return send(404,{error:'Page not found.'});
      try {return send(200,await readFile(path.join(__dirname,'public',asset[0])),asset[1])}
      catch {return send(500,{error:'Cannot load this file.'})}
    }
    // A newer desktop process can claim the same localhost port. Close only
    // this listener, leaving any in-flight Codex response to finish normally.
    if(idleMs && req.method==='POST' && req.url==='/api/handoff'){
      if(req.headers.origin || req.headers['sec-fetch-site'] ||
        !isNewer(req.headers['x-promptcraft-version']))return send(403,{error:'Desktop launchers only.'});
      res.setHeader('Connection','close');
      clearTimeout(idle);
      server.close();
      return send(200,{released:true});
    }
    const viaAPI=req.url==='/api/provider';
    if(req.method!=='POST' || (!viaAPI && req.url!=='/api/generate')) return send(404,{error:'Page not found.'});
    if(req.headers.origin!==origin || req.headers['content-type']!=='application/json') return send(403,{error:'Open Promptcraft from the local launcher.'});
    if(!viaAPI && !cli) return send(503,{error:'Codex is unavailable. Sign in to the CLI and restart Promptcraft.'});
    let input,connection;
    try {
      const chunks=[];
      let size=0;
      for await(const chunk of req) {
        size+=chunk.length;
        if(size>660000) return send(413,{error:'Request too large.'});
        chunks.push(chunk);
      }
      const body=JSON.parse(Buffer.concat(chunks).toString());
      if(viaAPI){
        const key=/^Bearer (\S+)$/.exec(req.headers.authorization || '')?.[1];
        connection=PromptAPI.configure(body?.settings,key);
        input=parseInput(body.input);
      } else input=parseInput(body);
    } catch(error) {
      if(error instanceof PromptAPI.ApiError)return send(400,{error:error.message});
    }
    if(!input) return send(400,{error:'Check your idea and attachments.'});
    if(active) return send(429,{error:'Another prompt is in progress. Please try again shortly.'});
    active=true;
    keepAlive();
    const controller=new AbortController();
    res.once('close',()=>controller.abort());
    const timer=setTimeout(()=>controller.abort(),150000);
    try {
      const result=viaAPI?await PromptAPI.generate(connection,planner.instructionParts(input),controller.signal):
        await run(cli,input,controller.signal);
      send(200,{result});
    } catch(err) {
      const message=controller.signal.aborted?(viaAPI?'API request':'Codex')+' timed out. Try a shorter idea or less context.':
        viaAPI?(err instanceof PromptAPI.ApiError?err.message:'The API could not finish. Check your settings.'):
        err.code?'Unable to read the result from Codex. Please retry.':err.message;
      send(502,{error:message});
    } finally {clearTimeout(timer); active=false}
  });
  server.once('listening',keepAlive);
  server.once('close',()=>clearTimeout(idle));
  return server;
}
if(require.main===module) {
  const desktop=process.argv.includes('--desktop');
  const check=process.argv.includes('--check');
  const launch=()=>{
    if(check) {
      console.log('Promptcraft startup OK');
      server.close();
      return;
    }
    console.log('Promptcraft is ready at '+baseURL+'\nClose this window to stop the local server.');
    if((desktop || process.argv.includes('--open')) && process.platform==='win32') {
      const edge=path.join(process.env['ProgramFiles(x86)']||process.env.ProgramFiles,'Microsoft','Edge','Application','msedge.exe');
      const appWindow=desktop && fs.existsSync(edge);
      const exe=appWindow?edge:path.join(process.env.SystemRoot,'System32','rundll32.exe');
      const args=appWindow?['--app='+baseURL]:['url.dll,FileProtocolHandler',baseURL];
      const child=spawn(exe,args,{detached:true,stdio:'ignore',windowsHide:!appWindow});
      child.on('error',()=>{console.error('Open '+baseURL+' in your browser.');process.exitCode=1});
      child.unref();
    }
  };
  const server=createServer({idleMs:desktop?10*60*1000:0,...(check?{cli:null}:{})});
  let handedOff=false;
  server.on('error',async err=>{
    if(err.code==='EADDRINUSE') {
      try {
        const response=await fetch(baseURL+'/api/status',{redirect:'error',signal:AbortSignal.timeout(1500)});
        const status=await response.json();
        if(status.app==='Promptcraft') {
          if(desktop && status.desktop && isNewer(version,status.version) && !handedOff){
            handedOff=true;
            const result=await fetch(baseURL+'/api/handoff',{method:'POST',redirect:'error',
              headers:{'X-Promptcraft-Version':version},signal:AbortSignal.timeout(2500)});
            if(result.ok && (await result.json()).released) return server.listen(port,host);
          }
          return launch();
        }
      } catch {}
    }
    console.error('Could not start Promptcraft. '+err.message);
    process.exitCode=1;
  });
  server.once('listening',launch);
  server.listen(check?0:port,host);
}
module.exports={createServer,findCLI,parseInput,cliArguments,generate,version,isNewer};
