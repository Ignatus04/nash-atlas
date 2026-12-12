"use strict";
/* several maps: which one is open, switching, and which ones a place can be added to */
function writableMaps(){return CLOUD&&S.acct?.user?(S.acct.maps||[]).filter(m=>m.role==="owner"||m.role==="editor"):[]}
const ROLE_RU={owner:"ваша",editor:"общая · правка",viewer:"общая · просмотр"};
function mapSwitcherHTML(){const a=S.acct; if(!(CLOUD&&a?.user&&a.map)) return "";
  return `<button class="mapsw" id="pvMap" aria-haspopup="dialog"><span class="mapsw-l">Карта</span><b>${esc(a.map.name)}</b><span class="mapsw-r">${esc(ROLE_RU[a.role]||"")}</span><span class="mapsw-c" aria-hidden="true">▾</span></button>
    ${a.role!=="owner"?`<p class="mapsw-note">Открыта общая карта: ${a.role==="viewer"?"смотреть можно, менять нельзя":"новые места добавляются в неё"}. Своя карта — в переключателе выше.</p>`:""}`}
function openMapSwitch(){const a=S.acct; if(!a?.user) return;
  const {el,close}=modal("mapsBox",`<h2 id="mpT">Мои карты</h2><div class="mp-list">${(a.maps||[]).map(m=>`<button class="sm-opt mp-opt${m.id===a.map?.id?" on":""}" data-map="${esc(m.id)}"><span class="sm-ic">${ic(m.role==="owner"?"map":"user",20)}</span><span><b>${esc(m.name)}</b><small>${esc(ROLE_RU[m.role]||"")}${m.id===a.map?.id?" · открыта сейчас":""}</small></span></button>`).join("")}</div>
    <button class="btn" id="mpNew" style="margin-top:12px">${ic("plus",17)}<span>Новая карта</span></button>`,{labelledby:"mpT"});
  el.querySelectorAll("[data-map]").forEach(b=>b.onclick=()=>{if(b.dataset.map===a.map?.id){close();return}switchMap(b.dataset.map)});
  el.querySelector("#mpNew").onclick=async()=>{const {data,error}=await sb.from("maps").insert({name:"Новая карта"}).select().single();if(error){status("Карта не создалась. Проверьте интернет и попробуйте снова.",5000);return}switchMap(data.id)};
}
function openFromMapsHelp(){const ios=/iPhone|iPad|iPod/.test(navigator.userAgent), sc=(window.ATLAS_CFG||{}).iosShortcut;
  const android=`<h3>Android</h3><ol class="hm-ol"><li>Откройте nash-atlas.ru в Chrome, меню ⋮ → «Установить приложение» (или «Добавить на главный экран»).</li><li>В Google Картах или Яндекс Картах откройте место → «Поделиться» → выберите «Атлас».</li><li>Откроется «Новое место» с уже найденной точкой: проверьте название и нажмите «Сохранить».</li></ol>`;
  const iphone=`<h3>iPhone</h3>${sc?`<ol class="hm-ol"><li>Установите команду: <a href="${esc(sc)}" target="_blank" rel="noopener">«В Наш атлас»</a> → «Добавить быструю команду».</li><li>В Google Картах или Яндекс Картах откройте место → «Поделиться» → «В Наш атлас».</li><li>Проверьте название и нажмите «Сохранить».</li></ol>`
    :`<ol class="hm-ol"><li>В Google Картах или Яндекс Картах откройте место → «Поделиться» → «Скопировать».</li><li>На сайте нажмите «+ Место» и вставьте ссылку: точка найдётся сама.</li></ol><p class="hint">Скоро здесь появится быстрая команда, с ней хватит одного «Поделиться».</p>`}`;
  modal("fmBox",`<h2 id="fmT">Места из приложений карт</h2><p class="hint">Подходят ссылки Google Карт и Яндекс Карт, в том числе короткие maps.app.goo.gl и yandex.ru/maps/-/…</p>${ios?iphone+android:android+iphone}`,{labelledby:"fmT"})}
