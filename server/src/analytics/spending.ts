import { z } from 'zod';
import { expenseOverview } from '../expenses.js';
import { todayISO } from '../lib/money.js';

type Item = ReturnType<typeof expenseOverview>['items'][number];
const dimensions = {
  category: (i: Item) => [i.rootId, i.rootName],
  subcategory: (i: Item) => [i.childId, i.childId ? i.categoryName : 'Sin subcategoría'],
  concept: (i: Item) => [i.conceptKey, i.concept],
  merchant: (i: Item) => [i.merchantId, i.merchantName ?? 'Sin comercio'],
  recipient: (i: Item) => [i.recipientKey, i.recipient],
  payer: (i: Item) => [i.paidById, i.paidBy],
} satisfies Record<string, (i:Item)=>[string|null,string]>;

const dimension = z.enum(['category','subcategory','concept','merchant','recipient','payer']);
export const spendingQuery = z.object({
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  currency: z.enum(['ARS','USD']),
  basis: z.enum(['booked','consumed']),
  groupBy: dimension,
  filters: z.array(z.object({field:dimension, key:z.string().nullable()}).strict()).max(6).default([]),
  pending: z.boolean().default(false),
  offset: z.number().int().nonnegative().safe().default(0),
}).strict();

function sum(items: Item[]) {
  let positiveMinor = 0, refundMinor = 0;
  const ids = new Set<string>();
  for (const item of items) {
    if (item.amountMinor > 0) positiveMinor += item.amountMinor;
    else refundMinor -= item.amountMinor;
    ids.add(item.transactionId);
  }
  if (![positiveMinor,refundMinor].every(Number.isSafeInteger)) throw Error('Total fuera de rango');
  return {positiveMinor,refundMinor,totalMinor:positiveMinor-refundMinor,count:ids.size};
}

// Los filtros se aplican a las partes. La paginación nunca divide un movimiento.
export function spending(home:string, query:z.infer<typeof spendingQuery>, today=todayISO()) {
  return groupSpending(expenseOverview(home,query.period,query.currency,query.basis,today),query,today);
}

export function groupSpending(overview:ReturnType<typeof expenseOverview>,query:z.infer<typeof spendingQuery>,today:string) {
  const {period,currency,basis,groupBy,filters,offset} = query;
  const items = overview.items.filter(i => (!query.pending || i.needsReview)
    && filters.every(f=>dimensions[f.field](i)[0]===f.key));
  const groups = new Map<string|null,{name:string; rows:Item[]}>();
  const movements = new Map<string,Item[]>();
  for (const item of items) {
    const [key,name] = dimensions[groupBy](item);
    if (!groups.has(key)) groups.set(key,{name,rows:[]});
    groups.get(key)!.rows.push(item);
    if (!movements.has(item.transactionId)) movements.set(item.transactionId,[]);
    movements.get(item.transactionId)!.push(item);
  }
  const ranking = Array.from(groups,([key,g])=>({key,name:g.name,...sum(g.rows)}))
    .sort((a,b)=>b.totalMinor-a.totalMinor || a.name.localeCompare(b.name,'es') || String(a.key).localeCompare(String(b.key)));
  const ordered = Array.from(movements.values()).sort(([a],[b])=>
    b.date.localeCompare(a.date) || a.transactionId.localeCompare(b.transactionId));
  const details = ordered.slice(offset,offset+50).map(parts=>({
    id:parts[0].transactionId, date:parts[0].date, movementMinor:parts[0].movementMinor,
    amountMinor:sum(parts).totalMinor, parts,
  }));
  return {period,currency,basis,ranking,details,...sum(items),
    today:sum(items.filter(i=>i.date===today)), pending:sum(items.filter(i=>i.needsReview)),
    excludedInstallments:overview.excludedInstallments,
    sources:{
      card:sum(items.filter(i=>i.statementId)).count,
      fixed:sum(items.filter(i=>!i.statementId && i.fixedId)).count,
      manual:sum(items.filter(i=>!i.statementId && !i.fixedId)).count,
    }};
}
