import {build} from 'esbuild'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {tables} from './bake.mjs'
const root=fileURLToPath(new URL('../',import.meta.url))
process.chdir(root)
const target=path.resolve(process.env.DEST||'dist')
await mkdir(target,{recursive:true})
const text=f=>readFile(f,'utf8')
let faces=''
for(const [id,weights] of [['barlow',[500,600,700]],['barlow-condensed',[600,700,800,900]]]){
  for(const w of weights){
    const src='node_modules/@fontsource/'+id+'/files/'+id+'-latin-'+w+'-normal.woff2'
    const bytes=await readFile(src)
    faces+='@font-face{font-family:"'+(id==='barlow'?'Barlow':'Barlow Condensed')+'";font-weight:'+w+';font-display:swap;src:url(data:font/woff2;base64,'+bytes.toString('base64')+') format("woff2")}\n'
  }
}
const licenses=await Promise.all(['three','@fontsource/barlow','@fontsource/barlow-condensed'].map(id=>text('node_modules/'+id+'/LICENSE')))
const ambient=process.env.FAST?{}:tables()
const logo='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#192d30"/><path fill="#ffc257" d="M25 51 9 21 24 29 33 3 39 29 59 19 39 53 31 58Z"/></svg>'
const pages=[['gallery','Urspur-Dinos','Urspur | Dinosaurier in 3D'],['game','Urspur','Urspur | Jagd im Nebeltal']]
for(const [id,file,title] of pages){
  if(process.env.ONLY&&process.env.ONLY!==id)continue
  const bundle=await build({entryPoints:['src/'+id+'.js'],define:{__OCCLUSION__:JSON.stringify(ambient),__DEV__:String(!!process.env.DEV)},bundle:true,format:'iife',platform:'browser',write:false,target:['es2021'],minify:true,legalComments:'none'})
  const css=await text('src/base.css')+'\n'+await text('src/'+id+'.css')+(id==='game'?'\n'+await text('src/showroom.css'):'')
  const js=bundle.outputFiles[0].text.replaceAll('</script','<\\/script')
  const content=`<!DOCTYPE html>
<html lang="de"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no">
<meta name="theme-color" content="#122324">
<title>${title}</title><link rel="icon" href="data:image/svg+xml,${encodeURIComponent(logo)}">
<style>${faces}\n${css}</style></head>
<body><main id="app"></main><div id="splash"><div><b>URSPUR</b><div class="bar"><i id="loading"></i></div><span id="loadText">Gelände wird vorbereitet</span></div></div>
<noscript>Bitte aktiviere JavaScript in deinem Browser.</noscript>
<script>${js}</script>
<!-- Third-party software and typeface licenses
${licenses.join('\n\n').replaceAll('--','- -')}
-->
</body></html>`
  const name=process.env.SITE&&id==='game'?'index':file
  const page=process.env.SITE?content.replaceAll('href="Urspur.html"','href="./"'):content
  await writeFile(path.join(target,name+'.html'),page)
  console.log(name+'.html',Math.round(content.length/1024)+' KiB')
}
