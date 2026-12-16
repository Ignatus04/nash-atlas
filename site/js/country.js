"use strict";
function renderCountry(k){
  if(S.found&&S.sel.type==="country"&&S.sel.k===k){renderFound(S.found);return}
  if(!S.adm) ensureAdm().then(()=>{if(S.adm&&S.sel.type==="country"&&S.sel.k===k)renderCountry(k)});
  setCountryArt(k);
  const f=S.cByK.get(k), m=S.meta[k]||{};
  const cities=S.cities.filter(c=>c[4]===k).slice(0,14);
  const regs=(S.adm||[]).filter(a=>a.properties.k===k).sort((a,b)=>(a.properties.ru||a.properties.en||"").localeCompare(b.properties.ru||b.properties.en||"","ru"));
  const pl=byLoc(placesIn(p=>p.k===k));
  $("#pbody").innerHTML=`
    ${crumbs([{t:"Весь мир",go:{type:"home"}},{t:f.properties.ru}])}
    <div class="p-head card-art"><div class="flag">${m.flag||(S.flags?.[k]?`<img src="${S.flags[k]}" alt="" style="width:40px;height:40px;border-radius:50%">`:"")}</div><div class="grow"><h1>${esc(f.properties.ru)}</h1><p>${esc(f.properties.en)}${m.sub?" · "+esc(subRu(m.sub)):""}</p></div></div>
    ${document.querySelector(".beta-badge")?`<section id="important" data-iso="${esc(k)}" hidden></section>`:""}
    ${compareButton(k)}
    ${cityPhotosHTML(k)}
    ${entryBlock(k)}
    ${safetyBlock(k)}
    ${adSlotHTML("country")}
    ${k==="XK"||k==="RS"?`<section class="blk"><div class="warn-box"><span class="wi">!</span><div><b>Важно для маршрута: Косово → Сербия</b><p>${esc(WARN[0].text)}</p></div></div></section>`:""}
    ${m.status?`<section class="blk"><h2>Статус территории</h2><p class="status-note">${esc(m.status)}</p></section>`:""}
    ${(()=>{const t=S.viewChanged?.has(k)?viewNote():m.disputes;return t?`<section class="blk"><h2>Спорные территории</h2><p class="status-note">${esc(t)}</p></section>`:""})()}
    ${factsBlock(k)}
    ${notesBlock("country",k,f.properties.ru)}
    ${placesBlock(pl)}
    ${regs.length?regionNavHTML(k,regs):S.adm?(cities.length?`<section class="blk"><h2>Города</h2><div class="chips">${cities.map(c=>`<button class="chip link" data-city="${esc(cityKey(c))}">${esc(c[0])}</button>`).join("")}</div></section>`:""):`<section class="blk"><h2>Регионы</h2><p class="empty">Загружаю регионы…</p></section>`}
`;
  importantFeed.bind();
  bindCrumbs();bindNotes();bindPlaceLinks();bindChipsNav();fillCityPhotos(k);bindRegionNav();fillAds();
  if(!S.cdesc) ensureCityDescs().then(()=>{if(S.sel.type==="country"&&S.sel.k===k)renderCountry(k)});
  document.querySelectorAll("[data-reg]").forEach(b=>b.onclick=()=>ensureAdm().then(()=>select({type:"region",id:b.dataset.reg},true)));
  if(!S.adm) ensureAdm().then(()=>{if(S.sel.type==="country"&&S.sel.k===k) renderCountry(k)});
}
function subRu(s){return ({"South-Eastern Asia":"Юго-Восточная Азия","Eastern Asia":"Восточная Азия","Southern Asia":"Южная Азия","Western Asia":"Западная Азия","Central Asia":"Центральная Азия","Northern Europe":"Северная Европа","Southern Europe":"Южная Европа","Western Europe":"Западная Европа","Eastern Europe":"Восточная Европа","Central Europe":"Центральная Европа","Southeast Europe":"Юго-Восточная Европа","Northern Africa":"Северная Африка","Western Africa":"Западная Африка","Eastern Africa":"Восточная Африка","Middle Africa":"Центральная Африка","Southern Africa":"Южная Африка","Caribbean":"Карибы","Central America":"Центральная Америка","South America":"Южная Америка","North America":"Северная Америка","Australia and New Zealand":"Австралия и Новая Зеландия","Melanesia":"Меланезия","Micronesia":"Микронезия","Polynesia":"Полинезия"})[s]||s}
function bindChipsNav(){
  document.querySelectorAll("[data-city]").forEach(b=>b.onclick=()=>select({type:"city",key:b.dataset.city},true));
  document.querySelectorAll("[data-reg]").forEach(b=>b.onclick=()=>select({type:"region",id:b.dataset.reg},true));
}
function renderRegion(f){
  const p=f.properties, cf=S.cByK.get(p.k);
  const cities=S.cities.filter(c=>c[4]===p.k&&d3.geoContains(f,[c[3],c[2]])).slice(0,16);
  const pl=placesIn(x=>x.k===p.k&&d3.geoContains(f,[x.lng,x.lat]));
  $("#pbody").innerHTML=`
    ${crumbs([{t:"Весь мир",go:{type:"home"}},{t:cf?.properties.ru||p.k,go:{type:"country",k:p.k}},{t:p.ru}])}
    <div class="p-head"><div class="grow"><h1>${esc(p.ru)}</h1><p>${esc([ADM_T[p.t],p.en!==p.ru?p.en:"",cf?.properties.ru].filter(Boolean).join(" · "))}</p></div></div>
    ${notesBlock("region",p.id,p.ru)}
    ${placesBlock(pl)}
    ${cities.length?`<section class="blk"><h2>Города</h2><div class="chips">${cities.map(c=>`<button class="chip link" data-city="${esc(cityKey(c))}">${esc(c[0])}</button>`).join("")}</div></section>`:""}

    ${zoneMini(p.id)}
    ${entryMini(p.k)}`;
  bindCrumbs();bindNotes();bindPlaceLinks();bindChipsNav();
}
function safetyBlock(k){
  const sf=safeOf(k); if(!S.safety) return "";
  if(!sf||!sf.l) return `<section class="blk"><h2>Безопасность</h2><p class="hint" style="margin:0">Оценок МИДов для этой территории нет.</p></section>`;
  const zs=zonesIn(k).map(f=>({f,z:zoneInfo(f.properties.id),a:admById(f.properties.id)})).filter(x=>x.z?.l).sort((a,b)=>b.z.l-a.z.l||(a.f.properties.id>b.f.properties.id?1:-1));
  const nameOf=x=>x.z.r||x.a?.properties.ru||"Регион";
  const by=Object.entries(sf.by||{}).filter(([s])=>s!==sf.s).map(([s,l])=>`${SRC[s].replace("МИД ","").replace("Госдеп ","")}: ${SAFE[l].label.toLowerCase()}`).join(" · ");
  const ac=sf.a&&sf.a[0]!=null?`За август–октябрь 2026 года в стране зафиксировано ${sf.a[0]} ${ruPlural(sf.a[0],"эпизод","эпизода","эпизодов")} политического насилия${sf.a[1]?`, погибли ${sf.a[1]} ${ruPlural(sf.a[1],"человек","человека","человек")}`:""}${sf.a[2]!=null?` — ${String(sf.a[2]).replace(".",",")} на миллион жителей`:""}.`:"";
  const lk=sf.lk||{};
  return `<section class="blk"><h2>Безопасность</h2>
    <div class="safe-badge" style="--c:${SAFE[sf.l].c}"><span class="dot"></span>${esc(SAFE[sf.l].label)}</div>
    ${sf.n?`<p class="status-note">${esc(sf.n)}</p>`:""}
    ${safePartsOf(k).map(x=>`<div class="safe-badge" style="--c:${SAFE[x.l].c};margin-top:10px"><span class="dot"></span>${esc(x.name)}: ${esc(SAFE[x.l].label.toLowerCase())}</div>${x.sf?.n?`<p class="status-note">${esc(x.sf.n)}</p>`:""}`).join("")}
    ${zs.length?`<ul class="safe-z">${zs.map(x=>`<li><span class="dot" style="background:${SAFE[x.z.l].c}"></span><span><button data-reg="${esc(x.f.properties.id)}">${esc(nameOf(x))}</button> — ${esc(SAFE[x.z.l].label.toLowerCase())}${x.z.p?" (часть региона)":""}${x.z.n?`: ${esc(x.z.n)}`:""}</span></li>`).join("")}</ul>`:""}
    ${sf.zn?`<p class="status-note">${esc(sf.zn)}</p>`:""}
    ${ac?`<p class="status-note">${ac}</p>`:""}
    <div class="safe-src">Главный источник — ${esc(SRC[sf.s]||"сводка МИДов")}${SRC_WHY[sf.s]?`: ${esc(SRC_WHY[sf.s])}`:""}.${by?` Другие оценки: ${esc(by)}.`:""}
      ${["us","uk","au","ca","fr"].filter(s=>lk[s]).map(s=>`<a href="${esc(lk[s])}" target="_blank" rel="noopener">${esc(SRC[s])}</a>`).join(" · ")}${sf.a?` · <a href="https://acleddata.com/" target="_blank" rel="noopener">ACLED</a>`:""}. Проверено 14 ноября 2026 г.</div>
  </section>`;
}
function zoneMini(id){const z=zoneInfo(id);if(!z?.l&&!z?.a)return "";
  return `<section class="blk"><h2>Безопасность</h2>${z.l?`<div class="safe-badge" style="--c:${SAFE[z.l].c}"><span class="dot"></span>${esc(SAFE[z.l].label)}${z.p?" — часть региона":""}</div>`:""}
  ${z.n?`<p class="status-note">${esc(z.n)}</p>`:""}${z.a?`<p class="status-note">За август–октябрь 2026 года: ${z.a[0]} ${ruPlural(z.a[0],"эпизод","эпизода","эпизодов")} политического насилия${z.a[1]?`, погибли ${z.a[1]}`:""} (ACLED).</p>`:""}</section>`}
function entryMini(k){return `<section class="blk"><h2>Въезд в страну</h2><div class="chips">${S.pass.map(p=>{const e=entry(p,k);return `<span class="chip">${esc(pName(p))}: ${esc(ST[e.c]?.label||"нет данных")}${e.s?", "+esc(e.s):""}</span>`}).join("")}</div></section>`}
