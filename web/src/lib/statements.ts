import { ApiError } from './api';
import type {
  StatementDocument,
  StatementRecord,
  Settlement,
  summarize,
} from '../../../server/src/statements/model';
export type {
  StatementDocument,
  StatementRecord,
  Settlement,
  LedgerLine,
  Currency,
} from '../../../server/src/statements/model';
export { summarize, holderKey, proportionalAllocation } from '../../../server/src/statements/model';
const base = `${import.meta.env.BASE_URL}api/statements`.replace(/\/{2,}/g, '/');
type Match={key:string;token:string;bank:string;date:string;close:string;amount:number;currency:string;holder:string;
  options:Array<{id:string;date:string;label:string;allowed:boolean}>};
class MatchRequest extends Error {constructor(public match:Match){super('Revisá las coincidencias.');}}
async function reconcile<T>(send:(choices:unknown[])=>Promise<T>){
  const choices:unknown[]=[];
  for(;;){
    try{return await send(choices);}
    catch(e){
      if(!(e instanceof MatchRequest))throw e;
      const m=e.match;
      const index=await chooseMatch(m);
      if(index===null)throw Error('Conciliación cancelada. No se incorporaron gastos.');
      choices.push({key:m.key,token:m.token,transactionId:index?m.options[index-1].id:null});
    }
  }
}
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${base}${path}`, {
    ...options,
    credentials: 'include',
    cache: 'no-store',
    headers:
      options.body && !(options.body instanceof FormData)
        ? { 'Content-Type': 'application/json' }
        : undefined,
  });
  const data = await response.json().catch(() => ({ error: 'Respuesta invalida del servidor.' }));
  if(response.status===409 && data.candidate)throw new MatchRequest(data.candidate);
  if (!response.ok)
    throw new ApiError(data.error ?? 'No se pudo completar la operacion.', response.status);
  return data;
}
export interface StatementListItem {
  id: string;
  status: string;
  closeDate: string;
  sourceName: string;
  summary: ReturnType<typeof summarize>;
}
export const statements = {
  movementSettings: () => request<{ users: { id: string; name: string }[]; mappings: { holder: string; userId: string | null }[] }>('/movement-settings'),
  configureMovements: (id: string, mappings: { holder: string; userId: string | null }[]) =>
    reconcile(choices=>request<{ created: number; linked: number; deferred: boolean }>(`/${id}/movements`, { method: 'POST', body: JSON.stringify({mappings,choices}) })),
  list: () => request<StatementListItem[]>(''),
  get: (id: string) => request<StatementRecord>(`/${id}`),
  importJson: (body:string)=>request<{record:StatementRecord;duplicate:boolean}>('/import-json',{method:'POST',body}),
  analyze: (file: File) => {
    const form = new FormData();
    form.set('file', file);
    return request<{ record: StatementRecord; text: string; duplicate: boolean }>('/analyze', {
      method: 'POST',
      body: form,
    });
  },
  parse: (text: string) =>
    request<StatementDocument>('/parse', { method: 'POST', body: JSON.stringify({ text }) }),
  save: (record: StatementRecord, confirm: boolean) =>
    reconcile(choices=>request<StatementRecord>(`/${record.id}`, {
      method: 'PUT',
      body: JSON.stringify({ revision: record.revision, document: record.document, confirm,choices }),
    })),
  settle: (id: string, entry: Settlement) =>
    request<StatementRecord>(`/${id}/settlements`, { method: 'POST', body: JSON.stringify(entry) }),
  removeSettlement: (id: string, entry: string) =>
    request<StatementRecord>(`/${id}/settlements/${entry}`, { method: 'DELETE' }),
};
export const money = (minor: number, currency = 'ARS') =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency, minimumFractionDigits: 2 }).format(
    minor / 100,
  );

function chooseMatch(m:Match):Promise<number|null>{
  return new Promise(resolve=>{
    const dialog=document.createElement('dialog');
    dialog.className='m-auto w-11/12 max-w-md rounded-2xl p-5 dark:bg-slate-900 dark:text-white backdrop:bg-black/50';
    dialog.setAttribute('aria-label','Conciliar compra');
    const title=document.createElement('h2');
    title.className='font-bold break-words';
    title.textContent=m.date+' · '+m.bank+' · '+m.holder+' · '+money(m.amount,m.currency);
    const help=document.createElement('p');
    help.className='py-3 text-sm';
    help.textContent='¿Ya lo cargaste? Vincular conserva el detalle manual y pasa la imputación al cierre '+m.close+'.';
    dialog.append(title,help);
    function option(text:string,value:string,disabled=false){
      const button=document.createElement('button');
      button.className='w-full rounded-xl border p-3 my-1 text-left break-words disabled:opacity-50';
      button.textContent=text;
      button.disabled=disabled;
      button.onclick=()=>dialog.close(value);
      dialog.append(button);
      return button;
    }
    m.options.forEach((o,i)=>option((o.allowed?'Vincular · ':'Otro pagador · ')+o.date+' · '+o.label,String(i+1),!o.allowed));
    option('Es otra compra · Conservar ambas','0');
    option('Cancelar importación','').autofocus=true;
    dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue===''?null:Number(dialog.returnValue));};
    document.body.append(dialog);
    dialog.showModal();
  });
}
