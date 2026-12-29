import {spawn,execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {once} from 'node:events';
import {join} from 'node:path';
import {request} from 'node:https';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

const home=mkdtempSync(join(tmpdir(),'beta-check-'));
const root=join(home,'.hormiga-beta');
const env={...process.env,HOME:home,USERPROFILE:home};
const exec=(...args)=>execFileSync(process.execPath,args,{env,encoding:'utf8',windowsHide:true});
assert.equal(exec('-p',"require('node:os').homedir()").trim(),home);
const cli=(...args)=>exec('dist/private.js',...args);
const ip='127.0.0.1';
const member={email:'beta@example.invalid',password:randomUUID(),displayName:'Prueba'};
async function exercise(profile,initial){
  cli('cert',profile,ip);
  const read=name=>readFileSync(join(root,profile,name),'utf8');
  const ca=read('android.crt');
  const child=spawn(process.execPath,['dist/private.js','start',profile],{env,windowsHide:true,stdio:['ignore','pipe','inherit']});
  const exited=once(child,'exit');
  let cookie='';
  function api(path,status,body){
    return new Promise((resolve,reject)=>{
      const req=request({hostname:ip,port:8443,agent:false,ca,path:'/hormiga/api/'+path,method:body?'POST':'GET',
        headers:{cookie,'Content-Type':'application/json'}},res=>{
        let data='';
        res.on('data',x=>data+=x);
        res.on('end',()=>{
          try{
            assert.equal(res.statusCode,status,path);
            const set=res.headers['set-cookie']?.[0];
            if(set){
              assert.match(set,/Secure/i);assert.match(set,/HttpOnly/i);
              cookie=set.split(';')[0];
            }
            resolve(JSON.parse(data));
          }catch(e){reject(e);}
        });
      });
      req.on('error',reject);
      req.setTimeout(10000,()=>req.destroy(Error('Tiempo agotado')));
      req.end(body?JSON.stringify(body):undefined);
    });
  }
  try{
    let ready=false;
    for await(const chunk of child.stdout)if(chunk.toString().includes('Piloto privado')){ready=true;break;}
    assert.equal(ready,true);
    assert.equal(child.exitCode,null);
    await api('accounts',401);
    if(initial){
      await api('auth/register',403,member);
      await api('auth/register',201,{...member,registrationCode:read('registro.txt')});
    }else await api('auth/login',200,member);
    assert.equal((await api('auth/me',200)).user.displayName,member.displayName);
    const cats=await api('categories',200);
    assert.ok(cats.some(c=>c.kind==='ingreso')&&cats.some(c=>c.kind==='gasto'));
    if(initial){
      const accounts=await api('accounts',200);
      assert.deepEqual(accounts.map(a=>a.type),['efectivo','banco','tarjeta','ahorro']);
      assert.ok(accounts.every(a=>a.balanceMinor===0));
      await api('accounts',201,{name:'Tarjeta piloto',type:'tarjeta',currency:'USD'});
    }
    assert.equal((await api('accounts',200)).filter(a=>a.type==='tarjeta').length,2);
    const tx=await api('transactions',200);
    if(initial)assert.deepEqual(tx,[]);
    else {assert.equal(tx.length,1);assert.equal(tx[0].amountMinor,1250);assert.equal(tx[0].effective,true);}
    if(initial){
      const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires'}).format(new Date());
      const period=today.slice(0,7);
      const user=(await api('auth/me',200)).user;
      const account=(await api('accounts',200)).find(a=>a.type==='efectivo'&&a.currency==='ARS');
      await api('recurring',201,{description:'Prueba',amount:'12,50',accountId:account.accountId,dayOfMonth:1});
      const flow=()=>api('recurring/cashflow?period='+period+'&currency=ARS',200);
      const first=await flow();
      assert.equal(first.spent,0);assert.equal(first.fixed.length,1);
      const payload={period,currency:'ARS',stamp:first.fixed[0].stamp,expectedUser:user.id};
      await api('recurring/confirm',200,payload);
      await api('recurring/confirm',409,payload);
      assert.equal((await flow()).spent,1250);
      cli('backup',profile);
    }
  }finally{child.kill();await exited;}
}
cli('init','demo');
await exercise('demo',true);
const backup=readdirSync(root).find(f=>f.endsWith('.backup'));
assert.ok(backup);
cli('restore','copia',backup);
await exercise('copia',false);
console.log('HTTPS, registro, sesión, categorías, cuentas, tarjetas, copia y restauración OK');
