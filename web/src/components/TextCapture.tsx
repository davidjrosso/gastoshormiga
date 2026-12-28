import { useState } from 'react';
import { useAuth, useRefresh } from '../App';
import { api, ApiError, type Account, type Category } from '../lib/api';
import { cents, parseCapture, type Confirmation, type Draft } from '../lib/capture';
import { money, todayISO } from '../lib/format';

export default function TextCapture() {
  const {me}=useAuth();
  const {bump}=useRefresh();
  const [text,setText]=useState('');
  const [accounts,setAccounts]=useState<Account[]>([]);
  const [categories,setCategories]=useState<Category[]>([]);
  const [drafts,setDrafts]=useState<Draft[]>([]);
  const [operation,setOperation]=useState('');
  const [last,setLast]=useState('');
  const [busy,setBusy]=useState(false);
  const [uncertain,setUncertain]=useState(false);
  const [error,setError]=useState('');
  const [success,setSuccess]=useState('');

  async function prepare() {
    if(!me || busy) return;
    setError(''); setSuccess(''); setBusy(true);
    try {
      if(text.trim()===last && !window.confirm('Ya confirmaste ese mensaje. ¿Es otra compra igual?')) return;
      const [options,cats]=await Promise.all([api.accounts(),api.categories()]);
      const rows=parseCapture(text,todayISO(),options,cats,me.user.id);
      setOperation(crypto.randomUUID());
      setAccounts(options);
      setCategories(cats.filter(c=>c.kind==='gasto'));
      setDrafts(rows);
    } catch(e) { setError(e instanceof Error?e.message:'No se pudieron preparar los gastos.'); }
    finally {setBusy(false);}
  }

  function update(index:number,patch:Partial<Draft>){
    setDrafts(old=>old.map((row,i)=>i===index?{...row,...patch}:row));
  }

  async function save(){
    if(busy) return;
    const selected:Confirmation[]=[];
    for(const row of drafts.filter(d=>d.selected)){
      const {accountId,date,concept,merchant,recipient,categoryId,paidByUserId}=row;
      const amountMinor=cents(row.amount);
      const currency=accounts.find(a=>a.accountId===accountId)?.currency;
      if(!amountMinor || !date || (currency!=='ARS' && currency!=='USD') || (row.currency && currency!==row.currency)) {
        setError('Revisá fecha, importe y cuenta de cada gasto seleccionado.');return;
      }
      selected.push({accountId,date,concept,merchant,recipient,categoryId,paidByUserId,amountMinor,currency});
    }
    if(!selected.length) return;
    setBusy(true);setError('');
    try {
      const result=await api.confirmCapture(operation,selected);
      const amounts=(['ARS','USD'] as const).filter(c=>result.totals[c]).map(c=>money(result.totals[c],c));
      setSuccess((result.ids.length===1?'Gasto guardado':result.ids.length+' gastos guardados')+' · '+amounts.join(' y '));
      setLast(text.trim());setText('');setDrafts([]);setUncertain(false);
      bump();
    } catch(e) {
      if(e instanceof ApiError && e.status<500) setError(e.message);
      else {
        setUncertain(true);
        setError('Sin respuesta del servidor. Reintentá esta misma confirmación para evitar duplicados.');
      }
    } finally {setBusy(false);}
  }

  return <section className="card space-y-2">
    {!drafts.length ? <form className="flex gap-2" onSubmit={e=>{e.preventDefault();void prepare();}}>
      <input className="input min-w-0" aria-label="Describí un gasto" placeholder="Gasté 35 mil en nafta…"
        maxLength={800} value={text} disabled={busy} onChange={e=>setText(e.target.value)}/>
      <button className="btn-primary" disabled={busy || !text.trim()}>Revisar</button>
    </form> : <>
      <h2 className="font-bold">Revisá antes de guardar</h2>
      <p className="break-words text-sm">{text}</p>
      {drafts.map((d,i)=><fieldset key={i} disabled={busy||uncertain} className="space-y-2 border-t pt-2">
        <label className="flex items-center gap-2 font-medium">
          <input type="checkbox" checked={d.selected} onChange={e=>update(i,{selected:e.target.checked})}/>
          Gasto {i+1}
        </label>
        {d.selected && <>
          <div className="grid grid-cols-2 gap-2">
            <label className="min-w-0 text-sm">Monto
              <input inputMode="decimal" className="input" value={d.amount} onChange={e=>update(i,{amount:e.target.value})}/>
            </label>
            <label className="min-w-0 text-sm">Fecha
              <input type="date" className="input min-w-0 px-1" value={d.date} onChange={e=>update(i,{date:e.target.value})}/>
            </label>
          </div>
          <label className="block text-sm">Cuenta {d.method && '· '+d.method} {d.currency}
            <select className="input" value={d.accountId} onChange={e=>update(i,{accountId:e.target.value})}>
              <option value="">Elegí cuenta y moneda</option>
              {accounts.filter(a=>!d.currency||a.currency===d.currency).map(a=>
                <option key={a.accountId} value={a.accountId}>{a.name} · {a.currency}</option>)}
            </select>
          </label>
          <input aria-label="Concepto" className="input" placeholder="Concepto" maxLength={160} value={d.concept} onChange={e=>update(i,{concept:e.target.value})}/>
          <select aria-label="Categoría" className="input" value={d.categoryId??''} onChange={e=>update(i,{categoryId:e.target.value||null})}>
            <option value="">Sin categoría · revisar después</option>
            {categories.map(c=><option value={c.id} key={c.id}>{c.parentId && categories.find(p=>p.id===c.parentId)?.name+' › '}{c.name}</option>)}
          </select>
          <input aria-label="Comercio" className="input" maxLength={160} placeholder="Comercio" value={d.merchant} onChange={e=>update(i,{merchant:e.target.value})}/>
          <input aria-label="Para quién" className="input" maxLength={160} placeholder="Para quién · pendiente" value={d.recipient} onChange={e=>update(i,{recipient:e.target.value})}/>
          <label className="block text-sm">Pagó
            <select className="input" value={d.paidByUserId} onChange={e=>update(i,{paidByUserId:e.target.value})}>
              {me?.members.map(m=><option key={m.id} value={m.id}>{m.displayName}</option>)}
            </select>
          </label>
        </>}
      </fieldset>)}
      <div className="flex gap-2">
        <button className="btn-ghost" disabled={busy} onClick={()=>{
          if(uncertain && !window.confirm('El registro podría haberse guardado. Revisá Movimientos antes de volver a cargarlo. ¿Salir?'))return;
          setDrafts([]);setError('');setUncertain(false);
        }}>Cancelar</button>
        <button className="btn-primary flex-1" disabled={busy||!drafts.some(d=>d.selected)} onClick={save}>
          {busy?'Guardando…':uncertain?'Reintentar':'Confirmar · '+drafts.filter(d=>d.selected).length}
        </button>
      </div>
    </>}
    {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
    {success && <p className="text-sm font-medium" role="status">{success}</p>}
    {!drafts.length && !success && <p className="text-xs text-ink-mute">Escribí o dictá con el teclado. El botón + abre la carga manual.</p>}
  </section>;
}
