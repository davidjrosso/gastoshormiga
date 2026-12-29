import {z} from 'zod';
import {shiftPeriod} from '../lib/money.js';

const date=z.string().regex(/^20\d\d-\d\d-\d\d$/).refine(s=>{
  const n=Date.parse(s);
  return Number.isFinite(n)&&new Date(n).toISOString().startsWith(s+'T');
});
export const periodQuery=z.object({
  from:date,to:date,currency:z.enum(['ARS','USD']),scope:z.enum(['all','personal','home'])
}).strict().refine(q=>q.from<=q.to && Date.parse(q.to)-Date.parse(q.from)<=365*86400000);
export type PeriodQuery=z.infer<typeof periodQuery>;
const intent=z.discriminatedUnion('tool',[
  z.object({tool:z.literal('monthly')}).strict(),
  z.object({tool:z.literal('draft')}).strict(),
  z.object({tool:z.literal('period'),query:periodQuery}).strict(),
]);
export interface Provider {
  interpret(message:string,today:string):Promise<z.infer<typeof intent>>;
}
export function shift(day:string,n:number){
  return new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
}

// Only instructions cross this boundary. The server owns identity, access and totals.
export const simulated:Provider={
  async interpret(message,today){
    const raw=message.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f¿?]/g,'').trim();
    if(/^(gaste|pague|anota|carga|compre|registra) (?:usd |ars |\$ *)?\d/.test(raw))return {tool:'draft'};
    const period=raw.match(/\b(hoy|ayer|(?:esta |la )?semana(?: pasada| anterior)?|(?:este |el )?(?:trimestre|semestre|mes)(?: pasado| anterior)?|(?:del? |desde )?\d{4}-\d\d-\d\d (?:a|al|hasta) \d{4}-\d\d-\d\d)\b/);
    if((!period || /\bmes\b/.test(period[0])) && !/\b(recurrentes|atipicos|evolucion|frecuencia|personales|hogar|comparar|aumento|compromisos|pagos)\b/.test(raw))
      return {tool:'monthly'};
    const rest=raw.replace(period?.[0]??'','').replace(/\b(cuanto|que|mas|por|aumento|subio|compare|compara|comparar|gaste|gastamos|mis|los|las|del|de|el|la|este|en|durante|total|gastos?|compras|ranking|top|comercios|categorias|evolucion|frecuencia|atipicos|recurrentes|personales|hogar|pagos|tarjetas?|cuotas|compromisos|pendientes|usd|ars|pesos|dolares)\b/g,'').trim();
    if((raw.includes('pendientes')&&!raw.includes('compromisos')) || rest || (/\b(usd|dolares)\b/.test(raw)&&/\b(ars|pesos)\b/.test(raw)) || (raw.includes('personales')&&raw.includes('hogar')))return {tool:'monthly'};
    const unit=period?.[0]??'mes';
    let to=today,from=today;
    const dates=unit.match(/\d{4}-\d\d-\d\d/g);
    if(dates) [from,to]=dates;
    else if(unit==='ayer')from=to=shift(today,-1);
    else if(unit.includes('semana')){
      from=shift(today,-((new Date(today).getUTCDay()+6)%7));
      if(/pasada|anterior/.test(unit)){to=shift(from,-1);from=shift(from,-7);}
    }else if(unit!=='hoy'){
      const size=unit.includes('semestre')?6:unit.includes('trimestre')?3:1;
      from=shiftPeriod(today.slice(0,7),(Number(today.slice(5,7))-1)%size)+'-01';
      if(/pasado|anterior/.test(unit)){to=shift(from,-1);from=shiftPeriod(from.slice(0,7),size)+'-01';}
    }
    return {tool:'period',query:{from,to,currency:/\b(usd|dolares)\b/.test(raw)?'USD':'ARS',
      scope:raw.includes('personales')?'personal':raw.includes('hogar')?'home':'all'}};
  }
};
export async function interpret(message:string,today:string,provider:Provider=simulated){
  return intent.parse(await provider.interpret(message,today));
}
