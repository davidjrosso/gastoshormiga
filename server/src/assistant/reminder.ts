import {sqlite} from '../db/index.js';

export type Reminder={key:string;day:string;kind:'review-expenses'};
export interface NotificationChannel {
  // Future external adapters must de-duplicate by key and require separate consent.
  deliver(user:string,notice:Reminder):Promise<void>;
}
export function reminder(user:string,day:string,time:string,checked:boolean){
  const row=sqlite.prepare('SELECT at_time FROM assistant_reminders WHERE user_id=?').get(user) as {at_time:string}|undefined;
  const notice:Reminder|null=row && time>=row.at_time && !checked
    ? {key:'review:'+day,day,kind:'review-expenses'}:null;
  return {remindAt:row?.at_time??null,notice};
}
