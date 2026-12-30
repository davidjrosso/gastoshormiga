import { useEffect, useState } from 'react';
import { useRefresh } from '../App';
import FlowPanel from '../components/FlowPanel';
import Assistant from '../components/Assistant';
import TextCapture from '../components/TextCapture';
import EditTransaction from '../components/EditTransaction';
import { api, type Dimension, type Spending, type SpendingQuery, type Transaction } from '../lib/api';
import { currentPeriod, dayLabel, money, pct, periodLabel, shiftPeriod } from '../lib/format';

const labels: Record<Dimension,string> = {
  category:'Categorías', subcategory:'Subcategorías', concept:'Conceptos',
  merchant:'Comercios', recipient:'Destinatarios', payer:'Pagadores',
};
const movements = (n:number)=>n===1?'1 movimiento':n+' movimientos';
const dimensions = Object.keys(labels) as Dimension[];
const initial = (): SpendingQuery => ({
  period: currentPeriod(), currency:'ARS', basis:'booked', groupBy:'category',
  filters:[], pending:false, offset:0,
});

export default function Dashboard({assistant=false}:{assistant?:boolean}) {
  const [query,setQuery] = useState(initial);
  const [trail,setTrail] = useState<string[]>([]);
  const [all,setAll] = useState(false);
  const [result,setResult] = useState<{query:SpendingQuery; data:Spending; token:number}>();
  const [editing,setEditing] = useState<Transaction|null>(null);
  const [error,setError] = useState('');
  const [opening,setOpening] = useState(false);
  const {token,bump} = useRefresh();
  const {period,currency,basis,filters,pending,groupBy,offset} = query;
  const data = result?.query===query && result.token===token ? result.data : undefined;
  const amount = (n:number)=>money(n,currency);
  const available = dimensions.filter(d=>!filters.some(f=>f.field===d));

  useEffect(()=>{
    let active=true;
    setError('');
    api.spending(query).then(data=>{
      if (!active) return;
      if (query.offset && query.offset>=data.count) {
        setQuery({...query,offset:0});
        return;
      }
      setResult({query,data,token});
    }).catch(()=>{if(active) setError('No se pudo actualizar el informe.');});
    return ()=>{active=false;};
  },[query,token]);

  function change(patch:Partial<SpendingQuery>) {
    setAll(false);
    setQuery({...query,offset:0,...patch});
  }
  function reset(patch:Partial<SpendingQuery>={}) {
    setTrail([]);
    change({filters:[],groupBy:'category',pending:false,...patch});
  }
  function drill(group:Spending['ranking'][number]) {
    const next = available.filter(d=>d!==groupBy);
    const preferred = groupBy==='category' && group.key ? 'subcategory' :
      groupBy==='concept' ? 'merchant' : 'concept';
    setTrail([...trail,group.name]);
    change({filters:[...filters,{field:groupBy,key:group.key}],
      groupBy:next.includes(preferred)?preferred:next[0]??groupBy});
  }
  function back(index:number) {
    setTrail(trail.slice(0,index));
    change({groupBy:filters[index].field,filters:filters.slice(0,index)});
  }
  async function open(id:string) {
    setOpening(true);
    try {
      const [tx]=await api.transactions({id,limit:1});
      if(!tx) throw Error();
      setEditing(tx);
    } catch { setError('No se pudo abrir el movimiento.'); }
    finally { setOpening(false); }
  }

  return <div className="space-y-3 p-3 pb-24">
    {!assistant&&<TextCapture />}
    <Assistant expanded={assistant} onOpen={open} onView={(next,names)=>{setTrail(names);setAll(false);setQuery(next);}}/>
    <header className="flex items-center justify-between">
      <button className="btn-ghost" aria-label="Mes anterior" onClick={()=>reset({period:shiftPeriod(period,1)})}>‹</button>
      <h1 className="text-lg font-bold capitalize">{periodLabel(period)}</h1>
      <button className="btn-ghost" aria-label="Mes siguiente" onClick={()=>reset({period:shiftPeriod(period,-1)})}>›</button>
    </header>
    <div className="flex gap-2">
      <select aria-label="Moneda" className="input w-auto" value={currency}
        onChange={e=>reset({currency:e.target.value as SpendingQuery['currency']})}>
        <option>ARS</option><option>USD</option>
      </select>
      <select aria-label="Fecha de análisis" className="input min-w-0 flex-1" value={basis}
        onChange={e=>reset({basis:e.target.value as SpendingQuery['basis']})}>
        <option value="booked">Por imputación</option><option value="consumed">Compra sin cuotas</option>
      </select>
    </div>
    {!assistant && !filters.length && !pending && basis==='booked' && <FlowPanel currency={currency} period={period}/>}
    {(filters.length>0 || pending) && <nav aria-label="Filtros activos" className="flex flex-wrap gap-2">
      <button onClick={()=>reset()} className="chip underline">Todo el mes</button>
      {pending && <button className="chip bg-amber-100 text-amber-900" onClick={()=>change({pending:false})}>Por revisar ×</button>}
      {trail.map((name,i)=><button className="chip max-w-full break-words bg-ink text-white" key={i}
        onClick={()=>back(i)}>{name} ×</button>)}
    </nav>}
    {error && <div className="card" role="alert">{error} <button className="underline" onClick={()=>change({offset})}>Reintentar</button></div>}
    {!data && !error && <p role="status">Calculando gastos…</p>}
    {data && <>
      <section className="rounded-2xl bg-ink p-5 text-white">
        <p className="text-sm text-slate-300">{pending || filters.length?'Neto filtrado':'Gasto neto registrado'} · {currency}</p>
        <p className="my-1 break-words text-3xl font-bold tabular">{amount(data.totalMinor)}</p>
        <p className="text-sm">{movements(data.count)}{period===currentPeriod()?' · Mes en curso':''}</p>
        {!!data.refundMinor && <p className="mt-2 text-sm">Cargos {amount(data.positiveMinor)} · Reintegros {amount(data.refundMinor)}</p>}
        <details className="mt-3 border-t border-white/20 pt-2 text-xs text-slate-200">
          <summary className="cursor-pointer">Cobertura parcial o sin confirmar</summary>
          <p className="my-2">{data.sources.manual} manuales · {data.sources.fixed} fijos · {data.sources.card} de tarjeta</p>
          <p>{basis==='booked'?'Las compras de tarjeta se imputan al cierre, incluidas cuotas facturadas.':
            'Las compras simples usan su fecha original. Cargos e impuestos conservan la imputación.'}</p>
        </details>
        {!!data.excludedInstallments && <p className="mt-2 text-xs">{data.excludedInstallments} cuotas del cierre mensual fuera de esta vista.</p>}
      </section>
      {period===currentPeriod() && <section className="card border-l-4 border-ant">
        <h2 className="font-bold">Hormiga hoy</h2>
        <p className="mt-1 text-sm">{data.today.count
          ? amount(data.today.totalMinor)+' en '+movements(data.today.count)+' con fecha de hoy.'
          : 'Sin registros con fecha de hoy en esta vista.'}</p>
      </section>}
      {!!data.pending.count && !pending && <button onClick={()=>change({pending:true})}
        className="w-full rounded-xl bg-amber-100 p-3 text-left text-sm font-semibold text-amber-950">
        Revisar {movements(data.pending.count)} · {amount(data.pending.totalMinor)} en partes pendientes →
      </button>}
      {available.length>0 && <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">En qué se fue</h2>
          <select aria-label="Agrupar por" className="input w-auto max-w-full" value={groupBy}
            onChange={e=>change({groupBy:e.target.value as Dimension})}>
            {available.map(d=><option key={d} value={d}>{labels[d]}</option>)}
          </select>
        </div>
        <p className="mt-2 text-xs text-ink-mute">Orden por neto · Participación sobre cargos positivos</p>
        {!data.count && <p className="py-4 text-sm">Sin movimientos con estos filtros.</p>}
        {data.ranking.slice(0,all?undefined:5).map(g=>{
          const share=data.positiveMinor?100*g.positiveMinor/data.positiveMinor:null;
          return <button key={JSON.stringify(g.key)} onClick={()=>drill(g)} className="block w-full py-3 text-left">
            <span className="flex flex-wrap justify-between gap-1 text-sm font-semibold">
              <span className="min-w-0 break-words">{g.name} ›</span><span className="tabular">{amount(g.totalMinor)}</span>
            </span>
            <span className="flex items-center gap-3">
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <span className="block h-full rounded-full bg-ant" style={{width:(share??0)+'%'}} />
              </span>
              <span className="text-xs tabular">{g.count} mov. {share!==null && '· '+pct(share)}</span>
            </span>
          </button>;
        })}
        {data.ranking.length>5 && <button className="text-sm underline" onClick={()=>setAll(!all)}>
          {all?'Mostrar cinco':'Ver los '+data.ranking.length+' grupos'}
        </button>}
      </section>}
      {!!data.count && <section className="card">
        <h2 className="font-bold">Movimientos · {data.count}</h2>
        {data.details.map(m=><button key={m.id} onClick={()=>open(m.id)} disabled={opening}
          className="block w-full break-words border-b py-3 text-left text-sm dark:border-slate-700">
          <span className="flex flex-wrap justify-between font-semibold"><span>{dayLabel(m.date)}</span>{amount(m.amountMinor)}</span>
          {m.amountMinor!==m.movementMinor && <span>Del total de {amount(m.movementMinor)}</span>}
          {m.parts.map((p,i)=><span className="mt-1 block" key={i}>
            {p.concept} · {p.categoryName}{m.parts.length>1 && ' · '+amount(p.amountMinor)}
            <span className="block text-xs text-ink-mute">{p.merchantName??'Sin comercio'} · {p.recipient==='Sin asignar'?'Destinatario pendiente':'Para '+p.recipient} · Pagó {p.paidBy}</span>
            {p.statementId && <span className="block text-xs">{p.originalDescription} · Compra {dayLabel(p.purchaseDate)} · Cierre {dayLabel(p.bookedDate)}
              {p.installment && ' · Cuota '+p.installment.n+'/'+p.installment.of}</span>}
            {p.needsReview && <span className="text-xs text-amber-700">Por revisar</span>}
          </span>)}
        </button>)}
        {data.count>50 && <div className="mt-3 flex justify-between">
          <button className="chip" disabled={!offset} onClick={()=>change({offset:offset-50})}>Anterior</button>
          <span>{offset+1}–{offset+data.details.length}</span>
          <button className="chip" disabled={offset+50>=data.count} onClick={()=>change({offset:offset+50})}>Siguiente</button>
        </div>}
      </section>}
    </>}
    {editing && <EditTransaction tx={editing} onClose={()=>setEditing(null)} onSaved={bump}/>}
  </div>;
}