/* deleting the account by the person themselves: everything they own goes, irreversibly (supabase/schema.sql: delete_my_account) */
function openDeleteAccount(){
  const a=S.acct; if(!a?.user) return;
  const {el,close}=modal("delBox",`<h2 id="delT">Удалить аккаунт</h2>
    <p>Будут удалены навсегда, без возможности восстановить:</p>
    <ul class="del-list"><li>аккаунт и адрес почты ${esc(a.user.email||"")};</li><li>все ваши карты, в том числе те, которыми вы поделились: у приглашённых людей они тоже пропадут;</li><li>ваше участие в чужих картах и отметки «Я тоже хочу».</li></ul>
    <p class="hint">Места и заметки, которые вы добавили в чужие карты, останутся у их владельцев. Сначала можно сохранить копию: меню аккаунта → «Скачать копию карты».</p>
    <label class="f" for="delIn">Чтобы подтвердить, напишите слово «удалить»</label>
    <input class="txt" id="delIn" autocomplete="off" spellcheck="false">
    <div class="ck-acts" style="margin-top:14px"><button class="btn" id="delCopy">Скачать копию</button><button class="btn danger" id="delGo" disabled>Удалить навсегда</button></div>`,{labelledby:"delT"});
  const inp=el.querySelector("#delIn"), go=el.querySelector("#delGo");
  inp.oninput=()=>go.disabled=inp.value.trim().toLowerCase()!=="удалить";
  el.querySelector("#delCopy").onclick=()=>exportBackup();
  go.onclick=async()=>{go.disabled=true;go.textContent="Удаляю…";
    const {error}=await sb.rpc("delete_my_account");
    if(error){go.disabled=false;go.textContent="Удалить навсегда";status("Не получилось удалить аккаунт. Попробуйте ещё раз или напишите на ignat.shubin0409@gmail.com",7000);return}
    try{["atlas-map","atlas-migrate-hide"].forEach(k=>localStorage.removeItem(k))}catch(e){}
    await sb.auth.signOut().catch(()=>{}); homeSet(null); close(); status("Аккаунт удалён",4000); setTimeout(()=>location.reload(),900)};
}
/* the account popover: who, which map, and a short list of actions */
function mapStats(){const n=S.places?.size||0;const ks=new Set();S.places?.forEach(p=>p.k&&ks.add(p.k));
  return n?`${n} ${ruPlural(n,"место","места","мест")} в ${ks.size} ${ruPlural(ks.size,"стране","странах","странах")}`:"Пока без мест"}
function syncLine(){if(!navigator.onLine)return `<span class="sync off">Нет интернета: изменения не сохранятся</span>`;
  if(S.syncErr)return `<span class="sync off">Последнее изменение не сохранилось</span>`;
  return `<span class="sync">Всё сохранено</span>`}
