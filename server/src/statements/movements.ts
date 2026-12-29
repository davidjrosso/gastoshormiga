import { randomUUID,createHash } from 'node:crypto';
import { sqlite } from '../db/index.js';
import { getRateForDate, householdRateType } from '../fx/rates.js';
import { normalizeMerchantName } from '../lib/money.js';
import { holderKey, type StatementDocument } from './model.js';
import { inheritedEvent, setTransactionEvent } from '../events.js';

import { inheritedConcept, saveExpense } from '../expenses.js';

export class MovementError extends Error {}
export type MatchDecision={key:string;token:string;transactionId:string|null};
export class MatchRequired extends MovementError {
  constructor(public candidate:unknown){super('Posible movimiento manual duplicado. Verificá el gasto antes de continuar.');}
}
export type MovementMapping = { holder: string; userId: string | null };

export function movementSettings(household: string) {
  return {
    users: sqlite.prepare('SELECT id, display_name AS name FROM users WHERE household_id = ? ORDER BY display_name').all(household),
    mappings: sqlite.prepare('SELECT holder, user_id AS userId FROM card_movement_users WHERE household_id = ?').all(household) as MovementMapping[],
  };
}

export function saveMovementMapping(household: string, doc: StatementDocument, mappings: MovementMapping[]) {
  const holders = new Set(doc.holders.map(h => holderKey(h.holder)));
  if (mappings.length !== holders.size || new Set(mappings.map(m => holderKey(m.holder))).size !== holders.size)
    throw new MovementError('Selecciona el usuario o Solo liquidacion para cada persona del resumen.');
  for (const mapping of mappings) {
    if (!holders.has(holderKey(mapping.holder))) throw new MovementError('Persona ajena al resumen.');
    if (mapping.userId && !sqlite.prepare('SELECT id FROM users WHERE id = ? AND household_id = ?').get(mapping.userId, household))
      throw new MovementError('El usuario seleccionado no pertenece a tu hogar.');
    sqlite.prepare(`INSERT INTO card_movement_users VALUES (?, ?, ?)
      ON CONFLICT(household_id, holder) DO UPDATE SET user_id = excluded.user_id`)
      .run(household, holderKey(mapping.holder), mapping.userId);
  }
}

