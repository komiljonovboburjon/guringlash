import { createClient } from 'npm:@supabase/supabase-js@2';

// Speko kaliti faqat serverda saqlanadi (Edge Functions secrets: SPEKO_API_KEY)
const KEY = Deno.env.get('SPEKO_API_KEY') ?? Deno.env.get('SPEKO_KEY') ?? '';
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-device, x-speko-intent, x-speko-constraints',
  'access-control-allow-methods': 'POST, OPTIONS',
};
const PATHS = new Set(['/v1/transcribe', '/v1/complete', '/v1/synthesize']);
// Kredit: 1 kredit = 1 so'm NeuronAI xarajati (har belgi 0,3 so'm).
// Tanish (STT) va javob matni (LLM) deyarli hisoblanmaydi: faqat suiiste'moldan himoya uchun 1-2 kredit.
const GUEST_DAILY = 150;   // akkauntsiz: kuniga kredit
const FREE_DAILY = 300;    // Telegram orqali kirgan, tarifsiz: kuniga kredit
const COST_STT = 1;        // har bir tanish so'rovi
const COST_LLM = 2;        // har bir javob (LLM)
const COST_TTS_CHAR = 0.3; // Speko ovozi: har belgi
// Javob modeli: avval tez model; LLM_WAIT_MS ichida javob boshlanmasa, avtomatik tanlovga o'tiladi.
// Diqqat: model so'rov tanasidagi `constraints` bilan tanlanadi (/v1/complete sarlavhani e'tiborsiz qoldiradi)
const FAST_LLM = 'baseten:deepseek-ai/DeepSeek-V4.1-Flash-1017';
const LLM_WAIT_MS = 7000;
const LLM_LAST_WAIT_MS = 20000;

// ---- So'rovni tekshirish (suiiste'moldan himoya): faqat ilova yuboradigan shakl va hajm qabul qilinadi ----
const TTS_ALLOWED = ['openai', 'soniox:tts-rt-v2'];
function clean(path: string, buf: ArrayBuffer): { body: ArrayBuffer | string; cost: number } | null {
  if (path === '/v1/transcribe') return buf.byteLength > 0 && buf.byteLength <= 6_000_000 ? { body: buf, cost: COST_STT } : null;
  if (buf.byteLength > 150_000) return null;
  let p: any;
  try { p = JSON.parse(new TextDecoder().decode(buf)); } catch { return null; }
  if (!p || typeof p !== 'object') return null;
  if (path === '/v1/synthesize') {
    if (typeof p.text !== 'string' || !p.text || p.text.length > 1200) return null;
    if (p.instructions != null && (typeof p.instructions !== 'string' || p.instructions.length > 4000)) return null;
    const want = p.constraints?.allowedProviders?.tts;
    const tts = Array.isArray(want) ? want.filter((x: unknown) => TTS_ALLOWED.includes(x as string)) : [];
    const out: Record<string, unknown> = { constraints: { allowedProviders: { tts: tts.length ? tts : ['openai'] } } };
    for (const k of ['text', 'intent', 'model', 'voice', 'instructions', 'speed']) if (p[k] !== undefined) out[k] = p[k];
    return { body: JSON.stringify(out), cost: Math.max(1, p.text.length * COST_TTS_CHAR) };
  }
  const sys = p.systemPrompt, msgs = p.messages;
  if (typeof sys !== 'string' || sys.length > 30_000 || !Array.isArray(msgs) || !msgs.length || msgs.length > 14) return null;
  let chars = sys.length;
  const messages = [];
  for (const m of msgs) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string') return null;
    chars += m.content.length;
    messages.push({ role: m.role, content: m.content });
  }
  if (chars > 50_000) return null;
  const maxTokens = Math.min(3000, Math.max(1, Math.floor(Number(p.maxTokens) || 300)));
  const temperature = Math.min(1, Math.max(0, Number(p.temperature ?? 0.7) || 0));
  return {
    body: JSON.stringify({ intent: p.intent, systemPrompt: sys, messages, temperature, maxTokens }),
    cost: Math.max(COST_LLM, Math.ceil(chars / 5000 + maxTokens / 600)),
  };
}

