import {sqlite} from '../db/index.js';
import {expenseItems} from '../expenses.js';
import {installmentForecast} from '../analytics/installments.js';
import {normalizeMerchantName,shiftPeriod} from '../lib/money.js';
import type {StatementDocument} from '../statements/model.js';
import {shift,type PeriodQuery} from './provider.js';
import {QuestionError} from './agent.js';

type Item=ReturnType<typeof expenseItems>['items'][number];
const sum=(rows:{amountMinor:number}[])=>rows.reduce((s,r)=>{
  const n=s+r.amountMinor;
  if(!Number.isSafeInteger(n))throw new QuestionError('El total excede la precisión disponible.');
  return n;
},0);
const count=(rows:Item[])=>new Set(rows.map(r=>r.transactionId)).size;
function groups(rows:Item[],key:(r:Item)=>string){
  const map=new Map<string,Item[]>();
  for(const r of rows){
    const k=key(r);
    if(!map.has(k))map.set(k,[]);
    map.get(k)!.push(r);
  }
  return map;
}
const evidence=(r:Item)=>({id:r.transactionId,date:r.date,label:r.concept,amountMinor:r.amountMinor});
const sources=(rows:Item[])=>JSON.stringify([...new Set(rows.map(r=>r.accountId+':'+!!r.statementId))].sort());

export function report(home:string,name:string,q:PeriodQuery,today:string,verified=false,page=0){
  const {from,to,currency,scope}=q;
  if(to>today)throw new QuestionError('El período de gastos debe terminar hoy o antes.');
  const target=normalizeMerchantName(scope==='personal'?name:'Hogar');
  const users=sqlite.prepare('SELECT display_name AS name FROM users WHERE household_id=?').all(home) as {name:string}[];
  if(scope!=='all' && (!target || (scope==='personal' && target==='hogar') ||
      users.filter(u=>normalizeMerchantName(u.name)===target).length!==(scope==='personal'?1:0)))
    throw new QuestionError('Hay ambigüedad en los nombres de destinatarios.');
  const days=1+(Date.parse(to)-Date.parse(from))/86400000;
  const start=shift(from,-days),end=shift(from,-1);
  const rows:Item[]=[];
  for(let p=start.slice(0,7);p<=to.slice(0,7);p=shiftPeriod(p,-1)){
    for(const item of expenseItems(home,p,currency,'booked',to).items)if(item.date>=start)rows.push(item);
  }
  const selected=rows.filter(r=>scope==='all'||(r.reviewed&&r.recipientKey===target));
  const now=selected.filter(r=>r.date>=from),before=selected.filter(r=>r.date<from);
  const missing=count(rows.filter(r=>!r.reviewed||!r.recipientKey));
  const reason=to===today?'El día todavía está abierto.':
    !now.length||!before.length?'Faltan registros en una de las ventanas.':
    sources(now)!==sources(before)?'Cambian las cuentas o el origen de los registros.':
    scope!=='all'&&missing?'Hay destinatarios sin verificar.':
    !verified?'Verificá la cobertura para comparar.':'';
  const size=40;
  let position=0;
  function slice(rows:Item[]){
    const start=page*size-position;
    position+=rows.length;
    return rows.slice(Math.max(0,start),Math.max(0,start+size)).map(evidence);
  }
  const categories=[...groups(selected,r=>r.rootId??'')].map(([,items])=>{
    const current=items.filter(r=>r.date>=from),prior=items.filter(r=>r.date<from);
    const total=sum(current);
    return {parts:current.length+(reason?0:prior.length),name:items[0].rootName,total,delta:reason?null:total-sum(prior),
      months:[...groups(current,r=>r.date.slice(0,7))].map(([month,list])=>({month,total:sum(list)})),
      current:slice(current),previous:reason?[]:slice(prior)};
  }).filter(g=>g.parts||!reason).sort((a,b)=>(b.delta??b.total)-(a.delta??a.total));
  const merchants=[...groups(now,r=>r.merchantId??'')].map(([,list])=>({
    name:list[0].merchantName??'Sin comercio',total:sum(list),count:count(list)
  })).sort((a,b)=>b.total-a.total);
  const signals:{label:string;median:number|null;items:ReturnType<typeof evidence>[]}[]=[];
  function signal(label:string,median:number|null,rows:Item[]){
    const items=slice(rows);
    if(items.length)signals.push({label,median,items});
  }
  const eligible=selected.filter(r=>r.amountMinor>0 && !r.installment && r.habitual && r.reviewed && r.conceptKey);
  for(const list of groups(eligible,r=>JSON.stringify([r.conceptKey,r.merchantId,r.recipientKey,r.categoryId])).values()){
    const purchases=[...groups(list,r=>r.transactionId)].map(([,parts])=>({...parts[0],amountMinor:sum(parts)}))
      .sort((a,b)=>a.date.localeCompare(b.date));
    const recent=purchases.filter(r=>r.date>=from);
    if(!recent.length)continue;
    const tail=purchases.slice(-3);
    if(tail.length===3 && tail.slice(1).every((r,i)=>{
      const gap=(Date.parse(r.date)-Date.parse(tail[i].date))/86400000;
      return gap>=25 && gap<=35;
    }))signal('Posible gasto mensual',null,tail);
    const base=purchases.filter(r=>r.date<from).sort((a,b)=>a.amountMinor-b.amountMinor);
    if(reason||base.length<3)continue;
    const mid=Math.floor(base.length/2);
    const median=Math.round((base[mid].amountMinor+base[Math.floor((base.length-1)/2)].amountMinor)/2);
    const unusual=recent.filter(r=>r.amountMinor>2*median);
    if(unusual.length)signal('Más del doble de la mediana anterior · '+unusual.length+' casos y su referencia',median,[...unusual,...base]);
  }
  const docs=sqlite.prepare("SELECT document_json FROM card_statements WHERE household_id=? AND status='confirmed'").all(home) as {document_json:string}[];
  const payments=-sum(docs.flatMap(d=>(JSON.parse(d.document_json) as StatementDocument).lines
    .filter(l=>l.kind==='pago'&&l.currency===currency&&l.date>=from&&l.date<=to)));
  const next=shiftPeriod(today.slice(0,7),-1);
  const commitments=sum(installmentForecast(home,next,1).months[0].items.filter(i=>i.currency===currency));
  return {page,pages:Math.ceil(position/size),query:q,total:sum(now),count:count(now),activeDays:new Set(now.map(r=>r.date)).size,
    start,end,reason,missing,previous:reason?null:sum(before),categories,merchants,signals,payments,next,commitments};
}
