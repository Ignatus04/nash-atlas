"use strict";
/* ---------- «Мои места»: every place, grouped by country ---------- */
// on a computer there is no tab bar, so the section leads back to the map card it replaced
function pvBack(){return MOB()?"":`<div class="backrow"><button class="backbtn" id="pvBack"><span aria-hidden="true">←</span> ${S.sel.type==="home"?"Ко всем странам":"Назад: "+esc(backLabel(S.sel)||"карточка")}</button></div>`}
function renderPlacesTab(){
  S._plIds=[...S.places.keys()].join();
  const all=[...S.places.values()], f=S.plf||"", ro=S.db&&!S.canWrite;
  const wantN=[...S.places.values()].filter(p=>p.status==="want"), beenN=[...S.places.values()].filter(p=>p.status==="been");
  const bkS=new Set(beenN.map(p=>p.k).filter(Boolean)), wk=new Set(wantN.map(p=>p.k).filter(k=>k&&!bkS.has(k))).size;
  const add=ro?"":`${wantN.length||beenN.length?`<div class="pv-hero"><div class="pv-hero-t">${bkS.size?`<span class="pv-n"><b class="b">${bkS.size}</b><span>${ruPlural(bkS.size,"страна","страны","стран")}, где были</span></span>`:""}<span class="pv-n"><b>${wk}</b><span>${bkS.size?"куда ещё хотите":ruPlural(wk,"страна, куда хотите","страны, куда хотите","стран, куда хотите")}</span></span></div><div class="pv-hero-a"><button class="btn primary" id="pvCard">${ic("share",17)}<span>Поделиться</span></button>${CLOUD?`<button class="btn" id="pvInv">${ic("user",17)}<span>Позвать друзей</span></button>`:""}</div></div>`:""}<div class="pv-acts"><button class="btn${wantN.length?"":" primary"}" id="pvAdd">${ic("plus",17)}<span>Добавить место</span></button><button class="btn" id="pvImp">${ic("import",17)}<span>Импорт из Google Карт</span></button></div>`;
  if(!all.length){
    $("#pbody").innerHTML=`${pvBack()}<div class="p-head"><h1>Мои места</h1></div>${mapSwitcherHTML()}
      <p class="pv-lead">Здесь соберутся места, где вы были и куда хотите поехать. Каждое место видно на карте и в карточке своей страны.</p>
      ${add}
      <p class="hint">Место добавляется по ссылке из Google Карт или точкой на карте. Сохранённые списки Google Карт переносятся импортом целиком.</p>`;
  } else {
    const cnt=d3.rollup(all,v=>v.length,p=>p.status||"none"), list=f?all.filter(p=>(p.status||"none")===f):all;
    const chip=(k,label,n)=>`<button class="chip pv-f${f===k?" on":""}" data-plf="${k}" aria-pressed="${f===k}">${k?`<span class="dot" style="background:${pinOf(k==="none"?"":k).c}"></span>`:""}${esc(label)} <span class="n">${n}</span></button>`;
    const groups=[...d3.group(list,p=>p.k)].map(([k,v])=>({k,v,name:S.cByK.get(k)?.properties.ru||k||"Без страны"})).sort((a,b)=>b.v.length-a.v.length||a.name.localeCompare(b.name,"ru"));
    $("#pbody").innerHTML=`${pvBack()}<div class="p-head"><h1>Мои места</h1></div>${mapSwitcherHTML()}
      <p class="pv-lead">${all.length} ${ruPlural(all.length,"место","места","мест")} в ${new Set(all.map(p=>p.k)).size} ${ruPlural(new Set(all.map(p=>p.k)).size,"стране","странах","странах")}</p>
      ${add}
      <div class="chips pv-fs" role="group" aria-label="Показать места">${chip("","Все",all.length)}${[...Object.keys(PIN),"none"].filter(k=>cnt.get(k)).map(k=>chip(k,pinOf(k==="none"?"":k).label,cnt.get(k))).join("")}</div>
      ${groups.map((g,gi)=>(gi===2?adSlotHTML("places"):"")+`<section class="blk pv-g"><h2><button class="plain pv-c" data-ck="${esc(g.k)}">${flagImg(g.k)}<span>${esc(g.name)}</span></button> <span>${g.v.length}</span></h2><div class="list">${byLoc(g.v).map(placeItem).join("")}</div></section>`).join("")}`;
    document.querySelectorAll("[data-plf]").forEach(b=>b.onclick=()=>{S.plf=b.dataset.plf;renderPlacesTab()});
    document.querySelectorAll("[data-ck]").forEach(b=>b.onclick=()=>select({type:"country",k:b.dataset.ck},true));
    bindPlaceLinks();fillAds();
  }
  const a=$("#pvAdd"); if(a) a.onclick=openAdd;
  const sc=$("#pvCard"); if(sc) sc.onclick=shareCard;
  const mw=$("#pvMap"); if(mw) mw.onclick=openMapSwitch;
  const iv=$("#pvInv"); if(iv) iv.onclick=invitePeople;
  const bk=$("#pvBack"); if(bk) bk.onclick=()=>{S.tab="countries";showSel()};
  const im=$("#pvImp"); if(im) im.onclick=()=>$("#importBtn").click();
  updateTabs();
}

