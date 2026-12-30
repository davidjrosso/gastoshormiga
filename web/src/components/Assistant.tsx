import {argentinaDate} from '../lib/format';
import {dayLabel} from '../lib/format';
import {useEffect,useState} from 'react';
import PeriodAnswer from './PeriodAnswer';
import TextCapture from './TextCapture';
import {api,type Report,type Answer,type Daily,type SpendingQuery} from '../lib/api';
import {money} from '../lib/format';
import {useRefresh} from '../App';

const examples=['Gastos hoy','Gastos personales esta semana','Comparar el trimestre pasado','Recurrentes este semestre','¿En qué gasté más este mes?', 'Top comercios', 'Gastos por revisar', 'Total en USD el mes pasado'];
type View=(query:SpendingQuery,names:string[])=>void;

export default function Assistant({onView,onOpen,expanded=false}:{onView:View;onOpen:(id:string)=>void;expanded?:boolean}) {
  const [open,setOpen]=useState(expanded);
  const [report,setReport]=useState<Report>();
  const [proposal,setProposal]=useState('');
  const [remind,setRemind]=useState('');
  const [message,setMessage]=useState('');
  const [chat,setChat]=useState<Array<{question:string;answer:Answer}>>([]);
  const [daily,setDaily]=useState<Daily>();
  const [at,setAt]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const {token}=useRefresh();
  useEffect(()=>{setChat([]);setReport(undefined);},[token]);
  useEffect(()=>{
    let active=true;
    const load=()=>api.daily().then(d=>{
      if(active){setDaily(d);setRemind(v=>v||d.remindAt||'21:00');setAt(value=>value||d.at);}
    }).catch(()=>{if(active && open)setError('No se pudieron actualizar los informes.');});
    void load();
    const timer=window.setInterval(load,60000);
    return ()=>{active=false;window.clearInterval(timer);};
  },[open]);

  async function perform(call:()=>Promise<void>){
    if(busy)return;
    setBusy(true);setError('');
    try {await call();}
    catch(e){setError(e instanceof Error?e.message:'No se pudo consultar el servidor.');}
    finally{setBusy(false);}
  }
  function ask(question:string) {
    void perform(async()=>{
      const previous=!report&&chat[0]?.question;
      if(previous && /^¿?y (el mes pasado|este mes|en (usd|ars))\??$/i.test(question.trim())){
        const change=question.toLowerCase().replace(/[¿?]/g,'').trim().slice(2);
        const omit=change.startsWith('en ')
          ? /\b(?:en )?(?:ars|usd|pesos|d[oó]lares)\b/gi
          : /\b(?:este mes|(?:el )?mes (?:pasado|anterior)|(?:en )?\d{4}-\d{2})\b/gi;
        question=previous.replace(omit,'').replace(/[¿?]/g,'').trim()+' '+change;
      }
      const action=await api.interpret(question.replace(/\b(\d{2})\/(\d{2})\/(\d{2})\b/g, '20$3-$2-$1'));
      if(action.tool==='draft'){
        if(proposal)throw Error('Terminá de revisar la propuesta anterior.');
        setProposal(question.replace(/^(anot[aá]|carg[aá]|compr[eé]|registr[aá]) /i,'Gasté '));setMessage('');return;
      }
      if(action.tool==='period'){
        setReport(await api.report(action.query));setMessage('');return;
      }
      const answer=await api.ask(question);
      setReport(undefined);
      setChat(old=>[{question,answer},...old].slice(0,5));
      setMessage('');
    });
  }
  function view(query:SpendingQuery,names:string[]) {
    onView(query,names);setOpen(false);
  }
  const ready=daily?.reports[0]?.day===daily?.day && !!daily?.reports.length;
  return <section className="card">
    <button className="flex w-full items-center justify-between gap-2 text-left" aria-expanded={open}
      onClick={()=>setOpen(!open)}>
      <strong>Preguntale a Hormiga</strong>
      <span className="text-xs">{ready?'Informe disponible': 'Consultas e informes'} {open?'▴':'▾'}</span>
    </button>
    {daily?.notice && <p role="status" className="mt-2 text-sm">Recordatorio · Revisá si cargaste todos los gastos de hoy.</p>}
    {open && <div className="mt-3 space-y-3">
      <p className="text-sm">Probá “Gastos del 01/01/26 al 15/01/26”, un nombre exacto por mes o “Gasté 3500 en café”. Por defecto, todos los destinatarios en ARS.</p>
      <form onSubmit={e=>{e.preventDefault();ask(message);}} className="flex gap-2">
        <input className="input min-w-0" maxLength={240} value={message} aria-label="Consulta de gastos"
          placeholder="¿Cuánto gasté hoy?" onChange={e=>setMessage(e.target.value)}/>
        <button className="btn-primary" disabled={busy||!message.trim()}>Preguntar</button>
      </form>
      <div className="flex flex-wrap gap-2">
        {examples.map(q=><button key={q} disabled={busy} className="chip bg-slate-100 dark:bg-slate-800" onClick={()=>ask(q)}>{q}</button>)}
      </div>
      {proposal&&<div><p>Propuesta para revisar</p><TextCapture initialText={proposal}/>
        <button className="underline" onClick={()=>setProposal('')}>Cerrar propuesta</button></div>}
      {report&&<PeriodAnswer key={JSON.stringify(report.query)} data={report} busy={busy} open={onOpen}
        turn={page=>void perform(async()=>setReport(await api.report(report.query,report.previous!==null,page)))}
        verify={()=>void perform(async()=>setReport(await api.report(report.query,true)))}/>}
      {!report && !!chat.length && <div className="flex flex-wrap gap-2">
        {['¿Y el mes pasado?',chat[0].answer.query.currency==='ARS'?'¿Y en USD?':'¿Y en ARS?'].map(q=>
          <button className="text-sm underline" key={q} disabled={busy} onClick={()=>ask(q)}>{q}</button>)}
      </div>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {chat.map(({question,answer:a},i)=><article key={i} className="space-y-1 rounded-xl bg-slate-100 p-3 text-sm dark:bg-slate-800">
        <p className="break-words font-semibold">{dayLabel(question)}</p>
        <p>{a.query.period} · {a.query.currency} · Imputado · {a.scope}</p>
        {a.count?<><p className="text-xl font-bold">{money(a.totalMinor,a.query.currency)}</p>
          <p>{a.count} mov. · Principales grupos por neto</p>
          {a.groups.map(g=><p className="flex flex-wrap justify-between break-words" key={JSON.stringify(g.key)}>
            <span>{g.name}</span><strong>{money(g.totalMinor,a.query.currency)}</strong></p>)}
          <button className="underline" onClick={()=>view(a.query,a.query.filters.length?[a.scope]:[])}>Ver movimientos y filtros →</button>
        </>:<p>No tengo suficientes gastos registrados para contestar.</p>}
        <p className="text-xs">{a.warning}</p>
      </article>)}
      {daily && <div className="space-y-3 border-t pt-3">
        <h3 className="font-bold">Recordatorio de revisión</h3>
        <p className="text-sm">Dentro de Hormiga · {daily.remindAt??'Desactivado'} · Buenos Aires</p>
        <div className="flex flex-wrap gap-2">
          <input type="time" className="input w-auto" aria-label="Hora del recordatorio" value={remind} onChange={e=>setRemind(e.target.value)}/>
          <button className="underline" disabled={busy||!remind} onClick={()=>void perform(async()=>setDaily(await api.reminder(remind)))}>Guardar aviso</button>
          {daily.remindAt&&<button disabled={busy} onClick={()=>void perform(async()=>setDaily(await api.reminder(null)))}>Quitar aviso</button>}
        </div>
        <h3 className="font-bold">Informe diario</h3>
        <p className="text-sm">{daily.enabled?'Activo a las '+daily.at:'Desactivado'} · Buenos Aires · Solo dentro de Hormiga</p>
        <div className="flex flex-wrap items-center gap-2">
          <input type="time" className="input w-auto" aria-label="Hora del informe" value={at} onChange={e=>setAt(e.target.value)}/>
          <button className="btn-primary" disabled={busy||!at} onClick={()=>void perform(async()=>{
            setDaily(await api.setDaily(true,at));
          })}>{daily.enabled?'Guardar hora':'Activar'}</button>
          {daily.enabled && <button disabled={busy} className="underline" onClick={()=>void perform(async()=>{
            setDaily(await api.setDaily(false,daily.at));setAt(daily.at);
          })}>Desactivar</button>}
        </div>
        <button className="text-sm underline" disabled={busy} onClick={()=>void perform(async()=>{
          setDaily(await api.checkin(daily.day,!daily.checked));
        })}>{daily.checked?'Hoy informaste que no tuviste gastos · Deshacer':'Hoy no tuve gastos'}</button>
        {daily.reports.map(r=><details key={r.day} className="rounded-xl bg-slate-100 p-3 text-sm dark:bg-slate-800">
          <summary className="cursor-pointer font-semibold">{dayLabel(r.day)} · {new Date(r.createdAt).toLocaleTimeString('es-AR',{timeZone:'America/Argentina/Buenos_Aires',hour:'2-digit',minute:'2-digit'})}</summary>
          <p className="mt-2">Gastos imputados del hogar. Generado el {argentinaDate(r.createdAt)}. Cobertura parcial.</p>
          {!r.facts.some(f=>f.today.count) && <p>{daily.checked && r.day===daily.day?'Sin gastos informados por vos.':'Sin registros con fecha de ese día. Revisá si falta cargar algo.'}</p>}
          {r.facts.filter(f=>f.count).map(f=><div className="mt-2" key={f.currency}>
            <strong>{f.currency} · Día {money(f.today.totalMinor,f.currency)} · Mes {money(f.totalMinor,f.currency)}</strong>
            {f.top && <p>Mayor neto mensual · {f.top.name} · {money(f.top.totalMinor,f.currency)}</p>}
            <p>Por revisar en el mes · {f.pending.count} mov. · {money(f.pending.totalMinor,f.currency)}</p>
            <button className="underline" onClick={()=>view({basis:'booked',period:r.day.slice(0,7),currency:f.currency,filters:[],pending:false,offset:0,groupBy:'category'},[])}>Ver mes actualizado →</button>
          </div>)}
        </details>)}
      </div>}
    </div>}
  </section>;
}
