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
      const list=m.options.map((o,i)=>(i+1)+'. '+o.date+' · '+o.label+(o.allowed?'':' (otro pagador)')).join('\n');
      const answer=window.prompt(m.date+' · '+m.bank+' · '+m.holder+' · '+money(m.amount,m.currency)+
        '\n¿Ya lo cargaste? Escribí el número para vincular y pasar la imputación al cierre '+m.close+
        '. Se conserva el detalle manual.\n'+list+'\n0 = otra compra, conservar ambas. Cancelar = no confirmar.');
      if(answer===null || !/^\d+$/.test(answer.trim()))throw Error('Conciliación cancelada. No se incorporaron gastos.');
      const index=Number(answer);
      if(index && !m.options[index-1]?.allowed)throw Error('Selección inválida o pagador distinto.');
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
