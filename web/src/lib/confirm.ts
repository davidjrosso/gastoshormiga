import {api,ApiError} from './api';
import type {draftStore,Entry} from './draft-store';

// All modalities and reconnects use the exact same envelope and key.
export async function confirmEntry(store:ReturnType<typeof draftStore>,entry:Entry,user:string,interactive=true) {
  const send=async():ReturnType<typeof api.confirmCapture>=>{
    if(!entry.confirmed?.length) throw Error('Falta confirmar el gasto.');
    const decisions=store.pending(entry.id)?.decisions??entry.decisions??[];
    store.freeze({...entry,decisions});
    if(!navigator.onLine)throw Error('Sin conexión');
    try{
      const result=await api.confirmCapture(entry.id,entry.confirmed,user,decisions);
      store.complete(entry.id);
      return result;
    }catch(error){
      if(error instanceof ApiError && error.status===400){
        store.unlock(entry);
        if(interactive && error.match && decisions.length<10 && acceptSeparate(error.match)){
          entry={...entry,decisions:[...decisions,error.match.token]};
          return send();
        }
      }
      throw error;
    }
  };
  return navigator.locks?navigator.locks.request('hormiga-send-'+entry.id,send):send();
}

export function acceptSeparate(match:{matches:string[]}){
  return window.confirm('Ya hay un consumo similar en la tarjeta.\n'+match.matches.join('\n')+
    '\nAceptar registra una compra DISTINTA y conserva ambas. Cancelar deja el resumen intacto y no agrega gastos.');
}