// Caller owns an IMMEDIATE transaction, including statement confirmation/settings.
export function postStatementMovements(household: string, statementId: string, doc: StatementDocument, actor: string | null = null,choices:MatchDecision[]=[]) {
  const settings = movementSettings(household);
  const users = new Map(settings.mappings.map(m => [holderKey(m.holder), m.userId]));
  if (!sqlite.prepare("SELECT id FROM accounts WHERE id = ? AND household_id = ? AND type = 'tarjeta' AND archived = 0").get(doc.accountId, household))
    throw new MovementError('La tarjeta del resumen no esta activa en tu hogar.');
  const selected = doc.lines.flatMap(line => {
    if (line.treatment !== 'allocate' || !['consumo', 'impuesto', 'interes', 'percepcion_recuperable'].includes(line.kind)) return [];
    return line.allocations.filter(a => users.get(holderKey(a.holder)) && a.amountMinor !== 0)
      .map(a => ({ line, holder: holderKey(a.holder), amount: a.amountMinor, userId: users.get(holderKey(a.holder))! }));
  });
  const existing = sqlite.prepare(`SELECT l.line_id, l.holder, t.paid_by_user_id FROM card_movement_links l
    JOIN transactions t ON t.id = l.transaction_id WHERE l.statement_id = ?`).all(statementId) as
    { line_id: string; holder: string; paid_by_user_id: string }[];
  for (const link of existing) {
    const match = selected.find(s => s.line.id === link.line_id && s.holder === link.holder);
    if (!match || match.userId !== link.paid_by_user_id)
      throw new MovementError('Ya hay movimientos vinculados a esa persona. No se puede cambiar su usuario ni excluirla desde aqui.');
  }
  let created = 0, matched=0;
  for (const { line, holder, amount, userId } of selected) {
    if (existing.some(l => l.line_id === line.id && l.holder === holder)) continue;
    // Recognize the billed installment in this closing period, not in the original purchase year.
    const date = doc.closeDate;
    const normalized = normalizeMerchantName(line.description);
    let merchant = sqlite.prepare('SELECT id, default_category_id FROM merchants WHERE household_id = ? AND normalized_name = ?')
      .get(household, normalized) as { id: string; default_category_id: string | null } | undefined;
    const options=sqlite.prepare(`SELECT t.id,t.date,t.paid_by_user_id AS payer,t.usd_rate_minor AS rate,
      m.name AS merchant,t.note,json_extract(d.data_json,'$.concept') AS concept
      FROM transactions t LEFT JOIN merchants m ON m.id=t.merchant_id AND m.household_id=t.household_id
      LEFT JOIN expense_details d ON d.transaction_id=t.id
      WHERE t.type='gasto' AND t.household_id=? AND t.account_id=? AND t.currency=? AND t.amount_minor=?
      AND (t.date=? OR t.date BETWEEN date(?,'-3 days') AND date(?,'+3 days'))
      AND NOT EXISTS (SELECT 1 FROM fixed_payments p WHERE p.legacy_id=t.id AND p.transaction_id<>t.id)
      AND NOT EXISTS (SELECT 1 FROM card_movement_links l WHERE l.transaction_id=t.id) ORDER BY t.id`)
      .all(household,doc.accountId,line.currency,amount,date,line.date,line.date) as
      {id:string;date:string;payer:string|null;rate:number|null;merchant:string|null;note:string|null;concept:string|null}[];
    const key=JSON.stringify([line.id,holder]);
    const token=createHash('sha256').update(JSON.stringify([statementId,doc.accountId,date,line,holder,userId,options])).digest('hex');
    const decision=choices.find(c=>c.key===key);
    if(decision && token!==decision.token)throw new MovementError('Cambiaron los candidatos. Recargá antes de confirmar.');
    if(options.length && !decision)throw new MatchRequired({
      key,token,bank:line.description,amount,currency:line.currency,date:line.date,close:date,holder,
      options:options.map(o=>({id:o.id,date:o.date,label:[o.concept,o.merchant,o.note].filter(Boolean).join(' · ')||'Sin detalle',
        allowed:!o.payer||o.payer===userId})),
    });
    if(decision?.transactionId){
      const candidate=options.find(o=>o.id===decision.transactionId);
      if(!candidate || (candidate.payer && candidate.payer!==userId))
        throw new MovementError('No se puede vincular ese gasto o pagador.');
      sqlite.prepare('INSERT INTO card_manual_matches VALUES (?,?,?,?,?)')
        .run(candidate.id,candidate.date,candidate.rate,actor,Date.now());
      sqlite.prepare('UPDATE transactions SET date=?,paid_by_user_id=?,usd_rate_minor=?,updated_at=? WHERE id=? AND household_id=?')
        .run(date,userId,getRateForDate(householdRateType(household),date),Date.now(),candidate.id,household);
      sqlite.prepare('INSERT INTO card_movement_links VALUES (?,?,?,?)').run(statementId,line.id,holder,candidate.id);
      matched++;
      continue;
    }
    if (!merchant) {
      merchant = { id: randomUUID(), default_category_id: null };
      sqlite.prepare('INSERT INTO merchants (id, household_id, name, normalized_name, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(merchant.id, household, line.description, normalized, Date.now());
    }
    const id = randomUUID();
    const note = `Resumen ${doc.closeDate} | ${holder} | Compra ${line.date}` +
      (line.installment ? ` | Cuota ${line.installment.n}/${line.installment.of}` : '');
    const category = merchant.default_category_id && sqlite.prepare('SELECT id FROM categories WHERE id = ? AND household_id = ? AND archived=0 AND kind=\'gasto\'').get(merchant.default_category_id, household)
      ? merchant.default_category_id : null;
    sqlite.prepare(`INSERT INTO transactions (id, household_id, type, date, account_id, amount_minor, currency,
      category_id, merchant_id, note, paid_by_user_id, created_by_user_id, usd_rate_minor, created_at, updated_at)
      VALUES (?, ?, 'gasto', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, household, date, doc.accountId, amount, line.currency, category, merchant.id, note, userId, actor,
        getRateForDate(householdRateType(household), date), Date.now(), Date.now());
    sqlite.prepare('INSERT INTO card_movement_links VALUES (?, ?, ?, ?)').run(statementId, line.id, holder, id);
    const event = inheritedEvent(household, doc, line, holder);
    if (event) setTransactionEvent(id, event);
    const concept = inheritedConcept(household,doc,line,holder);
    if(concept) saveExpense(household,id,concept);
    created++;
  }
  return { created, linked: existing.length + created + matched };
}
