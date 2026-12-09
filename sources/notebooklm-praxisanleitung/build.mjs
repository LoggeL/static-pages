import { cp, mkdir } from 'node:fs/promises';

const target = new URL('../../public/notebooklm-praxisanleitung/', import.meta.url);
await mkdir(target, {recursive:true});
await cp(new URL('./site/',import.meta.url), target, {recursive:true});
console.log('Public copy of the NotebookLM guide updated.');
