"use strict";
/* ---------- account: sign-in by code, account popover, sharing dialog ---------- */
const IC={
  eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  warning:'<path d="m12 3 10 18H2L12 3Z"/><path d="M12 9v5m0 3h.01"/>',
  blocked:'<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',
  online:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4m-4-11 3 3 5-5"/>',
  arrival:'<path d="m3 5 7 7 9-3 2 2-10 6-5-3-4 1m1 6h18"/>',
  shield:'<path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3Z"/><path d="m8 12 3 3 5-6"/>',
  share:'<path d="M15 8a3 3 0 1 0-2.9-3.8L8.9 6.1a3 3 0 1 0 0 3.8l3.2 1.9A3 3 0 1 0 13 10l-3.2-1.9a3 3 0 0 0 0-.2 3 3 0 0 0 0-.2L13 5.8A3 3 0 0 0 15 8Z" transform="translate(2 4)"/>',
  move:'<path d="M12 16V4m0 0-4 4m4-4 4 4M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
  down:'<path d="M12 4v12m0 0-4-4m4 4 4-4M5 20h14"/>',
  up:'<path d="M12 20V8m0 0-4 4m4-4 4 4M5 4h14"/>',
  out:'<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10"/>',
  pen:'<path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-4-4L4 16v4Z"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  check:'<path d="m5 12 4.5 4.5L19 7"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>',
  leave:'<path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3M14 8l4 4-4 4M18 12H9"/>',
  map:'<path d="M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4Z"/><path d="M9 4v13.5M15 6.5V20"/>',
  globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3Z"/>',
  pin:'<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.4"/>',
  user:'<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.4-3.4 4.2-5 7.5-5s6.1 1.6 7.5 5"/>',
  search:'<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  heart:'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.7.4-1.2 1-1.2 1.8v.5M12 17h.01"/>',
  doc:'<path d="M7 3h7l4 4v14H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M14 3v4h4M9.5 12h5M9.5 16h5"/>',
  passport:'<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M9 16h6"/>',
  layers:'<path d="m12 4 8 4-8 4-8-4 8-4Z"/><path d="m4 12 8 4 8-4M4 16l8 4 8-4"/>',
  import:'<path d="M12 4v10m0 0-4-4m4 4 4-4M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>'};
const ic=(n,s=18)=>`<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
// Yandex SmartCaptcha before a login code is sent (invisible: a person usually sees nothing, a suspicious visitor gets a
// puzzle). The token goes to our auth-mail function, which lets one code go to this address; see supabase/functions/auth-mail.
let scLoad=null,scId=null,scWait=null;
function loadCaptcha(){return scLoad||=new Promise((ok,no)=>{window.__scReady=()=>ok();const s=document.createElement("script");
  s.src="https://smartcaptcha.yandexcloud.net/captcha.js?render=onload&onload=__scReady";s.defer=true;s.onerror=()=>{scLoad=null;no(new Error("load"))};document.head.appendChild(s)})}
async function captchaToken(){
  await loadCaptcha(); const sc=window.smartCaptcha;
  if(scId==null){const box=document.createElement("div");box.id="scBox";document.body.appendChild(box);
    scId=sc.render(box,{sitekey:CFG.captchaKey,invisible:true,hl:"ru",shieldPosition:"bottom-left",callback:t=>{scWait?.ok(t);scWait=null}});
    sc.subscribe(scId,"challenge-hidden",()=>{scWait?.no(new Error("closed"));scWait=null});
    sc.subscribe(scId,"network-error",()=>{scWait?.no(new Error("network"));scWait=null})}
  else sc.reset(scId);
  return new Promise((ok,no)=>{scWait={ok,no};sc.execute(scId);setTimeout(()=>{if(scWait){scWait.no(new Error("timeout"));scWait=null}},120000)})}
async function captchaPass(email){
  // the real gate is the Supabase Send Email hook: if the captcha or our function is unreachable, go on and let the hook decide
  let t;try{t=await captchaToken()}catch(e){if(e.message==="closed")return "Чтобы получить код, пройдите проверку «я не робот».";if(!navigator.onLine)return "Нет интернета. Подключитесь и попробуйте снова.";return true}
  try{const r=await fetch(`${CFG.supabaseUrl}/functions/v1/auth-mail?captcha`,{method:"POST",headers:{apikey:CFG.supabaseKey,"Content-Type":"application/json"},body:JSON.stringify({email,token:t})});
    return r.status===403?"Проверка «я не робот» не пройдена. Попробуйте ещё раз.":true}
  catch(e){return navigator.onLine?true:"Нет интернета. Подключитесь и попробуйте снова."}}
const avatar=(email,cls="")=>`<span class="av ${cls}" aria-hidden="true">${esc((email||"?")[0].toUpperCase())}</span>`;
const roleName=r=>r==="owner"?"владелец":r==="editor"?"может править":"только смотрит";

function renderAcctBtn(){
  const b=$("#acctBtn"); if(!b) return; b.hidden=!CLOUD;
  if(!CLOUD) return;
  const u=S.acct.user;
  b.innerHTML=u?`${avatar(u.email)}<span class="an">${esc(S.acct.map?.name||"Аккаунт")}</span>${S.acct.role&&S.acct.role!=="owner"?`<span class="arole">${S.acct.role==="editor"?"правка":"просмотр"}</span>`:""}`
    :`<span class="an">Войти</span>`;
  b.setAttribute("aria-haspopup",u?"dialog":"dialog"); b.setAttribute("aria-expanded","false");
  b.onclick=()=>u?toggleAcct():openLogin();
}
function modal(id,html,{labelledby}={}){let el=document.getElementById(id);if(el)el.remove();
  const opener=document.activeElement;
  el=document.createElement("div");el.id=id;el.className="amodal";el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");if(labelledby)el.setAttribute("aria-labelledby",labelledby);
  el.innerHTML=`<div class="abox"><button class="aclose" data-close aria-label="Закрыть">${ic("x")}</button>${html}</div>`;document.body.appendChild(el);
  const app=$("#app"); if(app) app.inert=true;
  requestAnimationFrame(()=>el.classList.add("on"));
  const onKey=e=>{if(!el.isConnected){document.removeEventListener("keydown",onKey,true);return}
    if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close();return}
    if(e.key==="Tab"&&!el.contains(document.activeElement)){e.preventDefault();el.querySelector(".abox button,.abox input")?.focus()}};
  document.addEventListener("keydown",onKey,true);
  const close=()=>{document.removeEventListener("keydown",onKey,true);el.classList.remove("on");if(app)app.inert=false;setTimeout(()=>el.remove(),REDUCED?0:180);try{opener?.focus()}catch(e){}};
  setTimeout(()=>{if(!el.contains(document.activeElement))el.querySelector(".abox h2")?.setAttribute("tabindex","-1"),el.querySelector(".abox h2")?.focus()},40);
  el.addEventListener("click",e=>{if(e.target===el)close()});
  el.addEventListener("keydown",e=>{
    if(e.key==="Tab"){const f=[...el.querySelectorAll('button,input,select,a[href],[tabindex]:not([tabindex="-1"])')].filter(x=>!x.disabled&&x.offsetParent);if(!f.length)return;
      if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&document.activeElement===f[f.length-1]){e.preventDefault();f[0].focus()}}});
  el.querySelectorAll("[data-close]").forEach(x=>x.onclick=close);return {el,close}}