function closeAcct(){const p=$("#acctPop");if(!p)return;p.remove();$("#acctBtn")?.setAttribute("aria-expanded","false");document.removeEventListener("pointerdown",acctOutside,true)}
function acctOutside(e){const p=$("#acctPop");if(p&&!p.contains(e.target)&&!$("#acctBtn").contains(e.target))closeAcct()}
function toggleAcct(){ if($("#acctPop")) closeAcct(); else openAcct() }
function acctMenuHTML(){
  const a=S.acct, own=a.role==="owner", ro=S.db instanceof CloudDB&&S.db.ro, others=a.maps.filter(m=>m.id!==a.map?.id);
  const item=(id,icn,label,extra="")=>`<button class="ap-item" id="${id}">${ic(icn)}<span>${label}</span>${extra}</button>`;
  return `<div class="ap-head">${avatar(a.user.email,"lg")}<div class="ap-who"><b title="${esc(a.user.email)}">${esc(a.user.email)}</b>${syncLine()}</div></div>
    <div class="ap-map"><div class="ap-mname" id="apName"><b>${esc(a.map.name)}</b>${own?`<button class="iconbtn" id="apRename" aria-label="Переименовать карту">${ic("pen",16)}</button>`:`<span class="arole">${a.role==="editor"?"правка":"просмотр"}</span>`}</div>
      <span class="ap-stat">${mapStats()}${own?"":" · карта другого человека"}</span></div>
    ${others.length?`<div class="ap-maps" role="group" aria-label="Другие карты">${others.map(m=>`<button class="ap-item ap-other" data-map="${m.id}"><span class="dot" aria-hidden="true"></span><span>${esc(m.name)}</span><span class="ap-r">${m.role==="owner"?"моя":m.role==="editor"?"правка":"просмотр"}</span></button>`).join("")}</div>`:""}
    <div class="ap-list">
      ${own?item("apShare","share","Поделиться картой",`<span class="ap-r" id="apShareN"></span>`):""}
      ${!ro&&localHasData()?item("apMigrate","move","Перенести данные из этого браузера"):""}
      ${item("apOut","down","Скачать копию карты")}
      ${!ro?item("apIn","up","Загрузить копию"):""}
      ${item("apNew","plus","Новая карта")}
      ${CFG.supabaseUrl?item("apHome","globe","Ваша страна",`<span class="ap-r">${esc(ccName(a.user.user_metadata?.country)||"не указана")}</span>`):""}
    </div>
    <div class="ap-list ap-foot">${own?"":item("apLeave","leave","Убрать из моих карт")}${item("apSignOut","out","Выйти")}${item("apDel","x","Удалить аккаунт")}</div>`;
}
/* the account actions; `close` hides the popover (if any), `rerender` redraws whichever view shows them */
function bindAcctMenu(p,close,rerender){
  const a=S.acct, own=a.role==="owner";
  const on=(id,fn)=>{const x=p.querySelector("#"+id);if(x)x.onclick=fn};
  on("apShare",()=>{close();openShare()});
  on("apMigrate",async()=>{close();if(await uploadRows(localRows(),"данные из браузера")){try{localStorage.setItem("atlas-migrate-hide",a.map.id)}catch(e){}if(S.sel.type==="home")renderHome()}});
  on("apOut",()=>{close();exportBackup()});
  on("apIn",()=>{close();importBackup()});
  on("apNew",async()=>{const {data,error}=await sb.from("maps").insert({name:"Новая карта"}).select().single();if(error){status("Карта не создалась. Проверьте интернет и попробуйте снова.",5000);return}switchMap(data.id)});
  on("apLeave",async()=>{const {error}=await sb.from("map_members").delete().eq("map_id",a.map.id).eq("user_id",a.user.id);if(error){status("Не получилось убрать карту. Попробуйте ещё раз.",5000);return}try{localStorage.removeItem("atlas-map")}catch(e){}location.reload()});
  on("apDel",()=>{close();openDeleteAccount()});
  on("apSignOut",async()=>{await sb.auth.signOut();try{localStorage.removeItem("atlas-map");localStorage.removeItem("atlas-home")}catch(e){}location.reload()});
  on("apHome",()=>{close();askHomeCountry(true)});
  p.querySelectorAll("[data-map]").forEach(b=>b.onclick=()=>switchMap(b.dataset.map));
  on("apRename",()=>{const box=p.querySelector("#apName");box.innerHTML=`<form class="ap-ren"><label class="sr" for="apNameIn">Название карты</label><input class="txt" id="apNameIn" maxlength="80" value="${esc(a.map.name)}"><button class="iconbtn" aria-label="Сохранить название">${ic("check",16)}</button></form>`;
    const f=box.querySelector("form"), i=box.querySelector("input"); i.focus(); i.select();
    i.addEventListener("keydown",e=>{if(e.key==="Escape"){e.stopPropagation();rerender()}});
    f.onsubmit=async e=>{e.preventDefault();const n=i.value.trim();if(!n||n===a.map.name){rerender();return}
      const {error}=await sb.from("maps").update({name:n}).eq("id",a.map.id);if(error){status("Название не сохранилось. Попробуйте ещё раз.",5000);return}
      a.map.name=n;const m=a.maps.find(x=>x.id===a.map.id);if(m)m.name=n;renderAcctBtn();rerender()}});
  if(own) sb.from("map_members").select("user_id",{count:"exact",head:true}).eq("map_id",a.map.id).then(({count})=>{const s=p.querySelector("#apShareN");if(s&&count>1)s.textContent=`${count-1} ${ruPlural(count-1,"человек","человека","человек")}`});
}
new ResizeObserver(entries=>{document.documentElement.style.setProperty("--disclaimer-height",Math.ceil(entries[0].target.getBoundingClientRect().height)+"px")}).observe(document.querySelector(".map-disclaimer"));
document.getElementById("supportHome").addEventListener("click",()=>openSupport());
const SUPPORT_URL="https://alfaonline.org/public/mrv2/XLWNcQ002O";
function openSupport(){
  modal("supportBox",`<h2 id="supportTitle">Поддержать автора</h2>
    <p>Если «Наш атлас» помогает вам планировать путешествия, вы можете поддержать его развитие.</p>
    <p>Буду благодарен за любую материальную поддержку.</p>
    <a class="btn support-payment" href="${SUPPORT_URL}" target="_blank" rel="noopener noreferrer">Поддержать автора ↗</a>
`,{labelledby:"supportTitle"});
}
function openAcct(){
  closeAcct();
  const p=document.createElement("div"); p.id="acctPop"; p.setAttribute("role","dialog"); p.setAttribute("aria-label","Аккаунт");
  p.innerHTML=acctMenuHTML()+`<div class="ap-list ap-foot">${installEntry()}<button class="ap-item" id="apGuide">${ic("help")}<span>Как пользоваться</span></button></div>
    <div class="ap-legal"><a href="/terms.html" target="_blank" rel="noopener">Пользовательское соглашение</a><button class="legal-placeholder" type="button" disabled aria-label="Раздел временно недоступен"></button>${consentUsed()?`<button id="apCk">Настройки cookie</button>`:""}</div>`;
  document.body.appendChild(p);
  const btn=$("#acctBtn"), r=btn.getBoundingClientRect();
  if(innerWidth>560){p.style.top=(r.bottom+8)+"px";p.style.right=Math.max(8,innerWidth-r.right)+"px"}
  btn.setAttribute("aria-expanded","true");
  setTimeout(()=>document.addEventListener("pointerdown",acctOutside,true),0);
  p.addEventListener("keydown",e=>{if(e.key==="Escape"){e.stopPropagation();closeAcct();btn.focus()}});
  (p.querySelector(".ap-item")||p).focus?.();
  bindAcctMenu(p,closeAcct,openAcct);
  p.querySelector("#apGuide").onclick=()=>{closeAcct();openGuide(0)};
  p.querySelector("#apCk")?.addEventListener("click",()=>{closeAcct();openCookieSettings()});
}

