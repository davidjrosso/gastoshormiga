import assert from 'node:assert/strict';
import {test} from 'node:test';
import {makeHousehold,sqlite,addTx,makeSession} from './harness.js';
import {saveExpense} from '../src/expenses.js';
import {interpret,periodQuery} from '../src/assistant/provider.js';
import {report} from '../src/assistant/report.js';
import {assistantRoutes} from '../src/routes/assistant.js';
import {dailyStatus} from '../src/assistant/daily.js';

test('El proveedor interpreta intervalos, rechaza cifras inventadas y solo propone cargas',async()=>{
  const today='2026-10-01';
  for(const [message,from,to=today] of [['hoy',today],['ayer','2026-09-30','2026-09-30'],['esta semana','2026-09-28'],
    ['comparar este mes',today],['este trimestre','2026-10-01'],['semestre pasado','2026-01-01','2026-06-30'],
    ['del 2026-01-01 al 2026-02-01','2026-01-01','2026-02-01']]){
    assert.deepEqual(await interpret('gastos personales '+message+' en USD',today),{tool:'period',query:{from,to,currency:'USD',scope:'personal'}});
  }
  await assert.rejects(interpret('gastos del 2026-02-30 al 2026-04-03',today));
  await assert.rejects(interpret('total',today,{interpret:async()=>({tool:'monthly',total:123})}));
  assert.deepEqual(await interpret('Gasté 300 en café',today),{tool:'draft'});
});
test('La comparación requiere cobertura y respalda desvíos con movimientos originales',()=>{
  const f=makeHousehold();
  const purchase=(date:string,amountMinor:number,recipient='Uno')=>{
    const id=addTx(f,{date,amountMinor});
    saveExpense(f.householdId,id,{categoryId:f.categoryId,quantity:null,unit:'',recipient,concept:'Seguro',reviewed:true,parts:[]});
    return id;
  };
  purchase('2026-01-01',100);purchase('2026-02-01',110);purchase('2026-03-01',120);
  const id=purchase('2026-04-01',500);
  purchase('2026-04-01',5000,'Hogar');
  const q=periodQuery.parse({from:'2026-04-01',to:'2026-06-29',currency:'ARS',scope:'personal'});
  const run=(verified:boolean,today='2026-07-01')=>report(f.householdId,'Uno',q,today,verified);
  assert.equal(run(false).previous,null);
  assert.equal(run(true,q.to).previous,null);
  const r=run(true);
  assert.equal(r.total,500);assert.equal(r.previous,330);
  assert.equal(r.categories[0].delta,170);
  assert.equal(r.categories[0].current[0].id,id);
  assert.deepEqual(r.signals.map(s=>s.median),[null,110]);
  assert.equal(report(f.householdId,'Uno',{...q,scope:'home'},'2026-07-01').total,5000);
  assert.equal(report(makeHousehold().householdId,'Uno',{...q,scope:'all'},'2026-07-01').total,0);
  addTx(f,{date:'2026-04-02',amountMinor:10});
  assert.equal(run(true).previous,null);
});
test('Recordatorio local voluntario y herramientas limitadas a la sesión',async()=>{
  const f=makeHousehold();
  const headers={cookie:'hormiga_session='+makeSession(f.userId),'Content-Type':'application/json'};
  const send=(path:string,body:object)=>assistantRoutes.request(path,{method:'POST',headers,body:JSON.stringify(body)});
  assert.equal((await send('/report',{householdId:'other'})).status,400);
  assert.equal((await send('/reminder',{at:'21:00'})).status,200);
  const status=(time:string)=>dailyStatus(f.householdId,f.userId,new Date('2026-10-02T'+time+':00Z'));
  assert.equal(status('00:01').notice?.day,'2026-10-01');
  assert.equal(status('04:01').notice,null);
  sqlite.prepare('INSERT INTO daily_checkins VALUES (?,?)').run(f.userId,'2026-10-01');
  assert.equal(status('00:01').notice,null);
});

test('Distintas cuentas o ventanas abiertas impiden atribuir aumentos',()=>{
  const f=makeHousehold();
  addTx(f,{date:'2026-08-11',amountMinor:100});
  const id=addTx(f,{date:'2026-08-12',amountMinor:200});
  const q=periodQuery.parse({from:'2026-08-12',to:'2026-08-12',currency:'ARS',scope:'all'});
  const run=()=>report(f.householdId,'Uno',q,'2026-08-13',true);
  assert.equal(run().previous,100);
  sqlite.prepare("INSERT INTO accounts (id,household_id,name,type,currency) VALUES (?,?,'Caja 2','efectivo','ARS')").run(id,f.householdId);
  sqlite.prepare('UPDATE transactions SET account_id=? WHERE id=?').run(id,id);
  assert.equal(run().previous,null);
  assert.equal(run().categories[0].delta,null);
  assert.throws(()=>report(f.householdId,'Uno',q,'2026-08-11',true));
});
