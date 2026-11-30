import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
await mkdir('dist/mathlive-fonts', { recursive: true });
await cp('node_modules/mathlive/fonts', 'dist/mathlive-fonts', { recursive: true });
await mkdir('dist/licenses', { recursive: true });
for (const name of [
  'react',
  'react-dom',
  'three',
  'mathjs',
  'nerdamer',
  'katex',
  'mathlive',
  'zustand',
  'idb-keyval',
  'lucide-react',
  'webm-writer',
]) {
  const dir = `node_modules/${name}`;
  for (const file of await readdir(dir))
    if (/^(licen[cs]e|notice|copying)/i.test(file))
      await cp(`${dir}/${file}`, `dist/licenses/${name}-${file}`, { recursive: true });
  if(name==='webm-writer')await cp(`${dir}/Readme.md`,`dist/licenses/${name}-Readme.md`);
}
const list = [];
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) await walk(path);
    else list.push(path.slice(5));
  }
}
await walk('dist');
const version = createHash('sha256')
  .update(await readFile('dist/index.html'))
  .update(await readFile(new URL(import.meta.url)))
  .digest('hex')
  .slice(0, 16);
await writeFile(
  'dist/sw.js',
  `const CACHE='nexus-${version}';const FILES=${JSON.stringify(list)};self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(p=>new URL(p,self.registration.scope).href))).then(()=>self.skipWaiting())));self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('nexus-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;e.respondWith(caches.match(e.request,{ignoreVary:true}).then(hit=>hit||(e.request.mode==='navigate'?caches.match(new URL('index.html',self.registration.scope).href,{ignoreVary:true}).then(page=>page||fetch(e.request)):fetch(e.request))));});`,
);
console.log(`PWA: ${list.length} local assets, cache nexus-${version}`);
