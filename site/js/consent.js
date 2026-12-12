"use strict";
/* ---------- cookies: the visit counter and ads load only after the visitor agrees ----------
   Needed storage (settings, places before sign-in) needs no consent. The banner shows only once something
   that needs consent is set up in config.js (metrikaId, ads); ?cookies in the address shows it anyway. */
const CONSENT_KEY="atlas-consent";
function consentGet(){try{return JSON.parse(localStorage.getItem(CONSENT_KEY)||"null")}catch(e){return null}}
function consentUsed(){const c=window.ATLAS_CFG||{};return !!(c.metrikaId||c.ads?.country||c.ads?.places)||/[?&]cookies\b/.test(location.search)}
function consentSet(an,ads){try{localStorage.setItem(CONSENT_KEY,JSON.stringify({an:!!an,ads:!!ads,at:Date.now()}))}catch(e){}
  const b=document.getElementById("ckBar");if(b){b.classList.remove("on");setTimeout(()=>b.remove(),300)}consentApply()}
let metrikaOn=false;
function consentApply(){const c=consentGet()||{},cfg=window.ATLAS_CFG||{};
  if(c.an&&cfg.metrikaId&&!metrikaOn){metrikaOn=true;const id=+cfg.metrikaId;
    (function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};m[i].l=1*new Date();k=e.createElement(t);a=e.getElementsByTagName(t)[0];k.async=1;k.src=r;a.parentNode.insertBefore(k,a)})(window,document,"script","https://mc.yandex.ru/metrika/tag.js","ym");
    window.ym(id,"init",{clickmap:true,trackLinks:true,accurateTrackBounce:true})}
  fillAds()}
function consentBar(){
  if(!consentUsed()||consentGet()&&!/[?&]cookies\b/.test(location.search)||document.getElementById("ckBar")) return;
  if(document.querySelector(".gd-modal,.amodal.on")){setTimeout(consentBar,1500);return} // after the guide or a dialog
  const el=document.createElement("div");el.id="ckBar";el.className="ck-bar";el.setAttribute("role","dialog");el.setAttribute("aria-label","Cookie");
  el.innerHTML=`<p>Сайт хранит ваши настройки в браузере. Счётчик посещений и реклама включаются, только если вы согласны. <a href="privacy.html#cookies" target="_blank" rel="noopener">Подробнее</a></p>
    <div class="ck-acts"><button class="btn small" id="ckNo">Отклонить всё</button><button class="btn small ghost" id="ckSet">Настроить</button><button class="btn small primary" id="ckYes">Принять всё</button></div>`;
  document.body.appendChild(el); requestAnimationFrame(()=>el.classList.add("on"));
  el.querySelector("#ckYes").onclick=()=>consentSet(true,true);
  el.querySelector("#ckNo").onclick=()=>consentSet(false,false);
  el.querySelector("#ckSet").onclick=openCookieSettings;
}
function openCookieSettings(){const c=consentGet()||{an:false,ads:false};
  const row=(id,t,d,on,dis)=>`<label class="ck-row"><span><b>${t}</b><small>${d}</small></span><input type="checkbox" id="${id}" ${on?"checked":""} ${dis?"disabled":""}></label>`;
  const {el,close}=modal("ckBox",`<h2 id="ckT">Настройки cookie</h2>
    ${row("ckN","Необходимые","Ваши настройки и места до входа. Без них сайт не работает",true,true)}
    ${row("ckA","Счётчик посещений","Яндекс Метрика: сколько людей заходит и какие разделы смотрят",c.an)}
    ${row("ckR","Реклама","Рекламная сеть Яндекса: показывает рекламу и учитывает ваши интересы",c.ads)}
    <div class="ck-acts"><button class="btn small" id="ckSave">Сохранить</button><button class="btn small primary" id="ckAll">Принять всё</button></div>`,{labelledby:"ckT"});
  el.querySelector("#ckSave").onclick=()=>{consentSet(el.querySelector("#ckA").checked,el.querySelector("#ckR").checked);close()};
  el.querySelector("#ckAll").onclick=()=>{consentSet(true,true);close()};
}
/* ---------- ads: two places, filled only with consent and a block id in config.js ---------- */
let yaP=null;
function loadYaAds(){if(!yaP)yaP=new Promise((res,rej)=>{window.yaContextCb=window.yaContextCb||[];const s=document.createElement("script");s.src="https://yandex.ru/ads/system/context.js";s.async=true;s.onload=res;s.onerror=rej;document.head.appendChild(s)});return yaP}
function adSlotHTML(kind){const id=(window.ATLAS_CFG||{}).ads?.[kind];if(!id||!consentGet()?.ads)return "";
  return `<section class="blk ad-blk" data-ad="${kind}"><span class="ad-l">Реклама</span><div class="ad-box"></div></section>`}
let adN=0, adIO=null;
function fillAds(){
  const boxes=document.querySelectorAll(".ad-blk:not([data-b])"); if(!boxes.length) return;
  if(!adIO) adIO=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;adIO.unobserve(e.target);const sec=e.target,box=sec.querySelector(".ad-box"),id=(window.ATLAS_CFG||{}).ads?.[sec.dataset.ad];
    box.id="ad"+(++adN); loadYaAds().then(()=>window.yaContextCb.push(()=>{try{Ya.Context.AdvManager.render({blockId:id,renderTo:box.id,onRender:()=>sec.classList.add("on")})}catch(x){sec.remove()}})).catch(()=>sec.remove())}),{rootMargin:"200px 0px"});
  boxes.forEach(b=>{b.dataset.b="1";adIO.observe(b)});
}

