import { createClient } from 'npm:@supabase/supabase-js@2';

const TOKEN = Deno.env.get('TG_BOT_TOKEN') ?? Deno.env.get('TG_BOT_KEY') ?? '';
const SB_URL = Deno.env.get('SUPABASE_URL')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const sb = createClient(SB_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const API = `https://api.telegram.org/bot${TOKEN}`;
const HOOK = `${SB_URL}/functions/v1/tg-bot`;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info', 'access-control-allow-methods': 'GET, POST, OPTIONS' };

// Sayt va APK. APK GitHub'dagi releases/ papkasidan yuboriladi.
// DIQQAT: bu funksiya verify_jwt=false bilan joylanishi shart, aks holda Telegram xabarlari 401 oladi.
const SITE = 'https://guringlash.uz';
const RELEASES = 'https://raw.githubusercontent.com/komiljonovboburjon/guringlash/main/releases/';
async function apkUrl(): Promise<string> {
  try {
    const m = await (await fetch(RELEASES + 'ota.json?t=' + Date.now())).json();
    if (typeof m.apkUrl === 'string' && m.apkUrl.startsWith(RELEASES)) return m.apkUrl;
  } catch { /* zaxira */ }
  return RELEASES + 'guringlash.apk?v=' + Math.floor(Date.now() / 3600e3);
}

// Taklif qoidalari bazadagi guringlash_ref_rules() funksiyasidan olinadi (matnlar shunga mos chiqadi)
type Rules = { extra: number; days: number; goal: number; goal_plan: string; goal_days: number };
async function rules(): Promise<Rules> {
  try { const { data } = await sb.rpc('guringlash_ref_rules'); if (data?.extra) return data as Rules; } catch { /* zaxira */ }
  return { extra: 100, days: 3, goal: 10, goal_plan: 'start', goal_days: 7 };
}
// Bonus faqat taklif qilgan tomonga beriladi
const refText = (r: Rules) => `sizga ${r.days} kun davomida kuniga <b>+${r.extra} kredit</b> beriladi. ${r.goal} ta do'st taklif qilsangiz, sizga yana <b>${r.goal_days} kun Start tarifi</b> sovg'a.`;
let BOT_NAME: string | null = null;

async function botName() {
  if (!BOT_NAME) BOT_NAME = (await (await fetch(`${API}/getMe`)).json())?.result?.username ?? null;
  return BOT_NAME;
}

async function sha(s: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 40);
}

async function tg(method: string, body: Record<string, unknown>) {
  const r = await fetch(`${API}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) console.error(method, r.status, await r.text());
}
async function send(chat: number, text: string, extra: Record<string, unknown> = {}) {
  await tg('sendMessage', { chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true, ...extra });
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const som = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

// Telegram havola orqali faqat PDF va ZIP qabul qiladi, shuning uchun APK avval yuklab olinib, fayl sifatida yuboriladi
async function sendApk(chat: number) {
  const url = await apkUrl();
  try {
    const f = await fetch(url);
    if (!f.ok) throw new Error('yuklab olish ' + f.status);
    const fd = new FormData();
    fd.append('chat_id', String(chat));
    fd.append('caption', '📲 Guringlash (Android). Yuklab oling, o\'rnating va "Telegram orqali kirish" tugmasini bosing.');
    fd.append('document', new Blob([await f.arrayBuffer()], { type: 'application/vnd.android.package-archive' }), 'guringlash.apk');
    const r = await fetch(`${API}/sendDocument`, { method: 'POST', body: fd });
    if (!r.ok) throw new Error(r.status + ' ' + await r.text());
  } catch (e) {
    console.error('sendDocument', String(e));
    await send(chat, `APK faylni yuborib bo'lmadi. Yuklab olish havolasi:\n${url}`);
  }
}

