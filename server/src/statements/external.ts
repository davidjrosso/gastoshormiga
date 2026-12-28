import { createHash } from 'node:crypto';
import { z } from 'zod';
import { sqlite } from '../db/index.js';
import { holderKey, validDate, type StatementDocument, type LedgerLine } from './model.js';
import { createDraft, LedgerError } from './repository.js';
import { documentSchema } from './validation.js';

const currency=z.enum(['ARS','USD']);
const minor=z.number().int().min(-1e12).max(1e12).nullable();
const name=z.string().trim().min(1).max(120);
const date=z.string().refine(validDate).nullable();
const source=z.object({
  schemaVersion:z.literal(1),documentType:z.literal('card_statement'),
  issuer:name.nullable(),brand:name.nullable(),accountTail:z.string().regex(/^\d{4}$/).nullable(),
  period:z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).nullable(),closeDate:date,dueDate:date,
  balances:z.array(z.object({currency,previousMinor:minor,finalMinor:minor}).strict()).min(1).max(2),
  holders:z.array(z.object({
    name:name.nullable(),
    subtotals:z.array(z.object({currency,amountMinor:minor}).strict()).min(1).max(2),
  }).strict()).min(1).max(30),
  lines:z.array(z.object({
    date,description:z.string().trim().min(1).max(300),currency:currency.nullable(),amountMinor:minor,
    kind:z.enum(['consumo','reintegro','pago','impuesto','interes','adelanto','percepcion_recuperable','credito_percepcion','desconocido']),
    holder:name.nullable(),coupon:z.string().min(1).max(30).nullable(),
    installment:z.object({n:z.number().int().positive().max(999),of:z.number().int().positive().max(999)}).strict().nullable(),
    page:z.number().int().positive().nullable(),line:z.number().int().positive().nullable(),
    warning:z.string().trim().min(1).max(300).nullable(),
  }).strict()).min(1).max(1000),
}).strict();
export type ExternalStatement=z.infer<typeof source>;

function required<T>(v:T|null,field:string):T {
  if(v===null)throw new LedgerError('Completá '+field+' según el resumen original.');
  return v;
}

// An absent currency contributes nothing to the ledger. Null in a declared currency is unknown.
export function importExternal(home:string,input:unknown) {
  const data=source.parse(input);
  const canonical=JSON.stringify(data);
  if(/\d(?:[ -]?\d){12,18}/.test(canonical))
    throw new LedgerError('Enmascará números de tarjeta o identificadores largos.');
  const hash='json:v1:'+createHash('sha256').update(canonical).digest('hex');
  const currencies=new Set(data.balances.map(b=>b.currency));
  if(currencies.size!==data.balances.length)throw new LedgerError('Saldo repetido para la misma moneda.');
  const balance=(c:'ARS'|'USD',key:'previousMinor'|'finalMinor')=>{
    const row=data.balances.find(b=>b.currency===c);
    return row?required(row[key],key+' '+c):0;
  };
  const holders=data.holders.map(h=>{
    const holder=holderKey(required(h.name,'titular'));
    if(h.subtotals.length!==currencies.size || new Set(h.subtotals.map(s=>s.currency)).size!==currencies.size ||
        h.subtotals.some(s=>!currencies.has(s.currency)))throw new LedgerError('Revisá las monedas de los subtotales.');
    const total=(c:'ARS'|'USD')=>currencies.has(c)?
      required(h.subtotals.find(s=>s.currency===c)!.amountMinor,'subtotal de '+holder+' en '+c):0;
    return {holder,statedArsMinor:total('ARS'),statedUsdCents:total('USD')};
  });
  const seen=new Set<string>(),references=new Set<string>();
  const warnings=['Importación JSON. Verificá cada partida y sus referencias contra el original.'];
  const lines:LedgerLine[]=data.lines.map((l,i)=>{
    const where='partida '+(i+1);
    const date=required(l.date,'fecha de '+where);
    const amountMinor=required(l.amountMinor,'importe de '+where);
    const currency=required(l.currency,'moneda de '+where);
    if(!currencies.has(currency)) throw new LedgerError('Falta el saldo de '+currency);
    if(l.warning || l.kind==='desconocido') throw new LedgerError('Resolvé la incertidumbre en '+where+' antes de importar.');
    const credit=['pago','reintegro','credito_percepcion'].includes(l.kind);
    if(!amountMinor || credit!==(amountMinor<0)) throw new LedgerError('Revisá signo e importe de '+where);
    if(l.installment && (l.installment.n>l.installment.of || l.kind!=='consumo'))
      throw new LedgerError('Cuota inválida en '+where);
    const holder=l.holder?holderKey(l.holder):null;
    const kind=l.kind==='reintegro'?'consumo':l.kind;
    if((kind==='consumo'&&!holder) || (holder&&!holders.some(h=>h.holder===holder)))
      throw new LedgerError('Revisá el titular de '+where);
    if(l.page && l.line) {
      const ref=l.page+'/'+l.line;
      if(references.has(ref)) throw new LedgerError('Referencia repetida en '+where+'. Revisá página y línea.');
      references.add(ref);
    }
    const key=JSON.stringify([date,currency,amountMinor,l.description.toLowerCase(),holder]);
    const repeated=seen.has(key);
    seen.add(key);
    if(repeated && warnings.length<99)warnings.push('Posible duplicado en '+where+'. Verificá ambas compras antes de asignar.');
    const excluded=kind==='pago'||kind==='credito_percepcion';
    const assign=kind==='consumo' && holder && !repeated;
    return {id:'json-'+(i+1),kind,date,description:l.description,currency,holder,amountMinor,
      coupon:l.coupon,installment:l.installment,original:null,taxBaseMinor:null,
      treatment:excluded?'excluded':assign?'allocate':'pending',
      reason:excluded?'Pago o crédito bancario de otro período':'',
      allocations:assign&&holder?[{holder,amountMinor}]:[]};
  });
  const doc:StatementDocument=documentSchema.parse({
    closeDate:required(data.closeDate,'cierre'),dueDate:required(data.dueDate,'vencimiento'),
    accountId:'',accountTail:data.accountTail??'',dollarPayment:'USD',reviewConfirmed:false,
    previousArsMinor:balance('ARS','previousMinor'),previousUsdCents:balance('USD','previousMinor'),
    balanceArsMinor:balance('ARS','finalMinor'),balanceUsdCents:balance('USD','finalMinor'),
    holders,lines,extractionWarnings:warnings,
  });
  return sqlite.transaction(()=>{
    const label=['JSON',data.issuer,data.brand,data.accountTail && '•••• '+data.accountTail].filter(Boolean).join(' · ');
    const result=createDraft(home,hash,label.slice(0,160),doc);
    if(!result.duplicate)sqlite.prepare('INSERT INTO statement_sources VALUES (?,?)').run(result.record.id,canonical);
    return {...result,record:{...result.record,sourceJson:result.record.sourceJson??canonical}};
  }).immediate();
}
