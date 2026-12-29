import type { Account, Category } from './api';
import { amountForInput } from './format';

export type Draft = {
  amount:string; date:string; concept:string; merchant:string; recipient:string;
  accountId:string; categoryId:string|null; paidByUserId:string;
  currency:'ARS'|'USD'|''; method:string; selected:boolean;
};
export type Confirmation = Omit<Draft,'amount'|'method'|'selected'|'currency'> & {
  expense?:import('./api').ExpenseDetails; note?:string; eventId?:string|null;
  amountMinor:number; currency:'ARS'|'USD';
};

export function cents(value:string) {
  const match=/^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(value.trim());
  if(!match || value.length>24) return 0;
  const minor=Number(match[1].replace(/\./g,'')+(match[2]??'').padEnd(2,'0'));
  return Number.isSafeInteger(minor) && minor<=Math.floor(Number.MAX_SAFE_INTEGER/10) ? minor : 0;
}

function unique<T>(options:T[]) {
  return options.length===1 ? options[0] : undefined;
}
const norm=(s:string)=>s.toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();

export function parseCapture(input:string,today:string,accounts:Omit<Account,'balanceMinor'>[],categories:Category[],payer:string):Draft[] {
  const text=input.trim().replace(/\s+/g,' ');
  if(!text || text.length>800) throw Error('Ingresá un mensaje de hasta 800 caracteres.');
  if (/\b(resumen|saldo|tarjeta|transferencia|reintegro|devoluci[oó]n|cuotas?|pago de tarjeta|pagu[eé] (?:la )?(?:tarjeta|visa|mastercard))\b/i.test(text))
    throw Error('Revisá esta operación en Movimientos o Tarjetas para evitar duplicar gastos.');
  if (/\b(?:pago|pagu[eé])\b.*\b(?:de|a) (?:la )?(?:visa|mastercard|tarjeta)\b/i.test(text))
    throw Error('Verificá si es el pago de un resumen antes de cargarlo.');
  const pieces=text.split(/(?:,\s*|\s+)y\s+(?=(?:ayer |hoy )?(?:gast[eé] |pagu[eé] )?(?:USD |ARS |\$ *)?\d)|;\s*/i);
  if(pieces.length>10) throw Error('Podés revisar hasta diez gastos por vez.');
  let date=today;
  return pieces.map(piece=>{
    const match=/^(?:(ayer|hoy) )?(?:(?:gast[eé]|pagu[eé]|fueron) )?(?:(USD|ARS|\$) *)?([\d.,]+)( mil)?(?: (pesos|d[oó]lares|USD|ARS))?(?: (?:en |de )?(.+))?$/i.exec(piece.trim());
    if(!match) throw Error('Probá con “Gasté 35 mil en combustible en YPF con débito”.');
    const [,day,prefix,number,thousands,suffix,description='']=match;
    if(day) date=norm(day)==='ayer' ? new Date(Date.parse(today+'T00:00:00Z')-86400000).toISOString().slice(0,10) : today;
    const amount=cents(number)*(thousands?1000:1);
    if(!amount || !Number.isSafeInteger(amount) || amount>Math.floor(Number.MAX_SAFE_INTEGER/10) ||
       /\d|\b(ayer|hoy|mañana|anoche|pesos|dólares|usd|ars|mil|mill[oó]n|millones|menos|entre|euros|reales|dolar|dólar)\b/i.test(description))
      throw Error('Revisá el importe o la fecha. Usá formato 1.200,50 y un gasto por frase.');
    const currencies=[prefix,suffix].filter(v=>v && v!=='$').map(v=>/^(usd|d[oó]lares)$/i.test(v)?'USD' as const:'ARS' as const);
    if(new Set(currencies).size>1) throw Error('Hay dos monedas para el mismo importe.');
    const currency=currencies[0]??'';
    if (/^(?:o |y |alrededor |aprox|casi |m[aá]s |hasta )/i.test(description))
      throw Error('Indicá el importe exacto de cada gasto.');
    const payment=description.match(/ (?:con|en) (efectivo|d[eé]bito|cr[eé]dito|visa|mastercard)$/i)
      ?? description.match(/ con (.+)$/i);
    const method=payment?.[1]??'';
    const candidates=accounts.filter(a=>!currency || a.currency===currency);
    const account=method ? unique(candidates.filter(a=>
      norm(a.name).split(/\s+/).includes(norm(method)) || norm(a.name)===norm(method) ||
      (norm(method)==='efectivo' && a.type==='efectivo'))) : undefined;
    const [what,who='']=description.slice(0,payment?.index).split(/ para /i);
    const [concept, ...merchant]=what.replace(/^un[a]? /i,'').split(/ en /i);
    const category=unique(categories.filter(c=>c.kind==='gasto' && norm(c.name)===norm(concept)));
    return {amount:amountForInput(amount), date, concept, merchant:merchant.join(' en '),
      recipient:/^(?:mi|mis|el|la) /i.test(who)?'':who, categoryId:category?.id??null,
      accountId:account?.accountId??'', paidByUserId:payer, currency,method,selected:true};
  });
}
