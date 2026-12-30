import MobileSettings from './MobileSettings';
import {useState,useEffect} from 'react';
import {api,type Account} from '../lib/api';
import {money,amountForInput} from '../lib/format';
import {useRefresh} from '../App';

export default function AccountsPanel(){
  const {token,bump}=useRefresh();
  const [accounts,setAccounts]=useState<Account[]>([]);
  const [name,setName]=useState('');
  const [currency,setCurrency]=useState('ARS');
  const [type,setType]=useState('tarjeta');
  const [initial,setInitial]=useState('');
  const [editing,setEditing]=useState<Account>();
  const [value,setValue]=useState('');
  async function save(){
    if(!editing||editing.openingBalanceMinor===undefined||busy)return;
    setBusy(true);setMessage('');
    try{
      await api.setOpening(editing.accountId,value,editing.openingBalanceMinor);
      setEditing(undefined);setMessage('Saldo inicial actualizado.');bump();
    }catch(e){setMessage(e instanceof Error?e.message:'Revisá el saldo antes de reintentar.');}
    finally{setBusy(false);}
  }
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
      await api.createAccount({name:name.trim(),type,currency,openingBalance:initial.trim()||'0'});
      setInitial('');
      setName('');setMessage('Cuenta creada.');bump();
    }catch{setMessage('Actualizá la lista antes de volver a intentar.');}
    finally{setBusy(false);}
  }
  return <><MobileSettings accounts={accounts}/><details className="card">
    <summary className="cursor-pointer font-semibold">Cuentas y tarjetas</summary>
    <p className="my-2 text-sm">El saldo inicial es el que tenías antes del primer movimiento. Cambiarlo ajusta la disponibilidad histórica sin generar ingresos. Para deuda inicial usá un valor negativo.</p>
    {message&&<p role="status" className="py-2">{message}</p>}
    {accounts.map(a=><div className="border-t py-2 text-sm" key={a.accountId}>
      <strong>{a.name} · {a.currency}</strong>
      {editing?.accountId===a.accountId?<form onSubmit={e=>{e.preventDefault();void save();}}>
        <label>Saldo inicial<input className="input" required value={value} onChange={e=>setValue(e.target.value)}/></label>
        <button className="btn-primary mt-2" disabled={busy}>Guardar saldo</button>
        <button className="btn-ghost" type="button" disabled={busy} onClick={()=>setEditing(undefined)}>Cancelar</button>
      </form>:<button className="block py-2 text-left underline" disabled={busy||a.openingBalanceMinor===undefined} onClick={()=>{
        setEditing(a);setMessage('');setValue((a.openingBalanceMinor!<0?'-':'')+amountForInput(a.openingBalanceMinor!));
      }}>Editar saldo inicial · {money(a.openingBalanceMinor??0,a.currency as 'ARS'|'USD')}</button>}
    </div>)}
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
      <label>Saldo inicial opcional<input className="input" placeholder="0,00" value={initial} onChange={e=>setInitial(e.target.value)}/></label>
      <button disabled={busy||!name.trim()} className="btn-primary">Crear cuenta</button>

    </form>
  </details></>;
}
