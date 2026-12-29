import {referenceError} from '../lib/references.js';
import { createHash } from 'node:crypto';
import { and, desc, eq, gte, isNull, lte, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireAuth, type AppEnv } from '../auth.js';
import { db, sqlite } from '../db/index.js';
import { accounts, categories, merchants, transactions } from '../db/schema.js';
import { getRateForDate, householdRateType } from '../fx/rates.js';
import { normalizeMerchantName, parseAmountToMinor, periodRange, todayISO } from '../lib/money.js';
import { assignEvent, EventError, installmentEventKeys, setTransactionEvent, validateEvent } from '../events.js';

import { expenseSchema, expenseDetails, saveExpense, validateExpense, ExpenseError } from '../expenses.js';

export const transactionRoutes = new Hono<AppEnv>();
transactionRoutes.use('*', requireAuth);

/** Busca el comercio por nombre normalizado, o lo crea. */
export function resolveMerchant(householdId: string, name: string | undefined | null): string | null {
  if (!name || !name.trim()) return null;
  const normalized = normalizeMerchantName(name);
  if (!normalized) return null;

  const found = db
    .select()
    .from(merchants)
    .where(and(eq(merchants.householdId, householdId), eq(merchants.normalizedName, normalized)))
    .limit(1)
    .all();
  if (found.length > 0) return found[0].id;

  return db
    .insert(merchants)
    .values({ householdId, name: name.trim(), normalizedName: normalized })
    .returning()
    .all()[0].id;
}

