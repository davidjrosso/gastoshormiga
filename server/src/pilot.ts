import {mkdtempSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomInt} from 'node:crypto';

if(!readFileSync(new URL('../../web/dist/index.html',import.meta.url),'utf8').includes('/hormiga/assets/'))
  throw Error('Compilá la web con APP_BASE=hormiga.');
const folder=mkdtempSync(join(tmpdir(),'hormiga-pilot-'));
process.env={
  NODE_ENV:'development',HORMIGA_PILOT:'1',DATABASE_PATH:join(folder,'pilot.sqlite'),
  COOKIE_PATH:'/hormiga',PORT:'0',HOST:'127.0.0.'+randomInt(2,255),
};
globalThis.fetch=async()=>{throw Error('Conexiones salientes desactivadas durante el piloto.');};
console.log('Piloto local · PID '+process.pid);
await import('./index.js');
