// Oqimli tanish relesi: telefon shu yerga ulanadi, server VoiceLab'ga uzatadi. Kalit faqat serverda.
import { createClient } from 'npm:@supabase/supabase-js@2';

const KEY = Deno.env.get('VOICELAB_API_KEY') ?? '';
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const MAX_BYTES = 1_200_000; // 16 kHz mono, ~37 soniya

// speko-proxy bilan bir xil limit hisobi
async function who(tok: string) {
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

Deno.serve((req) => {
  if ((req.headers.get('upgrade') ?? '').toLowerCase() !== 'websocket') return new Response('websocket only', { status: 426 });
  if (!KEY) return new Response('not configured', { status: 503 });
  const { socket: client, response } = Deno.upgradeWebSocket(req);
  client.binaryType = 'arraybuffer';
  let up: WebSocket | null = null;
  let authed = false, bytes = 0;
  const queue: (string | ArrayBuffer)[] = [];
  const life = setTimeout(() => close(), 45000);
  const close = () => { clearTimeout(life); try { client.close(1000); } catch { /* */ } try { up?.close(); } catch { /* */ } };
  const tell = (o: unknown) => { if (client.readyState === 1) client.send(JSON.stringify(o)); };
  const error = (code: string, message: string) => { console.error('vl-relay', code, message); tell({ event: 'error', code, message }); close(); };

  async function open(token: string) {
    const w = await who(token);
    if (!w) return error('login', "Gaplashish uchun Telegram orqali kiring");
    const { data } = await sb.rpc('guringlash_charge', { p_key: w.key, p_cost: 1, p_limit: w.limit });
    const row = Array.isArray(data) ? data[0] : data;
    if (row && row.ok === false) return error('quota', 'Bugungi limit tugadi');
    const r = await fetch('https://api.voicelab.uz/v1/ticket', { method: 'POST', headers: { authorization: 'Bearer ' + KEY, 'content-type': 'application/json' }, body: JSON.stringify({ transport: 'websocket', service: 'stt' }), signal: AbortSignal.timeout(6000) }).catch(() => null);
    if (!r?.ok) {
      await sb.rpc('guringlash_charge', { p_key: w.key, p_cost: -1, p_limit: 1e12 });
      return error('upstream', 'ticket ' + r?.status);
    }
    const t = await r.json();
    const u = new URL(t.websocket_url); u.searchParams.set('ticket', t.ticket);
    if (client.readyState !== 1) return;
    const ws = new WebSocket(u.toString());
    ws.onopen = () => { up = ws; for (const m of queue.splice(0)) ws.send(m); };
    ws.onmessage = (e) => { if (typeof e.data === 'string' && client.readyState === 1) client.send(e.data); };
    ws.onerror = () => error('upstream', 'ws error');
    ws.onclose = () => close();
  }

  client.onmessage = (e) => {
    if (!authed) {
      try {
        const m = JSON.parse(e.data);
        if (m.type !== 'auth') return close();
        authed = true;
        open(String(m.token ?? '')).catch((x) => error('server', String(x).replace(/ticket=[^&\s'"]+/g, 'ticket=…')));
      } catch { close(); }
      return;
    }
    bytes += typeof e.data === 'string' ? e.data.length : e.data.byteLength;
    if (bytes > MAX_BYTES) return error('size', 'audio too long');
    if (up?.readyState === 1) up.send(e.data); else queue.push(e.data);
  };
  client.onclose = () => close();
  client.onerror = () => close();
  return response;
});

