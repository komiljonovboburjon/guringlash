# Bitta HTML: veb versiya + server.mjs mantig'i, tarmoq native ko'prik orqali
import re
html=open('/home/claude/koreys-ustoz/public/index.html').read()
srv=open('/home/claude/koreys-ustoz/server.mjs').read()
cut=lambda a,b:srv[srv.index(a):srv.index(b)]
logic=cut('// SSE javobidan','function pcmToWav').replace('export function','function')
shim='''const MOOD_TTS = {
  furious: ['Speak aggressively: harsh, loud, clipped, shouting with barely controlled fury, like an angry drill sergeant. Never insult anyone.', 1.12],
  stern: ['Speak coldly and sternly: low, firm, measured, a disappointed strict teacher.', 0.95],
  happy: ['Speak with bright, warm joy and a smile in the voice, upbeat and energetic.', 1.05],
  amused: ['Speak playfully, chuckling and almost laughing between words, amused and teasing.', 1.05],
  proud: ['Speak with confident, charismatic pride, warm and satisfied, a deep self-assured tone.', 1.0],
  surprised: ['Speak with astonishment, rising pitch, wide-eyed shock and disbelief.', 1.08],
  playful: ['Speak mischievously, with a wink in the voice, sing-song and cheeky.', 1.05],
  sad: ['Speak softly and sadly, slow, low energy, disappointed and a bit sorrowful.', 0.9],
  thinking: ['Speak slowly and thoughtfully, hesitating, pausing as if working it out.', 0.92],
  neutral: ['Speak clearly in a friendly, calm teacher voice.', 1.0],
};
const TTS_MODEL='gpt-4o-mini-tts';
const TTS_VOICES={ja:'shimmer',ko:'nova',zh:'alloy',fr:'ballad',en:'sage',es:'verse',it:'coral',de:'ash',tr:'fable',ru:'echo',ar:'onyx'};
const pending={};let seq=0;
const b64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)};
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
function nativeDone(id,status,type,data){pending[id]?.(status,type,unb64(data));delete pending[id]}
function speko(path,headers,body){return new Promise((ok,no)=>{const id=++seq;pending[id]=(st,type,d)=>{
 if(st>=200&&st<300)return ok(new Response(d,{headers:{'content-type':type}}));
 no(Error(st===401?"API kalit noto'g'ri (🔑 tugmasi)":'Speko '+st+': '+new TextDecoder().decode(d).slice(0,300)))};
 const bytes=typeof body==='string'?new TextEncoder().encode(body):body;Android.post(id,path,JSON.stringify(headers),b64(bytes))})}
'''+logic+'''
function pcmToWav16(pcm,rate){const v=new Int16Array(pcm.buffer,0,pcm.length>>1);return toWav(Array.from(v,x=>x/32767),rate)}
const ACCENT = { ko:'Korean', ja:'Japanese', zh:'Mandarin Chinese', fr:'French', en:'English', es:'Spanish', it:'Italian', de:'German', tr:'Turkish', ru:'Russian', ar:'Arabic' };
function ttsInstr(lang,target,mt){const L=lang==='uz'?'Uzbek':(ACCENT[target]||'Korean');return 'Pronounce as a native '+L+' speaker with natural rhythm, intonation and a clear accent, never robotic or flat. '+(mt?mt[0]:'Speak clearly in a friendly, calm teacher voice.')+' Show the emotion strongly in the voice; vary pitch and pace within sentences.';}
async function tts({text,lang,target,mood}){const mt=MOOD_TTS[mood]||null;const code=lang==='uz'?'uz':(LANGS[target]?target:'ko');const r=await speko('/v1/synthesize',{'Content-Type':'application/json'},JSON.stringify({text,intent:{language:code},model:TTS_MODEL,voice:TTS_VOICES[target]||'coral',instructions:ttsInstr(lang,target,mt),...(mt&&{speed:mt[1]}),constraints:{allowedProviders:{tts:['openai']}}}));
 const type=r.headers.get('content-type')||'audio/mpeg',u=new Uint8Array(await r.arrayBuffer());
 return type.includes('pcm')?pcmToWav16(u,Number(type.match(/rate=(\\d+)/)?.[1]||24000)):new Blob([u],{type})}
async function api(path,opt){const u=new URL(path,'https://x'),json=o=>({json:async()=>o});
 if(!Android.hasKey()){askKey();if(!Android.hasKey())throw Error('API kalit kiritilmagan')}
 if(u.pathname==='/api/transcribe')return json(await listen(new Uint8Array(await opt.body.arrayBuffer()),u.searchParams.get('lang')||'ko'));
 const body=JSON.parse(opt.body);
 if(u.pathname==='/api/chat')return json(await chat(body));
 const a=await tts(body);return {blob:async()=>a}}
function askKey(){const k=prompt('Speko API kalitini kiriting (platform.speko.ai)');if(k&&k.trim())Android.setKey(k)}
'''
a=html.index('async function api(path,opt)');b=html.index('const post=(p,b)')
html=html[:a]+shim+html[b:]
html=html.replace('<title>Tilustoz</title>','<title>Tilustoz</title>')
html=html.replace('title="Tozalash">↺</button>','title="Tozalash">↺</button><button class="icon" onclick="askKey()" title="API kalit">🔑</button>')
open('assets/index.html','w').write(html)
