# Bitta HTML: veb versiya + server.mjs mantig'i, tarmoq native ko'prik orqali
import re
html=open('/home/claude/koreys-ustoz/public/index.html').read()
srv=open('/home/claude/koreys-ustoz/server.mjs').read()
cut=lambda a,b:srv[srv.index(a):srv.index(b)]
logic=cut('// SSE javobidan','function pcmToWav').replace('export function','function').replace('async function chatStream(','async function chatStreamSrv(')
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
const TTS_VOICES={ja:'shimmer',ko:'nova',zh:'alloy',fr:'ballad',en:'sage',es:'verse',it:'coral',de:'ash',tr:'fable',ru:'echo',ar:'onyx',uz:'nova',mx:'verse',pt:'coral',fa:'onyx',sw:'fable',af:'ash',hi:'shimmer',vi:'nova',id:'alloy',pl:'echo',uk:'shimmer',nl:'sage',sv:'ballad'};
const NATIVE={uz:["o'zbek",'Uzbek'],ru:['rus','Russian'],en:['ingliz','English']};const nativeOf=k=>NATIVE[k]?k:'uz';
const pending={};let seq=0;
const b64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)};
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
function nativeDone(id,status,type,data){pending[id]?.(status,type,unb64(data));delete pending[id]}
const DEVID=(()=>{try{return localStorage.g_dev||(localStorage.g_dev=Math.random().toString(36).slice(2)+Date.now().toString(36))}catch{return 'x'}})();
async function speko(path,headers,body){
 const bytes=typeof body==='string'?new TextEncoder().encode(body):body;let tok=SB_KEY;
 try{if(AUTH)tok=await acToken()}catch{}
 let r;try{r=await fetch(SB_URL+'/functions/v1/speko-proxy?path='+encodeURIComponent(path),{method:'POST',headers:{...headers,apikey:SB_KEY,Authorization:'Bearer '+tok,'x-device':DEVID},body:bytes})}
 catch{throw Error("Internet aloqasi yo'q. Qayta urinib ko'ring")}
 const d=new Uint8Array(await r.arrayBuffer());
 if(r.ok)return new Response(d,{headers:{'content-type':r.headers.get('content-type')||''}});
 let m='',j={};try{j=JSON.parse(new TextDecoder().decode(d));m=j.message||''}catch{}
 if(r.status===429){if(j.error==='quota'&&window.__paywall)window.__paywall(j,true);throw Error(m||'Bugungi limit tugadi')}
 if(r.status===503)throw Error('Server hali sozlanmagan. Keyinroq urinib ko\\'ring')
 throw Error('Speko '+r.status+': '+(m||new TextDecoder().decode(d).slice(0,200)))}
async function spekoStream(path,headers,body){
 const bytes=typeof body==='string'?new TextEncoder().encode(body):body;let tok=SB_KEY;
 try{if(AUTH)tok=await acToken()}catch{}
 let r;try{r=await fetch(SB_URL+'/functions/v1/speko-proxy?path='+encodeURIComponent(path),{method:'POST',headers:{...headers,apikey:SB_KEY,Authorization:'Bearer '+tok,'x-device':DEVID},body:bytes})}
 catch{throw Error("Internet aloqasi yo'q. Qayta urinib ko'ring")}
 if(r.ok)return r;
 const d=new Uint8Array(await r.arrayBuffer());let m='',j={};try{j=JSON.parse(new TextDecoder().decode(d));m=j.message||''}catch{}
 if(r.status===429){if(j.error==='quota'&&window.__paywall)window.__paywall(j,true);throw Error(m||'Bugungi limit tugadi')}
 if(r.status===503)throw Error('Server hali sozlanmagan. Keyinroq urinib ko\\'ring')
 throw Error('Speko '+r.status+': '+(m||new TextDecoder().decode(d).slice(0,200)))}
'''+logic+'''
window.__chatStream=(p,on)=>chatStreamSrv(p,on);
function pcmToWav16(pcm,rate){const v=new Int16Array(pcm.buffer,0,pcm.length>>1);return toWav(Array.from(v,x=>x/32767),rate)}
const ACCENT = { ko:'Korean', ja:'Japanese', zh:'Mandarin Chinese', fr:'French', en:'English', es:'Spanish', it:'Italian', de:'German', tr:'Turkish', ru:'Russian', ar:'Arabic', uz:'Uzbek', mx:'Mexican Spanish', pt:'Portuguese', fa:'Persian', sw:'Swahili', af:'Afrikaans', hi:'Hindi', vi:'Vietnamese', id:'Indonesian', pl:'Polish', uk:'Ukrainian', nl:'Dutch', sv:'Swedish' };
function ttsInstr(lang,target,mt,native){const L=lang==='uz'?(NATIVE[nativeOf(native)][1]):(ACCENT[target]||'Korean');return 'You are one single character with ONE fixed voice. This line is part of a bilingual reply that alternates between Uzbek and a foreign language: keep exactly the same pitch, timbre, energy, pace and emotional tone as in the other language, so both sound like the same person speaking in the same mood; only the pronunciation of the words follows the language. Pronounce this line as a native '+L+' speaker with natural rhythm and a clear accent, never robotic or flat. '+(mt?mt[0]:'Speak clearly in a friendly, calm teacher voice.')+' Show the emotion strongly in the voice; vary pitch and pace within sentences.';}
let neuronOff=false;const neuronBad=new Set();const NEURON_VOICE='sardor',NEURON_LANG={ar:'arb'};
async function neuronTts({text,lang,target,mood,rate,native}){
 const mt=MOOD_TTS[mood]||null;const nl=lang==='uz'?(nativeOf(native)==='uz'?'uz':null):(NEURON_LANG[target]||target);if(!nl||neuronBad.has(nl))throw Error('skip');let tok=SB_KEY;try{if(AUTH)tok=await acToken()}catch{}
 const r=await fetch(SB_URL+'/functions/v1/neuron-proxy',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY,Authorization:'Bearer '+tok,'x-device':DEVID},body:JSON.stringify({text,voice_id:NEURON_VOICE,language:nl,quality:'fast',speed:Math.min(1.6,Math.max(.6,(mt?mt[1]:1)*(Number(rate)||1)))})});
 if(r.status===429){let j={};try{j=await r.json()}catch{}if(j.error==='quota'&&window.__paywall)window.__paywall(j,true);throw Object.assign(Error('Bugungi limit tugadi'),{quota:true})}
 if(!r.ok){if(r.status===503||r.status===402)neuronOff=true;else if(r.status>=400&&r.status<500&&r.status!==429)neuronBad.add(nl);throw Error('neuron '+r.status)}
 return new Blob([new Uint8Array(await r.arrayBuffer())],{type:'audio/wav'})}