import {checkImported,ImportedMatch} from '../statements/reverse.js';
const createSchema = z.object({
  decision:z.string().length(64).optional(),
  operationId:z.string().uuid().optional(),
  expectedUser:z.string().optional(),
  expense: expenseSchema.optional(),
  type: z.enum(['gasto', 'ingreso', 'transferencia']),
  amount: z.union([z.string(), z.number()]),
  currency: z.enum(['ARS', 'USD']).default('ARS'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  accountId: z.string(),
  categoryId: z.string().nullable().optional(),
  eventId: z.string().min(1).nullable().optional(),
  merchantName: z.string().nullable().optional(),
  note: z.string().nullable().optional(),
  paidByUserId: z.string().nullable().optional(),
  // Solo transferencias
  toAccountId: z.string().nullable().optional(),
  amountTo: z.union([z.string(), z.number()]).nullable().optional(),
  currencyTo: z.enum(['ARS', 'USD']).nullable().optional(),
});

transactionRoutes.post('/', async (c) => {
  const user = c.get('user');
  const parsed = createSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0].message }, 400);
  const d = parsed.data;

  if(d.expectedUser && d.expectedUser!==user.id)
    return c.json({error:'La sesión cambió. Volvé a abrir Hormiga.'},403);
  const problem=referenceError(user.householdId,d);
  if(problem)return c.json({error:problem},400);
  if (d.eventId && d.type !== 'gasto') return c.json({ error: 'Los eventos se asignan a gastos.' }, 400);
  try { validateEvent(user.householdId, d.eventId ?? null); }
  catch (error) { if (error instanceof EventError || error instanceof ExpenseError) return c.json({ error: error.message }, 400); throw error; }

  let amountMinor: number;
  try {
    amountMinor = Math.abs(parseAmountToMinor(d.amount));
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
  if (amountMinor === 0) return c.json({ error: 'El monto no puede ser cero' }, 400);

  if (d.expense) {
    if (d.type !== 'gasto') return c.json({error:'Los conceptos se asignan a gastos.'},400);
    try { validateExpense(user.householdId,d.expense,amountMinor); }
    catch(e) { if(e instanceof ExpenseError) return c.json({error:e.message},400); throw e; }
  }

  // La cuenta tiene que ser de este hogar. Sin esto, alguien con sesión válida
  // podría escribir movimientos en el hogar de otro pasando un id ajeno.
  const account = db
    .select()
    .from(accounts)
    .where(and(eq(accounts.id, d.accountId), eq(accounts.householdId, user.householdId)))
    .limit(1)
    .all();
  if (account.length === 0) return c.json({ error: 'Cuenta inexistente' }, 400);

  const date = d.date ?? todayISO();

  let toAccountId: string | null = null;
  let amountToMinor: number | null = null;
  let currencyTo: string | null = null;

  if (d.type === 'transferencia') {
    if (!d.toAccountId) return c.json({ error: 'Falta la cuenta de destino' }, 400);
    if (d.toAccountId === d.accountId) {
      return c.json({ error: 'El origen y el destino no pueden ser la misma cuenta' }, 400);
    }
    const dest = db
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, d.toAccountId), eq(accounts.householdId, user.householdId)))
      .limit(1)
      .all();
    if (dest.length === 0) return c.json({ error: 'Cuenta de destino inexistente' }, 400);

    toAccountId = d.toAccountId;
    currencyTo = d.currencyTo ?? dest[0].currency;
    if(dest[0].archived || dest[0].currency!==currencyTo)return c.json({error:'Cuenta o moneda de destino inválida.'},400);
    // Si no aclaran cuánto llega, asumimos misma moneda y mismo monto.
    amountToMinor = d.amountTo != null
      ? Math.abs(parseAmountToMinor(d.amountTo))
      : amountMinor;

    if (currencyTo !== d.currency && d.amountTo == null) {
      return c.json(
        { error: 'En un cambio de moneda hay que indicar cuánto llega a destino' },
        400,
      );
    }
  }

  const rateType = householdRateType(user.householdId);
  const usdRateMinor = getRateForDate(rateType, date);

  const op=d.operationId ? 'manual:'+d.operationId : null;
  const hash=createHash('sha256').update(JSON.stringify(d)).digest('hex');
  try {
  const row = sqlite.transaction(() => {
  if(op){
    if(sqlite.prepare('SELECT 1 FROM capture_receipts WHERE household_id=? AND user_id=? AND operation_id=?')
      .get(user.householdId,user.id,d.operationId))return null;
    const receipt=sqlite.prepare('SELECT request_hash,result_json FROM capture_receipts WHERE household_id=? AND user_id=? AND operation_id=?')
      .get(user.householdId,user.id,op) as {request_hash:string;result_json:string}|undefined;
    if(receipt){
      if(receipt.request_hash!==hash) return null;
      return db.select().from(transactions).where(and(eq(transactions.id,JSON.parse(receipt.result_json).id),
        eq(transactions.householdId,user.householdId))).get() ?? null;
    }
  }
  if(d.type==='gasto')checkImported(user.householdId,{accountId:d.accountId,currency:d.currency,amountMinor,date},d.decision);
  const created = db
    .insert(transactions)
    .values({
      householdId: user.householdId,
      type: d.type,
      date,
      accountId: d.accountId,
      amountMinor,
      currency: d.currency,
      toAccountId,
      amountToMinor,
      currencyTo,
      categoryId: d.type === 'transferencia' ? null : d.categoryId ?? null,
      merchantId: resolveMerchant(user.householdId, d.merchantName),
      note: d.note ?? null,
      paidByUserId: d.paidByUserId ?? user.id,
      createdByUserId: user.id,
      usdRateMinor,
    })
    .returning()
    .all()[0];
  if (d.eventId) setTransactionEvent(created.id, d.eventId);
  if (d.expense) saveExpense(user.householdId,created.id,d.expense);
  if(op) sqlite.prepare('INSERT INTO capture_receipts VALUES (?,?,?,?,?,?)')
    .run(user.householdId,user.id,op,hash,JSON.stringify({id:created.id}),Date.now());
  return created;
  }).immediate();
  if(!row) return c.json({error:'La operación ya se procesó. Revisá Movimientos.'},409);

  return c.json(row, 201);
  }catch(e){
    if(e instanceof ImportedMatch)return c.json({error:e.message,token:e.token,matches:e.matches},409);
    throw e;
  }
});

