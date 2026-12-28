import type { Account, Category, ExpenseDetails } from './api';
import type { Confirmation, Draft } from './capture';

export type ManualDraft = {
  operationId:string; expense:ExpenseDetails; amount:string; date:string;
  accountId:string; merchantName:string; eventId:string|null; paidByUserId:string; note:string;
};
export type Entry = {id:string; text:string; rows:Draft[]; confirmed?:Confirmation[]};
type Catalog = {accounts:Omit<Account,'balanceMinor'>[]; categories:Category[]};
export type Favorite = Pick<Draft,'concept'|'merchant'|'recipient'|'categoryId'|'accountId'>;

export function draftStore(home:string,user:string,getStorage:()=>Storage) {
  const prefix='hormiga:capture:1:'+JSON.stringify([home,user])+':';
  const key=(id:string)=>prefix+'draft:'+id;
  function read<T>(k:string,fallback:T):T {
    const value=getStorage().getItem(k);
    return value===null?fallback:JSON.parse(value);
  }
  return {
    list():Entry[] {
      const entries:Entry[]=[];
      for(let i=0;i<getStorage().length;i++){
        const k=getStorage().key(i);
        if(!k?.startsWith(prefix+'draft:')) continue;
        const entry=read<Entry|null>(k,null);
        if(entry && key(entry.id)===k && Array.isArray(entry.rows)) entries.push(entry);
      }
      return entries;
    },
    save(entry:Entry) {
      const current=read<Entry|null>(key(entry.id),null);
      if(current?.confirmed && JSON.stringify(current)!==JSON.stringify(entry))
        throw Error('Esta operación ya fue enviada. Reabrí el borrador.');
      getStorage().setItem(key(entry.id),JSON.stringify(entry));
    },
    unlock(entry:Entry) {
      const current=read<Entry|null>(key(entry.id),null);
      if(current && JSON.stringify(current)===JSON.stringify(entry))
        getStorage().setItem(key(entry.id),JSON.stringify({...entry,confirmed:undefined}));
    },
    remove(id:string){getStorage().removeItem(key(id));},
    manual:()=>read<ManualDraft|null>(prefix+'manual',null),
    saveManual(d:ManualDraft) {getStorage().setItem(prefix+'manual',JSON.stringify(d));},
    clearManual(id:string) {
      if(this.manual()?.operationId===id) getStorage().removeItem(prefix+'manual');
    },
    catalog:()=>read<Catalog>(prefix+'catalog',{accounts:[],categories:[]}),
    cache(accounts:Account[],categories:Category[]){
      getStorage().setItem(prefix+'catalog',JSON.stringify({
        accounts:accounts.map(({accountId,type,currency,name})=>({accountId,type,currency,name})),
        categories:categories.filter(c=>c.kind==='gasto'),
      }));
    },
    favorites:()=>read<Favorite[]>(prefix+'favorites',[]),
    favoritesSet(items:Favorite[]){
      getStorage().setItem(prefix+'favorites',JSON.stringify(items.map(
        ({concept,merchant,recipient,categoryId,accountId})=>({concept,merchant,recipient,categoryId,accountId}))));
    },
  };
}
