"use strict";
// ---- borders as the visitor's country sees them ----
// countries.json has disputed areas cut out as pieces ("~…", with the de facto holder in .host); worldviews.json says,
// for each viewer country, which pieces and breakaway territories belong to which state. We merge them at load, so the
// rest of the site only ever sees ordinary countries. The country comes from our own server (function geo, DB-IP Lite);
// if it cannot be found, the international (UN) view is used. Belarus sees the de facto map (Ukraine's de facto line).
async function viewerCountry(){
  if(!CFG.supabaseUrl) return "RU";   // offline copy without our server
  try{const q=new URLSearchParams(location.search).get("view");if(q){S.viewParam=1;return q.toUpperCase()}}catch(e){}
  S.geoP=geoCountry();
  // a signed-in visitor told us their country: it wins over the address. openCloud checks it against the account.
  const h=homeSaved(); if(h) return h.c;
  return S.geoP}
// checked on every visit, not remembered: a guest may be travelling
async function geoCountry(){
  try{const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),2500);
    const r=await fetch(`${CFG.supabaseUrl}/functions/v1/geo`,{signal:ctl.signal,cache:"no-store"});clearTimeout(t);
    return (r.ok?(await r.json()).c:null)||tzCountry()}catch(e){return tzCountry()}}
// the tick from the sign-in form, kept with the account: which version of the consent and when
const CONSENT_VER="2026-11-16";
async function recordConsent(u){if(!u)return;let c=null;try{c=JSON.parse(sessionStorage.getItem("atlas-consent")||"null")}catch(e){}
  if(!c||u.user_metadata?.consent_v===c.v)return;
  const {data,error}=await sb.auth.updateUser({data:{consent_v:c.v,consent_at:c.at}});if(!error){if(data?.user)S.acct.user=data.user;try{sessionStorage.removeItem("atlas-consent")}catch(e){}}}
function ccName(k){return k?(S.meta?.[k]?.ru||S.ccNames?.get(k)||""):""}
function homeSaved(){try{const h=JSON.parse(localStorage.getItem("atlas-home")||"null");return h&&h.c?h:null}catch(e){return null}}
function homeSet(h){try{h?localStorage.setItem("atlas-home",JSON.stringify(h)):localStorage.removeItem("atlas-home")}catch(e){}}
// after sign-in is known: the account's country (user_metadata.country) decides the borders; ask once if there is none
function homeCountryCheck(u){
  const h=homeSaved();
  if(!u){if(h){homeSet(null);if(!S.viewParam)location.reload()}return}
  const c=u.user_metadata?.country;
  if(c){if(!h||h.c!==c||h.u!==u.id){homeSet({u:u.id,c});if(!S.viewParam&&S.view?.cc!==c)location.reload()}return}
  if(h&&h.u!==u.id)homeSet(null);
  let later=false;try{later=!!sessionStorage.getItem("atlas-home-later")}catch(e){}
  // wait until the welcome guide, the tour and the passport picker are closed
  const tryAsk=()=>document.querySelector(".amodal,#tour,#ppick")?setTimeout(tryAsk,2500):askHomeCountry(false);
  if(!later)setTimeout(tryAsk,1800)}
