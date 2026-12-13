import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname,resolve,sep} from 'node:path'
import {build} from 'esbuild'
const mime={'.txt':'text/plain; charset=utf-8','.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml','.wasm':'application/wasm'}
const root=resolve(process.env.WEB_ROOT||'.')
import {fonts,fontFile,credits} from './assets.mjs'
createServer(async(req,res)=>{
  let path
  try{path=decodeURIComponent(new URL(req.url,'http://localhost/').pathname.slice(1))}
  catch{res.writeHead(400);res.end('Invalid path');return}
  if(path.endsWith('/')||!path)path+='index.html'
  if(!resolve(root,path).startsWith(root+sep)){res.writeHead(403);res.end();return}
  try{
    let data
    if(!process.env.WEB_ROOT&&path==='game.js')data=(await build({entryPoints:['src/main.js'],bundle:true,format:'iife',loader:{'.wasm':'binary'},write:false,define:{__DEV__:'true'}})).outputFiles[0].contents
    else if(!process.env.WEB_ROOT&&path==='credits.txt')data=await credits()
    else if(!process.env.WEB_ROOT&&path.startsWith('fonts/')){
      const f=fonts[path.split('/')[1].split('.')[0]]
      if(!f)throw Error('Missing font')
      data=await readFile(fontFile(f))
    }
    else data=await readFile(resolve(root,path))
    res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream','Cache-Control':'no-store'})
    res.end(data)
  }catch(e){if(e.code!=='ENOENT')console.error(e.message);res.writeHead(404);res.end('Not found')}
}).listen(+(process.env.PORT||4287),'127.0.0.1',()=>console.log('Bruchwerk / '+(process.env.PORT||4287)))
