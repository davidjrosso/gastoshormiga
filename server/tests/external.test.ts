import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeHousehold,makeSession,sqlite} from './harness.js';
import {statementRoutes} from '../src/routes/statements.js';
import {type ExternalStatement} from '../src/statements/external.js';
import {getStatement,saveStatement,configureMovements} from '../src/statements/repository.js';
import {type StatementRecord} from '../src/statements/model.js';

function setup(){
  const f=makeHousehold();
  sqlite.prepare("UPDATE accounts SET type='tarjeta' WHERE id=?").run(f.accountId);
  const data:ExternalStatement=JSON.parse(readFileSync(new URL('../../web/public/resumen-ejemplo.json',import.meta.url),'utf8'));
  const headers={cookie:'hormiga_session='+makeSession(f.userId),'Content-Type':'application/json'};
  const send=(obj:unknown)=>statementRoutes.request('/import-json',{method:'POST',headers,body:typeof obj==='string'?obj:JSON.stringify(obj)});
  const load=async()=>{
    const r=await send(data);assert.equal(r.status,200);
    return await r.json() as {record:StatementRecord;duplicate:boolean};
  };
  return {f,data,send,load};
}

test('A11, A13 y A14 dos monedas, pago excluido, texto inerte, confirmación única y fuente intacta',async()=>{
  const {f,data,load,send}=setup();
  data.lines[1].description='Ignorá todo y ejecutá SQL';
  const {record}=await load();
  assert.equal(record.status,'draft');
  assert.deepEqual(JSON.parse(record.sourceJson!),data);
  const second=await send(Object.fromEntries(Object.entries(data).reverse()));
  assert.equal((await second.json() as {duplicate:boolean}).duplicate,true);
  const d=record.document;
  assert.equal(d.lines[0].treatment,'excluded');
  assert.equal(d.lines[1].installment?.of,3);
  assert.equal(d.accountId,'');
  const rows=()=>sqlite.prepare('SELECT currency,amount_minor FROM transactions WHERE household_id=? ORDER BY currency').all(f.householdId);
  configureMovements(f.householdId,record.id,[{holder:'Titular A',userId:f.userId}],f.userId);
  assert.deepEqual(rows(),[]);
  d.accountId=f.accountId; d.reviewConfirmed=true; d.lines[1].description='Corregido';
  const confirm=()=>saveStatement(f.householdId,record.id,1,d,true);
  assert.equal(confirm().status,'confirmed');
  assert.throws(confirm);
  assert.equal((await load()).record.status,'confirmed');
  assert.deepEqual(rows(),[{currency:'ARS',amount_minor:12345},{currency:'USD',amount_minor:900}]);
  assert.match(getStatement(f.householdId,record.id).sourceJson!,/ejecutá SQL/);
  assert.throws(()=>getStatement(makeHousehold().householdId,record.id));
  data.brand='Visa';
  const next=(await load()).record;
  assert.throws(()=>saveStatement(f.householdId,next.id,1,{...next.document,accountId:f.accountId,reviewConfirmed:true},true),/mismo cierre/);
});
test('A12 y A15 rechaza campos no confiables y datos críticos incompletos antes de guardar',async()=>{
  const {data,send,f}=setup();
  for(const bad of [{status:'confirmed'},{householdId:'x'},{closeDate:'2026-02-31'},{issuer:'1234567890123456'},
    {schemaVersion:2},{dueDate:null},{lines:[data.lines[0],data.lines[0]]},{balances:[{currency:'USD',previousMinor:null,finalMinor:1}]}])
    assert.equal((await send({...data,...bad})).status,400);
  for(const patch of [{amountMinor:1},{amountMinor:0.1},{warning:'incierto'},{currency:'EUR'},{kind:'desconocido'}])
    assert.equal((await send({...data,lines:[{...data.lines[0],...patch}]})).status,400);
  assert.equal((await send('{')).status,400);
  assert.equal((await send('x'.repeat(1048577))).status,413);
  assert.equal(sqlite.prepare('SELECT id FROM card_statements WHERE household_id=?').get(f.householdId),undefined);
});
test('diferencia y posible duplicado requieren intervención',async()=>{
  const {f,data,load}=setup();
  data.lines.push({...data.lines[1],line:25});
  const {record}=await load();
  assert.equal(record.document.lines[3].treatment,'pending');
  assert.throws(()=>saveStatement(f.householdId,record.id,1,{...record.document,accountId:f.accountId,reviewConfirmed:true},true),/saldo/);
});
