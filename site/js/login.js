"use strict";
/* Google sign-in on our own page: Google's window then names nash-atlas.ru instead of the Supabase address.
   If Google's script can't load, the plain button (redirect through Supabase) stays in place. */
let gsiLoad=null;
function loadGsi(){return gsiLoad||=new Promise((ok,no)=>{const s=document.createElement("script");s.src="https://accounts.google.com/gsi/client";s.async=true;s.onload=()=>window.google?.accounts?.id?ok():no();s.onerror=()=>{gsiLoad=null;no()};document.head.appendChild(s)})}
async function sha256hex(t){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")}
async function googleButton(box,done){
  try{await loadGsi()}catch(e){return}
  if(!box.isConnected) return;
  const raw=[...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,"0")).join("");
  google.accounts.id.initialize({client_id:CFG.googleClientId,nonce:await sha256hex(raw),ux_mode:"popup",auto_select:false,itp_support:true,
    callback:async r=>{const {error}=await sb.auth.signInWithIdToken({provider:"google",token:r.credential,nonce:raw});
      done(error?(navigator.onLine?"Не получилось войти через Google. Попробуйте ещё раз или войдите по почте.":"Нет интернета. Подключитесь и попробуйте снова."):null)}});
  const w=Math.max(200,Math.min(400,Math.round(box.getBoundingClientRect().width)||320));
  box.innerHTML="";
  google.accounts.id.renderButton(box,{type:"standard",theme:"filled_black",size:"large",text:"signin_with",shape:"rectangular",logo_alignment:"center",width:w,locale:"ru"});
}

