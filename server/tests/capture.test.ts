import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import Database from 'better-sqlite3';
import { makeHousehold, makeSession, sqlite } from './harness.js';
import { captureRoutes } from '../src/routes/capture.js';
import { runMigrations } from '../src/db/migrate.js';
import { expenseOverview } from '../src/expenses.js';

function setup() {
  const f=makeHousehold();
  const headers={cookie:'hormiga_session='+makeSession(f.userId),'Content-Type':'application/json'};
  const operation=randomUUID();
  const draft={concept:'Café',amountMinor:12345,currency:'ARS',accountId:f.accountId,
    date:'2026-02-03',paidByUserId:f.userId,categoryId:null,recipient:'',merchant:'Local'};
  const send=(drafts:object[],operationId=operation)=>captureRoutes.request('/confirm',
    {method:'POST',headers,body:JSON.stringify({operationId,drafts})});
  const report=()=>expenseOverview(f.householdId,'2026-02','ARS','booked');
  return {send,draft,report,f,operation};
}
test('A03 reintento concurrente devuelve los mismos IDs y otra operación admite gastos iguales',async()=>{
  const {send,draft,report}=setup();
  const [a,b]=await Promise.all([send([draft,draft]),send([draft,draft])]);
  assert.equal(a.status,200);
  assert.deepEqual(await a.json(),await b.json());
  assert.equal(report().count,2);
  assert.equal(report().pending,2);
  assert.equal((await send([draft])).status,409);
  assert.equal((await send([draft],randomUUID())).status,200);
  assert.equal(report().totalMinor,37035);
});
test('A02 lote inválido se revierte completo y admite corrección',async()=>{
  const {send,draft,report}=setup();
  const other=makeHousehold();
  for(const change of [{currency:'USD'},{paidByUserId:other.userId},{categoryId:other.categoryId},
    {accountId:other.accountId},{date:'2026-02-30'},{amountMinor:0.1},{householdId:other.householdId}]){
    assert.equal((await send([draft,{...draft,...change}])).status,400);
    assert.equal(report().count,0);
  }
  assert.equal((await send([draft])).status,200);
});
test('A16 restaurar instantánea sintética v9 y migrar de nuevo conserva originales',()=>{
  const db=new Database(':memory:');
  runMigrations(db);
  db.exec("DROP TABLE fixed_payments; DROP VIEW effective_transactions; DROP VIEW confirmed_transactions; DROP TABLE fixed_confirmations; DROP INDEX tx_match; DROP TABLE statement_sources; DROP TABLE daily_checkins; DROP TABLE daily_digests; DROP TABLE assistant_preferences; DROP TABLE daily_attempts; DROP TABLE card_manual_matches; DROP TABLE assistant_reminders; DROP TABLE capture_receipts; PRAGMA user_version=9; INSERT INTO households(id,name) VALUES('test','Casa')");
  const snapshot=db.serialize();
  const restored=new Database(snapshot);
  try {
    assert.equal(restored.pragma('user_version',{simple:true}),9);
    const before=restored.prepare('SELECT * FROM households').all();
    for(const copy of [db,restored]) {
      assert.deepEqual(runMigrations(copy),{from:9,to:16});
      assert.deepEqual(copy.prepare('SELECT * FROM households').all(),before);
      assert.equal(copy.pragma('integrity_check',{simple:true}),'ok');
      assert.deepEqual(copy.pragma('foreign_key_check'),[]);
    }
  } finally {db.close();restored.close();}
});

test('mismo hogar, sesión distinta y reenvío de un desglose congelado',async()=>{
  const f=makeHousehold(),operationId=randomUUID();
  const extra={concept:'Comida',recipient:'Hogar',categoryId:f.categoryId,unit:'',quantity:null};
  const draft={date:'2026-02-10',currency:'ARS',amountMinor:300,accountId:f.accountId,paidByUserId:f.userId,
    concept:extra.concept,categoryId:f.categoryId,recipient:extra.recipient,merchant:'Local',note:'Prueba',
    expense:{...extra,reviewed:true,parts:[{...extra,amountMinor:100},{...extra,amountMinor:200}]}};
  const send=(user:string,note='Prueba')=>captureRoutes.request('/confirm',{method:'POST',
    headers:{cookie:'hormiga_session='+makeSession(user),'Content-Type':'application/json'},
    body:JSON.stringify({operationId,expectedUser:f.userId,drafts:[{...draft,note}]})});
  assert.equal((await send(f.otherUserId)).status,403);
  const a=await send(f.userId);
  assert.equal(a.status,200);
  assert.deepEqual(await a.json(),await (await send(f.userId)).json());
  assert.equal((await send(f.userId,'distinto')).status,409);
  const report=expenseOverview(f.householdId,'2026-02','ARS','booked');
  assert.equal(report.count,1);assert.equal(report.totalMinor,300);assert.equal(report.items.length,2);
});

test('Un recibo manual de la versión anterior bloquea otra alta con el mismo identificador',async()=>{
  const {f,operation,send,draft,report}=setup();
  sqlite.prepare('INSERT INTO capture_receipts VALUES (?,?,?,?,?,?)')
    .run(f.householdId,f.userId,'manual:'+operation,'legacy','{}',Date.now());
  assert.equal((await send([draft])).status,409);
  assert.equal(report().count,0);
});
