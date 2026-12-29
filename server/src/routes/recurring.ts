import {referenceError} from '../lib/references.js';
import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireAuth, type AppEnv } from '../auth.js';
import { db,sqlite } from '../db/index.js';
import { recurringRules, transactions } from '../db/schema.js';
import { getRateForDate, householdRateType } from '../fx/rates.js';
import { parseAmountToMinor, todayISO } from '../lib/money.js';

export const recurringRoutes = new Hono<AppEnv>();
recurringRoutes.use('*', requireAuth);

import {cashflow,plans,type Planned} from '../analytics/cashflow.js';
import {importedCandidates} from '../statements/reverse.js';
import {createHash} from 'node:crypto';

const stamp=(p:Planned)=>createHash('sha256').update(JSON.stringify(p)).digest('hex');
const amount=z.union([z.string(),z.number()]).transform((value,ctx)=>{
  try{
    const n=parseAmountToMinor(value);
    if(n>0&&Number.isSafeInteger(n))return n;
  }catch{}
  ctx.addIssue({code:z.ZodIssueCode.custom,message:'Indicá un importe positivo válido.'});
  return z.NEVER;
});
const month=z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/);
recurringRoutes.get('/cashflow',c=>{
  const q=z.object({period:month,currency:z.enum(['ARS','USD'])}).safeParse(c.req.query());
  if(!q.success)return c.json({error:'Mes o moneda inválida.'},400);
  const data=cashflow(c.get('user').householdId,q.data.period,q.data.currency);
  return c.json({...data,fixed:data.fixed.map(p=>({...p,stamp:stamp(p)}))});
});

type Actual={date:string;amountMinor:number;link?:string};
type Candidate={id:string;label:string;allowed:boolean};
class PossibleDuplicate extends Error{
  constructor(public token:string,public candidates:Candidate[]){
    super('Hay gastos parecidos. Elegí el pago existente o confirmá que fue otro.');
  }
}
function checkPayment(home:string,p:Planned,expected:string,today:string,decision?:string,link?:string){
  const card=new Map(importedCandidates(home,p).map(c=>[c.id,c.label]));
  const rows=sqlite.prepare(`SELECT t.id,t.date,t.paid_by_user_id payer,t.note,m.name,
    json_extract(d.data_json,'$.concept') concept,t.recurring_rule_id ruleId,
    EXISTS(SELECT 1 FROM fixed_payments f WHERE f.transaction_id=t.id) settled
    FROM confirmed_transactions t LEFT JOIN merchants m ON m.id=t.merchant_id AND m.household_id=t.household_id
    LEFT JOIN expense_details d ON d.transaction_id=t.id
    WHERE t.household_id=? AND t.type='gasto' AND t.currency=? AND t.account_id=? AND t.amount_minor=?
    ORDER BY t.id`).all(home,p.currency,p.accountId,p.amountMinor) as
    {id:string;date:string;payer:string|null;name:string|null;note:string|null;concept:string|null;ruleId:string|null;settled:number}[];
  const candidates=rows.filter(r=>card.has(r.id)||Math.abs(Date.parse(r.date)-Date.parse(p.date))<=3*86400000)
    .map(r=>({id:r.id,label:card.get(r.id)??[r.date,r.concept,r.name,r.note].filter(Boolean).join(' · '),
      allowed:(card.has(r.id)||r.date<=today)&&!r.ruleId&&!r.settled&&(!p.paidByUserId||!r.payer||p.paidByUserId===r.payer)}));
  const token=createHash('sha256').update(JSON.stringify([home,expected,p,candidates])).digest('hex');
  if((candidates.length||decision||link) && (decision!==token || (link&&!candidates.some(c=>c.allowed&&c.id===link))))
    throw new PossibleDuplicate(token,candidates);
}

