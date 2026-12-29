import {sqlite} from '../db/index.js';
import {periodRange,shiftPeriod,todayISO} from '../lib/money.js';
import {installmentForecast} from './installments.js';

export type Planned={id:string;legacy:number;description:string;amountMinor:number;date:string;accountId:string;currency:string;paidByUserId:string|null;categoryId:string|null};
export function plans(home:string,period:string,currency:string,today=todayISO()){
  const {start,end}=periodRange(period);
  const old=sqlite.prepare(`SELECT id,1 legacy,note description,amount_minor amountMinor,date,account_id accountId,
    currency,paid_by_user_id paidByUserId,category_id categoryId FROM transactions t
    WHERE household_id=? AND currency=? AND date BETWEEN ? AND ? AND recurring_rule_id IS NOT NULL
    AND NOT EXISTS(SELECT 1 FROM fixed_payments p WHERE p.household_id=t.household_id AND p.legacy_id=t.id)
    AND NOT EXISTS(SELECT 1 FROM fixed_confirmations f WHERE f.transaction_id=t.id)
    AND NOT EXISTS(SELECT 1 FROM card_movement_links l WHERE l.transaction_id=t.id)`).all(home,currency,start,end) as Planned[];

  const rules=sqlite.prepare(`SELECT id,0 legacy,description,amount_minor amountMinor,
    printf('%s-%02d',?,min(day_of_month,?)) date,account_id accountId,currency,
    paid_by_user_id paidByUserId,category_id categoryId FROM recurring_rules r
    WHERE household_id=? AND active=1 AND currency=?
    AND (? >= ? OR date(created_at/1000,'unixepoch','-3 hours')<=?)
    AND NOT EXISTS(SELECT 1 FROM fixed_payments p WHERE p.household_id=r.household_id AND p.rule_id=r.id AND p.period=?)
    AND NOT EXISTS(SELECT 1 FROM transactions t WHERE t.household_id=r.household_id
      AND t.recurring_rule_id=r.id AND t.date BETWEEN ? AND ?
      AND NOT EXISTS(SELECT 1 FROM fixed_payments p WHERE p.transaction_id=t.id))`)
    .all(period,Number(end.slice(-2)),home,currency,period,today.slice(0,7),end,period,start,end) as Planned[];
  return [...old,...rules].sort((a,b)=>a.date.localeCompare(b.date));
}
export function cashflow(home:string,period:string,currency:string,today=todayISO()){
  const {start,end}=periodRange(period);
  const totals=sqlite.prepare(`SELECT
    coalesce(sum(CASE WHEN type='ingreso' AND date<=? THEN amount_minor END),0) income,
    coalesce(sum(CASE WHEN type='gasto' AND date<=? THEN amount_minor END),0) spent,
    coalesce(sum(CASE WHEN type='gasto' AND date>? THEN amount_minor END),0) scheduled
    FROM confirmed_transactions WHERE household_id=? AND currency=? AND date BETWEEN ? AND ?`)
    .get(today,today,today,home,currency,start,end) as {income:number;spent:number;scheduled:number};
  const cutoff=end<today?end:today;
  // The card purchase affects expenses. Only moving money out of a liquid
  // account affects its balance. Transfers use each leg's native currency.
  const liquid=sqlite.prepare(`WITH wallets AS (
      SELECT id,opening_balance_minor FROM accounts WHERE household_id=? AND currency=? AND archived=0 AND type IN ('efectivo','banco')
    ), ledger AS (
      SELECT * FROM confirmed_transactions WHERE household_id=? AND date<=?
    )
    SELECT coalesce((SELECT sum(opening_balance_minor) FROM wallets),0)
      +coalesce((SELECT sum(CASE WHEN type='ingreso' THEN amount_minor ELSE -amount_minor END)
        FROM ledger WHERE account_id IN (SELECT id FROM wallets) AND currency=?),0)
      +coalesce((SELECT sum(amount_to_minor) FROM ledger
        WHERE type='transferencia' AND to_account_id IN (SELECT id FROM wallets) AND currency_to=?),0) AS available`)
    .get(home,currency,home,cutoff,currency,currency) as {available:number};
  const cards=sqlite.prepare(`SELECT
      coalesce(sum(CASE WHEN t.type='gasto' AND a.type='tarjeta' THEN t.amount_minor END),0) cardSpent,
      coalesce(sum(CASE WHEN t.type='transferencia' AND dst.type='tarjeta' THEN t.amount_minor END),0) debtPaid
    FROM confirmed_transactions t JOIN accounts a ON a.id=t.account_id AND a.household_id=t.household_id
    LEFT JOIN accounts dst ON dst.id=t.to_account_id AND dst.household_id=t.household_id
    WHERE t.household_id=? AND t.currency=? AND t.date BETWEEN ? AND ?`)
    .get(home,currency,start,cutoff) as {cardSpent:number;debtPaid:number};
  const fixed=plans(home,period,currency,today);
  const next=shiftPeriod(today.slice(0,7),-1);
  const installments=installmentForecast(home,next,1).months[0].items.filter(i=>i.currency===currency)
    .reduce((n,r)=>n+r.amountMinor,0);
  const result=totals.income-totals.spent;
  const planned=fixed.reduce((n,p)=>n+p.amountMinor,0);
  if(![...Object.values(totals),...Object.values(cards),result,planned,liquid.available,installments].every(Number.isSafeInteger))
    throw Error('Importe fuera de rango');
  return {...totals,...cards,...liquid,cutoff,currency,result,planned,period,today,fixed,next,installments};
}
