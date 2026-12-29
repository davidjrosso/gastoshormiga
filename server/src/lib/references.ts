import {sqlite} from '../db/index.js';

interface References {
  accountId?:string;currency?:string;categoryId?:string|null;paidByUserId?:string|null;type?:string;
}
export function referenceError(home:string,d:References) {
  if(d.accountId!==undefined && !sqlite.prepare(
    'SELECT 1 FROM accounts WHERE id=? AND household_id=? AND currency=? AND archived=0'
  ).get(d.accountId,home,d.currency))return 'Revisá cuenta activa y moneda del hogar.';
  if(d.categoryId!=null && (typeof d.categoryId!=='string' || !sqlite.prepare(
    'SELECT 1 FROM categories WHERE id=? AND household_id=? AND kind=? AND archived=0'
  ).get(d.categoryId,home,d.type??'gasto')))return 'Elegí una categoría activa del hogar.';
  if(d.paidByUserId!=null && (typeof d.paidByUserId!=='string' || !sqlite.prepare(
    'SELECT 1 FROM users WHERE id=? AND household_id=?'
  ).get(d.paidByUserId,home)))return 'Elegí un pagador del hogar.';
  return null;
}