export function confirmFixed(home:string,user:string,period:string,currency:string,expected:string,today=todayISO(),decision?:string,actual?:Actual){
  return sqlite.transaction(()=>{
    const plan=plans(home,period,currency,today).find(item=>stamp(item)===expected);
    if(!plan)return false;
    const p={...plan,date:actual?.date??plan.date,amountMinor:actual?.amountMinor??plan.amountMinor};
    if(p.date>today || referenceError(home,p) || !Number.isSafeInteger(p.amountMinor) || p.amountMinor<=0)return false;
    const ruleId=p.legacy?(sqlite.prepare('SELECT recurring_rule_id id FROM transactions WHERE household_id=? AND id=?')
      .get(home,p.id) as {id:string}).id:p.id;
    if(sqlite.prepare('SELECT 1 FROM fixed_payments WHERE household_id=? AND rule_id=? AND period=?').get(home,ruleId,period))return false;
    checkPayment(home,p,expected,today,decision,actual?.link);
    let id=actual?.link??p.id;
    if(!actual?.link&&!p.legacy){
      const rule=db.select().from(recurringRules).where(and(eq(recurringRules.id,p.id),eq(recurringRules.householdId,home))).get();
      if(!rule)return false;
      id=db.insert(transactions).values({
        householdId:home,type:'gasto',date:p.date,accountId:p.accountId,amountMinor:p.amountMinor,
        currency:p.currency,categoryId:p.categoryId,merchantId:rule.merchantId,note:p.description,
        recurringRuleId:p.id,paidByUserId:p.paidByUserId,createdByUserId:user,
        usdRateMinor:getRateForDate(householdRateType(home),p.date),
      }).returning().get().id;
      db.update(recurringRules).set({lastGeneratedPeriod:period}).where(eq(recurringRules.id,p.id)).run();
    }
    if(!actual?.link && p.legacy && (p.date!==plan.date||p.amountMinor!==plan.amountMinor)){
      if(p.amountMinor!==plan.amountMinor && sqlite.prepare("SELECT 1 FROM expense_details WHERE transaction_id=? AND json_array_length(data_json,'$.parts')>0").get(id))return false;
      sqlite.prepare('UPDATE transactions SET date=?,amount_minor=?,usd_rate_minor=?,updated_at=? WHERE id=? AND household_id=?')
        .run(p.date,p.amountMinor,getRateForDate(householdRateType(home),p.date),Date.now(),id,home);
    }
    if(!actual?.link)sqlite.prepare('INSERT INTO fixed_confirmations VALUES(?,?,?)').run(id,user,Date.now());
    sqlite.prepare('INSERT INTO fixed_payments VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run(home,ruleId,period,id,plan.date,plan.amountMinor,p.date,p.amountMinor,plan.legacy?plan.id:null,user,Date.now());
    return true;
  }).immediate();
}
recurringRoutes.post('/confirm',async c=>{
  const user=c.get('user');
  const body=z.object({period:month,currency:z.enum(['ARS','USD']),expectedUser:z.string(),
    actual:z.object({date:z.string().date(),amountMinor:z.number().int().positive().max(Math.floor(Number.MAX_SAFE_INTEGER/10)),
      link:z.string().min(1).optional()}).strict().optional(),
    stamp:z.string().length(64),decision:z.string().length(64).optional()}).strict().safeParse(await c.req.json().catch(()=>null));
  if(!body.success || body.data.expectedUser!==user.id)return c.json({error:'Revisá los datos y la sesión.'},400);
  try{
    const {period,currency,stamp,decision}=body.data;
    if(!confirmFixed(user.householdId,user.id,period,currency,stamp,todayISO(),decision,body.data.actual))
      return c.json({error:'El pago cambió, ya fue registrado o todavía es futuro. Actualizá la vista.'},409);
    return c.json({ok:true});
  }catch(e){
    if(e instanceof PossibleDuplicate)return c.json({error:e.message,token:e.token,matches:e.candidates.map(x=>x.label),candidates:e.candidates},409);
    throw e;
  }
});

recurringRoutes.get('/', (c) => {
  const user = c.get('user');
  return c.json(
    db
      .select()
      .from(recurringRules)
      .where(eq(recurringRules.householdId, user.householdId))
      .all(),
  );
});

recurringRoutes.post('/', async (c) => {
  const user = c.get('user');
  const parsed = z
    .object({
      description: z.string().trim().min(1).max(160),
      amount,
      currency: z.enum(['ARS', 'USD']).default('ARS'),
      accountId: z.string(),
      categoryId: z.string().nullable().optional(),
      dayOfMonth: z.number().int().min(1).max(31).default(1),
      paidByUserId: z.string().nullable().optional(),
    })
    .safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0].message }, 400);

  const problem=referenceError(user.householdId,parsed.data);
  if(problem)return c.json({error:problem},400);
  const row = db
    .insert(recurringRules)
    .values({
      householdId: user.householdId,
      description: parsed.data.description,
      amountMinor: parsed.data.amount,
      currency: parsed.data.currency,
      accountId: parsed.data.accountId,
      categoryId: parsed.data.categoryId ?? null,
      dayOfMonth: parsed.data.dayOfMonth,
      paidByUserId: parsed.data.paidByUserId ?? null,
    })
    .returning()
    .all()[0];

  return c.json(row, 201);
});

recurringRoutes.patch('/:id', async (c) => {
  const user = c.get('user');
  const parsed=z.object({
    description:z.string().trim().min(1).max(160),amount,dayOfMonth:z.number().int().min(1).max(31),
    active:z.boolean(),categoryId:z.string().nullable(),paidByUserId:z.string().nullable(),
  }).partial().strict().safeParse(await c.req.json().catch(()=>null));
  if(!parsed.success)return c.json({error:'Datos del fijo inválidos.'},400);
  const body=parsed.data;
  const current=db.select().from(recurringRules).where(and(eq(recurringRules.id,c.req.param('id')),eq(recurringRules.householdId,user.householdId))).get();
  if(!current)return c.json({error:'No encontrada'},404);
  const problem=referenceError(user.householdId,{...current,categoryId:body.categoryId,paidByUserId:body.paidByUserId});
  if(problem)return c.json({error:problem},400);
  const updates: Record<string, unknown> = {};
  if (body.description != null) updates.description = body.description;
  if (body.amount != null) updates.amountMinor = body.amount;
  if (body.dayOfMonth != null) updates.dayOfMonth = body.dayOfMonth;
  if (body.active != null) updates.active = Boolean(body.active);
  if (body.categoryId !== undefined) updates.categoryId = body.categoryId;
  if (body.paidByUserId !== undefined) updates.paidByUserId = body.paidByUserId;
  if (Object.keys(updates).length === 0) return c.json({ error: 'Nada para actualizar' }, 400);

  const row = db
    .update(recurringRules)
    .set(updates)
    .where(
      and(
        eq(recurringRules.id, c.req.param('id')),
        eq(recurringRules.householdId, user.householdId),
      ),
    )
    .returning()
    .all();
  if (row.length === 0) return c.json({ error: 'No encontrada' }, 404);
  return c.json(row[0]);
});

recurringRoutes.delete('/:id', (c) => {
  const user = c.get('user');
  const deleted = db
    .delete(recurringRules)
    .where(
      and(
        eq(recurringRules.id, c.req.param('id')),
        eq(recurringRules.householdId, user.householdId),
      ),
    )
    .returning()
    .all();
  if (deleted.length === 0) return c.json({ error: 'No encontrada' }, 404);
  return c.json({ ok: true });
});

// Older clients call this route on startup. Never authorize a payment implicitly.
recurringRoutes.post('/generate', c=>c.json({created:0,period:todayISO().slice(0,7)}));
