import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeHousehold, makeSession, addTx, sqlite } from './harness.js';
import { dataRoutes } from '../src/routes/data.js';
import { analyticsRoutes } from '../src/routes/analytics.js';
import { spending, spendingQuery } from '../src/analytics/spending.js';
import { saveExpense } from '../src/expenses.js';

const base = {period:'2026-02',currency:'ARS',basis:'booked',groupBy:'category'};
function fixture() {
  const f = makeHousehold();
  const headers = {cookie:'hormiga_session='+makeSession(f.userId),'Content-Type':'application/json'};
  const category = (body:object,id='',method=id?'PATCH':'POST') =>
    dataRoutes.request('/categories'+(id?'/'+id:''),{headers,method,body:JSON.stringify(body)});
  const report = (opts:object={}) => spending(f.householdId,spendingQuery.parse({...base,...opts}),'2026-02-03');
  return {f,headers,category,report};
}
test('dos niveles del mismo hogar, sin ciclos ni borrado del padre',async()=>{
  const {f,category}=fixture();
  const other=makeHousehold();
  const child = await category({name:'Taller',parentId:f.categoryId});
  assert.equal(child.status,201);
  const {id}=await child.json() as {id:string};
  assert.equal((await category({name:'Ajeno',parentId:other.categoryId})).status,400);
  assert.equal((await category({name:'Sueldo',kind:'ingreso',parentId:f.categoryId})).status,400);
  assert.equal((await category({name:'Nieto',parentId:id})).status,400);
  assert.equal((await category({parentId:id},id)).status,400);
  assert.equal((await category({parentId:id},f.categoryId)).status,400);
  assert.equal((await category({},f.categoryId,'DELETE')).status,409);
  assert.equal((await category({archived:true},f.categoryId)).status,409);
  assert.equal((await category({parentId:null},id)).status,200);
});
test('desglose, reintegro, homónimos y monedas concilian con detalle y fuentes',async()=>{
  const {f,category,report}=fixture();
  const create = async()=> (await (await category({name:'Taller',parentId:f.categoryId})).json() as {id:string}).id;
  const a=await create(), b=await create();
  const tx={date:'2026-02-03',amountMinor:10000};
  const id=addTx(f,tx);
  const item={concept:'Repuesto',recipient:'Hogar',quantity:null,unit:'',categoryId:a};
  saveExpense(f.householdId,id,{...item,reviewed:true,parts:[
    {...item,amountMinor:6000},{...item,categoryId:b,amountMinor:4000}]});
  addTx(f,{...tx,amountMinor:-100});
  addTx(f,{...tx,type:'transferencia'});
  addTx(makeHousehold(),tx);
  sqlite.prepare("UPDATE transactions SET currency='USD' WHERE id=?").run(addTx(f,tx));
  const r=report();
  assert.equal(r.totalMinor,9900);
  assert.equal(r.today.count,2);
  assert.equal(r.ranking.length,1);
  assert.equal(r.ranking[0].positiveMinor,10000);
  assert.equal(r.pending.count,1);
  assert.equal(r.sources.manual,2);
  assert.equal(report({currency:'USD'}).totalMinor,10000);
  assert.equal(report({groupBy:'subcategory'}).ranking.length,3);
  const filtered=report({filters:[{field:'category',key:f.categoryId},{field:'subcategory',key:a}]});
  assert.equal(filtered.details[0].movementMinor,10000);
  assert.equal(filtered.details[0].amountMinor,6000);
  assert.equal(filtered.totalMinor,6000);
});
test('páginas estables, instalación vacía y acceso autenticado sin escritura',async()=>{
  const {f,report,headers}=fixture();
  assert.equal(report().count,0);
  for(let i=0;i<51;i++) addTx(f,{date:'2026-02-01',amountMinor:1});
  const before=sqlite.prepare('SELECT total_changes() AS n').get();
  const rows=[...report().details,...report({offset:50}).details];
  assert.equal(new Set(rows.map(r=>r.id)).size,51);
  assert.deepEqual(sqlite.prepare('SELECT total_changes() AS n').get(),before);
  const req=(body:object,auth=true)=>analyticsRoutes.request('/spending',{method:'POST',headers:auth?headers:{},body:JSON.stringify(body)});
  assert.equal((await req(base,false)).status,401);
  assert.equal((await req({...base,householdId:'otro'})).status,400);
  assert.equal((await req({...base,period:'2026-13'})).status,400);
  assert.equal((await req(base)).headers.get('Cache-Control'),'no-store');
});
