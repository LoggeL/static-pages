import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {series} from './content.mjs';
import {pages} from './slides.mjs';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const read=f=>fs.readFile(f,'utf8'),load=async(f,m)=>'data:'+m+';base64,'+(await fs.readFile(f)).toString('base64');
const woff=f=>load('node_modules/'+f+'.woff2','font/woff2');
const font=n=>woff('@fontsource-variable/'+n+'/files/'+n+'-latin-wght-normal');
const serif=k=>woff('@fontsource/instrument-serif/files/instrument-serif-latin-400-'+k);
const args=process.argv.slice(2);
const draft=args.includes('--draft'), preview=args.includes('--preview');
const notes=await Promise.all(Array.from({length:10},(_,i)=>read('text/'+String(i+1).padStart(2,'0')+'.json').then(JSON.parse)));
for(const [id,d] of Object.entries(series)){
 if(args.some(x=>x in series)&&!args.includes(id))continue;
 const display=id==='opus'?await serif('normal'):id==='codex'?await font('bricolage-grotesque'):await font('inter-tight');
 const body=id==='codex'?await font('manrope'):await font('inter-tight');
 let css=await read('deck.css');
 if(id!=='opus')css=css.replace(/^@font-face.*FONTITALIC.*$/m,'');
 css=css.replace('FONTBODY',body).replace('FONTDISPLAY',display).replace('FONTITALIC',await serif('italic'));
 if(id==='codex')css=css.replace(/\bBody\b/g,'Manrope').replace(/\bDisplay\b/g,'Bricolage');
 const stills={};
 if(!draft)for(const n of [1,2,4,6,8,10])stills[n]=await load('stills/'+id+'/'+n+'.webp','image/webp');
 const states=id==='codex'?await Promise.all(['7-window0','7-window1','7-back1'].map(n=>load('../im-regen/stills/'+n+'.webp','image/webp'))):[];
 const content=pages(id,notes,stills,states),data=content.map(({html,...rest})=>rest);
 const {outputFiles}=await build({entryPoints:['runtime.js'],bundle:true,alias:{'scene-source':'./models/'+id+'.js'},define:{__DATA__:JSON.stringify(data)},format:'iife',write:false,charset:'utf8',target:'es2021',minify:true});
 const js=outputFiles[0].text.replace(/[ \t]+$/gm,'').replaceAll('</script','<\\/script');
 const fonts=id==='opus'?['@fontsource/instrument-serif','@fontsource-variable/inter-tight']:id==='codex'?['@fontsource-variable/manrope','@fontsource-variable/bricolage-grotesque']:['@fontsource-variable/inter-tight'];
 const license=(await Promise.all([...fonts,'three'].map(async f=>f+'\n'+await read('node_modules/'+f+'/LICENSE')))).join('\n\n');
 const safe=license.replaceAll('&','&amp;').replaceAll('<','&lt;').replace(/[ \t]+$/gm,'');
 const root='https://loggel.github.io/static-pages/'+d.slug+'/';
 const html=(await read('template.html')).replace('@@ID@@',id).replaceAll('@@NAME@@',d.name).replaceAll('@@URL@@',root).replace('@@DESCRIPTION@@',d.subtitle).replace('@@PAGES@@',()=>content.map(p=>p.html).join('\n')).replace('@@CSS@@',()=>css).replace('@@JS@@',()=>js).replace('@@LICENSE@@',()=>safe);
 const paths=draft||preview?['../../../qa/build/'+id]:['../../public/'+d.slug,'../../docs/'+d.slug];
 for(const path of paths){
  await fs.mkdir(path,{recursive:true});
  await fs.writeFile(path+'/index.html',html);
  if(id==='opus'&&!preview&&!draft)await fs.writeFile(path+'/praesentation-offline.html',html);
 }
 console.log(id,html.length,'Zeichen',draft?'Vorschau ohne Standbilder':Object.keys(stills).length+' Szenen');
}