const sonioxBad=new Set();
async function ttsStream({text,lang,target,mood,rate,native}){let code=lang==='uz'?nativeOf(native):(LANGS[target]?target:'ko');if(code==='mx')code='es';if(sonioxBad.has(code))throw Error('skip');
 const mt=MOOD_TTS[mood]||null,sp=Math.min(1.6,Math.max(.6,(mt?mt[1]:1)*(Number(rate)||1)));
 try{return {live:await spekoStream('/v1/synthesize',{'Content-Type':'application/json'},JSON.stringify({text,intent:{language:code,optimizeFor:'latency'},voice:'Adrian',...(Math.abs(sp-1)>.01?{speed:sp}:{}),constraints:{allowedProviders:{tts:['soniox:tts-rt-v2']}}}))}}
 catch(e){if(/^Speko 4/.test(e.message))sonioxBad.add(code);throw e}}
async function tts(a){if(!a.noStream&&window.__streamOn&&window.__streamOn()){try{return await ttsStream(a)}catch(e){if(/limit/i.test(e.message))throw e}}if(!neuronOff){try{return await neuronTts(a)}catch(e){if(e&&e.quota)throw e}}return ttsSpeko(a)}
async function ttsSpeko({text,lang,target,mood,rate,native}){const mt=MOOD_TTS[mood]||null;const NV=nativeOf(native);const code=lang==='uz'?NV:(LANGS[target]?target:'ko');const r=await speko('/v1/synthesize',{'Content-Type':'application/json'},JSON.stringify({text,intent:{language:code},model:TTS_MODEL,voice:TTS_VOICES[target]||'coral',instructions:ttsInstr(lang,target,mt,NV),speed:Math.min(1.6,Math.max(.6,(mt?mt[1]:1)*(Number(rate)||1))),constraints:{allowedProviders:{tts:['openai']}}}));
 const type=r.headers.get('content-type')||'audio/mpeg',u=new Uint8Array(await r.arrayBuffer());
 return type.includes('pcm')?pcmToWav16(u,Number(type.match(/rate=(\\d+)/)?.[1]||24000)):new Blob([u],{type})}
async function api(path,opt){const u=new URL(path,'https://x'),json=o=>({json:async()=>o});
 if(u.pathname==='/api/transcribe')return json(await listen(new Uint8Array(await opt.body.arrayBuffer()),u.searchParams.get('lang')||'ko',u.searchParams.get('native')||'uz'));
 const body=JSON.parse(opt.body);
 if(u.pathname==='/api/chat')return json(await chat(body));
 if(u.pathname==='/api/exam')return json(await exam(body));
 const a=await tts(body);return {blob:async()=>a}}
'''
a=html.index('async function api(path,opt)');b=html.index('const post=(p,b)')
html=html[:a]+shim+html[b:]
html=html.replace('<title>Tilustoz</title>','<title>Tilustoz</title>')
ver=re.search(r'android:versionCode="(\d+)"',open('AndroidManifest.xml').read()).group(1)
ota=open('ota.js').read().replace('__WEB_VER__',ver)
html=html.replace('</body>','<script>'+ota+'</script></body>',1)
open('assets/index.html','w').write(html)
