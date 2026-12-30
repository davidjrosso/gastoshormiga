import {dayLabel} from '../lib/format';
import DateInput from './DateInput';
import {useDraftLock} from '../lib/useDraftLock';
import {confirmEntry} from '../lib/confirm';
import { draftStore,type Entry,type Favorite } from '../lib/draft-store';
import { useEffect, useMemo, useState } from 'react';
import { useAuth, useRefresh } from '../App';
import { api, ApiError, type Account, type Category } from '../lib/api';
import {defaultAccount, mobileKey, preferences} from '../lib/mobile';
import { cents, parseCapture, type Confirmation, type Draft } from '../lib/capture';
import { money, todayISO } from '../lib/format';

export default function TextCapture({initialText=''}:{initialText?:string}) {
  const {me}=useAuth();
  const {bump}=useRefresh();
  const store=useMemo(()=>draftStore(me!.household.id,me!.user.id,()=>localStorage),[me!.household.id,me!.user.id]);
  const [saved,setSaved]=useState<Entry[]>([]);
  const [online,setOnline]=useState(navigator.onLine);
  const [favorites,setFavorites]=useState<Favorite[]>([]);
  const [text,setText]=useState(initialText);
  const [accounts,setAccounts]=useState<Omit<Account,'balanceMinor'>[]>([]);
  const [categories,setCategories]=useState<Category[]>([]);
  const [drafts,setDrafts]=useState<Draft[]>([]);
  const [operation,setOperation]=useState('');
  const owns=useDraftLock(drafts.length?operation:'');
  useEffect(()=>{
    if(!owns||!operation||!drafts.length)return;
    const current=store.list().find(e=>e.id===operation);
    if(!current){setDrafts([]);setText('');setOperation('');return;}
    setDrafts(current.rows);setUncertain(!!current.confirmed);
  },[owns,operation,store]);
  const [last,setLast]=useState('');
  const [busy,setBusy]=useState(false);
  const [uncertain,setUncertain]=useState(false);
  const [error,setError]=useState('');
  const [success,setSuccess]=useState('');

  // Never replay editable proposals. A failed request keeps the exact frozen batch.
  useEffect(()=>{
    if(!online) return;
    let active=true;
    async function flush(){
      let entries:Entry[];
      try {entries=store.list();} catch {return;}
      for(const entry of entries){
        if(!entry.confirmed || !active)continue;
        try {
          await confirmEntry(store,entry,me!.user.id,false);
          if(!active)return;

          setSaved(store.list());
          window.dispatchEvent(new Event('hormiga-queue'));
          setSuccess('Se sincronizó una carga pendiente.');
          setOperation(current=>{
            if(current===entry.id) return '';
            return current;
          });
          bump();
        }catch(e) {
          if(active && e instanceof ApiError && e.status===400){setError(e.message+' Revisá el borrador o abrí +.');setSaved(store.list());}
        }
      }
    }
    void flush();
    return ()=>{active=false;};
  },[online,store]);
  useEffect(()=>{
    if(!operation && uncertain) {setDrafts([]);setText('');setUncertain(false);setError('');}
  },[operation,uncertain]);
  const storageError='No se pudo guardar en este dispositivo. Revisá el almacenamiento antes de salir.';
  useEffect(()=>{
    let active=true;
    try {
      const catalog=store.catalog();
      setAccounts(catalog.accounts); setCategories(catalog.categories);
      setSaved(store.list()); setFavorites(store.favorites());
    } catch {setError(storageError);}
    const refresh=()=>Promise.all([api.accounts(),api.categories()]).then(([a,c])=>{
      if(!active) return;
      setAccounts(a);setCategories(c.filter(v=>v.kind==='gasto'));
      try {store.cache(a,c);} catch {setError(storageError);}
    }).catch(()=>{});
    void refresh();
    const sync=()=>{try{setSaved(store.list());}catch{setError(storageError);}};
    window.addEventListener('storage',sync);
    window.addEventListener('hormiga-queue',sync);
    const status=()=>{setOnline(navigator.onLine);if(navigator.onLine) void refresh();};
    window.addEventListener('online',status);
    window.addEventListener('offline',status);
    return ()=>{active=false;window.removeEventListener('storage',sync);window.removeEventListener('hormiga-queue',sync);window.removeEventListener('online',status);window.removeEventListener('offline',status);};
  },[store]);

  function resume(entry:Entry) {
    setText(entry.text);setDrafts(entry.rows);setOperation(entry.id);
    setError('');setSuccess('');setUncertain(!!entry.confirmed);
  }
  function persist(entry:Entry) {
    store.save(entry);
    setSaved(store.list());
  }
  function favorite(row:Draft) {
    const rest=favorites.filter(f=>f.concept!==row.concept || f.merchant!==row.merchant || f.accountId!==row.accountId);
    try {
      store.favoritesSet([row,...rest]);
      setFavorites(store.favorites());setSuccess('Favorito guardado sin importe.');
    } catch {setError(storageError);}
  }
  function quick(f?:Favorite) {
    if(!me) return;
    if(text.trim()&&!cents(text)){setError('Para usar carga rápida escribí solo el monto. Para una descripción, tocá Revisar.');return;}
    const entry:Entry={id:crypto.randomUUID(),text:'',rows:[{
      amount:cents(text)?text:'',date:todayISO(),concept:'',merchant:'',recipient:'',
      accountId:defaultAccount(accounts, preferences(mobileKey(me)).account),paidByUserId:me.user.id,categoryId:null,currency:'',method:'',selected:true,...f,
    }]};
    resume(entry);
    try {persist(entry);} catch {setError(storageError);}
  }
  async function prepare() {
    if(!me || busy) return;
    setError(''); setSuccess(''); setBusy(true);
    try {
      if(text.trim()===last && !window.confirm('Ya confirmaste ese mensaje. ¿Es otra compra igual?')) return;
      const preferred = preferences(mobileKey(me)).account;
      const rows=parseCapture(text,todayISO(),accounts,categories,me.user.id).map(row =>
        row.method || row.accountId ? row : {...row, accountId:defaultAccount(accounts, preferred, row.currency)});
      const entry={id:crypto.randomUUID(),text,rows};
      resume(entry);
      persist(entry);
    } catch(e) { setError(e instanceof Error?e.message:'No se pudieron preparar los gastos.'); }
    finally {setBusy(false);}
  }

  function update(index:number,patch:Partial<Draft>){
    const rows=drafts.map((row,i)=>i===index?{...row,...patch}:row);
    setDrafts(rows);
    try {persist({id:operation,text,rows});setError('');} catch {setError(storageError);}
  }

  async function save(){
    if(busy) return;
    const selected:Confirmation[]=[];
    const frozen=saved.find(e=>e.id===operation)?.confirmed;
    if(frozen) selected.push(...frozen);
    else for(const row of drafts.filter(d=>d.selected)){
      const {accountId,date,concept,merchant,recipient,categoryId,paidByUserId}=row;
      const amountMinor=cents(row.amount);
      const currency=accounts.find(a=>a.accountId===accountId)?.currency;
      if(!amountMinor || !date || (currency!=='ARS' && currency!=='USD') || (row.currency && currency!==row.currency)) {
        setError('Revisá fecha, importe y cuenta de cada gasto seleccionado.');return;
      }
      selected.push({accountId,date,concept,merchant,recipient,categoryId,paidByUserId,amountMinor,currency});
    }
    if(!selected.length) return;
    const entry={id:operation,text,rows:drafts,confirmed:selected};
    setUncertain(true);
    setBusy(true);setError('');
    try {
      const result=await confirmEntry(store,entry,me!.user.id);
      setSaved(store.list());
      const amounts=(['ARS','USD'] as const).filter(c=>result.totals[c]).map(c=>money(result.totals[c],c));
      setSuccess((result.ids.length===1?'Gasto guardado':result.ids.length+' gastos guardados')+' · '+amounts.join(' y '));
      setLast(text.trim());setText('');setDrafts([]);setUncertain(false);
      bump();
    } catch(e) {
      if(e instanceof ApiError && e.status===409){setError(e.message);return;}
      if(e instanceof ApiError && e.status===400) {
        try {setSaved(store.list());setUncertain(false);setError(e.message);}
        catch {setError(storageError);}
      }
      else {
        try {setSaved(store.list());if(!store.pending(operation)){setUncertain(false);setError(storageError);return;}}catch{setError(storageError);return;}
        setUncertain(true);
        setError('Sin respuesta del servidor. Reintentá esta misma confirmación para evitar duplicados.');
      }
    } finally {setBusy(false);}
  }

  const single=drafts.length===1&&drafts[0].selected?drafts[0]:null;
  const account=accounts.find(a=>a.accountId===single?.accountId);
  return <section className="card space-y-2">
    {!online && <p role="status" className="text-sm">Sin conexión · borradores en este dispositivo</p>}
    {!drafts.length && saved.map(entry=><button key={entry.id} className="block w-full rounded-xl bg-amber-100 p-2 text-left text-sm text-amber-950" onClick={()=>resume(entry)}>
      {entry.confirmed?'Pendiente de sincronizar':'Continuar borrador'} · {entry.rows[0]?.concept||entry.text||'Sin concepto'} · {dayLabel(entry.rows[0]?.date)}
    </button>)}
    {!drafts.length ? <form className="flex gap-2" onSubmit={e=>{e.preventDefault();void prepare();}}>
      <input className="input min-w-0" aria-label="Describí un gasto" placeholder={favorites.length?'Monto o descripción…':'Gasté 35 mil en nafta…'}
        maxLength={800} value={text} disabled={busy} onChange={e=>setText(e.target.value)}/>
      <button className="btn-primary" disabled={busy || !text.trim()}>Revisar</button>
    </form> : <>
      {!owns && <p>Esperando el cierre del borrador en otra pestaña.</p>}
      <h2 className="font-bold">Revisá antes de guardar</h2>
      <p className="break-words text-sm">{text}</p>
      <p className="text-xs">{uncertain?'Confirmación pendiente. Reintentá al recuperar conexión.':'Borrador local · solo se registra al confirmar.'}</p>
      {single && account && (account.currency==='ARS'||account.currency==='USD') && !!cents(single.amount) && !text && !uncertain && <button
        className="btn-primary w-full break-words" disabled={!owns||busy} onClick={save}>
        Confirmar {money(cents(single.amount),account.currency)} · {single.concept||'Gasto'} · {account.name}
      </button>}
      {drafts.map((d,i)=><fieldset key={i} disabled={!owns||busy||uncertain} className="space-y-2 border-t pt-2">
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
              <DateInput className="input min-w-0 px-1" value={d.date} onChange={e=>update(i,{date:e.target.value})}/>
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
          <button type="button" className="text-sm underline" disabled={!d.concept.trim()||!d.accountId} onClick={()=>favorite(d)}>Guardar favorito sin monto</button>
          <label className="block text-sm">Pagó
            <select className="input" value={d.paidByUserId} onChange={e=>update(i,{paidByUserId:e.target.value})}>
              {me?.members.map(m=><option key={m.id} value={m.id}>{m.displayName}</option>)}
            </select>
          </label>
        </>}
      </fieldset>)}
      <div className="flex gap-2">
        <button className="btn-ghost" disabled={busy} onClick={()=>{
          setDrafts([]);setText('');setError('');setUncertain(false);
        }}>Dejar pendiente</button>
        <button className="btn-primary flex-1" disabled={!owns||busy||!drafts.some(d=>d.selected)} onClick={save}>
          {busy?'Guardando…':uncertain?'Reintentar':'Confirmar · '+drafts.filter(d=>d.selected).length}
        </button>
      </div>
      {owns && !uncertain && <button className="text-sm underline" disabled={busy} onClick={()=>{store.remove(operation);setSaved(store.list());setDrafts([]);setText('');setError('');}}>Descartar borrador</button>}
    </>}
    {!drafts.length && <div className="flex flex-wrap gap-2">
      <button className="chip bg-slate-100 dark:bg-slate-800" onClick={()=>quick()}>Carga rápida</button>
      {favorites.map((f,i)=><span key={i} className="chip bg-amber-100 text-amber-950 min-h-11">
        <button onClick={()=>quick(f)}>★ {f.concept} {f.merchant}</button>
        <button className="ml-2" aria-label={'Quitar favorito '+f.concept} onClick={()=>{
          try {store.favoritesSet(favorites.filter((_,j)=>i!==j));setFavorites(store.favorites());}catch{setError(storageError);}
        }}>×</button>
      </span>)}
    </div>}
    {error && <p className="text-sm text-red-600" role="alert">{dayLabel(error)}</p>}
    {success && <p className="text-sm font-medium" role="status">{success}</p>}
    {!drafts.length && !success && <p className="text-xs text-ink-mute">Escribí o dictá con el teclado. El botón + abre la carga manual.</p>}
  </section>;
}