transactionRoutes.get('/', (c) => {
  const user = c.get('user');
  const period = c.req.query('period');
  const type = c.req.query('type');
  const limit = Math.min(Number(c.req.query('limit') ?? 200), 1000);
  const offset = Number(c.req.query('offset') ?? 0);
  if (!Number.isSafeInteger(offset) || offset < 0) {
    return c.json({ error: 'Desplazamiento inválido' }, 400);
  }

  const conditions = [eq(transactions.householdId, user.householdId)];
  const requestedId = c.req.query('id');
  if (requestedId) conditions.push(eq(transactions.id,requestedId));
  if (period && /^\d{4}-\d{2}$/.test(period)) {
    const { start, end } = periodRange(period);
    conditions.push(gte(transactions.date, start), lte(transactions.date, end));
  }
  if (type && ['gasto', 'ingreso', 'transferencia'].includes(type)) {
    conditions.push(eq(transactions.type, type));
  }

  // Filtro por quién puso la plata. No valido que el id sea de un integrante
  // del hogar porque igual se cruza con household_id: un id ajeno simplemente
  // no devuelve nada.
  const paidBy = c.req.query('paidBy');
  if (paidBy) conditions.push(eq(transactions.paidByUserId, paidBy));
  const categoryId = c.req.query('categoryId');
  if (categoryId !== undefined) {
    conditions.push(categoryId === ''
      ? isNull(transactions.categoryId)
      : eq(transactions.categoryId, categoryId));
  }
  const eventId = c.req.query('eventId');
  if (eventId !== undefined) conditions.push(eventId === ''
    ? sql`NOT EXISTS (SELECT 1 FROM event_transactions WHERE transaction_id=${transactions.id})`
    : sql`EXISTS (SELECT 1 FROM event_transactions et JOIN events e ON e.id=et.event_id WHERE et.transaction_id=${transactions.id} AND e.id=${eventId} AND e.household_id=${user.householdId})`);

  const rows = db
    .select({
      tx: transactions,
      fixedPeriod:sql<string|null>`(SELECT period FROM fixed_payments WHERE transaction_id=${transactions.id})`,
      effective:sql<number>`EXISTS(SELECT 1 FROM effective_transactions x WHERE x.id=${transactions.id})`,
      categoryName: categories.name,
      categoryColor: categories.color,
      categoryIcon: categories.icon,
      merchantName: merchants.name,
      accountName: accounts.name,
      statementId: sql<string | null>`(SELECT statement_id FROM card_movement_links WHERE transaction_id = ${transactions.id})`,
      eventId: sql<string | null>`(SELECT e.id FROM event_transactions et JOIN events e ON e.id=et.event_id WHERE et.transaction_id=${transactions.id} AND e.household_id=${user.householdId})`,
      eventName: sql<string | null>`(SELECT e.name FROM event_transactions et JOIN events e ON e.id=et.event_id WHERE et.transaction_id=${transactions.id} AND e.household_id=${user.householdId})`,
    })
    .from(transactions)
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .leftJoin(merchants, eq(merchants.id, transactions.merchantId))
    .leftJoin(accounts, eq(accounts.id, transactions.accountId))
    .where(and(...conditions))
    .orderBy(desc(transactions.date), desc(transactions.createdAt), desc(transactions.id))
    .limit(limit)
    .offset(offset)
    .all();

  const keys = installmentEventKeys(user.householdId);
  return c.json(
    rows.map((r) => {
      const expense=r.tx.type==='gasto'?expenseDetails(r.tx.id,r.tx.categoryId,r.categoryName,r.merchantName):null;
      const displayCategory=expense?.categoryId?(sqlite.prepare('SELECT name FROM categories WHERE id=? AND household_id=?').get(expense.categoryId,user.householdId) as {name:string}|undefined)?.name:null;
      return ({
      ...r.tx,fixedPeriod:r.fixedPeriod,effective:!!r.effective,
      expense,
      categoryName: expense ? (expense.parts.length ? 'Compra desglosada' : displayCategory ?? 'Sin categoría') : r.categoryName,
      categoryColor: r.categoryColor,
      categoryIcon: r.categoryIcon,
      merchantName: r.merchantName,
      accountName: r.accountName,
      statementId: r.statementId,
      eventId: r.eventId,
      eventName: r.eventName,
      canApplyEventToPurchase: !!keys.get(r.tx.id),
    }); }),
  );
});