// Sayt havolasi va har bir qurilma uchun qisqa yo'riqnoma. APK faqat /apk so'ralganda yuboriladi.
const SITE_TEXT = `🌐 <b>Guringlash</b> sayti: ${SITE}\n\n` +
  `• <b>Android:</b> saytni Chrome'da oching, ⋮ → "Ilovani o'rnatish" (APK fayl kerak bo'lsa: /apk)\n` +
  `• <b>iPhone:</b> saytni <b>Safari</b>'da oching, Ulashish ⬆ → "Bosh ekranga qo'shish"\n` +
  `• <b>Windows:</b> saytni Chrome yoki Edge'da oching, manzil satridagi o'rnatish belgisini bosing`;
async function sendSite(chat: number) {
  await send(chat, SITE_TEXT);
}

const HELP = `Salom! Men <b>Guringlash</b> botiman 👋\n\nIlovaga kirish uchun ilovada <b>"Telegram orqali kirish"</b> tugmasini bosing, keyin shu yerda <b>Start</b> bosing.\n\nBuyruqlar:\n/apk — ilovani yuklab olish va sayt havolasi\n/ref — do'st taklif qilish havolasi\n/streak — streakingiz\n/stop — eslatmalarni o'chirish\n/on — eslatmalarni yoqish\n/unlink — eslatmalarni uzish`;

const tz = (off = 0) => new Date(Date.now() + 5 * 3600e3 + off);
const today = () => tz().toISOString().slice(0, 10);
const yesterday = () => tz(-864e5).toISOString().slice(0, 10);

// ---- Sozlamalar va admin ----
async function setting(k: string): Promise<string> {
  const { data } = await sb.from('guringlash_settings').select('value').eq('key', k).maybeSingle();
  return data?.value ?? '';
}

// Chek rasmini adminga yuboradi (rasm faqat ma'lumot uchun, tasdiq emas)
async function sendPhoto(chat: number, bytes: Uint8Array, caption: string) {
  const fd = new FormData();
  fd.append('chat_id', String(chat));
  fd.append('caption', caption);
  fd.append('parse_mode', 'HTML');
  fd.append('photo', new Blob([bytes], { type: 'image/jpeg' }), 'chek.jpg');
  const r = await fetch(`${API}/sendPhoto`, { method: 'POST', body: fd });
  if (!r.ok) { console.error('sendPhoto', r.status, await r.text()); return false; }
  return true;
}
async function sha256hex(b: Uint8Array) {
  const h = await crypto.subtle.digest('SHA-256', b);
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// ---- Qo'lda to'lov: foydalanuvchi "To'lov qildim" bosganda adminga xabar ketadi ----
// Ixtiyoriy tana: {image: "data:image/jpeg;base64,..."} (chek rasmi, ~1.5 MB gacha)
async function claim(req: Request, orderId: string) {
  if (!/^[0-9a-f-]{36}$/.test(orderId)) return { error: 'bad' };
  const tok = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: u } = await sb.auth.getUser(tok);
  const uid = u?.user?.id;
  if (!uid) return { error: 'login' };
  const { data: o } = await sb.from('guringlash_orders').select('id,code,tariff,price_som,pay_amount,status').eq('id', orderId).eq('user_id', uid).maybeSingle();
  if (!o) return { error: 'not_found' };
  if (o.status === 'paid') return { status: 'paid' };
  if (o.status === 'claimed') return { status: 'claimed' };
  if (o.status !== 'pending') return { error: 'closed' };
  // chek rasmi (ixtiyoriy)
  let img: Uint8Array | null = null; let hash: string | null = null;
  try {
    const raw = await req.text();
    if (raw && raw.length < 2_200_000) {
      const j = JSON.parse(raw);
      const m = typeof j.image === 'string' ? j.image.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/) : null;
      if (m) {
        const bin = atob(m[2]); const a = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
        if (a.length > 1000 && a.length < 1_600_000) { img = a; hash = await sha256hex(a); }
      }
    }
  } catch { /* rasmsiz davom etamiz */ }
  let dup = false;
  if (hash) {
    const { data: d } = await sb.from('guringlash_orders').select('code').eq('receipt_hash', hash).neq('id', orderId).limit(1);
    dup = !!d?.length;
  }
  await sb.from('guringlash_orders').update({ status: 'claimed', claimed_at: new Date().toISOString(), ...(hash ? { receipt_hash: hash } : {}) }).eq('id', orderId);
  const admin = Number(await setting('admin_chat'));
  const who = esc(String(u.user?.user_metadata?.display ?? uid.slice(0, 8)));
  const amt = o.pay_amount ?? o.price_som;
  const text = `💰 <b>To'lov so'rovi</b> #${o.code}\nFoydalanuvchi: ${who}\nTarif: ${o.tariff}\nAniq summa: <b>${som(amt)} so'm</b>\n` +
    `\nBank ilovangizda <b>aynan shu summa</b> tushganini qidiring.` +
    (img ? `\nChek rasmi ilova qilindi (faqat ma'lumot uchun, soxta bo'lishi mumkin).` : `\nChek rasmi yo'q.`) +
    (dup ? `\n⚠️ Bu rasm boshqa buyurtmada ham ishlatilgan!` : '') +
    `\n\n✅ /ok ${o.code}\n❌ /no ${o.code}`;
  if (admin) {
    if (!(img && await sendPhoto(admin, img, text))) await send(admin, text);
  }
  return { status: 'claimed', notified: !!admin };
}

