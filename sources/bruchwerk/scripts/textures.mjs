import sharp from 'sharp'
import { mkdir,writeFile,access } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
const cache=process.env.ASSET_CACHE||'.texture-cache'
import {sources,skies} from './assets.mjs'
await mkdir(cache,{recursive:true})
await mkdir('assets/textures',{recursive:true})
const file=async (name,res,type)=>{
  let dest=join(cache,name+'-'+type+'-'+res+'.jpg')
  try{await access(dest);return dest}catch{}
  const curl=url=>execFileSync('curl',['-A','Bruchwerk / interactive art project','-fsSL','--retry','2',url],{maxBuffer:80000000})
  const meta=JSON.parse(curl('https://api.polyhaven.com/files/'+name))
  const item=type==='tonemapped'?meta[type]:meta[type][res].jpg
  const jpg=curl(item.url)
  if(createHash('md5').update(jpg).digest('hex')!==item.md5)throw Error(name)
  await writeFile(dest,jpg)
  return dest
}
for(const [i,name] of sources.entries()){
  const res=i>=5&&i<=7?'2k':'1k'
  for(const [type,tag] of [['Diffuse','color'],['nor_gl','normal']]){
    const src=await file(name,res,type)
    await sharp(src).resize(1024,1024).webp({quality:type==='Diffuse'?83:77,effort:5}).toFile('assets/textures/'+i+'-'+tag+'.webp')
  }
}
for(const name of skies){
  await sharp(await file(name,'8k','tonemapped')).resize(4096,2048).extract({left:0,top:0,width:4096,height:1140})
    .webp({quality:90}).toFile('assets/textures/'+name+'.webp')
}
