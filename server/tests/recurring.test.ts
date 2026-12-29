/**
 * Materialización de los gastos fijos.
 *
 * Los tres casos de acá son regresiones: los dos primeros son bugs que
 * estuvieron en producción, y el tercero es la garantía que los hacía
 * difíciles de ver. Que un fijo se genere "más o menos bien" no alcanza:
 * son la mitad del gasto del mes y nadie los revisa a mano.
 */
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { makeHousehold, setRate, sqlite, thisPeriod, type Fixture } from './harness.js';
import { confirmFixed,recurringRoutes } from '../src/routes/recurring.js';

import {plans} from '../src/analytics/cashflow.js';
import {createHash} from 'node:crypto';
import {periodRange} from '../src/lib/money.js';
import {makeSession} from './harness.js';

function generateRecurring(home:string,period:string,user:string){
  const today=periodRange(thisPeriod()).end;
  const item=plans(home,period,'ARS',today)[0];
  return item?Number(confirmFixed(home,user,period,'ARS',createHash('sha256').update(JSON.stringify(item)).digest('hex'),today)):0;
}
const BLUE = 145_000;    // $1.450 por USD
const OFICIAL = 100_000; // $1.000 por USD

function addRule(f: Fixture, opts: { paidByUserId?: string | null } = {}): string {
  const id = randomUUID();
  sqlite
    .prepare(
      `INSERT INTO recurring_rules
         (id, household_id, description, amount_minor, currency, account_id, day_of_month, active, paid_by_user_id)
       VALUES (?, ?, 'Alquiler', 70000000, 'ARS', ?, 1, 1, ?)`,
    )
    .run(id, f.householdId, f.accountId, opts.paidByUserId ?? null);
  return id;
}

function generatedTx(householdId: string) {
  return sqlite
    .prepare(`SELECT * FROM transactions WHERE household_id = ? AND recurring_rule_id IS NOT NULL`)
    .all(householdId) as Array<{
      usd_rate_minor: number | null;
      paid_by_user_id: string | null;
      created_by_user_id: string | null;
      date: string;
    }>;
}

