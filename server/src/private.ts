import {provision} from './pilot-cert.js';
import Database from 'better-sqlite3';
import {randomBytes,X509Certificate} from 'node:crypto';
import {isIPv4} from 'node:net';
import {existsSync,lstatSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {createSecureContext} from 'node:tls';
import {runMigrations} from './db/migrate.js';

const [action,profile,input]=process.argv.slice(2);
let arg:string|undefined=input;
if(!profile || !/^[a-z][a-z0-9-]{0,30}$/.test(profile))throw Error('Indicá un nombre de piloto en minúsculas.');
const root=join(homedir(),'.hormiga-beta');
const folder=join(root,profile);
const file=join(folder,'pilot.sqlite');
const code=join(folder,'registro.txt');
function regular(path:string){
  const stat=lstatSync(path);
  if(!stat.isFile() || stat.nlink!==1)throw Error('El piloto requiere archivos independientes.');
}
function check(db:Database.Database){
  if(db.pragma('integrity_check',{simple:true})!=='ok'||(db.pragma('foreign_key_check') as unknown[]).length)
    throw Error('Falló la comprobación de integridad.');
}
function create(){
  mkdirSync(folder,{mode:0o700});
  writeFileSync(code,randomBytes(24).toString('base64url'),{flag:'wx',mode:0o600});
}
mkdirSync(root,{recursive:true,mode:0o700});
if(lstatSync(root).isSymbolicLink())throw Error('Carpeta enlazada.');
if(action==='init'){
  create();
  const db=new Database(file);
  db.pragma('foreign_keys = ON');
  runMigrations(db);check(db);db.close();
  console.log('Piloto vacío creado en '+folder);
}else if(action==='restore'){
  if(!arg || !/^[a-z][a-z0-9-]{0,30}\.\d+\.backup$/.test(arg))throw Error('Seleccioná un respaldo del piloto.');
  const source=join(root,arg);
  regular(source);
  const db=new Database(source,{readonly:true,fileMustExist:true});
  check(db);
  create();
  await db.backup(file);
  db.close();
  const restored=new Database(file,{fileMustExist:true});
  restored.pragma('foreign_keys=ON');
  runMigrations(restored);
  check(restored);
  restored.close();
  console.log('Restauración independiente verificada en '+folder);
}else{
  if(lstatSync(folder).isSymbolicLink())throw Error('Perfil enlazado.');
  regular(file);
  if(action==='backup'){
    const target=join(root,profile+'.'+Date.now()+'.backup');
    writeFileSync(target,'',{flag:'wx',mode:0o600});
    const db=new Database(file,{readonly:true,fileMustExist:true});
    await db.backup(target);
    db.close();
    const copy=new Database(target,{readonly:true,fileMustExist:true});
    check(copy);copy.close();
    console.log('Respaldo comprobado '+target);
  }else if(action==='start'||action==='cert'){
    if(action==='start'&&!arg){
      const cert=join(folder,'server.crt');
      regular(cert);
      arg=new X509Certificate(readFileSync(cert)).subjectAltName?.match(/^IP Address:([\d.]+)$/)?.[1];
    }
    if(!arg || !isIPv4(arg)||! /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.)/.test(arg))
      throw Error('Indicá una IPv4 privada de la interfaz local.');
    if(action==='cert'){provision(folder,arg);process.exit(0);}
    const cert=join(folder,'server.crt'),key=join(folder,'server.key');
    for(const path of [cert,key,code])regular(path);
    const ca=join(folder,'android.crt');
    regular(ca);
    console.log('Huella SHA-256 de android.crt',new X509Certificate(readFileSync(ca)).fingerprint256);
    const pem=readFileSync(cert);
    const leaf=new X509Certificate(pem);
    if(!leaf.checkIP(arg)||Date.parse(leaf.validTo)<=Date.now()||Date.parse(leaf.validFrom)>Date.now())
      throw Error('Certificado fuera de vigencia o sin la IP indicada.');
    createSecureContext({cert:pem,key:readFileSync(key)});
    const registration=readFileSync(code,'utf8').trim();
    if(registration.length<24)throw Error('Código de registro inválido.');
    if(!readFileSync(new URL('../../web/dist/index.html',import.meta.url),'utf8').includes('/hormiga/assets/'))
      throw Error('Compilá la web con APP_BASE=hormiga.');
    process.env={NODE_ENV:'development',HORMIGA_PILOT:'1',PILOT_CERT:cert,PILOT_KEY:key,
      DATABASE_PATH:file,REGISTRATION_CODE:registration,COOKIE_PATH:'/hormiga',PORT:'8443',HOST:arg};
    globalThis.fetch=async()=>{throw Error('Servicios externos desactivados durante el piloto.');};
    await import('./index.js');
  }else throw Error('Acción inválida.');
}
