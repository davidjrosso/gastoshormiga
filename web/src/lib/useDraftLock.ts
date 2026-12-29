import {useEffect,useState} from 'react';

// One editor per profile/draft across tabs. Lock release follows unmount/tab close.
export function useDraftLock(key:string) {
  const [owner,setOwner]=useState('');
  useEffect(()=>{
    if(!key || !navigator.locks)return;
    let active=true;
    let release:()=>void=()=>{};
    const done=new Promise<void>(resolve=>{release=resolve;});
    void navigator.locks.request('hormiga-editor-'+key,async()=>{
      if(!active)return;
      setOwner(key);
      await done;
    });
    return ()=>{active=false;release();setOwner('');};
  },[key]);
  return !key || !navigator.locks || owner===key;
}
