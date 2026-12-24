// Ilovani yangilash: bitta oyna, ikki yo'l (APK yuklab o'rnatish yoki sahifani qayta ochish)
window.WEB_VER=__WEB_VER__;
(function(){
 if(!window.Android||!Android.nativeBuild)return;
 var BASE='https://raw.githubusercontent.com/komiljonovboburjon/guringlash/main/releases/';
 // Sahifa muvaffaqiyatli ochilgani haqida xabar beramiz (xato bo'lsa, eski versiyaga qaytadi)
 setTimeout(function(){try{Android.otaOk()}catch(e){}},4000);
 var box=null,last=0,later='',busy=false;
 function el(tag,css,text){var e=document.createElement(tag);e.style.cssText=css;if(text)e.textContent=text;return e}
 var BTN='display:block;width:100%;border:0;border-radius:16px;padding:16px;margin-top:10px;font:800 17px Nunito,system-ui,sans-serif;';
 function close(){if(box){box.remove();box=null}}
 function show(key,title,text,label,fn,optional){
  close();
  box=el('div','position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center;pointer-events:auto;touch-action:manipulation');
  box.id='upd';
  var c=el('div','width:100%;max-width:520px;box-sizing:border-box;background:#fff;color:#1e1e1e;border-radius:24px 24px 0 0;padding:22px 18px calc(env(safe-area-inset-bottom,0px) + 22px);font:600 15px Nunito,system-ui,sans-serif;text-align:center');
  c.appendChild(el('div','font:800 20px Nunito,system-ui,sans-serif;margin-bottom:6px',title));
  var t=el('div','color:#555',text);t.id='updt';c.appendChild(t);
  var bar=el('div','display:none;height:10px;border-radius:5px;background:#eee;margin-top:14px;overflow:hidden');bar.id='updbar';
  var fill=el('div','height:100%;width:0;background:#ff5a36');fill.id='updfill';bar.appendChild(fill);c.appendChild(bar);
  var b=el('button',BTN+'background:#ff5a36;color:#fff;box-shadow:0 4px 0 #b3361c',label);b.type='button';b.id='updgo';b.onclick=fn;c.appendChild(b);
  if(optional){var x=el('button',BTN+'background:transparent;color:#777;padding:10px','Keyinroq');x.type='button';x.id='updlater';
   x.onclick=function(){later=key;busy=false;close()};c.appendChild(x)}
  box.appendChild(c);document.documentElement.appendChild(box);
 }
 function setText(t){var e=document.getElementById('updt');if(e)e.textContent=t}
 function button(label,on){var b=document.getElementById('updgo');if(b){b.textContent=label;b.disabled=!on;b.style.opacity=on?'1':'.55'}}
 window.__apkState=function(s,v){
  if(s==='prog'){var bar=document.getElementById('updbar'),f=document.getElementById('updfill');if(bar){bar.style.display='block';f.style.width=v+'%'}setText('Yuklanmoqda\u2026 '+v+'%');button('Yuklanmoqda\u2026',false)}
  else if(s==='confirm'){setText('Ochilgan oynada "O\u2018rnatish" ni bosing.');button('Qayta urinish',true)}
  else if(s==='perm'){setText('"Shu manbadan o\u2018rnatish" ga ruxsat bering, so\u2018ng ortga qaytib qayta bosing.');button('Qayta urinish',true)}
  else if(s==='ok'){setText('Yangilandi!')}
  else if(s==='fail'){setText('Yuklab bo\u2018lmadi: '+(v||'internetni tekshiring'));button('Brauzerda yuklash',true);
   var b=document.getElementById('updgo'),url=b&&b.getAttribute('data-url');if(b&&url)b.onclick=function(){Android.openApk(url)}}
 };
 function apk(m,force){
  var key='apk'+m.apk;if(!force&&later===key)return;
  busy=true;
  show(key,'Yangi versiya chiqdi','Ilovaning yangi APK fayli (build '+m.apk+'). Ustiga o\u2018rnatiladi, ma\u2019lumotlaringiz saqlanadi.','Yuklab o\u2018rnatish',function(){
   if(typeof Android.installApk==='function'){setText('Yuklanmoqda\u2026');button('Yuklanmoqda\u2026',false);Android.installApk(m.apkUrl)}
   else Android.openApk(m.apkUrl);
  },!force);
  document.getElementById('updgo').setAttribute('data-url',m.apkUrl);
 }
 function page(m){
  var key='web'+m.web;if(later===key)return;
  show(key,'Ilova yangilandi','Yangi imkoniyatlar tayyor.','Qayta ochish',function(){
   button('Ochilmoqda\u2026',false);
   if(typeof Android.reloadApp==='function')Android.reloadApp();
   else setText('Ilovani to\u2018liq yopib, qayta oching.');
  },true);
 }
 async function check(){
  if(busy||box||Date.now()-last<60000)return;
  last=Date.now();
  try{
   var nb=Number(Android.nativeBuild())||0,cur=Number(window.WEB_VER)||nb;
   var m=await (await fetch(BASE+'ota.json?t='+Date.now(),{cache:'no-store'})).json();
   var newApk=!!(m.apk&&m.apkUrl&&nb<Number(m.apk));
   if(newApk&&m.minApk&&nb<m.minApk){apk(m,true);return}
   if(m.web&&Number(m.web)>cur){
    var h=await (await fetch(BASE+'app.html?v='+m.web,{cache:'no-store'})).text();
    if(h.length>100000&&h.indexOf('WEB_VER='+m.web)>-1&&Android.saveOta(String(m.web),h)){page(m);return}
   }
   if(newApk)apk(m,false);
  }catch(e){}
 }
 document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')check()});
 setTimeout(check,2500);
})();