function json(o: unknown, status = 200) {
  return new Response(JSON.stringify(o), { status, headers: { ...CORS, 'content-type': 'application/json' } });
}
async function sha(s: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 24);
}
async function who(req: Request): Promise<{ key: string; limit: number; user: boolean; plan: string }> {
  const tok = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (tok && tok.split('.').length === 3) {
    const { data } = await sb.auth.getUser(tok);
    const uid = data?.user?.id;
    if (uid) {
      let limit = FREE_DAILY, plan = 'free';
      const { data: p } = await sb.from('guringlash_plans').select('plan,daily_limit,until').eq('user_id', uid).maybeSingle();
      if (p && (!p.until || new Date(p.until) > new Date())) { limit = p.daily_limit; plan = p.plan ?? 'custom'; }
      const { data: ex } = await sb.rpc('guringlash_bonus_extra', { p_uid: uid });
      limit += Number(ex) || 0;
      return { key: 'q:' + uid, limit, user: true, plan };
    }
  }
  // cf-connecting-ip'ni mijoz soxtalashtira olmaydi
  const ip = req.headers.get('cf-connecting-ip') ?? ((req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'noip');
  const dev = (req.headers.get('x-device') ?? '').slice(0, 64);
  return { key: 'q:g:' + await sha(ip) + ':' + await sha(ip + '|' + dev), limit: GUEST_DAILY, user: false, plan: 'guest' };
}

// Javob sarlavhalari kelguncha kutish chegarasi (oqim boshlangach uzilmaydi)
async function call(path: string, headers: Record<string, string>, body: ArrayBuffer | string, ms: number) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch('https://api.speko.dev' + path, { method: 'POST', headers, body, signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
}

async function complete(up: Record<string, string>, body: string): Promise<Response> {
  const pinned = JSON.stringify({ ...JSON.parse(body), constraints: { allowedProviders: { llm: [FAST_LLM] } } });
  const tries: [string, string, number][] = [['fast', pinned, LLM_WAIT_MS], ['auto', body, LLM_LAST_WAIT_MS]];
  for (const [name, payload, ms] of tries) {
    const start = Date.now();
    try {
      const r = await call('/v1/complete', up, payload, ms);
      console.log('llm', name, r.status, Date.now() - start, 'ms');
      if (r.ok || name === 'auto') return r;
      console.error('llm', name, (await r.text()).slice(0, 300));
    } catch (e) {
      console.error('llm', name, 'failed after', Date.now() - start, 'ms', String(e));
    }
  }
  return json({ error: 'llm_timeout', message: "Ustoz javob berolmadi. Qayta urinib ko'ring" }, 504);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  if (!KEY) return json({ error: 'not_configured', message: 'Server kaliti sozlanmagan' }, 503);
  const path = new URL(req.url).searchParams.get('path') ?? '';
  if (!PATHS.has(path)) return json({ error: 'bad_path' }, 400);

  const bodyBuf = await req.arrayBuffer();
  const req2 = clean(path, bodyBuf);
  if (!req2) return json({ error: 'bad_request', message: "So'rov qabul qilinmadi" }, 400);
  const cost = req2.cost;
  const w = await who(req);
  const { data } = await sb.rpc('guringlash_charge', { p_key: w.key, p_cost: cost, p_limit: w.limit });
  const row = Array.isArray(data) ? data[0] : data;
  if (row && row.ok === false) {
    return json({ error: 'quota', code: 'quota', user: w.user, plan: w.plan, used: Number(row.used), limit: w.limit, message: w.user ? 'Kunlik limit tugadi. Tarifni tanlang.' : 'Kunlik limit tugadi. Davom etish uchun Telegram orqali kiring.' }, 429);
  }

  const up: Record<string, string> = {
    authorization: 'Bearer ' + KEY,
    'content-type': path === '/v1/transcribe' ? req.headers.get('content-type') ?? 'audio/wav' : 'application/json',
  };
  // Speko'ning maxsus sarlavhalari (X-Speko-Intent, X-Speko-Constraints) o'tkaziladi
  if (path === '/v1/transcribe') req.headers.forEach((v, k) => { if (k.toLowerCase().startsWith('x-speko-')) up[k] = v; });

  const r = path === '/v1/complete'
    ? await complete(up, req2.body as string)
    : await fetch('https://api.speko.dev' + path, { method: 'POST', headers: up, body: req2.body });
  // So'rov bajarilmasa, kredit qaytariladi
  if (!r.ok) await sb.rpc('guringlash_charge', { p_key: w.key, p_cost: -cost, p_limit: 1e12 });
  const h = new Headers(CORS);
  const t = r.headers.get('content-type');
  if (t) h.set('content-type', t);
  return new Response(r.body, { status: r.status, headers: h });
});

