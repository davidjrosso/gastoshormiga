import {test} from 'node:test';
import assert from 'node:assert/strict';
import { cents,parseCapture } from '../src/lib/capture.ts';

const accounts=['Visa A','Visa B','Efectivo'].map((name,i)=>({
  name,accountId:String(i),currency:'ARS',type:i===2?'efectivo':'tarjeta',balanceMinor:0,
}));
const parse=(s:string)=>parseCapture(s,'2026-01-01',accounts,[],'user');

test('A01 texto argentino, miles, centavos y varios borradores',()=>{
  const [fuel]=parse('Gasté 35 mil en combustible en YPF con débito');
  assert.equal(fuel.amount,'35000');
  assert.equal(fuel.merchant,'YPF');
  assert.equal(fuel.accountId,'');
  const [first,last]=parse('Ayer pagué 89.450 de supermercado con Visa, y 6 mil en un café en efectivo');
  assert.equal(first.date,'2025-12-31');
  assert.equal(first.amount,'89450');
  assert.equal(first.accountId,'');
  assert.equal(last.date,first.date);
  assert.equal(last.concept,'café');
  assert.equal(last.accountId,'2');
  assert.equal(cents('1.234,05'),123405);
  assert.equal(cents('1.23.5'),0);
});
test('A02 moneda, destinatario y pago ambiguos',()=>{
  const [d]=parse('Fueron 18.500 pesos de farmacia para mi hija');
  assert.equal(d.recipient,'');
  assert.equal(d.currency,'ARS');
  assert.equal(d.accountId,'');
  for(const s of ['Pagué la tarjeta','20 mil de resumen Visa','USD 12 pesos','35,123 en café','10 o 20','1.000 en 3 cuotas','-15 en café'])
    assert.throws(()=>parse(s));
});
