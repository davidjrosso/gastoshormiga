import {useState,useEffect} from 'react';
import {api,type Account} from '../lib/api';
import {useRefresh} from '../App';

export default function AccountsPanel(){
  const {token,bump}=useRefresh();
  const [accounts,setAccounts]=useState<Account[]>([]);
  const [name,setName]=useState('');
  const [currency,setCurrency]=useState('ARS');
  const [type,setType]=useState('tarjeta');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  useEffect(()=>{
    let active=true;
    api.accounts().then(rows=>{if(active)setAccounts(rows);}).catch(()=>{if(active)setMessage('No se pudieron leer las cuentas.');});
    return ()=>{active=false;};
  },[token]);
  async function add(){
    if(!name.trim()||busy)return;
    setBusy(true);
    try{
      await api.createAccount({name:name.trim(),type,currency});
      setName('');setMessage('Cuenta creada.');bump();
    }catch{setMessage('Actualizá la lista antes de volver a intentar.');}
    finally{setBusy(false);}
  }
  return <details className="card">
    <summary className="cursor-pointer font-semibold">Cuentas y tarjetas</summary>
    {accounts.map(a=><p className="py-1 text-sm" key={a.accountId}>{a.name} · {a.currency}</p>)}
    <form className="mt-3 space-y-2" onSubmit={e=>{e.preventDefault();void add();}}>
      <input className="input" required maxLength={100} aria-label="Nombre de cuenta" placeholder="Alias, sin números de tarjeta" value={name} onChange={e=>setName(e.target.value)}/>
      <div className="flex gap-2">
        <select className="input" aria-label="Tipo de cuenta" value={type} onChange={e=>setType(e.target.value)}>
          <option value="tarjeta">Tarjeta</option><option value="banco">Banco</option><option value="efectivo">Efectivo</option>
        </select>
        <select className="input" aria-label="Moneda de cuenta" value={currency} onChange={e=>setCurrency(e.target.value)}>
          <option>ARS</option><option>USD</option>
        </select>
      </div>
      <button disabled={busy||!name.trim()} className="btn-primary">Crear cuenta</button>
      {message&&<p role="status">{message}</p>}
    </form>
  </details>;
}
