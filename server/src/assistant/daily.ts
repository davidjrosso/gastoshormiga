import { spending,spendingQuery } from '../analytics/spending.js';
import { sqlite } from '../db/index.js';

const local=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires',
  year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function clock(now:Date) {
  const [day,time]=local.format(now).split(' ');
  return {day,time};
}

function facts(home:string,day:string) {
  return (['ARS','USD'] as const).map(currency=>{
    const report=spending(home,spendingQuery.parse({
      period:day.slice(0,7),currency,basis:'booked',groupBy:'category',
    }),day);
    const {today,pending,ranking,count,totalMinor}=report;
    return {currency,today,pending,count,totalMinor,top:ranking[0]??null};
  });
}
export function runDaily(now=new Date()) {
  const {day,time}=clock(now);
  const due=sqlite.prepare(`SELECT p.user_id AS user,u.household_id AS home
    FROM assistant_preferences p JOIN users u ON u.id=p.user_id
    WHERE p.enabled=1 AND p.at_time<=? AND NOT EXISTS (
      SELECT 1 FROM daily_digests d WHERE d.user_id=u.id AND d.day=?
    )`).all(time,day) as Array<{user:string;home:string}>;
  let created=0;
  for(const {home,user} of due){
    try {
      created+=sqlite.transaction(()=>{
        const report=facts(home,day);
        return sqlite.prepare(`INSERT INTO daily_digests(user_id,household_id,day,created_at,facts_json)
          SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM assistant_preferences
            WHERE user_id=? AND enabled=1 AND at_time<=?)
          ON CONFLICT(user_id,day) DO NOTHING`)
          .run(user,home,day,now.getTime(),JSON.stringify(report),user,time).changes;
      }).immediate();
    } catch {
      // A missing receipt stays due on the next tick. Never log the underlying financial data.
      console.error('[daily] Informe pendiente, se reintentará.');
    }
  }
  return created;
}

export function dailyStatus(home:string,user:string,now=new Date()) {
  const {day}=clock(now);
  const prefs=sqlite.prepare('SELECT enabled,at_time FROM assistant_preferences WHERE user_id=?')
    .get(user) as {enabled:number;at_time:string}|undefined;
  const rows=sqlite.prepare(`SELECT day,created_at,facts_json FROM daily_digests
    WHERE user_id=? AND household_id=? ORDER BY day DESC LIMIT 7`).all(user,home) as
    {day:string;created_at:number;facts_json:string}[];
  const checked=!!sqlite.prepare('SELECT 1 FROM daily_checkins WHERE user_id=? AND day=?').get(user,day);
  return {enabled:!!prefs?.enabled,at:prefs?.at_time??'20:30',day,checked,
    reports:rows.map(r=>({day:r.day,createdAt:r.created_at,facts:JSON.parse(r.facts_json) as ReturnType<typeof facts>}))};
}

export function startDaily() {
  const tick=()=>{try {runDaily();}catch {console.error('[daily] No se pudo leer la agenda.');}};
  tick();
  setInterval(tick,60_000).unref();
}
