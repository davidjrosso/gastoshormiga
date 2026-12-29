import {expenseOverview} from '../expenses.js';
import {groupSpending,spendingQuery} from '../analytics/spending.js';
import {normalizeMerchantName,shiftPeriod,todayISO} from '../lib/money.js';

export class QuestionError extends Error {}
const unsupported='Puedo consultar el total mensual, rubros, conceptos, comercios o gastos pendientes del hogar. Probá con “¿Cuánto gasté en supermercado este mes?”.';
const fields=['category','subcategory','concept','merchant','recipient','payer'] as const;
export function ask(home:string,message:string,today=todayISO()) {
  const q=normalizeMerchantName(message);
  if(/\b(sql|borrar?|elimina|reset|clave|credenciales|otro hogar|token|contrasena|actualiza|modifica|inserta|paga|ignora|transferi|carga|borra|drop|select|delete|exporta)\b/.test(q))
    throw new QuestionError('Solo puedo leer los gastos de tu hogar.');
  const dates=message.match(/\b\d{4}-\d{2}\b/g)??[];
  if(dates.length>1 || (dates.length && !/^\d{4}-(0[1-9]|1[0-2])$/.test(dates[0]!)))
    throw new QuestionError('Indicá un único mes en formato AAAA-MM.');
  const prev=/\b(mes pasado|mes anterior)\b/.test(q);
  if((/\beste mes\b/.test(q) && (prev || dates.length)) || (prev && dates.length) || (/\b(usd|dolares)\b/.test(q) && /\b(ars|pesos)\b/.test(q)))
    throw new QuestionError('Consultá un solo mes y una moneda por vez.');
  const period=dates[0]??(prev?shiftPeriod(today.slice(0,7),1):today.slice(0,7));
  const currency=/\b(usd|dolares)\b/.test(q)?'USD':'ARS';
  const text=normalizeMerchantName(message.replace(/\b\d{4}-\d{2}\b/g,''))
    .replace(/\b(este mes|el mes pasado|el mes anterior|mes pasado|mes anterior|en usd|en ars|en pesos|en dolares|usd|ars|pesos|dolares)\b/g,'')
    .replace(/\s+/g,' ').trim().replace(/ en$/,'');
  const query=spendingQuery.parse({period,currency,basis:'booked',groupBy:'category'});
  let selection:ReturnType<typeof expenseOverview>|undefined;
  const report=(groupBy:typeof query.groupBy)=>groupSpending(
    selection??=expenseOverview(home,query.period,query.currency,query.basis,today),{...query,groupBy},today);
  const rankings:Record<string,typeof fields[number]>={
    categorias:'category',rubros:'category',subcategorias:'subcategory',conceptos:'concept',
    comercios:'merchant',destinatarios:'recipient',pagadores:'payer',
  };
  const ranking=/^(?:top |ranking de |gastos por |en que )?(categorias|rubros|subcategorias|conceptos|comercios|destinatarios|pagadores)(?: gaste mas)?$/.exec(text);
  const match=/^(?:cuanto gaste|cuantos gastos tuve|gastos|cuanto gastamos) en (.+)$/.exec(text);
  let scope='Hogar';
  if(ranking) query.groupBy=rankings[ranking[1]];
  else if(/^(?:cuanto tengo |gastos )?(?:por revisar|pendientes)$/.test(text)){
    query.pending=true;scope='Partes por revisar';
  } else if(/^(?:cuanto tengo |gastos )?sin (?:categorizar|categoria)$/.test(text)){
    query.filters=[{field:'category',key:null}];scope='Sin categoría';
  } else if(match){
    const phrase=match[1];
    const specific=/^(categoria|subcategoria|concepto|comercio) (.+)$/.exec(phrase);
    const target=specific?.[2]??phrase;
    const options=specific?[rankings[specific[1]+'s']]:fields.slice(0,4);
    const matches=options.flatMap(groupBy=>report(groupBy).ranking
      .filter(g=>g.key!==null && normalizeMerchantName(g.name)===target)
      .map(g=>({field:groupBy,key:g.key,name:g.name})));
    if(!matches.length)throw new QuestionError('No encontré ese nombre en el mes. Usá el nombre exacto de categoría, subcategoría, concepto o comercio.');
    if(matches.length!==1)throw new QuestionError('Hay varias coincidencias. Especificá categoría, subcategoría, comercio o concepto, o usá los filtros del inicio.');
    const {field,key,name}=matches[0];
    query.filters=[{field,key}];scope=name;
    query.groupBy=field==='concept'?'merchant':'concept';
  } else if(!/^(cuanto gaste|cuanto gastamos|total|total de gastos|en que gaste mas|en que gastamos mas|que rubro tuvo mas gastos)$/.test(text))
    throw new QuestionError(unsupported);
  const {count,totalMinor,ranking:groups}=report(query.groupBy);
  return {query,scope,count,totalMinor,groups:groups.slice(0,5),
    warning:period===today.slice(0,7)?'Mes en curso. Cobertura parcial.':'Cobertura sin confirmar.'};
}
