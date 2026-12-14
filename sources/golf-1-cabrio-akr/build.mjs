import {build} from 'esbuild';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {strict as assert} from 'node:assert';
const root = fileURLToPath(new URL('.',import.meta.url));
const read = file=>readFileSync(join(root,file),'utf8');
const result=await build({absWorkingDir:root,entryPoints:['view3/controller.js'],bundle:true,minify:true,format:'iife',target:'es2020',legalComments:'inline',write:false});
const license=read('node_modules/three/LICENSE');
const core=['wires','circuits','ui','front','bridge','views'].map(f=>read(f+'.js')).join('\n');
const code="'use strict';\n/*\n"+license+'\n*/\n'+result.outputFiles[0].text.replace(/[ \t]+$/gm,'')+'\n'+core;
const html=read('page.html')
  .replace('</style>',()=>read('front.css')+read('model.css')+'</style>')
  .replace('<!--__MODEL__-->',()=>read('model.html'))
  .replace('/*__JS__*/',()=>code);
assert.equal(html.split('</script>').length,2);
assert(!html.includes('/*__JS__*/'));
assert(!/file:\/\/\/Users|\/var\/folders\/|\bWVWZZZ[A-Z0-9]+|\b\d{2}\.\d{2}\.19\d{2}\b/.test(html));
const target=join(root,'../../public/golf-1-cabrio-akr');
mkdirSync(target,{recursive:true});
writeFileSync(join(target,'index.html'),html);
console.log('Built standalone 2D and 3D wiring plan.');
