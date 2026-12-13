import {build,transform} from 'esbuild'
import {readFile,writeFile,mkdir,rm} from 'node:fs/promises'
import {dirname} from 'node:path'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
import {fonts,fontFile,credits,sources,skies} from './assets.mjs'
import {sites} from '../src/sites.js'
import {tools} from '../src/simulation.js'

// No server, worker or CDN is needed. The web build loads WebP images on
// demand. The second build is a single file, including the same WASM module.
const out='out/site/'
await rm(out,{recursive:true,force:true})
const paths={},data={}
const tag=bytes=>createHash('sha256').update(bytes).digest('hex').slice(0,12)
const uri=(bytes,type)=>'data:'+type+';base64,'+Buffer.from(bytes).toString('base64')
const read=path=>readFile(path,'utf8')
let size=0
async function emit(path,bytes){
  await mkdir(dirname(out+path),{recursive:true})
  await writeFile(out+path,bytes)
  size+=Buffer.byteLength(bytes)
  return path+'?v='+tag(bytes)
}
async function image(key){
  const src='assets/'+key
  const body=key.endsWith('.png')?
    await sharp(src).resize(256,256,{fit:'contain',background:'#0000'}).webp({quality:90,alphaQuality:94,effort:5}).toBuffer():
    await readFile(src)
  paths[key]=await emit(src.replace(/\.png$/,'.webp'),body)
  data[key]=uri(body,'image/webp')
}
for(const t of tools)await image('tools/'+t.icon+'.png')
for(const site of sites)await image('sites/'+site.id+'.webp')
for(const name of skies)await image('textures/'+name+'.webp')
for(const n of sources.keys())for(const kind of ['color','normal'])await image('textures/'+n+'-'+kind+'.webp')
const attribution=await credits()
await emit('credits.txt',attribution)
data.credits=uri(attribution,'text/plain;charset=utf-8')

const html=await read('index.html')
const ico=await read('favicon.svg')
const favicon=await emit('favicon.svg',ico)
const map=await read('map.css')
const raw=(await read('style.css')).replace("@import url('map.css');",()=>map)
let css=(await transform(raw,{loader:'css',minify:true,target:'es2022'})).code
let inline=css
for(const [key,name] of Object.entries(fonts)){
  const path='fonts/'+key+'.woff2'
  const bytes=await readFile(fontFile(name))
  const version=await emit(path,bytes)
  if(!css.includes(path))throw Error('Unused font '+path)
  css=css.replaceAll(path,()=>version)
  inline=inline.replaceAll(path,()=>uri(bytes,'font/woff2'))
}
const result=await build({entryPoints:['src/main.js'],bundle:true,format:'iife',target:'es2022',
  loader:{'.wasm':'binary'},write:false,minify:true,define:{__DEV__:'false'}})
const code=result.outputFiles[0].text
const init=assets=>'globalThis.__BRUCHWERK_ASSETS__='+JSON.stringify(assets)+';\n'+code
const game=await emit('game.js',init(paths))
const sheet=await emit('style.css',css)
await emit('index.html',html.replace('href="style.css"','href="'+sheet+'"').replace('src="game.js"','src="'+game+'"').replace('href="favicon.svg"','href="'+favicon+'"'))
const offline=html.replace('href="favicon.svg"',()=>'href="'+uri(ico,'image/svg+xml')+'"')
  .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+inline+'</style>')
  .replace('<script src="game.js"></script>',()=>'<script>'+init(data).replace(/<\/script/gi,'<\\/script')+'</script>')
await writeFile('out/Bruchwerk.html',offline)
console.log('out/site',size,'Bytes',game,sheet)
console.log('out/Bruchwerk.html',Buffer.byteLength(offline),'Bytes')
