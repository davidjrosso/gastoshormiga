import {Hono} from 'hono';
import {z} from 'zod';
import {requireAuth,type AppEnv} from '../auth.js';
import {sqlite} from '../db/index.js';
import {ask,QuestionError} from '../assistant/agent.js';
import {clock,dailyStatus} from '../assistant/daily.js';

export const assistantRoutes=new Hono<AppEnv>();
assistantRoutes.use('*',requireAuth);
assistantRoutes.use('*',async(c,next)=>{c.header('Cache-Control','no-store');await next();});
assistantRoutes.post('/ask',async c=>{
  const input=z.object({message:z.string().trim().min(1).max(240)}).strict().safeParse(await c.req.json().catch(()=>null));
  if(!input.success)return c.json({error:'Consulta inválida.'},400);
  try {return c.json(ask(c.get('user').householdId,input.data.message));}
  catch(e){if(e instanceof QuestionError)return c.json({error:e.message},400);throw e;}
});
assistantRoutes.get('/daily',c=>{
  const user=c.get('user');
  return c.json(dailyStatus(user.householdId,user.id));
});
assistantRoutes.post('/daily',async c=>{
  const input=z.object({enabled:z.boolean(),at:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)}).strict()
    .safeParse(await c.req.json().catch(()=>null));
  if(!input.success)return c.json({error:'Horario inválido.'},400);
  const user=c.get('user');
  sqlite.prepare(`INSERT INTO assistant_preferences(user_id,enabled,at_time,updated_at,next_day) VALUES (?,?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET enabled=excluded.enabled,at_time=excluded.at_time,updated_at=excluded.updated_at,
    next_day=CASE WHEN assistant_preferences.enabled=1 AND excluded.enabled=1 THEN assistant_preferences.next_day ELSE excluded.next_day END`)
    .run(user.id,Number(input.data.enabled),input.data.at,Date.now(),clock(new Date()).day);
  return c.json(dailyStatus(user.householdId,user.id));
});
assistantRoutes.post('/checkin',async c=>{
  const user=c.get('user');
  const input=z.object({day:z.string(),checked:z.boolean()}).strict().safeParse(await c.req.json().catch(()=>null));
  if(!input.success || input.data.day!==clock(new Date()).day)return c.json({error:'Actualizá la fecha.'},400);
  sqlite.prepare(input.data.checked?'INSERT OR IGNORE INTO daily_checkins VALUES (?,?)':
    'DELETE FROM daily_checkins WHERE user_id=? AND day=?').run(user.id,input.data.day);
  return c.json(dailyStatus(user.householdId,user.id));
});
