/* GitHub Pages and the offline download use the same self-contained document. */
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,'public',name));
const source=name=>read(name).toString('utf8').replace(/\r\n?/g,'\n');
const uri=(name,type)=>'data:'+type+';base64,'+read(name).toString('base64');
function standalone(){
  const style=source('style.css')
    .replaceAll('inter.woff2',uri('inter.woff2','font/woff2'))
    .replaceAll('dawn.png',uri('dawn.png','image/png'));
  const hashes=[];
  const html=source('index.html')
    .replace('<html lang="en">','<html lang="en" data-standalone>')
    .replaceAll('mark.svg',uri('mark.svg','image/svg+xml'))
    .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+style+'</style>')
    .replace(/<script src="([\w.-]+\.js)"><\/script>/g,(_,file)=>{
      const js=source(file).replace(/<\/script/gi,'<\\/script');
      hashes.push("'sha256-"+createHash('sha256').update(js).digest('base64')+"'");
      return '<script>'+js+'</script>';
    });
  if(!hashes.length||!html.includes('data-standalone')||html.includes('<script src='))throw Error('Incomplete browser build.');
  const csp="default-src 'none'; connect-src https: http://localhost:* http://127.0.0.1:*; img-src data:; font-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; script-src "+hashes.join(' ');
  return html.replace('<head>','<head>\n<meta http-equiv="Content-Security-Policy" content="'+csp+'">')
    .replace('</body>',()=>'\n<!-- Inter font license\n'+source('Inter-LICENSE.txt')+'\n-->\n</body>');
}
if(require.main===module){
  const html=standalone();
  for(const target of ['docs/index.html','dist/Promptcraft.html']){
    const file=path.join(root,target);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,html);
  }
  fs.writeFileSync(path.join(root,'docs','.nojekyll'),'');
  console.log('Built Pages and offline HTML ('+Buffer.byteLength(html)+' bytes)');
}
module.exports={standalone};
