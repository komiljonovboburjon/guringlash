// VoiceLab oqimli tanish uchun 2 daqiqalik vaqtinchalik chipta. Asosiy kalit faqat serverda (VOICELAB_API_KEY).
import { createClient } from 'npm:@supabase/supabase-js@2';

const KEY = Deno.env.get('VOICELAB_API_KEY') ?? '';
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-device',
  'access-control-allow-methods': 'POST, OPTIONS',
};
const FREE_DAILY = 300;
const COST_STT = 1;
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'content-type': 'application/json' } });

// speko-proxy bilan bir xil limit hisobi
async function who(req: Request) {
  const tok = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (tok && tok.split('.').length === 3) {
    const { data } = await sb.auth.getUser(tok);
    const uid = data?.user?.id;
    if (uid) {
      let limit = FREE_DAILY;
      const { data: p } = await sb.from('guringlash_plans').select('daily_limit,until').eq('user_id', uid).maybeSingle();
      if (p && (!p.until || new Date(p.until) > new Date())) limit = p.daily_limit;
      const { data: ex } = await sb.rpc('guringlash_bonus_extra', { p_uid: uid });
      return { key: 'q:' + uid, limit: limit + (Number(ex) || 0) };
    }
  }
  return null; // akkauntsiz ruxsat yo'q
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  // Ilovadagi nosozlik sababi (faqat texnik matn, jurnalga yoziladi)
  const log = new URL(req.url).searchParams.get('log');
  if (log) {
    console.log('rt', log.slice(0, 200).replace(/[\r\n]+/g, ' '));
    return new Response(null, { status: 204, headers: CORS });
  }
  if (!KEY) return json({ error: 'not_configured' }, 503);
  const w = await who(req);
  if (!w) return json({ error: 'login', message: "Gaplashish uchun Telegram orqali kiring" }, 429);
  const { data } = await sb.rpc('guringlash_charge', { p_key: w.key, p_cost: COST_STT, p_limit: w.limit });
  const row = Array.isArray(data) ? data[0] : data;
  if (row && row.ok === false) return json({ error: 'quota' }, 429);
  const r = await fetch('https://api.voicelab.uz/v1/ticket', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ transport: 'websocket', service: 'stt' }),
    signal: AbortSignal.timeout(6000),
  }).catch(() => null);
  if (!r?.ok) {
    await sb.rpc('guringlash_charge', { p_key: w.key, p_cost: -COST_STT, p_limit: 1e12 });
    console.error('ticket', r?.status);
    return json({ error: 'upstream' }, 502);
  }
  const t = await r.json();
  return json({ ticket: t.ticket, url: t.websocket_url });
});