async function askHomeCountry(change){
  const geo=await (S.geoP||Promise.resolve(null)), cur=S.acct?.user?.user_metadata?.country||null;
  let pick=cur||geo||S.view?.cc||"";
  const all=(S.wv?.members||[...(S.ccNames||new Map()).keys()]).map(k=>[k,ccName(k)]).filter(x=>x[1]).sort((a,b)=>a[1].localeCompare(b[1],"ru"));
  const {el,close}=modal("homeBox",`<h2 id="homeT">Ваша страна</h2>
    <p>Укажите страну, в которой живёте: так карта будет точнее для вас.</p>
    <label class="f" for="homeIn">Страна</label>
    <div class="cc-box"><span class="cc-flag" id="homeFlag" aria-hidden="true"></span>
      <input class="txt" id="homeIn" role="combobox" aria-expanded="true" aria-controls="homeList" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Начните печатать название"></div>
    <ul class="cc-list" id="homeList" role="listbox" aria-label="Страны"></ul>
    <p class="hint">Изменить можно в меню аккаунта.</p>
    <div class="ck-acts" style="margin-top:14px">${change?"":`<button class="btn" id="homeLater">Потом</button>`}<button class="btn primary" id="homeGo">Сохранить</button></div>`,{labelledby:"homeT"});
  const inp=el.querySelector("#homeIn"), list=el.querySelector("#homeList"), fl=el.querySelector("#homeFlag"), go=el.querySelector("#homeGo");
  let shown=[], act=-1;
  const setPick=k=>{pick=k;inp.value=ccName(k);fl.innerHTML=flagImg(k);go.disabled=!k};
  const render=(q="")=>{const n=nz(q.trim());shown=n?all.filter(([k,nm])=>nz(nm).includes(n)).sort((a,b)=>(nz(a[1]).startsWith(n)?0:1)-(nz(b[1]).startsWith(n)?0:1)):all;
    act=Math.max(0,shown.findIndex(x=>x[0]===pick));if(n)act=0;
    list.innerHTML=shown.length?shown.map(([k,nm],i)=>`<li role="option" id="hc-${esc(k)}" data-k="${esc(k)}" aria-selected="${i===act}">${flagImg(k)}<span>${esc(nm)}</span></li>`).join(""):`<li class="cc-none">Ничего не нашлось</li>`;
    move(0)};
  const move=d=>{if(!shown.length)return;act=Math.min(shown.length-1,Math.max(0,act+d));list.querySelectorAll("[role=option]").forEach((x,i)=>x.setAttribute("aria-selected",i===act));
    const li=list.children[act];if(li){inp.setAttribute("aria-activedescendant",li.id);li.scrollIntoView({block:"nearest"})}};
  inp.addEventListener("input",()=>{fl.innerHTML="";pick="";go.disabled=true;render(inp.value)});
  inp.addEventListener("focus",()=>inp.select());
  inp.addEventListener("keydown",e=>{if(e.key==="ArrowDown"){e.preventDefault();move(1)}else if(e.key==="ArrowUp"){e.preventDefault();move(-1)}
    else if(e.key==="Enter"){e.preventDefault();if(shown[act]){setPick(shown[act][0]);render("");if(pick)go.focus()}}});
  list.addEventListener("click",e=>{const li=e.target.closest("[data-k]");if(!li)return;setPick(li.dataset.k);render("");go.focus()});
  setPick(pick);render("");
  el.querySelector("#homeLater")?.addEventListener("click",()=>{try{sessionStorage.setItem("atlas-home-later","1")}catch(e){}close()});
  go.onclick=async()=>{const c=pick;if(!c)return;go.disabled=true;go.textContent="Сохраняю…";
    const {data,error}=await sb.auth.updateUser({data:{country:c}});
    if(error){go.disabled=false;go.textContent="Сохранить";status("Не сохранилось. Проверьте интернет и попробуйте ещё раз.",5000);return}
    if(data?.user)S.acct.user=data.user;homeSet({u:S.acct.user.id,c});close();
    if(c!==S.view?.cc){status("Обновляю карту…",3000);setTimeout(()=>location.reload(),400)}else status("Сохранено",2500)}}
// the server did not answer: a Russian or Belarusian time zone is a good enough sign of where the visitor is
function tzCountry(){try{const z=Intl.DateTimeFormat().resolvedOptions().timeZone||"";
  if(z==="Europe/Minsk")return "BY";
  if(/^(Europe\/(Moscow|Kaliningrad|Samara|Volgograd|Saratov|Ulyanovsk|Astrakhan|Kirov|Simferopol)|Asia\/(Yekaterinburg|Omsk|Novosibirsk|Barnaul|Tomsk|Novokuznetsk|Krasnoyarsk|Irkutsk|Chita|Yakutsk|Khandyga|Vladivostok|Ust-Nera|Magadan|Sakhalin|Srednekolymsk|Kamchatka|Anadyr))$/.test(z))return "RU"}catch(e){}return null}
