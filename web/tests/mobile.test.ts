import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultAccount,launchExpense,mobileKey,preferences} from '../src/lib/mobile.ts';
import {dayLabel,argentinaDate} from '../src/lib/format.ts';
import type {Me} from '../src/lib/api.ts';

const accounts = [
  {type:'efectivo',currency:'ARS',accountId:'cash'},
  {type:'banco',currency:'USD',accountId:'usd'},
  {type:'banco',currency:'ARS',accountId:'bank'},
];

test('Fechas civiles y fechas de informes en Argentina',()=>{
  assert.equal(dayLabel('2024-02-29'),'29/02/24');
  assert.equal(dayLabel('2026-01-09 · cierre 2026-02-04'),'09/01/26 · cierre 04/02/26');
  assert.equal(dayLabel('2026-11'),'2026-11');
  assert.equal(dayLabel(null),'');
  assert.equal(argentinaDate('2026-01-01T01:00:00Z'),'31/12/25');
});

test('Cuenta ARS, preferencia, cuenta retirada y moneda explícita',()=>{
  assert.equal(defaultAccount(accounts,''),'bank');
  assert.equal(defaultAccount(accounts,'cash'),'cash');
  assert.equal(defaultAccount(accounts,'gone'),'bank');
  assert.equal(defaultAccount(accounts,'cash','USD'),'');
  assert.equal(defaultAccount(accounts.slice(0,2),''),'');
  assert.equal(defaultAccount(accounts.slice(0,1),''),'cash');
  assert.equal(defaultAccount([],''),'');
});

test('Acceso directo e inicio opcional respetan otros destinos',()=>{
  assert.ok(launchExpense('/','?accion=gasto',false));
  assert.ok(launchExpense('/','',true));
  assert.ok(!launchExpense('/','',false));
  assert.ok(!launchExpense('/ajustes','',true));
  assert.ok(!launchExpense('/','?otra=1',true));
});

test('Preferencias aisladas y almacenamiento no disponible',()=>{
  const key=(user:string,home:string)=>mobileKey({user:{id:user},household:{id:home}} as Me);
  assert.notEqual(key('a','1'),key('b','1'));
  assert.notEqual(key('a','1'),key('a','2'));
  assert.deepEqual(preferences(key('a','1')),{account:'',quickStart:false});
});