// Hammaga yangilanish xabari (faqat admin buyrug'i bilan). Fon rejimida ishlaydi, Telegram qayta yubormasligi uchun.
async function broadcast(chat: number) {
  const { data } = await sb.from('guringlash_tg').select('chat_id').not('chat_id', 'is', null);
  const ids = [...new Set((data ?? []).map((r: any) => Number(r.chat_id)))];
  await send(chat, `📣 Yuborish boshlandi: ${ids.length} ta foydalanuvchi.`);
  const work = (async () => {
    let ok = 0; let fail = 0;
    for (const id of ids) {
      try { await sendSite(id); ok++; } catch (e) { fail++; console.error('broadcast', id, String(e)); }
      await new Promise((r) => setTimeout(r, 80));
    }
    await send(chat, `✅ Tugadi. Yuborildi: ${ok}, xato: ${fail}.`);
  })();
  const er = (globalThis as any).EdgeRuntime;
  if (er?.waitUntil) er.waitUntil(work); else await work;
}

async function adminCommand(chat: number, c: string, arg: string | undefined) {
  if (c === '/admin') {
    const cur = await setting('admin_chat');
    if (cur && Number(cur) === chat) return send(chat, 'Siz allaqachon adminsiz. /orders — kutilayotgan to\'lovlar.');
    const code = await setting('admin_code');
    if (!cur && arg && code && arg === code) {
      await sb.from('guringlash_settings').update({ value: String(chat) }).eq('key', 'admin_chat');
      return send(chat, '✅ Siz admin qilib tayinlandingiz. To\'lov so\'rovlari shu yerga keladi.\n\n/orders — kutilayotgan to\'lovlar\n/ok KOD — tasdiqlash\n/no KOD — rad etish\n/yangilanish — hammaga sayt havolasini yuborish');
    }
    return send(chat, "Kod noto'g'ri yoki admin allaqachon tayinlangan.");
  }
  const adm = Number(await setting('admin_chat'));
  if (!adm || adm !== chat) return; // admin bo'lmaganlarga javob berilmaydi
  if (c === '/yangilanish') return broadcast(chat);
  if (c === '/orders') {
    const { data } = await sb.from('guringlash_orders').select('code,tariff,price_som,pay_amount,claimed_at').eq('status', 'claimed').order('claimed_at', { ascending: true }).limit(30);
    if (!data?.length) return send(chat, 'Kutilayotgan to\'lov yo\'q.');
    return send(chat, '<b>Kutilayotgan to\'lovlar</b>\n' + data.map((o: any) => `#${o.code} — ${o.tariff}, <b>${som(o.pay_amount ?? o.price_som)} so'm</b> — /ok ${o.code} | /no ${o.code}`).join('\n'));
  }
  const code = (arg ?? '').replace(/^#/, '').toLowerCase();
  if (!/^[0-9a-f]{6}$/.test(code)) return send(chat, 'Kod noto\'g\'ri. Masalan: /ok a1b2c3');
  const ok = c === '/ok';
  const { data: r } = await sb.rpc('guringlash_settle', { p_code: code, p_ok: ok });
  if (!r?.ok) return send(chat, `#${code} topilmadi yoki allaqachon yopilgan.`);
  await send(chat, ok ? `✅ #${code} tasdiqlandi: ${r.tariff} tarifi yoqildi (${som(r.price)} so'm).` : `❌ #${code} rad etildi.`);
  const { data: t } = await sb.from('guringlash_tg').select('chat_id').eq('user_id', r.user).maybeSingle();
  if (t?.chat_id) {
    await send(t.chat_id as number, ok ? `✅ To'lovingiz tasdiqlandi! <b>${r.tariff}</b> tarifi yoqildi. Ilovaga qayting.` : `To'lov tasdiqlanmadi. Savol bo'lsa shu yerga yozing yoki qayta urinib ko'ring.`);
  }
}

// ---- Telegram orqali kirish ----
async function ensureSession(row: any) {
  const email = `tg${row.tg_id}@tg.guringlash.app`;
  const display = row.tg_username ? '@' + row.tg_username : (row.tg_name || 'Foydalanuvchi');
  const meta = { username: `tg${row.tg_id}`, display };
  const pw = crypto.randomUUID() + crypto.randomUUID();
  let uid: string | null = (await sb.rpc('guringlash_user_by_email', { p_email: email })).data ?? null;
  let isNew = false;
  if (!uid) {
    const { data, error } = await sb.auth.admin.createUser({ email, password: pw, email_confirm: true, user_metadata: meta });
    if (error) throw error;
    uid = data.user.id;
    isNew = true;
  } else {
    const { error } = await sb.auth.admin.updateUserById(uid, { password: pw, user_metadata: meta });
    if (error) throw error;
  }
  const anon = createClient(SB_URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await anon.auth.signInWithPassword({ email, password: pw });
  if (error || !data.session) throw error ?? new Error('session yo\'q');
  // eslatmalar uchun chatni ham shu akkauntga bog'laymiz
  await sb.from('guringlash_tg').update({ chat_id: null }).eq('chat_id', row.tg_id).neq('user_id', uid);
  await sb.from('guringlash_tg').upsert({ user_id: uid, chat_id: row.tg_id, tg_username: row.tg_username ?? null }, { onConflict: 'user_id' });
  // Yangi foydalanuvchi taklif havolasi orqali kelgan bo'lsa, taklif qilgan tomonga bonus beramiz
  if (isNew) {
    try {
      const { data: r } = await sb.rpc('guringlash_apply_referral', { p_tg: row.tg_id, p_invitee: uid });
      if (r?.ok && r.chat) {
        const ru: Rules = r.rules ?? await rules();
        await send(r.chat, `🎉 Do'stingiz sizning havolangiz orqali qo'shildi! ${ru.days} kun davomida kuniga <b>+${ru.extra} kredit</b> berildi.\nTakliflar: ${r.count}/${ru.goal}`);
        if (r.milestone) await send(r.chat, `🏆 ${ru.goal} ta do'st qo'shildi! Sizga <b>${ru.goal_days} kun Start tarifi</b> sovg'a qilindi.`);
      }
    } catch (e) { console.error('referral', e); }
  }
  const s = data.session;
  return { access_token: s.access_token, refresh_token: s.refresh_token, expires_in: s.expires_in, user: { id: uid, user_metadata: meta } };
}

async function loginNew() {
  const token = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');
  await sb.from('guringlash_login').delete().lt('created_at', new Date(Date.now() - 3600e3).toISOString());
  const { error } = await sb.from('guringlash_login').insert({ token });
  if (error) return { error: 'db' };
  return { token, bot: await botName() };
}

async function loginPoll(token: string) {
  if (!/^[0-9a-f]{32}$/.test(token)) return { status: 'expired' };
  const { data: row } = await sb.from('guringlash_login').select('*').eq('token', token).maybeSingle();
  if (!row || Date.now() - new Date(row.created_at).getTime() > 10 * 60e3) return { status: 'expired' };
  if (row.status === 'pending') return { status: 'pending' };
  // 'used' ham qabul qilinadi (10 daqiqa ichida): telefon Telegram'ga o'tganda brauzer javobni yo'qotishi mumkin,
  // o'sha kodni bilgan ilova sessiyani qayta so'raydi.
  if (row.status !== 'confirmed' && row.status !== 'used') return { status: 'expired' };
  if (row.status === 'confirmed') await sb.from('guringlash_login').update({ status: 'used' }).eq('token', token).eq('status', 'confirmed');
  try { return { status: 'ok', session: await ensureSession(row) }; }
  catch (e) { console.error('ensureSession', e); await sb.from('guringlash_login').update({ status: 'confirmed' }).eq('token', token); return { status: 'error' }; }
}

// ---- Taklif (referal) ----
const REF_ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789';
function newRefCode() {
  const a = crypto.getRandomValues(new Uint8Array(7));
  return [...a].map((x) => REF_ALPHA[x % REF_ALPHA.length]).join('');
}
async function sendRefLink(chat: number, me: any) {
  let code: string | null = me.ref_code ?? null;
  for (let i = 0; !code && i < 5; i++) {
    const c = newRefCode();
    const { error } = await sb.from('guringlash_tg').update({ ref_code: c }).eq('user_id', me.user_id).is('ref_code', null);
    if (!error) {
      const { data } = await sb.from('guringlash_tg').select('ref_code').eq('user_id', me.user_id).maybeSingle();
      code = data?.ref_code ?? null;
    }
  }
  if (!code) return send(chat, "Havolani yaratib bo'lmadi, birozdan keyin urinib ko'ring.");
  const ru = await rules();
  const { count } = await sb.from('guringlash_referrals').select('invitee', { count: 'exact', head: true }).eq('referrer', me.user_id);
  const link = `https://t.me/${await botName()}?start=ref_${code}`;
  return send(chat, `🎁 <b>Do'st taklif qilish</b>\n\nSizning havolangiz:\n${link}\n\nDo'stingiz havola orqali botga kirib, ilovaga birinchi marta kirsa, ${refText(ru)}\n\nTakliflaringiz: <b>${count ?? 0}/${ru.goal}</b>\n\nDo'stingizga botdan sayt havolasi boradi.`);
}

async function onMessage(m: any) {
  const chat = m.chat?.id; const text: string = (m.text ?? '').trim();
  if (!chat || m.chat.type !== 'private') return;
  const [cmd, arg] = text.split(/\s+/);
  const c = (cmd ?? '').split('@')[0].toLowerCase();
  if (c === '/admin' || c === '/orders' || c === '/ok' || c === '/no' || c === '/yangilanish') return adminCommand(chat, c, arg);
  if (c === '/start' && arg && arg.startsWith('L_')) {
    const token = arg.slice(2).toLowerCase();
    const { data: row } = await sb.from('guringlash_login').select('token,status,created_at').eq('token', token).maybeSingle();
    if (!row || row.status !== 'pending' || Date.now() - new Date(row.created_at).getTime() > 10 * 60e3) {
      return send(chat, "Kirish havolasi eskirgan. Ilovada <b>Telegram orqali kirish</b> tugmasini qayta bosing.");
    }
    // Start yetarli emas: havolani boshqa odam yuborgan bo'lishi mumkin, shuning uchun tasdiq so'raymiz
    return send(chat, "🔐 <b>Kirishni tasdiqlaysizmi?</b>\n\nFaqat hozir <b>o'zingiz</b> ilovada yoki saytda kirish tugmasini bosgan bo'lsangiz tasdiqlang.\n\n⚠️ Bu havolani sizga kimdir yuborgan bo'lsa, <b>Yo'q</b> bosing, aks holda u sizning akkauntingizga kiradi.", {
      reply_markup: { inline_keyboard: [[{ text: '✅ Ha, bu men', callback_data: 'y:' + token }, { text: "❌ Yo'q", callback_data: 'n:' + token }]] },
    });
  }
  if (c === '/start' && arg && arg.toLowerCase().startsWith('ref_')) {
    // Taklif havolasi: taklif qilgan tomonni eslab qolamiz, do'stga sayt havolasi yuboriladi
    const code = arg.slice(4).toLowerCase();
    const { data: owner } = await sb.from('guringlash_tg').select('user_id').eq('ref_code', code).maybeSingle();
    if (owner) {
      const email = `tg${m.from.id}@tg.guringlash.app`;
      const exists = (await sb.rpc('guringlash_user_by_email', { p_email: email })).data;
      if (!exists) await sb.from('guringlash_ref_pending').upsert({ tg_id: m.from.id, code });
    }
    await send(chat, "Salom! Men <b>Guringlash</b> botiman 👋\nSamsam bilan ovozli gaplashib til o'rganasiz.\n\nSaytni oching va <b>\"Telegram orqali kirish\"</b> tugmasini bosing.");
    return sendSite(chat);
  }
  if (c === '/start' && arg === 'ref') {
    const { data: me } = await sb.from('guringlash_tg').select('*').eq('chat_id', chat).maybeSingle();
    if (!me) return send(chat, "Taklif havolasini olish uchun avval ilovada Telegram orqali kiring.");
    return sendRefLink(chat, me);
  }
  if (c === '/start' && arg) {
    // eski ulash kodi (oldingi versiyalar uchun)
    const code = arg.toUpperCase();
    const { data: row } = await sb.from('guringlash_tg').select('user_id,code_expires').eq('link_code', code).maybeSingle();
    if (!row || !row.code_expires || new Date(row.code_expires) < new Date()) {
      return send(chat, "Kod noto'g'ri yoki muddati o'tgan. Ilovada qayta urinib ko'ring.");
    }
    await sb.from('guringlash_tg').update({ chat_id: null }).eq('chat_id', chat);
    const { error } = await sb.from('guringlash_tg').update({ chat_id: chat, tg_username: m.from?.username ?? null, link_code: null, code_expires: null }).eq('user_id', row.user_id);
    if (error) { console.error(error); return send(chat, "Ulashda xato bo'ldi, qayta urinib ko'ring."); }
    return send(chat, "✅ Ulandi! Endi kunlik streak eslatmalari shu yerga keladi.\n/stop — o'chirish");
  }
  if (c === '/apk') { await sendSite(chat); return sendApk(chat); }
  if (c === '/start' || c === '/help') { await send(chat, HELP); return c === '/start' ? sendSite(chat) : undefined; }
  const { data: me } = await sb.from('guringlash_tg').select('*').eq('chat_id', chat).maybeSingle();
  if (!me) return send(chat, 'Avval ilovada Telegram orqali kiring.\n\n' + HELP);
  if (c === '/ref') return sendRefLink(chat, me);
  if (c === '/streak') {
    const live = me.last_study === today() || me.last_study === yesterday();
    return send(chat, `🔥 Streak: <b>${live ? me.streak : 0}</b> kun` + (me.last_study === today() ? '\nBugun dars qildingiz ✅' : '\nBugun hali dars qilmadingiz.'));
  }
  if (c === '/stop') { await sb.from('guringlash_tg').update({ notify_streak: false }).eq('user_id', me.user_id); return send(chat, "Eslatmalar o'chirildi. /on bilan qayta yoqing."); }
  if (c === '/on') { await sb.from('guringlash_tg').update({ notify_streak: true }).eq('user_id', me.user_id); return send(chat, 'Eslatmalar yoqildi 🔔'); }
  if (c === '/unlink') { await sb.from('guringlash_tg').update({ chat_id: null, tg_username: null }).eq('user_id', me.user_id); return send(chat, 'Eslatmalar uzildi.'); }
  return send(chat, HELP);
}

// Kirishni tasdiqlash tugmalari
async function onCallback(q: any) {
  const chat = q.message?.chat?.id;
  const m = String(q.data ?? '').match(/^([yn]):([0-9a-f]{32})$/);
  await tg('answerCallbackQuery', { callback_query_id: q.id });
  if (!m || !chat || q.message.chat.type !== 'private' || q.from?.id !== chat) return;
  const [, answer, token] = m;
  const since = new Date(Date.now() - 10 * 60e3).toISOString();
  let text: string;
  if (answer === 'y') {
    const name = [q.from.first_name, q.from.last_name].filter(Boolean).join(' ');
    const { data } = await sb.from('guringlash_login').update({ status: 'confirmed', tg_id: q.from.id, tg_username: q.from.username ?? null, tg_name: name || null })
      .eq('token', token).eq('status', 'pending').gte('created_at', since).select('token');
    text = data?.length ? "✅ Kirdingiz! Ilovaga qayting, u o'zi ochiladi." : "Kirish havolasi eskirgan. Ilovada <b>Telegram orqali kirish</b> tugmasini qayta bosing.";
  } else {
    await sb.from('guringlash_login').delete().eq('token', token).eq('status', 'pending');
    text = "❌ Kirish bekor qilindi. Hech kim akkauntingizga kirmadi.";
  }
  await tg('editMessageText', { chat_id: chat, message_id: q.message.message_id, text, parse_mode: 'HTML' });
}

// Kuniga bir marta (last_sent), faqat 17:00-22:00 (Toshkent) oralig'ida yuboradi
async function cron() {
  const h = tz().getUTCHours();
  if (h < 17 || h > 22) return { skipped: 'outside window' };
  const t = today(); const y = yesterday();
  const { data } = await sb.from('guringlash_tg').select('user_id,chat_id,streak,last_study,last_sent').eq('notify_streak', true).not('chat_id', 'is', null);
  let sent = 0;
  for (const r of data ?? []) {
    if (r.last_sent === t || r.last_study === t) continue;
    const alive = r.last_study === y && r.streak > 0;
    const msg = alive
      ? `🔥 ${r.streak} kunlik streakingiz xavfda! Bugun 5 daqiqa gaplashib, uni saqlab qoling.`
      : 'Bugun hali dars qilmadingiz. 5 daqiqa gaplashamizmi? 🗣';
    await send(r.chat_id as number, msg);
    await sb.from('guringlash_tg').update({ last_sent: t }).eq('user_id', r.user_id);
    sent++;
  }
  return { sent };
}

async function setup(secret: string) {
  const r = await (await fetch(`${API}/setWebhook`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: HOOK, secret_token: secret, allowed_updates: ['message', 'callback_query'] }) })).json();
  await fetch(`${API}/setMyCommands`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ commands: [{ command: 'apk', description: 'Ilovani yuklab olish va sayt havolasi' }, { command: 'ref', description: "Do'st taklif qilish havolasi" }, { command: 'streak', description: 'Streakim' }, { command: 'stop', description: "Eslatmalarni o'chirish" }, { command: 'on', description: 'Eslatmalarni yoqish' }, { command: 'unlink', description: 'Eslatmalarni uzish' }] }) });
  return { webhook: r.ok === true, bot: await botName() };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  const url = new URL(req.url);
  if (!TOKEN) return new Response('bot token not set', { status: 503, headers: CORS });
  const secret = await sha(TOKEN + ':wh');
  const q = url.searchParams;
  try {
    if (q.get('setup') === '1') return Response.json(await setup(secret), { headers: CORS });
    if (q.get('cron') === '1') return Response.json(await cron(), { headers: CORS });
    if (q.get('login_new') === '1') return Response.json(await loginNew(), { headers: CORS });
    if (q.get('login_poll')) return Response.json(await loginPoll(q.get('login_poll')!), { headers: CORS });
    if (q.get('claim') && req.method === 'POST') return Response.json(await claim(req, q.get('claim')!), { headers: CORS });
  } catch (e) { console.error(e); return Response.json({ error: 'server' }, { status: 500, headers: CORS }); }
  if (req.headers.get('x-telegram-bot-api-secret-token') !== secret) return new Response('forbidden', { status: 403 });
  try { const u = await req.json(); if (u.message) await onMessage(u.message); else if (u.callback_query) await onCallback(u.callback_query); } catch (e) { console.error(e); }
  return new Response('ok');
});
