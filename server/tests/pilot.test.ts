import assert from 'node:assert/strict';
import {test} from 'node:test';
import {makeHousehold,makeSession,sqlite,thisPeriod,addTx} from './harness.js';
import {dataRoutes} from '../src/routes/data.js';
import {transactionRoutes} from '../src/routes/transactions.js';
import {recurringRoutes} from '../src/routes/recurring.js';
import {cashflow} from '../src/analytics/cashflow.js';
import {todayISO,shiftPeriod} from '../src/lib/money.js';

function setup(){
  const f=makeHousehold();
  const headers={cookie:'hormiga_session='+makeSession(f.userId),'Content-Type':'application/json'};
  const request=(method:string,data?:object)=>({headers,method,body:JSON.stringify(data)});
  const flow=()=>cashflow(f.householdId,thisPeriod(),'ARS');
  return {f,request,flow};
}

test('Saldo inicial con signo sin crear ingresos, aislado y con protección contra escrituras desactualizadas',async()=>{
  const {f,request,flow}=setup();
  const update=(openingBalance:string,expectedOpeningMinor=0)=>dataRoutes.request('/accounts/'+f.accountId,request('PATCH',{openingBalance,expectedOpeningMinor}));
  assert.equal((await update('1.050,25')).status,200);
  assert.equal(flow().available,105025);
  assert.equal(flow().income,0);assert.equal(flow().result,0);
  assert.equal((await update('250')).status,409);
  assert.equal((await update('1.234,567',105025)).status,400);
  assert.equal((await update('-50,01',105025)).status,200);
  assert.equal(flow().available,-5001);
  const other=makeHousehold();
  assert.equal((await dataRoutes.request('/accounts/'+other.accountId,request('PATCH',{openingBalance:'100'}))).status,404);
  assert.equal((await dataRoutes.request('/accounts',request('POST',{name:'Banco',currency:'ARS',type:'banco',openingBalance:'120,35'}))).status,201);
  assert.equal(flow().available,7034);
  assert.equal(sqlite.prepare('SELECT 1 FROM transactions WHERE household_id=?').get(f.householdId),undefined);
});

for(const existing of [false,true])test('Pago fijo, edición atómica y reapertura explícita · vinculado='+existing,async()=>{
  const {f,request,flow}=setup();
  const period=thisPeriod(),date=todayISO();
  const created=await recurringRoutes.request('/',request('POST',{description:'Abono',accountId:f.accountId,amount:'20'}));
  assert.equal(created.status,201);
  const current=async()=>await (await recurringRoutes.request('/cashflow?period='+period+'&currency=ARS',request('GET'))).json() as {fixed:{stamp:string}[]};
  const stamp=(await current()).fixed[0].stamp;
  const link=existing?addTx(f,{amountMinor:2100,date}):undefined;
  const pay=(decision?:string)=>recurringRoutes.request('/confirm',request('POST',{period,expectedUser:f.userId,stamp,currency:'ARS',decision,actual:{amountMinor:2100,date,link}}));
  let res=await pay();
  if(existing){
    assert.equal(res.status,409);
    res=await pay((await res.json() as {token:string}).token);
  }
  assert.equal(res.status,200);
  const read=()=>sqlite.prepare('SELECT transaction_id id,paid_date date,paid_minor amount,period FROM fixed_payments WHERE household_id=?').get(f.householdId) as {id:string;amount:number};
  const {id}=read();
  const route='/'+id;
  const corrected=shiftPeriod(period,1)+'-10';
  assert.equal((await transactionRoutes.request(route,request('PATCH',{date:corrected,amount:'32,25'}))).status,200);
  assert.deepEqual(read(),{id,amount:3225,date:corrected,period});
  assert.equal(flow().fixed.length,0);
  assert.equal((await transactionRoutes.request(route,request('PATCH',{amount:'45',date:'2099-01-01'}))).status,400);
  assert.equal(read().amount,3225);
  assert.equal((await transactionRoutes.request(route,request('DELETE'))).status,409);
  assert.equal((await transactionRoutes.request(route+'?reopenFixed='+period,request('DELETE'))).status,200);
  assert.equal(read(),undefined);
  assert.equal(flow().planned,2000);
  assert.deepEqual(sqlite.pragma('foreign_key_check'),[]);
});
