import {build} from 'esbuild';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const read=path=>fs.readFile(path,'utf8');
const data=async(path,mime)=>'data:'+mime+';base64,'+(await fs.readFile(path)).toString('base64');
const font=key=>data('node_modules/@fontsource-variable/'+key+'/files/'+key+'-latin-wght-normal.woff2','font/woff2');
const css=(await read('src/style.css')).replace('FONTDISPLAY',await font('bricolage-grotesque')).replace('FONTBODY',await font('manrope'));
const stills={};
if(!process.argv.includes('--no-stills')){
 for(const f of await fs.readdir('stills'))if(f.endsWith('.webp'))stills[f.slice(0,-5)]=await data('stills/'+f,'image/webp');
}
const {outputFiles}=await build({entryPoints:['src/main.js'],format:'iife',bundle:true,define:{__STILLS__:JSON.stringify(stills)},target:'es2021',minify:true,write:false,charset:'utf8'});
const notices=['three','@fontsource-variable/bricolage-grotesque','@fontsource-variable/manrope'];
const license=(await Promise.all(notices.map(async n=>n+'\n'+await read('node_modules/'+n+'/LICENSE')))).join('\n\n');
const html=(await read('src/page.html')).replace('/*STYLE*/',()=>css).replace('/*CODE*/',()=>outputFiles[0].text.replace(/[ \t]+$/gm,"").replaceAll('</script','<\\/script')).replace('</body>',()=>'<template id="lizenzen"><pre>'+license.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre></template></body>');
const out=process.argv.includes('--draft')?['../../../qa/build']:['../../public/im-regen','../../docs/im-regen'];
for(const folder of out){await fs.mkdir(folder,{recursive:true});await fs.writeFile(folder+(process.argv.includes('--draft')?'/index.html':'/uebung.html'),html)}
console.log(out.join(', '),Buffer.byteLength(html),Object.keys(stills).length,'Fallbacks');
