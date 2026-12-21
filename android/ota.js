// Serverdan yangilanish (OTA): sahifa va APK yangilanishini tekshiradi
window.WEB_VER=__WEB_VER__;
(function(){
 if(!window.Android||!Android.nativeBuild)return;
 var BASE='https://raw.githubusercontent.com/komiljonovboburjon/guringlash/main/releases/';
 // Sahifa muvaffaqiyatli ochilgani haqida xabar beramiz (xato bo'lsa, eski versiyaga qaytadi)
 setTimeout(function(){try{Android.otaOk()}catch(e){}},4000);
 function banner(text,btn,fn){
  if(document.getElementById('otab'))return;
  var d=document.createElement('div');d.id='otab';
  d.style.cssText='position:fixed;left:12px;right:12px;top:calc(env(safe-area-inset-top,0px) + 10px);z-index:2147483000;background:#1e1e1e;color:#fff;border-radius:16px;padding:12px 14px;display:flex;align-items:center;gap:10px;font:600 14px Nunito,system-ui,sans-serif;box-shadow:0 6px 0 rgba(0,0,0,.25)';
  var t=document.createElement('span');t.id='otat';t.style.flex='1';t.textContent=text;
  var b=document.createElement('button');b.type='button';b.textContent=btn;
  b.style.cssText='border:0;border-radius:12px;padding:9px 14px;background:#ff5a36;color:#fff;font:800 14px Nunito,system-ui,sans-serif;box-shadow:0 3px 0 #b3361c';
  b.onclick=fn;
  var x=document.createElement('button');x.type='button';x.textContent='\u2715';x.setAttribute('aria-label','Yopish');
  x.style.cssText='border:0;background:transparent;color:#bbb;font-size:18px;padding:4px';
  x.onclick=function(){d.remove()};
  d.appendChild(t);d.appendChild(b);d.appendChild(x);
  document.documentElement.appendChild(d);
 }

 function setText(t){var e=document.getElementById('otat');if(e)e.textContent=t}
 // APK'ni ilovaning o'zi yuklab o'rnatadi (eski ilovalarda brauzer orqali)
 function apkInstall(m){
  if(typeof Android.installApk==='function'){
   window.__apkState=function(s,v){
    if(s==='prog')setText('Yuklanmoqda\u2026 '+v+'%');
    else if(s==='confirm')setText('O\u2018rnatish oynasida "O\u2018rnatish" tugmasini bosing.');
    else if(s==='perm')setText('Ruxsat bering ("Shu manbadan o\u2018rnatish"), so\u2018ng qayta bosing.');
    else if(s==='ok')setText('Yangilandi!');
    else if(s==='fail')setText('Xato: '+(v||'qayta urinib ko\u2018ring'));
   };
   setText('Yuklanmoqda\u2026');Android.installApk(m.apkUrl);
  }else{try{Android.openApk(m.apkUrl)}catch(e){}}
 }
 async function check(){
  try{
   var nb=Number(Android.nativeBuild())||0,cur=Number(window.WEB_VER)||nb;
   var m=await (await fetch(BASE+'ota.json?t='+Date.now(),{cache:'no-store'})).json();
   // Ilovaning o'zi eski bo'lsa (yangi imkoniyatlar kerak), APK yangilash taklif qilinadi
   if((m.minApk&&nb<m.minApk)||(m.apk&&nb<m.apk&&m.force)){
    banner('Yangi ilova versiyasi tayyor (build '+m.apk+').','Yuklab olish',function(){apkInstall(m)});return;
   }
   if(m.web&&Number(m.web)>cur){
    var h=await (await fetch(BASE+'app.html?v='+m.web,{cache:'no-store'})).text();
    if(h.length>100000&&h.indexOf('WEB_VER='+m.web)>-1&&Android.saveOta(String(m.web),h)){
     banner('Ilova yangilandi. Qayta yuklash kerak.','Yangilash',function(){location.reload()});return;
    }
   }
   if(m.apk&&nb<m.apk&&m.apkUrl){
    banner('Yangi ilova versiyasi bor (build '+m.apk+').','Yuklab olish',function(){apkInstall(m)});
   }
  }catch(e){}
 }
 setTimeout(check,2500);
})();
