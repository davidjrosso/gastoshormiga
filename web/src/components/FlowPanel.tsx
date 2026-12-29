import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {useAuth,useRefresh} from '../App';
import {api,ApiError,type Flow,type Account} from '../lib/api';
import {acceptSeparate} from '../lib/confirm';
import {money} from '../lib/format';

export default function FlowPanel({period,currency}:{period:string;currency:'ARS'|'USD'}){
  const {token,bump}=useRefresh();
  const {me}=useAuth();
  const [data,setData]=useState<Flow>();
  const [accounts,setAccounts]=useState<Account[]>([]);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    let active=true;
    setData(undefined);setError('');
    Promise.all([api.flow(period,currency),api.accounts()]).then(([flow,a])=>{
      if(active){setData(flow);setAccounts(a);}
    }).catch(()=>{if(active)setError('No se pudo cargar el resumen mensual.');});
    return ()=>{active=false;};
  },[period,currency,token]);
  const amount=(n:number)=>money(n,currency);
  async function pay(p:Flow['fixed'][number]){
    if(!me||busy||!window.confirm('¿Ya pagaste '+amount(p.amountMinor)+' por '+p.description+' el '+p.date+'? Si lo cargaste por otra vía, cancelá para evitar duplicarlo.'))return;
    setBusy(true);setError('');
    try{
      try{await api.confirmFixed(period,currency,p.stamp,me.user.id);}
      catch(e){
        if(!(e instanceof ApiError&&e.match&&acceptSeparate(e.match)))throw e;
        await api.confirmFixed(period,currency,p.stamp,me.user.id,e.match.token);
      }
      bump();
    }catch(e){setError(e instanceof Error?e.message:'Revisá los pagos antes de reintentar.');}
    finally{setBusy(false);}
  }
  return <section className="card space-y-2 text-sm">
    {error&&<p role="alert">{error} <button className="underline" onClick={bump}>Actualizar</button></p>}
    {data&&data.period===period&&<>
      <div className="grid grid-cols-2 gap-2">
        <div>Ingresos registrados<strong className="block break-words text-lg">{amount(data.income)}</strong></div>
        <div>Gastos efectivos<strong className="block break-words text-lg">{amount(data.spent)}</strong></div>
      </div>
      <details className="border-t pt-2">
        <summary className="cursor-pointer py-1">Fijos por confirmar · {amount(data.fixed.reduce((n,p)=>n+p.amountMinor,0))}</summary>
        {data.fixed.map(p=><div key={p.stamp} className="border-t py-2">
          <p>{p.date} · {p.description} · {amount(p.amountMinor)}</p>
          <p>{accounts.find(a=>a.accountId===p.accountId)?.name} · {me?.members.find(m=>m.id===p.paidByUserId)?.displayName??'Compartido'}</p>
          {!!p.legacy&&<p>Generado anteriormente · revisar pago</p>}
          {p.date<=data.today&&<button className="btn-primary mt-2" disabled={busy} onClick={()=>void pay(p)}>Confirmar pago</button>}
        </div>)}
        <Link className="block py-2 underline" to="/fijos">Administrar fijos</Link>
      </details>
      <p>Gastos futuros registrados del mes · {amount(data.scheduled)}</p>
      <p>Cuotas estimadas para {data.next} · {amount(data.installments)}</p>
      <p className="text-xs">Los previstos y las proyecciones quedan fuera del gasto efectivo.</p>
    </>}
  </section>;
}
