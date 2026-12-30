import {dayLabel} from '../lib/format';
import type {Evidence,Report} from '../lib/api';
import {money} from '../lib/format';

export default function PeriodAnswer({data:r,verify,open,busy,turn}:{
  turn:(page:number)=>void;data:Report;verify:()=>void;open:(id:string)=>void;busy:boolean;
}){
  const {from,to,currency,scope}=r.query;
  const amount=(n:number)=>money(n,currency);
  const details=(rows:Evidence[])=>rows.map((item,i)=>
    <button type="button" className="block w-full border-t py-2 text-left underline" key={i} onClick={()=>open(item.id)}>
      {dayLabel(item.date)} · {item.label} · {amount(item.amountMinor)}
    </button>);
  return <article className="space-y-2 break-words rounded-xl bg-slate-100 p-3 text-sm dark:bg-slate-800">
    <p>{dayLabel(from)} a {dayLabel(to)} · {currency} · {{all:'Todos',personal:'Destinatario con tu nombre',home:'Destinatario Hogar'}[scope]}</p>
    <strong className="text-xl">{amount(r.total)}</strong>
    <p>{r.count} {r.count===1?'movimiento':'movimientos'} en {r.activeDays} {r.activeDays===1?'día':'días'} con registros · Neto imputado nominal</p>
    <p>Referencia del {dayLabel(r.start)} al {dayLabel(r.end)}</p>
    {r.previous===null?<><p>{dayLabel(r.reason)}</p>
      {r.reason.startsWith('Verificá')&&<button className="btn-primary" disabled={busy} onClick={verify}>Verifiqué que ambos períodos están completos · Comparar</button>}
    </>:<p>Anterior {amount(r.previous)} · Diferencia {amount(r.total-r.previous)}. Rubros ordenados por aporte al cambio, sin ajuste por inflación.</p>}
    {!!r.missing&&<p>En ambas ventanas hay {r.missing} movimientos con partes sin destinatario verificado. Esas partes solo integran «Todos».</p>}
    {r.pages>1&&<div className="flex flex-wrap items-center justify-between gap-2">
      <button className="underline" disabled={busy||r.page===0} onClick={()=>turn(r.page-1)}>Anterior</button>
      <span>Evidencia {r.page+1} de {r.pages}</span>
      <button className="underline" disabled={busy||r.page+1>=r.pages} onClick={()=>turn(r.page+1)}>Siguiente</button>
    </div>}
    {r.categories.map((g,i)=><details key={i}>
      <summary className="cursor-pointer py-1 font-semibold">{g.name} · {amount(g.total)} {g.delta!==null&&' · Cambio '+amount(g.delta)}</summary>
      {g.months.map(m=><p key={m.month}>{m.month} · {amount(m.total)}</p>)}
      {!g.current.length&&!g.previous.length&&<p>Detalle en otra página de evidencia.</p>}
      {details(g.current)}
      {!!g.previous.length&&<details><summary>Referencia</summary>{details(g.previous)}</details>}
    </details>)}
    <details><summary className="cursor-pointer py-1">Ranking de comercios y frecuencia</summary>
      {r.merchants.map((g,i)=><p key={i}>{g.name} · {g.count} mov. · {amount(g.total)}</p>)}
    </details>
    {r.signals.map((s,i)=><details key={i}>
      <summary>{s.label} · {s.items[0].label} {s.median!==null&&' · Mediana '+amount(s.median)}</summary>
      {details(s.items)}
    </details>)}
    <p className="border-t pt-2">Fuera del total · Hogar completo</p>
    <p>Pagos en resúmenes confirmados del intervalo · {amount(r.payments)}</p>
    <p>Cuotas proyectadas para {r.next} · {amount(r.commitments)}</p>
  </article>;
}