/* ---------- «Профиль»: account, passports, map look, help ---------- */
function renderProfile(){
  const u=CLOUD&&S.acct?.user;
  const acct=CLOUD?(u?`<section class="blk"><h2>Аккаунт</h2><div class="pf-acct" id="pfAcct"></div></section>`
      :`<section class="blk"><h2>Аккаунт</h2><p class="pv-lead">Войдите, чтобы карта сохранялась в аккаунте, открывалась на всех ваших устройствах и ею можно было поделиться.</p><button class="btn primary pf-wide" id="pfLogin">Войти</button></section>`)
    :`<section class="blk"><h2>Ваши данные</h2><p class="pv-lead">Места, заметки и фото хранятся в этом браузере. Чтобы перенести их на другое устройство, скачайте копию и загрузите её там.</p><div class="pv-acts"><button class="btn" id="pfOut">${ic("down",17)}<span>Скачать копию</span></button><button class="btn" id="pfIn">${ic("up",17)}<span>Загрузить копию</span></button></div></section>`;
  const tiles=TILES?`<button class="ap-item" id="pfBm" role="switch" aria-checked="${basemap==="otm"}">${ic("layers")}<span>Подложка с рельефом<small>Горы, дороги и города. Грузится дольше</small></span><span class="sw-t" aria-hidden="true"></span></button>`:"";
  $("#pbody").innerHTML=`<div class="p-head"><h1>Профиль</h1></div>${acct}
    <section class="blk"><h2>Поделиться</h2><button class="ap-item" id="pfCard">${ic("share")}<span>Картинка для сторис<small>Сколько стран и мест вы хотите посетить</small></span></button>${CLOUD?`<button class="ap-item" id="pfInv">${ic("user")}<span>Пригласить друзей<small>Отмечать места на одной карте вместе</small></span></button>`:""}</section>
    <section class="blk"><h2>Добавлять места</h2><button class="ap-item" data-yandex-import>Импорт списка Яндекс Карт</button><button class="ap-item" id="pfFromMaps">${ic("pin")}<span>Из Google Карт и Яндекс Карт<small>Прямо из приложения на телефоне, через «Поделиться»</small></span></button></section>
    <section class="blk"><h2>Паспорта</h2><button class="ap-item" id="pfPass">${ic("passport")}<span>${esc(S.pass.map(pName).join(", "))}<small>По ним раскрашена карта въезда</small></span><span class="pb-flags">${S.pass.map(p=>flagImg(p)).join("")}</span></button></section>
    ${tiles?`<section class="blk"><h2>Карта</h2>${tiles}<button class="ap-item" id="pfPrecise" role="switch" aria-checked="${preciseDisplay}">${ic("layers")}<span>Точные границы<small>Могут замедлить карту</small></span><span class="sw-t" aria-hidden="true"></span></button></section>`:""}
    <section class="blk"><h2>Приложение</h2>${installEntry()}<p class="hint">${appInstalled()?"Вы открыли установленное приложение. ":""}Для работы нужен интернет.</p></section>
    <section class="blk"><h2>Помощь</h2><button class="ap-item" id="pfGuide">${ic("help")}<span>Как пользоваться</span></button><a class="ap-item" href="/terms.html">${ic("doc")}<span>Пользовательское соглашение</span></a><a class="ap-item" href="/privacy.html">${ic("doc")}<span>Политика обработки данных</span></a>${consentUsed()?`<button class="ap-item" id="pfCk">${ic("check")}<span>Настройки cookie<small>Счётчик посещений и реклама</small></span></button>`:""}</section>`;
  if(u){const box=$("#pfAcct");box.innerHTML=acctMenuHTML();bindAcctMenu(box,()=>{},()=>renderProfile())}
  const on=(id,fn)=>{const x=$("#"+id);if(x)x.onclick=fn};
  on("pfLogin",openLogin); on("pfOut",exportBackup); on("pfIn",importBackup);
  on("pfPass",()=>openPassports(true)); on("pfGuide",()=>openGuide(0)); on("pfCk",openCookieSettings); on("pfCard",shareCard); on("pfInv",invitePeople); on("pfFromMaps",openFromMapsHelp);
  on("pfPrecise",()=>{togglePreciseDisplay();renderProfile()});
  on("pfBm",()=>{setBasemap(basemap==="otm"?"none":"otm");renderProfile()});
  updateTabs();
}