/**
 * Campos editables de un movimiento.
 *
 * A propósito NO se puede cambiar el `type` ni la cuenta: pasar un gasto a
 * transferencia implica validar cuenta destino, monto recibido y moneda, y
 * media edición mal hecha deja una transferencia sin destino, que rompe los
 * saldos en silencio. Para eso está borrar y volver a cargar.
 */
const updateSchema = z.object({
  eventId: z.string().min(1).nullable().optional(),
  eventAllInstallments: z.boolean().optional(),
  expense: expenseSchema.optional(),
  conceptAllInstallments: z.boolean().optional(),
  amount: z.union([z.string(), z.number()]).optional(),
  date: z.string().date('Fecha inválida').optional(),
  categoryId: z.string().nullable().optional(),
  merchantName: z.string().nullable().optional(),
  note: z.string().nullable().optional(),
  paidByUserId: z.string().nullable().optional(),
});

transactionRoutes.patch('/:id', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const parsed = updateSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0].message }, 400);
  const d = parsed.data;

  const existing = db
    .select()
    .from(transactions)
    .where(and(eq(transactions.id, id), eq(transactions.householdId, user.householdId)))
    .limit(1)
    .all();
  if (existing.length === 0) return c.json({ error: 'No encontrado' }, 404);
  const problem=referenceError(user.householdId,{...d,type:existing[0].type});
  if(problem)return c.json({error:problem},400);
  if (d.eventAllInstallments && d.eventId === undefined) return c.json({ error: 'Falta el evento a aplicar a las cuotas.' }, 400);
  if (d.eventId !== undefined) {
    if (existing[0].type !== 'gasto') return c.json({ error: 'Los eventos se asignan a gastos.' }, 400);
    const current = sqlite.prepare('SELECT event_id FROM event_transactions WHERE transaction_id=?').get(id) as { event_id: string } | undefined;
    try { validateEvent(user.householdId, d.eventId, current?.event_id); }
    catch (error) { if (error instanceof EventError || error instanceof ExpenseError) return c.json({ error: error.message }, 400); throw error; }
  }
  const linked = sqlite.prepare('SELECT 1 FROM card_movement_links WHERE transaction_id = ?').get(id);
  if (linked && (d.amount !== undefined || d.date !== undefined || d.paidByUserId !== undefined))
    return c.json({ error: 'El importe, la fecha y la persona estan vinculados al resumen de tarjeta. Solo puedes cambiar categoria, evento, comercio y nota.' }, 409);

  if (d.conceptAllInstallments && !d.expense) return c.json({error:'Falta el concepto a aplicar.'},400);
  const updates: Record<string, unknown> = { updatedAt: new Date() };

  if (d.amount != null) {
    let amountMinor: number;
    try {
      amountMinor = Math.abs(parseAmountToMinor(d.amount));
    } catch (err) {
      return c.json({ error: (err as Error).message }, 400);
    }
    if (amountMinor === 0) return c.json({ error: 'El monto no puede ser cero' }, 400);
    updates.amountMinor = amountMinor;
  }

  if (d.date && d.date !== existing[0].date) {
    updates.date = d.date;
    // Recongelamos la cotización al día corregido. Si no, un movimiento que se
    // cargó con fecha equivocada queda valuado en USD contra el dólar de otro
    // día, y toda la comparación entre meses —que es el punto de guardar la
    // cotización— pasa a apoyarse en un dato que sabemos falso.
    //
    // Pero solo si conseguimos una: sin internet la tabla de cotizaciones
    // puede estar vacía, y pisar con null una cotización que ya teníamos
    // deja el movimiento sin valuar a cambio de nada. Preferimos una
    // cotización de un día cercano antes que ninguna.
    const rate = getRateForDate(householdRateType(user.householdId), d.date);
    if (rate !== null) updates.usdRateMinor = rate;
  }

  if (d.categoryId !== undefined) updates.categoryId = d.categoryId;
  if (d.note !== undefined) updates.note = d.note;
  if (d.paidByUserId !== undefined) updates.paidByUserId = d.paidByUserId;

  try {
    const row = sqlite.transaction(() => {
      const payment=sqlite.prepare('SELECT period FROM fixed_payments WHERE household_id=? AND transaction_id=?').get(user.householdId,id);
      if(payment){
        if(d.date && d.date>todayISO())throw new ExpenseError('Un pago confirmado no puede quedar en el futuro.');
        if(d.paidByUserId!==undefined && d.paidByUserId!==existing[0].paidByUserId)
          throw new ExpenseError('El pagador está vinculado al fijo.');
        if(updates.amountMinor!==undefined&&!Number.isSafeInteger(updates.amountMinor))throw new ExpenseError('Importe inválido.');
        sqlite.prepare('UPDATE fixed_payments SET paid_date=coalesce(?,paid_date),paid_minor=coalesce(?,paid_minor) WHERE household_id=? AND transaction_id=?')
          .run(updates.date??null,updates.amountMinor??null,user.householdId,id);
      }
      if (d.eventId !== undefined) {
        if (d.eventAllInstallments) assignEvent(user.householdId, [id], d.eventId, true);
        else setTransactionEvent(id, d.eventId);
      }
      if (d.merchantName !== undefined) updates.merchantId = resolveMerchant(user.householdId, d.merchantName);
      const row = db.update(transactions).set(updates).where(eq(transactions.id, id)).returning().all()[0];
      if (d.expense) saveExpense(user.householdId,id,d.expense,d.conceptAllInstallments);
      else if (row.type === 'gasto') {
        const stored = sqlite.prepare('SELECT data_json FROM expense_details WHERE transaction_id=?').get(id) as {data_json:string}|undefined;
        if (stored) { const details=expenseSchema.parse(JSON.parse(stored.data_json));
          if(d.categoryId !== undefined) details.categoryId=d.categoryId;
          saveExpense(user.householdId,id,details);
        }
      }
      return row;
    }).immediate();
    return c.json(row);
  } catch (error) { if (error instanceof EventError || error instanceof ExpenseError) return c.json({ error: error.message }, 400); throw error; }
});

