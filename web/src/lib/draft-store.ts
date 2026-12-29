import type { Account, Category, ExpenseDetails } from './api';
import type { Confirmation, Draft } from './capture';

export type ManualDraft = {
  operationId:string; expense:ExpenseDetails; amount:string; date:string;
  accountId:string; merchantName:string; eventId:string|null; paidByUserId:string; note:string;
};
export type Entry = {id:string; text:string; rows:Draft[]; decisions?:string[]; confirmed?:Confirmation[]};
type Catalog = {accounts:Omit<Account,'balanceMinor'>[]; categories:Category[]};
export type Favorite = Pick<Draft,'concept'|'merchant'|'recipient'|'categoryId'|'accountId'>;

export function draftStore(home:string,user:string,getStorage:()=>Storage) {
  const prefix='hormiga:capture:1:'+JSON.stringify([home,user])+':';
  const frozen=(id:string)=>prefix+'sent:'+id;
  const key=(id:string)=>prefix+'draft:'+id;
  function read<T>(k:string,fallback:T):T {
    const value=getStorage().getItem(k);
    return value===null?fallback:JSON.parse(value);
  }
  return {
    list():Entry[] {
      const entries=new Map<string,Entry>();
      for(let i=0;i<getStorage().length;i++){
        const k=getStorage().key(i);
        if(!k || !(k.startsWith(prefix+'draft:')||k.startsWith(prefix+'sent:')))continue;
        const entry=read<Entry|null>(k,null);
        if(entry && Array.isArray(entry.rows) && (frozen(entry.id)===k || !entries.has(entry.id)))entries.set(entry.id,entry);
      }
      return [...entries.values()];
    },
    freeze(entry:Entry){
      const prior=read<Entry|null>(frozen(entry.id),null)??read<Entry|null>(key(entry.id),null);
      if(prior?.confirmed && JSON.stringify(prior.confirmed)!==JSON.stringify(entry.confirmed))
        throw Error('Ya hay una confirmación pendiente.');
      getStorage().setItem(frozen(entry.id),JSON.stringify(entry));
    },
    complete(id:string){
      this.clearManual(id);
      getStorage().removeItem(key(id));
      getStorage().removeItem(frozen(id));
    },
    save(entry:Entry) {
      const current=read<Entry|null>(frozen(entry.id),null)??read<Entry|null>(key(entry.id),null);
      if(current?.confirmed && JSON.stringify(current)!==JSON.stringify(entry))
        throw Error('Esta operación ya fue enviada. Reabrí el borrador.');
      getStorage().setItem(key(entry.id),JSON.stringify(entry));
    },
    unlock(entry:Entry) {
      const sent=read<Entry|null>(frozen(entry.id),null);
      if(sent && JSON.stringify(sent.confirmed)===JSON.stringify(entry.confirmed)){
        getStorage().removeItem(frozen(entry.id));
      }
      const current=read<Entry|null>(key(entry.id),null);
      if(current && JSON.stringify(current)===JSON.stringify(entry))
        getStorage().setItem(key(entry.id),JSON.stringify({...entry,confirmed:undefined}));
    },
    remove(id:string){if(!getStorage().getItem(frozen(id)))getStorage().removeItem(key(id));},
    pending(id:string){return read<Entry|null>(frozen(id),null);},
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
