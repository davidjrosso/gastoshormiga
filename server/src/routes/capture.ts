import { createHash } from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireAuth, type AppEnv } from '../auth.js';
import { db, sqlite } from '../db/index.js';
import { transactions } from '../db/schema.js';
import { saveExpense, ExpenseError } from '../expenses.js';
import { getRateForDate, householdRateType } from '../fx/rates.js';
import { resolveMerchant } from './transactions.js';

const text = z.string().trim().max(160);
const batch = z.object({
  expectedUser:z.string().optional(),
  operationId:z.string().uuid(),
  drafts:z.array(z.object({
    date:z.string().date(),
    amountMinor:z.number().int().positive().max(Math.floor(Number.MAX_SAFE_INTEGER/10)),
    currency:z.enum(['ARS','USD']),
    accountId:z.string().min(1),
    categoryId:z.string().min(1).nullable(),
    concept:text, merchant:text, recipient:text,
    paidByUserId:z.string().min(1),
  }).strict()).min(1).max(10),
}).strict();

export const captureRoutes = new Hono<AppEnv>();
captureRoutes.use('*',requireAuth);

// Only reviewed UI proposals reach this endpoint. No raw message or AI output is persisted.
captureRoutes.post('/confirm',async c=>{
  c.header('Cache-Control','no-store');
  const input=batch.safeParse(await c.req.json().catch(()=>null));
  if (!input.success) return c.json({error:'Revisá los importes, fechas y cuentas.'},400);
  const {householdId:home,id:user}=c.get('user');
  if(input.data.expectedUser && input.data.expectedUser!==user)
    return c.json({error:'La sesión cambió. Volvé a abrir Hormiga.'},403);
  const {operationId,drafts}=input.data;
  const hash=createHash('sha256').update(JSON.stringify(drafts)).digest('hex');
  try {
    const result=sqlite.transaction(()=>{
      const receipt=sqlite.prepare(`SELECT request_hash,result_json FROM capture_receipts
        WHERE household_id=? AND user_id=? AND operation_id=?`).get(home,user,operationId) as
        {request_hash:string;result_json:string}|undefined;
      if (receipt) return receipt.request_hash===hash ? JSON.parse(receipt.result_json) : null;

      const ids:string[]=[];
      const totals={ARS:0,USD:0};
      const rateType=householdRateType(home);
      for (const d of drafts) {
        if (!sqlite.prepare('SELECT 1 FROM accounts WHERE id=? AND household_id=? AND currency=? AND archived=0')
          .get(d.accountId,home,d.currency)) throw new ExpenseError('Revisá cuenta y moneda.');
        if (!sqlite.prepare('SELECT 1 FROM users WHERE id=? AND household_id=?').get(d.paidByUserId,home))
          throw new ExpenseError('Elegí un pagador del hogar.');
        const row=db.insert(transactions).values({
          householdId:home, type:'gasto', date:d.date, accountId:d.accountId,
          amountMinor:d.amountMinor,currency:d.currency,categoryId:d.categoryId,
          merchantId:resolveMerchant(home,d.merchant),paidByUserId:d.paidByUserId,
          createdByUserId:user,usdRateMinor:getRateForDate(rateType,d.date),
        }).returning().get();
        saveExpense(home,row.id,{
          concept:d.concept,categoryId:d.categoryId,recipient:d.recipient,
          reviewed:!!d.concept,parts:[],quantity:null,unit:'',
        });
        ids.push(row.id);
        totals[d.currency]+=d.amountMinor;
      }
      const response={ids,totals};
      sqlite.prepare('INSERT INTO capture_receipts VALUES (?,?,?,?,?,?)')
        .run(home,user,operationId,hash,JSON.stringify(response),Date.now());
      return response;
    }).immediate();
    if (!result) return c.json({error:'La operación ya fue confirmada con otros datos. Revisá Movimientos.'},409);
    return c.json(result);
  } catch(e) {
    if(e instanceof ExpenseError) return c.json({error:e.message},400);
    throw e;
  }
});
