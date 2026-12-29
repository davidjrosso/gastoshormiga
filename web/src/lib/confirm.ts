import {api,ApiError} from './api';
import type {draftStore,Entry} from './draft-store';

// All modalities and reconnects use the exact same envelope and key.
export async function confirmEntry(store:ReturnType<typeof draftStore>,entry:Entry,user:string) {
  const send=async()=>{
    if(!entry.confirmed?.length) throw Error('Falta confirmar el gasto.');
    store.freeze(entry);
    if(!navigator.onLine)throw Error('Sin conexión');
    try{
      const result=await api.confirmCapture(entry.id,entry.confirmed,user);
      store.complete(entry.id);
      return result;
    }catch(error){
      if(error instanceof ApiError && error.status===400) store.unlock(entry);
      throw error;
    }
  };
  return navigator.locks?navigator.locks.request('hormiga-send-'+entry.id,send):send();
}
