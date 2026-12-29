import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import assert from 'node:assert/strict';

test('Activación elimina solo respuestas API del alcance y conserva borradores y recursos compartidos',async()=>{
  const scope='https://example.invalid/hormiga/';
  const urls=[scope+'api/recurring/cashflow?period=2026-12',scope+'api/analytics/spending',scope+'api',
    scope+'apiary/icon.png',scope+'index.html','https://example.invalid/api/other','https://another.invalid/hormiga/api/test'];
  const remaining=new Set(urls);
  const cache={keys:()=>[...remaining].map(url=>({url})),delete:({url}:{url:string})=>remaining.delete(url)};
  let activation:()=>Promise<void>;
  runInNewContext(readFileSync(new URL('../public/purge-api-v2.js',import.meta.url),'utf8'),{
    URL,caches:{keys:()=>['api','otra'],open:()=>cache},
    self:{registration:{scope},addEventListener:(event:string,callback:Function)=>{
      assert.equal(event,'activate');
      activation=()=>new Promise(resolve=>callback({waitUntil:resolve}));
    }},
  });
  await activation!();await activation!();
  assert.deepEqual([...remaining],urls.slice(3));
  const config=readFileSync(new URL('../vite.config.ts',import.meta.url),'utf8');
  assert.match(config,/NetworkOnly/);assert.doesNotMatch(config,/NetworkFirst|CacheFirst|StaleWhileRevalidate/);
});
