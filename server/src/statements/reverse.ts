import {createHash} from 'node:crypto';
import {sqlite} from '../db/index.js';
import type {StatementDocument} from './model.js';

type Purchase={accountId:string;amountMinor:number;currency:string;date:string};
export class ImportedMatch extends Error {
  constructor(public token:string,public matches:string[]){
    super('Hay consumos de tarjeta similares. Revisá Movimientos antes de registrar otra compra.');
  }
}

// Validate while holding the same write transaction as the new expense.
export function importedCandidates(home:string,d:Purchase){
  const rows=sqlite.prepare(`SELECT t.id,t.date,l.line_id,s.document_json FROM transactions t
    JOIN card_movement_links l ON l.transaction_id=t.id
    JOIN card_statements s ON s.id=l.statement_id AND s.household_id=t.household_id
    WHERE t.household_id=? AND t.account_id=? AND t.currency=? AND t.amount_minor=?
    AND t.type='gasto' AND s.status='confirmed' ORDER BY t.id`)
    .all(home,d.accountId,d.currency,d.amountMinor) as {id:string;date:string;line_id:string;document_json:string}[];
  const matches=rows.flatMap(r=>{
    const line=(JSON.parse(r.document_json) as StatementDocument).lines.find(l=>l.id===r.line_id);
    if(!line || (r.date!==d.date && Math.abs(Date.parse(line.date)-Date.parse(d.date))>3*86400000))return [];
    return [{id:r.id,label:line.date+' · '+line.description+' · cierre '+r.date}];
  });
  return matches;
}
export function checkImported(home:string,d:Purchase,decision?:string){
  const matches=importedCandidates(home,d);
  if(!matches.length)return;
  const token=createHash('sha256').update(JSON.stringify([home,d,matches])).digest('hex');
  if(decision!==token)throw new ImportedMatch(token,matches.map(m=>m.label));
}
