import {dayLabel} from '../lib/format';
import DateInput from './DateInput';
import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {useAuth,useRefresh} from '../App';
import {api,ApiError,type Flow,type Account} from '../lib/api';
import {cents} from '../lib/capture';
import {money,amountForInput} from '../lib/format';

export default function FlowPanel({period,currency}:{period:string;currency:'ARS'|'USD'}){
  const {token,bump}=useRefresh();
  const {me}=useAuth();

  const [data,setData]=useState<Flow>();
  const [accounts,setAccounts]=useState<Account[]>([]);
  const [error,setError]=useState('');

  useEffect(()=>{
    let active=true;
    setData(undefined);setError('');
    Promise.all([api.flow(period,currency),api.accounts()]).then(([flow,a])=>{
      if(active){setData(flow);setAccounts(a);}
    }).catch(()=>{if(active)setError('No se pudo cargar el resumen mensual.');});
    return ()=>{active=false;};
  },[period,currency,token]);
  const amount=(n:number)=>money(n,currency);
  return <section className="card space-y-2 text-sm">
    {error&&<p role="alert">{error} <button className="underline" onClick={bump}>Actualizar</button></p>}
    {data&&data.period===period&&data.currency===currency&&<>
      <div className="grid grid-cols-2 gap-2">
        <div>Ingresos registrados<strong className="block break-words text-lg">{amount(data.income)}</strong></div>
        <div>Gastos imputados<strong className="block break-words text-lg">{amount(data.spent)}</strong></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1 rounded-xl bg-slate-100 p-3 dark:bg-slate-800">
        <strong>Resultado del mes</strong><strong className="break-all text-lg">{amount(data.result)}</strong>
      </div>
      <p>Consumos netos con tarjeta incluidos en gastos · {amount(data.cardSpent)}</p>
      <p>Pagos de tarjeta por transferencia · {amount(data.debtPaid)}</p>
      <p className="text-xs">Al pagar un resumen transferí el dinero a la tarjeta. El pago reduce deuda y queda fuera del resultado.</p>
      <div className="border-t pt-2">
        <p>Disponible registrado al {dayLabel(data.cutoff)}</p>
        <strong className="block break-all text-xl">{amount(data.available)}</strong>
        <p className="text-xs">Efectivo y bancos activos · saldo inicial y movimientos acumulados. Depende de las cargas y transferencias registradas.</p>
      </div>
      <h3 className="border-t pt-2 font-semibold">Compromisos pendientes</h3>
      <details>
        <summary className="cursor-pointer py-1">Fijos por confirmar · {amount(data.planned)}</summary>
        {data.fixed.map(p=><div key={p.stamp} className="border-t py-2">
          <p>{dayLabel(p.date)} · {p.description} · {amount(p.amountMinor)}</p>
          <p>{accounts.find(a=>a.accountId===p.accountId)?.name} · {me?.members.find(m=>m.id===p.paidByUserId)?.displayName??'Compartido'}</p>
          {!!p.legacy&&<p>Generado anteriormente · revisar pago</p>}
          <PayFixed item={p} period={period} currency={currency} today={data.today}/>
        </div>)}
        <Link className="block py-2 underline" to="/fijos">Administrar fijos</Link>
      </details>
      <p>Gastos futuros registrados del mes · {amount(data.scheduled)}</p>
      <p>Cuotas estimadas para {data.next} · {amount(data.installments)}</p>
      <p className="text-xs">Los previstos y las proyecciones quedan fuera del gasto efectivo.</p>
    </>}
  </section>;
}

function PayFixed({item,period,currency,today}:{item:Flow['fixed'][number];period:string;currency:'ARS'|'USD';today:string}){
  const {me}=useAuth();
  const {bump}=useRefresh();
  const [editing,setEditing]=useState(false);
  const [date,setDate]=useState(item.date>today?today:item.date);
  const [value,setValue]=useState(amountForInput(item.amountMinor));
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [match,setMatch]=useState<ApiError['match']>();
  const amountMinor=cents(value);
  async function pay(link?:string){
    if(busy||!me||!amountMinor||!date||date>today)return;
    setBusy(true);setError('');
    try{
      await api.confirmFixed(period,currency,item.stamp,me.user.id,{date,amountMinor,link},match?.token);
      bump();
    }catch(e){
      if(e instanceof ApiError)setMatch(e.match);
      setError(e instanceof Error?e.message:'Sin respuesta. Revisá Movimientos antes de reintentar.');
    }finally{setBusy(false);}
  }
  if(!editing)return <button className="underline py-2" onClick={()=>setEditing(true)}>Registrar pago</button>;
  return <fieldset disabled={busy} className="space-y-2 pt-2">
    <div className="grid grid-cols-2 gap-2">
      <label>Importe real · {currency}<input className="input" inputMode="decimal" value={value}
        onChange={e=>{setValue(e.target.value);setMatch(undefined);setError('');}}/></label>
      <label className="min-w-0">Fecha de pago<DateInput className="input min-w-0" max={today} value={date}
        onChange={e=>{setDate(e.target.value);setMatch(undefined);setError('');}}/></label>
    </div>
    {error&&<p role="alert">{error}</p>}
    {!!match?.candidates?.length&&<p className="text-xs">Vincular conserva la fecha de imputación y el detalle del movimiento existente.</p>}
    {match?.candidates?.map(c=><button key={c.id} className="block w-full rounded-xl border p-3 text-left disabled:opacity-50"
      disabled={!c.allowed} onClick={()=>void pay(c.id)}>{c.allowed?'Vincular sin duplicar':'No vinculable'} · {dayLabel(c.label)}</button>)}
    <button className="btn-primary w-full" disabled={!amountMinor||!date||date>today} onClick={()=>void pay()}>
      {match?'Es otro pago · Registrar ':'Confirmar pago · '}{money(amountMinor,currency)}
    </button>
    <button className="underline" onClick={()=>{setEditing(false);setMatch(undefined);setError('');}}>Cancelar</button>
  </fieldset>;
}
