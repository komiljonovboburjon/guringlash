// Imtihon uchun so'zma-so'z tanish: ilova WAV yuboradi, server uni VoiceLab'ga uzatadi (kalit faqat serverda)
import { createClient } from 'npm:@supabase/supabase-js@2';

const KEY = Deno.env.get('VOICELAB_API_KEY') ?? '';
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-device',
  'access-control-allow-methods': 'POST, OPTIONS',
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'content-type': 'application/json' } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// speko-proxy bilan bir xil limit hisobi
async function who(req: Request) {
  const tok = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (tok && tok.split('.').length === 3) {
    const { data } = await sb.auth.getUser(tok);
    const uid = data?.user?.id;
    if (uid) {
      let limit = 300;
      const { data: p } = await sb.from('guringlash_plans').select('daily_limit,until').eq('user_id', uid).maybeSingle();
      if (p && (!p.until || new Date(p.until) > new Date())) limit = p.daily_limit;
      const { data: ex } = await sb.rpc('guringlash_bonus_extra', { p_uid: uid });
      return { key: 'q:' + uid, limit: limit + (Number(ex) || 0) };
    }
  }
  return null; // akkauntsiz ruxsat yo'q
}

async function recognize(pcm: Uint8Array, language: string): Promise<string> {
  const tr = await fetch('https://api.voicelab.uz/v1/ticket', { method: 'POST', headers: { authorization: 'Bearer ' + KEY, 'content-type': 'application/json' }, body: JSON.stringify({ transport: 'websocket', service: 'stt' }), signal: AbortSignal.timeout(6000) });
  if (!tr.ok) throw new Error('ticket ' + tr.status);
  const t = await tr.json();
  const u = new URL(t.websocket_url); u.searchParams.set('ticket', t.ticket);
  const ws = new WebSocket(u.toString());
  return await new Promise<string>((done, fail) => {
    const timer = setTimeout(() => end(new Error('timeout')), 25000);
    const end = (x: string | Error) => { clearTimeout(timer); typeof x === 'string' ? done(x) : fail(x); try { ws.close(); } catch { /* */ } };
    ws.onopen = () => ws.send(JSON.stringify({ type: 'start', language, audio_format: 'pcm_s16le', sample_rate: 16000, channels: 1 }));
    ws.onerror = () => end(new Error('ws error'));
    ws.onclose = (e) => end(new Error('closed ' + e.code));
    ws.onmessage = async (e) => {
      if (typeof e.data !== 'string') return;
      const m = JSON.parse(e.data);
      if (m.event === 'error') return end(new Error(m.message));
      if (m.event === 'final') return end(String(m.text ?? '').trim());
      if (m.event === 'ready') {
        for (let i = 0; i < pcm.length; i += 6400) { if (ws.readyState !== 1) return; ws.send(pcm.slice(i, i + 6400)); await sleep(20); }
        if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'commit' }));
      }
    };
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  if (!KEY) return json({ error: 'not_configured' }, 503);
  const language = new URL(req.url).searchParams.get('lang') ?? '';
  if (!/^[a-z]{2}$/.test(language)) return json({ error: 'lang' }, 400);
  const body = new Uint8Array(await req.arrayBuffer());
  // 16 kHz mono 16-bit WAV, ko'pi bilan ~35 soniya
  if (body.length < 1000 || body.length > 1_150_000) return json({ error: 'size' }, 400);
  const w = await who(req);
  if (!w) return json({ error: 'login', message: "Gaplashish uchun Telegram orqali kiring" }, 429);
  const { data } = await sb.rpc('guringlash_charge', { p_key: w.key, p_cost: 2, p_limit: w.limit });
  const row = Array.isArray(data) ? data[0] : data;
  if (row && row.ok === false) return json({ error: 'quota', message: 'Bugungi limit tugadi' }, 429);
  try {
    return json({ text: await recognize(body.slice(44), language) });
  } catch (e) {
    await sb.rpc('guringlash_charge', { p_key: w.key, p_cost: -2, p_limit: 1e12 });
    console.error('vl-stt', String(e).replace(/ticket=[^&\s'"]+/g, 'ticket=…'));
    return json({ error: 'upstream', message: "Tanib bo'lmadi, qayta gapiring" }, 502);
  }
});

