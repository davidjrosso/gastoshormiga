import {periodQuery,interpret} from '../assistant/provider.js';
import {report} from '../assistant/report.js';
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

assistantRoutes.post('/interpret',async c=>{
  const input=z.object({message:z.string().trim().min(1).max(240)}).strict().safeParse(await c.req.json().catch(()=>null));
  if(!input.success)return c.json({error:'Consulta inválida.'},400);
  try{return c.json(await interpret(input.data.message,clock(new Date()).day));}
  catch(e){if(e instanceof z.ZodError)return c.json({error:'Revisá las fechas. Máximo 366 días.'},400);throw e;}
});
assistantRoutes.post('/report',async c=>{
  const input=z.object({query:periodQuery,verified:z.boolean(),page:z.number().int().min(0).max(1000000).default(0)}).strict().safeParse(await c.req.json().catch(()=>null));
  if(!input.success)return c.json({error:'Revisá el intervalo de hasta 366 días.'},400);
  const user=c.get('user');
  try{return c.json(report(user.householdId,user.displayName,input.data.query,clock(new Date()).day,input.data.verified,input.data.page));}
  catch(e){if(e instanceof QuestionError)return c.json({error:e.message},400);throw e;}
});
assistantRoutes.post('/reminder',async c=>{
  const user=c.get('user');
  const input=z.object({at:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable()}).strict().safeParse(await c.req.json().catch(()=>null));
  if(!input.success)return c.json({error:'Horario inválido.'},400);
  if(input.data.at)sqlite.prepare('INSERT INTO assistant_reminders VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET at_time=excluded.at_time').run(user.id,input.data.at);
  else sqlite.prepare('DELETE FROM assistant_reminders WHERE user_id=?').run(user.id);
  return c.json(dailyStatus(user.householdId,user.id));
});
