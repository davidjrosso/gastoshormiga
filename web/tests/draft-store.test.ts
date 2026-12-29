import {test} from 'node:test';
import assert from 'node:assert/strict';
import {draftStore} from '../src/lib/draft-store.ts';
import {parseCapture} from '../src/lib/capture.ts';
test('A04 conserva operación, aísla perfiles y no almacena saldos ni montos en favoritos',()=>{
  const map=new Map<string,string>();
  const storage={get length(){return map.size},key:(i:number)=>[...map.keys()][i]??null,
    setItem:(k:string,v:string)=>map.set(k,v),getItem:(k:string)=>map.get(k)??null,
    removeItem:(k:string)=>map.delete(k),clear:()=>map.clear()} as Storage;
  const open=(h='h',u='u')=>draftStore(h,u,()=>storage);
  const account={accountId:'a',type:'efectivo',currency:'ARS',name:'Caja',balanceMinor:987654};
  open().cache([account],[]);
  const rows=parseCapture('35 mil en combustible','2026-10-03',[account],[],'u');
  open().favoritesSet(rows);
  assert.ok(!JSON.stringify([...map.values()]).includes('987654'));
  assert.ok(!('amount' in open().favorites()[0]));
  const draft={id:'op',text:'test',rows};
  open().save(draft);
  assert.deepEqual(open().list(),[draft]);
  assert.deepEqual(open('h','v').list(),[]);
  assert.deepEqual(open('i').list(),[]);
  const queued={...draft,confirmed:[{amountMinor:3500000,currency:'ARS' as const,date:'2026-10-03',concept:'combustible',
    accountId:'a',merchant:'',recipient:'',categoryId:null,paidByUserId:'u'}]};
  open().save(queued);
  assert.throws(()=>open().save(draft));
  assert.deepEqual(open().list()[0],queued);
  open().unlock(queued);
  assert.deepEqual(open().list(),[draft]);
  open().remove(draft.id);
  assert.deepEqual(open().list(),[]);
  const manual={operationId:'manual-1',expense:{concept:'Café',recipient:'',categoryId:null,quantity:null,
    unit:'',parts:[],reviewed:false},amount:'123,45',date:'2026-02-02',accountId:'a',merchantName:'',
    eventId:null,paidByUserId:'u',note:''};
  open().saveManual(manual);
  assert.deepEqual(open().manual(),manual);
  assert.equal(open('h','other').manual(),null);
  open().clearManual('unrelated');
  assert.deepEqual(open().manual(),manual);
  open().clearManual(manual.operationId);
  assert.equal(open().manual(),null);
});

test('una segunda pestaña no puede reemplazar ni descartar el lote enviado',()=>{
  const map=new Map<string,string>();
  const open=()=>draftStore('home','one',()=>({get length(){return map.size},key:(i:number)=>[...map.keys()][i]??null,
    setItem:(k:string,v:string)=>map.set(k,v),getItem:(k:string)=>map.get(k)??null,
    removeItem:(k:string)=>map.delete(k),clear:()=>map.clear()} as Storage));
  const entry={id:'a',rows:[],text:'x',confirmed:[{amountMinor:250,currency:'ARS' as const,date:'2026-01-02',concept:'Café',
    accountId:'a',merchant:'',recipient:'',categoryId:null,paidByUserId:'one'}]};
  open().freeze(entry);
  assert.throws(()=>open().freeze({...entry,confirmed:[]}));
  open().remove('a');
  assert.deepEqual(open().list(),[entry]);
  open().complete('a');
  assert.deepEqual(open().list(),[]);
});
