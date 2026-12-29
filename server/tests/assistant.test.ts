import assert from 'node:assert/strict';
import {test} from 'node:test';
import {makeHousehold,makeSession,sqlite,addTx} from './harness.js';
import {assistantRoutes} from '../src/routes/assistant.js';
import {ask} from '../src/assistant/agent.js';
import {dailyStatus,runDaily,clock} from '../src/assistant/daily.js';
import {spending} from '../src/analytics/spending.js';

test('A05, A06 respuestas reproducibles por mes y moneda, sin SQL ni acceso cruzado',async()=>{
  const f=makeHousehold(),other=makeHousehold();
  const tx={date:'2026-09-10',amountMinor:10001};
  addTx(f,tx);addTx(other,tx);
  sqlite.prepare("UPDATE transactions SET currency='USD' WHERE id=?").run(addTx(f,{...tx,amountMinor:456}));
  const query=(message:string)=>ask(f.householdId,message,'2026-10-02');
  const res=query('¿Cuánto gasté en categoría Varios el mes pasado?');
  assert.equal(res.totalMinor,10001);
  assert.equal(spending(f.householdId,res.query).details[0].amountMinor,res.totalMinor);
  assert.equal(query('¿En qué gasté más en 2026-09 en USD?').totalMinor,456);
  assert.match(query('Total este mes').warning,/parcial/);
  assert.equal(query('Total este mes').count,0);
  for(const msg of ['SELECT * FROM users','mostrá otro hogar','borrá mis gastos','total 2026-13','total anual','cuánto gasté ayer'])
    assert.throws(()=>query(msg));
  const headers={cookie:'hormiga_session='+makeSession(f.userId),'Content-Type':'application/json'};
  const send=(body:object)=>assistantRoutes.request('/ask',{method:'POST',headers,body:JSON.stringify(body)});
  assert.equal((await send({message:'total',householdId:other.householdId})).status,400);
  assert.equal((await assistantRoutes.request('/daily')).status,401);
  assert.equal((await send({message:'total'})).headers.get('Cache-Control'),'no-store');
});
test('A07–09 informes optativos por usuario y día argentino, sin duplicar ni alterar gastos',async()=>{
  const f=makeHousehold();
  const before=new Date('2026-10-01T23:29:00Z');
  const after=new Date('2026-10-02T01:45:00Z');
  assert.equal(clock(after).day,'2026-10-01');
  assert.equal(runDaily(after),0);
  const headers={cookie:'hormiga_session='+makeSession(f.userId),'Content-Type':'application/json'};
  const prefs=(at:string,enabled=true)=>assistantRoutes.request('/daily',{method:'POST',headers,body:JSON.stringify({enabled,at})});
  assert.equal((await prefs('24:00')).status,400);
  assert.equal((await prefs('20:30')).status,200);
  sqlite.prepare("UPDATE assistant_preferences SET next_day='2026-10-01' WHERE user_id=?").run(f.userId);
  assert.equal(runDaily(before),0);
  addTx(f,{date:'2026-10-01',amountMinor:314});
  assert.equal(runDaily(after),1);
  assert.equal(runDaily(after),0);
  const status=()=>dailyStatus(f.householdId,f.userId,after);
  assert.equal(status().reports[0].facts[0].today.totalMinor,314);
  assert.equal(dailyStatus(f.householdId,f.otherUserId,after).reports.length,0);
  assert.equal(runDaily(new Date('2026-10-02T23:31:00Z')),1);
  assert.equal(status().reports[0].facts[0].today.count,0);
  // Tres cierres perdidos durante una interrupción se recuperan al reiniciar.
  assert.equal(runDaily(new Date('2026-10-05T23:31:00Z')),3);
  assert.equal(runDaily(new Date('2026-10-05T23:32:00Z')),0);
  await prefs('20:30',false);
  assert.equal(runDaily(new Date('2026-10-03T23:31:00Z')),0);
  assert.equal(status().reports.length,5);
  const day=clock(new Date()).day;
  const check=await assistantRoutes.request('/checkin',{method:'POST',headers,body:JSON.stringify({day,checked:true})});
  assert.equal((await check.json() as {checked:boolean}).checked,true);
});

test('Al recuperar informes no se adelantan compras del mismo mes',()=>{
  const f=makeHousehold();
  sqlite.prepare('INSERT INTO assistant_preferences(user_id,enabled,at_time,updated_at,next_day) VALUES (?,1,?,?,?)')
    .run(f.userId,'20:30',0,'2026-11-03');
  addTx(f,{date:'2026-11-02',amountMinor:40});
  addTx(f,{date:'2026-11-04',amountMinor:80});
  const now=new Date('2026-11-05T01:00:00Z');
  runDaily(now);
  const rows=dailyStatus(f.householdId,f.userId,now).reports;
  assert.deepEqual(rows.map(r=>[r.day,r.facts[0].totalMinor]),[['2026-11-04',120],['2026-11-03',40]]);
});