transactionRoutes.delete('/:id', (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  if (sqlite.prepare(`SELECT 1 FROM card_movement_links l JOIN transactions t ON t.id = l.transaction_id
    WHERE t.id = ? AND t.household_id = ?`).get(id, user.householdId))
    return c.json({ error: 'Este movimiento esta vinculado a un resumen confirmado y no se puede borrar por separado.' }, 409);
  return sqlite.transaction(()=>{
  const payment=sqlite.prepare('SELECT period,rule_id FROM fixed_payments WHERE household_id=? AND transaction_id=?')
    .get(user.householdId,id) as {period:string;rule_id:string}|undefined;
  if((payment?.period??'')!==(c.req.query('reopenFixed')??''))
    return c.json({error:'El vínculo cambió. Actualizá y confirmá la reapertura del fijo.'},409);
  if(payment && !sqlite.prepare('SELECT 1 FROM recurring_rules WHERE id=? AND household_id=? AND active=1').get(payment.rule_id,user.householdId))
    return c.json({error:'No se puede reabrir un fijo inactivo o eliminado.'},409);
  if(sqlite.prepare('SELECT 1 FROM fixed_payments WHERE household_id=? AND legacy_id=? AND transaction_id<>?').get(user.householdId,id,id))
    return c.json({error:'El registro original respalda un pago vinculado.'},409);
  const deleted = db
    .delete(transactions)
    .where(and(eq(transactions.id, id), eq(transactions.householdId, user.householdId)))
    .returning()
    .all();
  if (deleted.length === 0) return c.json({ error: 'No encontrado' }, 404);
  if(payment)sqlite.prepare('UPDATE recurring_rules SET last_generated_period=(SELECT max(period) FROM fixed_payments WHERE household_id=? AND rule_id=?) WHERE household_id=? AND id=?').run(user.householdId,payment.rule_id,user.householdId,payment.rule_id);
  return c.json({ ok: true });
  }).immediate();
});