/* sign in: e-mail, then the code from the letter (works on any device); the button in the letter also works in the same browser */
function openLogin(){
  const share=S.acct.share;
  const {el,close}=modal("loginBox",`<div class="lg-step" id="lgS1"><h2 id="lgTitle">Вход</h2>
      <p class="lg-lead">${share?`Чтобы ${share.role==="editor"?"править карту «"+esc(share.name)+"»":"сохранить карту «"+esc(share.name)+"» себе"}, войдите. `:""}${oauthList().length?"Пароль не нужен.":"Пришлём на почту код, пароль не нужен."}</p>
      <label class="lg-ok"><input type="checkbox" id="lgOk" aria-describedby="lgOkMsg"><span>Даю <a href="/consent.html" target="_blank" rel="noopener">согласие на обработку персональных данных</a></span></label>
      <p class="lg-msg" id="lgOkMsg" aria-live="polite"></p>
      ${oauthList().length?`<div class="lg-oauth">${oauthList().map(p=>p.id==="google"&&CFG.googleClientId?`<div class="lg-gsi" id="lgGsi"><button type="button" class="btn lg-prov" data-prov="google">${p.label}</button></div>`:`<button type="button" class="btn lg-prov" data-prov="${p.id}">${p.label}</button>`).join("")}</div><div class="lg-or"><span>или по почте</span></div>`:""}
      <form id="lgForm" novalidate><label class="f" for="lgEmail">Почта</label>
        <input class="txt" type="email" id="lgEmail" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="you@example.com" aria-describedby="lgEmailMsg">
        <p class="lg-msg" id="lgEmailMsg" aria-live="polite"></p>
        <button class="btn primary lg-go" id="lgGo">Получить код</button></form>
      <p class="lg-note">Входя, вы принимаете <a href="/terms.html" target="_blank" rel="noopener">Пользовательское соглашение</a>. Как мы храним данные — в <a href="/privacy.html" target="_blank" rel="noopener">Политике</a>.</p></div>
    <div class="lg-step" id="lgS2" hidden><h2>Введите код</h2>
      <p class="lg-lead" id="lgSent"></p>
      <form id="lgCode" novalidate><label class="f" for="lgOtp">Код из письма</label>
        <input class="txt lg-otp" id="lgOtp" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456" spellcheck="false" aria-describedby="lgOtpMsg">
        <p class="lg-msg" id="lgOtpMsg" aria-live="polite"></p>
        <button class="btn primary lg-go" id="lgIn">Войти</button></form>
      <div class="lg-more"><button class="linkbtn" id="lgAgain"></button><button class="linkbtn" id="lgBack">Другая почта</button></div>
      <p class="lg-note">В письме есть и кнопка входа. Она сработает, если открыть письмо в этом же браузере.</p></div>`,{labelledby:"lgTitle"});
  const em=el.querySelector("#lgEmail"), otp=el.querySelector("#lgOtp"), msg1=el.querySelector("#lgEmailMsg"), msg2=el.querySelector("#lgOtpMsg");
  // consent to personal data processing is a separate tick (152-FZ art. 9 since 1 Sept 2025); remembered for the account after sign-in
  const ok=el.querySelector("#lgOk"), okMsg=el.querySelector("#lgOkMsg");
  const consented=()=>{if(ok.checked){okMsg.textContent="";okMsg.classList.remove("err");ok.removeAttribute("aria-invalid");try{sessionStorage.setItem("atlas-consent",JSON.stringify({v:CONSENT_VER,at:new Date().toISOString()}))}catch(e){}return true}
    okMsg.textContent="Отметьте согласие на обработку персональных данных: без него войти нельзя.";okMsg.classList.add("err");ok.setAttribute("aria-invalid","true");ok.focus();return false};
  ok.addEventListener("change",()=>{if(ok.checked)consented()});
  el.querySelectorAll("[data-prov]").forEach(b=>b.onclick=async()=>{
    if(!consented()) return;
    b.disabled=true; const label=b.textContent; b.textContent="Открываем…";
    const redirectTo=location.origin+location.pathname+(share?`?share=${encodeURIComponent(share.token)}`:"");
    const {error}=await sb.auth.signInWithOAuth({provider:b.dataset.prov,options:{redirectTo}});
    if(error){b.disabled=false;b.textContent=label;setMsg(msg1,navigator.onLine?"Вход через этот сервис сейчас не работает. Войдите по почте.":"Нет интернета. Подключитесь и попробуйте снова.")}});
  if(el.querySelector("#lgGsi")) googleButton(el.querySelector("#lgGsi"),async err=>{if(err){setMsg(msg1,err);return}close()});
  let left=0, timer=null, busy=false;
  try{em.value=localStorage.getItem("atlas-last-email")||""}catch(e){}
  setTimeout(()=>em.focus(),60);
  const setMsg=(m,t)=>{m.textContent=t||"";m.classList.toggle("err",!!t);m.previousElementSibling.setAttribute("aria-invalid",t?"true":"false")};
  const tick=()=>{const b=el.querySelector("#lgAgain");if(!b)return;b.disabled=left>0;b.textContent=left>0?`Отправить ещё раз через 0:${String(left).padStart(2,"0")}`:"Отправить код ещё раз";if(left>0)left--;else clearInterval(timer)};
  const send=async()=>{
    const v=em.value.trim();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)){setMsg(msg1,"Проверьте почту: в адресе нужны @ и домен, например you@example.com.");em.focus();return false}
    if(!consented()) return false;
    setMsg(msg1,""); busy=true; const b=el.querySelector("#lgGo"); b.disabled=true; b.textContent="Отправляем…";
    const redirect=location.origin+location.pathname+(share?`?share=${encodeURIComponent(share.token)}`:"");
    if(CFG.captchaKey){const c=await captchaPass(v);if(c!==true){b.disabled=false;b.textContent="Получить код";busy=false;setMsg(msg1,c);return false}}
    const {error}=await sb.auth.signInWithOtp({email:v,options:{emailRedirectTo:redirect,shouldCreateUser:true}});
    b.disabled=false; b.textContent="Получить код"; busy=false;
    if(error){setMsg(msg1,/робот/i.test(error.message)?"Не получилось подтвердить, что вы не робот. Обновите страницу и попробуйте снова.":/rate|seconds|limit/i.test(error.message)?"Письмо уже отправляли только что. Подождите минуту и попробуйте снова.":navigator.onLine?"Письмо не отправилось: сервер входа не ответил. Попробуйте через минуту.":"Нет интернета. Подключитесь и попробуйте снова.");return false}
    try{localStorage.setItem("atlas-last-email",v)}catch(e){}
    el.querySelector("#lgSent").innerHTML=`Отправили на <b>${esc(v)}</b>. Если письма нет, загляните в «Спам».`;
    el.querySelector("#lgS1").hidden=true; el.querySelector("#lgS2").hidden=false; otp.value=""; setMsg(msg2,"");
    left=59; clearInterval(timer); timer=setInterval(tick,1000); tick(); setTimeout(()=>otp.focus(),60); return true;
  };
  const verify=async()=>{
    const code=otp.value.replace(/\D/g,"");
    if(code.length<6){setMsg(msg2,"Введите все цифры кода из письма.");otp.focus();return}
    if(busy) return; busy=true; const b=el.querySelector("#lgIn"); b.disabled=true; b.textContent="Проверяем…";
    const {error}=await sb.auth.verifyOtp({email:em.value.trim(),token:code,type:"email"});
    busy=false; b.disabled=false; b.textContent="Войти";
    if(error){setMsg(msg2,/expired/i.test(error.message)?"Код устарел. Отправьте новый.":"Код не подошёл. Проверьте цифры или отправьте новый.");otp.select();return}
    clearInterval(timer); close();
  };
  el.querySelector("#lgForm").onsubmit=e=>{e.preventDefault();if(!busy)send()};
  el.querySelector("#lgCode").onsubmit=e=>{e.preventDefault();verify()};
  em.oninput=()=>{if(msg1.textContent)setMsg(msg1,"")};
  otp.oninput=()=>{const d=otp.value.replace(/\D/g,"");if(otp.value!==d)otp.value=d;if(msg2.textContent)setMsg(msg2,"");if(d.length===6)verify()};
  el.querySelector("#lgAgain").onclick=()=>{if(left<=0)send()};
  el.querySelector("#lgBack").onclick=()=>{clearInterval(timer);el.querySelector("#lgS1").hidden=false;el.querySelector("#lgS2").hidden=true;setTimeout(()=>em.focus(),30)};
}