describe('generateRecurring', () => {
  it('congela la cotización que eligió el hogar, no siempre el blue', () => {
    // El bug: usaba 'blue' hardcodeado. Como los fijos son la mitad del gasto
    // del mes, un hogar configurado en "oficial" veía un total en dólares
    // calculado contra una cotización que nunca eligió.
    const f = makeHousehold('oficial');
    setRate(`${thisPeriod()}-01`, 'blue', BLUE);
    setRate(`${thisPeriod()}-01`, 'oficial', OFICIAL);
    addRule(f);

    generateRecurring(f.householdId, thisPeriod(), f.userId);

    const txs = generatedTx(f.householdId);
    assert.equal(txs.length, 1);
    assert.equal(txs[0].usd_rate_minor, OFICIAL);
  });

  it('sigue funcionando para un hogar en blue', () => {
    const f = makeHousehold('blue');
    setRate(`${thisPeriod()}-01`, 'blue', BLUE);
    addRule(f);

    generateRecurring(f.householdId, thisPeriod(), f.userId);
    assert.equal(generatedTx(f.householdId)[0].usd_rate_minor, BLUE);
  });

  it('atribuye el gasto a quien paga la regla, no a quien abrió la app', () => {
    // El bug: los fijos nacían sin paid_by_user_id, así que alquiler,
    // expensas y prepaga quedaban afuera de "Quién pagó qué".
    const f = makeHousehold();
    addRule(f, { paidByUserId: f.userId });

    // La generación la dispara el OTRO integrante al abrir la app.
    generateRecurring(f.householdId, thisPeriod(), f.otherUserId);

    const tx = generatedTx(f.householdId)[0];
    assert.equal(tx.paid_by_user_id, f.userId, 'paga quien dice la regla');
    assert.equal(tx.created_by_user_id, f.otherUserId, 'lo cargó quien abrió la app');
  });

  it('deja sin atribuir el fijo que sale de la cuenta conjunta', () => {
    // Nullable a propósito: inventar un dueño sería peor que no tenerlo.
    const f = makeHousehold();
    addRule(f, { paidByUserId: null });

    generateRecurring(f.householdId, thisPeriod(), f.userId);
    assert.equal(generatedTx(f.householdId)[0].paid_by_user_id, null);
  });

  it('es idempotente: se dispara al abrir la app, y la app se abre mucho', () => {
    const f = makeHousehold();
    addRule(f);

    assert.equal(generateRecurring(f.householdId, thisPeriod(), f.userId), 1);
    assert.equal(generateRecurring(f.householdId, thisPeriod(), f.userId), 0);
    assert.equal(generateRecurring(f.householdId, thisPeriod(), f.userId), 0);
    assert.equal(generatedTx(f.householdId).length, 1);
  });

  it('no adelanta meses futuros', () => {
    const f = makeHousehold();
    addRule(f);
    const [y, m] = thisPeriod().split('-').map(Number);
    const futuro = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}`;

    assert.equal(generateRecurring(f.householdId, futuro, f.userId), 0);
    assert.equal(generatedTx(f.householdId).length, 0);
  });

  it('ancla al último día del mes la regla que cae el 31', () => {
    const f = makeHousehold();
    const id = randomUUID();
    sqlite
      .prepare(
        `INSERT INTO recurring_rules
           (id, household_id, description, amount_minor, currency, account_id, day_of_month, active)
         VALUES (?, ?, 'Fin de mes', 100000, 'ARS', ?, 31, 1)`,
      )
      .run(id, f.householdId, f.accountId);

    generateRecurring(f.householdId, thisPeriod(), f.userId);

    const { date } = generatedTx(f.householdId)[0];
    const [y, m] = thisPeriod().split('-').map(Number);
    const ultimoDia = new Date(Date.UTC(y, m, 0)).getUTCDate();
    assert.equal(date, `${thisPeriod()}-${String(ultimoDia).padStart(2, '0')}`);
  });
});

import {cashflow} from '../src/analytics/cashflow.js';
import {addTx} from './harness.js';
import {spending,spendingQuery} from '../src/analytics/spending.js';
it('apertura sin altas, confirmación individual y corte de acumulados',async()=>{
    const f=makeHousehold(),home=f.householdId;
    const id=addRule(f);
    sqlite.prepare('UPDATE recurring_rules SET day_of_month=15 WHERE id=?').run(id);
    const headers={cookie:'hormiga_session='+makeSession(f.userId),'Content-Type':'application/json'};
    const res=await recurringRoutes.request('/generate',{method:'POST',headers});
    assert.equal(res.status,200);
    assert.equal(generatedTx(home).length,0);
    const period='2026-11',today='2026-11-09';
    addTx(f,{date:'2026-11-02',amountMinor:200});
    addTx(f,{date:'2026-11-04',amountMinor:700,type:'ingreso'});
    addTx(f,{date:'2026-11-11',amountMinor:500});
    const state=cashflow(home,period,'ARS',today);
    assert.equal(state.income,700);assert.equal(state.spent,200);assert.equal(state.scheduled,500);
    const stamp=createHash('sha256').update(JSON.stringify(state.fixed[0])).digest('hex');
    assert.equal(confirmFixed(home,f.userId,period,'ARS',stamp,today),false);
    assert.equal(confirmFixed(home,f.userId,period,'ARS',stamp,'2026-11-15'),true);
    assert.equal(confirmFixed(home,f.userId,period,'ARS',stamp,'2026-11-15'),false);
    assert.equal(cashflow(home,period,'ARS','2026-11-16').spent,70000700);
    const q=spendingQuery.parse({period,currency:'ARS',basis:'booked',groupBy:'category'});
    assert.equal(spending(home,q,today).totalMinor,200);
    const old=addTx(f,{date:'2026-10-01',amountMinor:3100});
    sqlite.prepare('UPDATE transactions SET recurring_rule_id=? WHERE id=?').run(id,old);
    const prior=cashflow(home,'2026-10','ARS',today);
    assert.equal(prior.spent,0);assert.equal(prior.fixed[0].legacy,1);
    assert.equal(confirmFixed(home,f.userId,'2026-10','ARS',createHash('sha256').update(JSON.stringify(prior.fixed[0])).digest('hex'),today),true);
    assert.equal(cashflow(home,'2026-10','ARS',today).spent,3100);
  });

it('Pago real fuera del mes respeta el período del fijo, el resultado y el próximo vencimiento',()=>{
  const f=makeHousehold(),home=f.householdId;
  const rule=addRule(f);
  sqlite.prepare("UPDATE recurring_rules SET created_at=?, day_of_month=28 WHERE id=?").run(Date.parse('2026-04-01'),rule);
  const today='2026-06-02';
  const planned=plans(home,'2026-05','ARS',today)[0];
  const stamp=createHash('sha256').update(JSON.stringify(planned)).digest('hex');
  const pay=(date:string)=>confirmFixed(home,f.userId,'2026-05','ARS',stamp,today,undefined,{date,amountMinor:4500});
  assert.equal(pay('2026-06-03'),false);
  assert.equal(pay('2026-06-01'),true);
  assert.equal(pay('2026-06-01'),false);
  const may=cashflow(home,'2026-05','ARS',today),june=cashflow(home,'2026-06','ARS',today);
  assert.equal(may.spent,0);assert.equal(may.fixed.length,0);
  assert.equal(june.spent,4500);assert.equal(june.fixed.length,1);assert.equal(june.planned,70000000);
});
it('Un fijo puede usar una compra ya cargada o conservar dos pagos reales',()=>{
  for(const link of [true,false]){
    const f=makeHousehold(),home=f.householdId;
    addRule(f);
    const today='2026-04-10',period='2026-04';
    const planned=plans(home,period,'ARS',today)[0];
    const stamp=createHash('sha256').update(JSON.stringify(planned)).digest('hex');
    const id=addTx(f,{date:today,amountMinor:500});
    const pay=(decision?:string,selected?:string)=>confirmFixed(home,f.userId,period,'ARS',stamp,today,decision,
      {date:today,amountMinor:500,link:selected});
    let token='';
    assert.throws(()=>pay(),(e:any)=>{token=e.token;return e.candidates[0].id===id;});
    assert.throws(()=>pay(token,'otro-hogar'));
    assert.equal(pay(token,link?id:undefined),true);
    assert.equal(cashflow(home,period,'ARS',today).spent,link?500:1000);
    assert.deepEqual(sqlite.prepare('SELECT planned_minor,paid_minor,paid_date FROM fixed_payments WHERE household_id=?').get(home),
      {planned_minor:70000000,paid_minor:500,paid_date:today});
    assert.equal(plans(home,period,'ARS',today).length,0);
  }
});
it('Resultado mensual separado del dinero líquido y pagos de deuda',()=>{
  const f=makeHousehold(),date='2026-04-09',card=randomUUID();
  sqlite.prepare("INSERT INTO accounts(id,household_id,name,type,currency) VALUES (?,?,'Crédito','tarjeta','ARS')").run(card,f.householdId);
  addTx(f,{date:'2026-03-02',amountMinor:5000,type:'ingreso'});
  addTx(f,{date,amountMinor:8000,type:'ingreso'});
  addTx(f,{date,amountMinor:300});
  addTx({...f,accountId:card},{date,amountMinor:2500});
  addTx({...f,accountId:card},{date,amountMinor:-100});
  const transfer=addTx(f,{date,type:'transferencia',amountMinor:700});
  sqlite.prepare("UPDATE transactions SET to_account_id=?,currency_to='ARS',amount_to_minor=700 WHERE id=?").run(card,transfer);
  addTx(f,{date:'2026-04-30',amountMinor:1000});
  const r=cashflow(f.householdId,'2026-04','ARS',date);
  assert.equal(r.result,5300);assert.equal(r.cardSpent,2400);assert.equal(r.debtPaid,700);
  assert.equal(r.available,12000);assert.equal(r.scheduled,1000);
});
