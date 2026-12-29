import {sqlite} from '../db/index.js';
import {periodRange,shiftPeriod,todayISO} from '../lib/money.js';
import {installmentForecast} from './installments.js';

export type Planned={id:string;legacy:number;description:string;amountMinor:number;date:string;accountId:string;currency:string;paidByUserId:string|null;categoryId:string|null};
export function plans(home:string,period:string,currency:string,today=todayISO()){
  const {start,end}=periodRange(period);
  const old=sqlite.prepare(`SELECT id,1 legacy,note description,amount_minor amountMinor,date,account_id accountId,
    currency,paid_by_user_id paidByUserId,category_id categoryId FROM transactions t
    WHERE household_id=? AND currency=? AND date BETWEEN ? AND ? AND recurring_rule_id IS NOT NULL
    AND NOT EXISTS(SELECT 1 FROM fixed_confirmations f WHERE f.transaction_id=t.id)
    AND NOT EXISTS(SELECT 1 FROM card_movement_links l WHERE l.transaction_id=t.id)`).all(home,currency,start,end) as Planned[];
  if(period<today.slice(0,7))return old;
  const rules=sqlite.prepare(`SELECT id,0 legacy,description,amount_minor amountMinor,
    printf('%s-%02d',?,min(day_of_month,?)) date,account_id accountId,currency,
    paid_by_user_id paidByUserId,category_id categoryId FROM recurring_rules r
    WHERE household_id=? AND active=1 AND currency=?
    AND NOT EXISTS(SELECT 1 FROM transactions t WHERE t.household_id=r.household_id
      AND t.recurring_rule_id=r.id AND t.date BETWEEN ? AND ?)`)
    .all(period,Number(end.slice(-2)),home,currency,start,end) as Planned[];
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
  const fixed=plans(home,period,currency,today);
  const next=shiftPeriod(today.slice(0,7),-1);
  const installments=installmentForecast(home,next,1).months[0].items.filter(i=>i.currency===currency)
    .reduce((n,r)=>n+r.amountMinor,0);
  return {...totals,period,today,fixed,next,installments};
}
