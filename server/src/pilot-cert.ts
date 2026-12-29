import {spawnSync} from 'node:child_process';
import {randomBytes,X509Certificate} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync,chmodSync} from 'node:fs';
import {join} from 'node:path';

export function provision(folder:string,ip:string){
  const bin=process.env.OPENSSL_BIN||'openssl';
  for(const name of ['android.crt','issuer.enc','server.key','server.crt','server.csr','extensions.cnf']){
    if(existsSync(join(folder,name)))throw Error('Ya hay material TLS. Usá otro perfil para renovar.');
  }
  const pass=randomBytes(48).toString('hex');
  function openssl(...args:string[]){
    const result=spawnSync(bin,args,{cwd:folder,env:{...process.env,PILOT_PASS:pass},encoding:'utf8'});
    if(result.status!==0)throw Error(result.error?.message||result.stderr);
  }
  // One-use signing key, encrypted with a random password kept only for this process.
  openssl('req','-new','-x509','-newkey','rsa:3072','-days','365','-sha256','-subj','/CN=Hormiga beta '+randomBytes(6).toString('hex'),
    '-addext','basicConstraints=critical,CA:TRUE,pathlen:0','-addext','keyUsage=critical,keyCertSign,cRLSign',
    '-keyout','issuer.enc','-passout','env:PILOT_PASS','-out','android.crt');
  openssl('req','-new','-newkey','rsa:2048','-nodes','-subj','/CN=Hormiga beta','-keyout','server.key','-out','server.csr');
  chmodSync(join(folder,'server.key'),0o600);
  writeFileSync(join(folder,'extensions.cnf'),[
    'basicConstraints=critical,CA:FALSE','keyUsage=critical,digitalSignature,keyEncipherment',
    'extendedKeyUsage=serverAuth','subjectAltName=IP:'+ip,
  ].join('\n'),{flag:'wx'});
  openssl('x509','-req','-days','180','-sha256','-in','server.csr','-CA','android.crt','-CAkey','issuer.enc',
    '-passin','env:PILOT_PASS','-set_serial','0x'+randomBytes(16).toString('hex'),'-extfile','extensions.cnf','-out','server.crt');
  openssl('verify','-CAfile','android.crt','-verify_ip',ip,'server.crt');
  console.log('Huella SHA-256 de android.crt',new X509Certificate(readFileSync(join(folder,'android.crt'))).fingerprint256);
}
