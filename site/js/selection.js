"use strict";
/* ---------- data lookups ---------- */
function cityKey(c){return (c.k0||c[4])+"|"+c[1]}  // k0: the de facto country the city was filed under; keeps saved keys stable across border views
function cityByKey(key){return S.cityIdx.get(key)}
function countryOf(lat,lng){return countryAt(normLon(lng),lat)}
function capitalRu(k){const c=S.cities.find(c=>c[4]===k&&c[8]);return c?c[0]:(S.meta[k]?.cap||[])[0]||""}
function admById(id){return S.adm?.find(f=>f.properties.id===id)}
function regionOfCity(c){if(!S.adm)return null;return S.adm.find(f=>f.properties.k===c[4]&&d3.geoContains(f,[c[3],c[2]]))||null}
function placesIn(test){return [...S.places.values()].filter(test).sort((a,b)=>(b.at||0)-(a.at||0))}
function distKm(a,b,c,d){return d3.geoDistance([b,a],[d,c])*6371}

/* ---------- selection & panel ---------- */
/* ---------- back: each card remembers where you came from and the map view there ---------- */
S.hist=[];
function rememberView(prev,sel){
  if(select._back||!prev) return;
  if(sel.type==="home"){S.hist=[];return}
  if(JSON.stringify(prev)===JSON.stringify(sel)) return;
  S.hist.push({sel:prev,t:T}); if(S.hist.length>40) S.hist.shift();
}
function goBack(){
  const h=S.hist.pop();
  if(!h){select({type:"home"},true);return}
  select._back=true;
  try{ if(h.sel.type==="filter"&&S.filter) renderFilter(); else select(h.sel,false); } finally{ select._back=false }
  fly(h.t);
}
document.addEventListener("keydown",e=>{if(e.key!=="Escape"||e.defaultPrevented)return;const a=document.activeElement;if(a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)||a?.isContentEditable)return;if(document.getElementById("ppick"))return;if(S.sel&&S.sel.type!=="home")goBack()});
const closeCardButton='<button type="button" class="backbtn card-x" data-close-card aria-label="Закрыть карточку и вернуться к карте" title="Вернуться к карте">×</button>';
function mapOnly(active){
  const app=$("#app");
  if(app.classList.contains("map-only")===active)return;
  app.classList.toggle("map-only",active);
  if(MOB())return;
  // Retain the projection and the geographic point at the viewport centre.
  zt.interrupt();
  const oldWidth=W;
  size();
  zoom.scaleExtent([kMin(),TILES?60000:900]);
  const next=d3.zoomIdentity.translate(T.x+(W-oldWidth)/2,T.y).scale(T.k);
  zt.call(zoom.transform,clampT(next));
  renderAll();
}
function dismissCard(){
  closeCityTrip();
  zt.interrupt();
  select({type:"home"},false,{keepView:true});
  if(MOB())setSheet("peek");
  else mapOnly(true);
  $(MOB()?"#sumCard":"#showCountries").focus({preventScroll:true});
}
function select(sel,zoomIt,{keepView=false}={}){
  if(sel.type!=="home"||zoomIt)mapOnly(false);
  const request=++selectionRequest;
  const cityK=sel.type==="country"?sel.k:sel.type==="city"?sel.key?.split("|")[0]:sel.type==="region"?(sel.k||admById(sel.id)?.properties.k):sel.type==="place"?S.places.get(sel.id)?.k:null;
  if(window.ATLAS_VER&&cityK&&!S.allCitiesReady&&!cityCountriesReady.has(cityK)){
    ensureCountryCities(cityK).then(()=>{if(request===selectionRequest)select(sel,zoomIt)}).catch(()=>status("Не удалось загрузить города. Попробуйте открыть карточку ещё раз.",4500));return;
  }
  rememberView(S.sel,sel);
  S.sel=sel; if(S.found){S.found=null;drawFound()} const body=$("#pbody"); $("#panel").classList.remove("min"); hotArea(null);
  S.tab="countries"; updateTabs();
  S.area="world";
  if(sel.type==="area"){ sel=S.sel={type:"home"} }
  if(sel.type==="area"){
    S.area=sel.id; showAdmin(null);
    if(zoomIt) zoomToArea(sel.id);
    renderArea(sel.id); paint(); scheduleOverlay(); updateFocus(); $("#panel").scrollTop=0; return;
  }
  if(sel.type==="home"){S.area="world";if(!keepView)fly(d3.zoomIdentity)}
  if(sel.type==="country"){
    const f=S.cByK.get(sel.k); if(!f) return; if(zoomIt) zoomToFeature(f,0.8,TILES?8000:40);
    ensureAdm().then(()=>{if(request!==selectionRequest)return;showAdmin(sel.k);markAdm()});
    renderCountry(sel.k);
  } else if(sel.type==="region"){
    const f=admById(sel.id); if(!f) return; S.sel.k=f.properties.k; showAdmin(f.properties.k); markAdm();
    if(zoomIt) zoomToFeature(f,0.75,250); renderRegion(f);
  } else if(sel.type==="city"){
    const c=cityByKey(sel.key); if(!c) return; S.sel.k=c[4]; ensureAdm().then(()=>{if(request!==selectionRequest)return;showAdmin(c[4]);markAdm()});
    if(zoomIt){const ck=cityKey(c);const ms=[...S.places.values()].filter(p=>placeCity(p)===ck);
      if(TILES&&ms.length>=2){const xs=ms.map(p=>proj([p.lng,p.lat]));const x0=d3.min(xs,q=>q[0]),x1=d3.max(xs,q=>q[0]),y0=d3.min(xs,q=>q[1]),y1=d3.max(xs,q=>q[1]);const [vt,vb]=viewArea(),vh=vb-vt;let k=Math.min(16000,0.75/Math.max((x1-x0)/W,(y1-y0)/vh,1e-6));fly(d3.zoomIdentity.translate(W/2,vt+vh/2).scale(k).translate(-(x0+x1)/2,-(y0+y1)/2))}
      else zoomToPoint(c[2],c[3],TILES?(c[6]>2e6?600:1200):(c[6]>2e6?90:160));}
    renderCity(c);
  } else if(sel.type==="place"){
    const p=S.places.get(sel.id); if(!p) return; S.sel.k=p.k;
    if(zoomIt) zoomToPoint(p.lat,p.lng,TILES?4000:220); renderPlace(p);
  } else if(sel.type==="list"){
    const L=S.lists.find(l=>l.name===sel.name); if(!L) return; S.sel.k=L.k;
    const pts=placesIn(p=>p.list===L.name);
    if(zoomIt&&pts.length){const f={type:"MultiPoint",coordinates:pts.map(p=>[p.lng,p.lat])};zoomToFeature(f,0.8,120)}
    renderList(L,pts);
  } else { S.sel={type:"home"}; showAdmin(null); renderHome(); }
  paint(); scheduleOverlay(); updateFocus(); $("#panel").scrollTop=0; renderSummary();
}
const AREA_BOX={europe:[-24,35,42,71],rusca:[28,36,178,76],mideast:[25,12,63,43],africa:[-18,-35,52,37],southasia:[44,5,98,40],eastasia:[73,18,146,54],sea:[92,-11,141,28],oceania:[110,-48,180,0],namerica:[-168,14,-52,72],camerica:[-118,7,-59,33],samerica:[-82,-56,-34,13]};
function zoomToArea(id){
  const [x0,y0,x1,y1]=AREA_BOX[id];
  const pts=[];for(let i=0;i<=8;i++){const x=x0+(x1-x0)*i/8;pts.push([x,y0],[x,y1])}
  zoomToFeature({type:"MultiPoint",coordinates:pts},0.95,20);
}
function crumbs(parts){
  const prev=S.hist[S.hist.length-1];
  const lbl=prev&&prev.sel.type!=="home"?backLabel(prev.sel):"";
  return `<div class="backrow"><button class="backbtn" data-back title="Назад (Esc)"><span aria-hidden="true">←</span> ${lbl?esc("Назад: "+lbl):"Ко всем странам"}</button>${closeCardButton}</div><nav class="crumbs">${parts.map((p,i)=>p.go?`<button data-go='${esc(JSON.stringify(p.go))}'>${esc(p.t)}</button>`:`<span>${esc(p.t)}</span>`).join("<span>›</span>")}</nav>`}
function backLabel(s){try{if(s.type==="country")return S.cByK.get(s.k)?.properties.ru||"";if(s.type==="place")return S.places.get(s.id)?.name||"место";if(s.type==="city")return cityByKey(s.key)?.[0]||"город";if(s.type==="list")return "список «"+s.name+"»";if(s.type==="region")return admById(s.id)?.properties.ru||"регион";if(s.type==="filter")return "поиск"}catch(e){}return ""}
function bindCrumbs(){
  const closeButton=$("#pbody [data-close-card]");
  if(closeButton){mapOnly(false);closeButton.onclick=dismissCard}
  document.querySelectorAll("[data-back]").forEach(b=>b.onclick=goBack);document.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>select(JSON.parse(b.dataset.go),true))}

function entryBlock(k){
  const es=S.pass.map(p=>[p,entry(p,k)]);
  const col=e=>e.c==="H"?ST.H.c:ST[legendCode(e.c)]?.c||ST.U.c;
  const row=(p,e)=>`<div class="erow" style="--c:${col(e)}"><div class="who">${flagImg(p)}${esc(pName(p))}</div><div><div class="what">${esc(ST[e.c]?.label||"Нет данных")}${e.s?` <span class="stay">· ${esc(e.s)}</span>`:""}</div>${e.n?`<div class="note">${esc(e.n)}</div>`:""}</div></div>`;
  const verdict=(()=>{const non=es.filter(([,e])=>e.c!=="H");if(es.length<2||non.length<2)return "";
    const codes=non.map(([,e])=>legendCode(e.c)), worst=codeFor(k);
    const t=codes.every(c=>c===codes[0])?(codes[0]==="F"?"Всем можно без визы":`Всем: ${ST[non[0][1].c].label.toLowerCase()}`)
      :`Сложнее всего с паспортом ${pName(non.find(([,e])=>legendCode(e.c)===legendCode(worst))[0])}: ${ST[worst].label.toLowerCase()}`;
    return `<div class="verdict" style="--c:${ST[legendCode(worst)]?.c||ST.U.c}">${esc(t)}</div>`})();
  const own=S.pass.filter(p=>S.visa?.[p]), other=S.pass.filter(p=>!S.visa?.[p]);
  const parts=(S.safeParts||[]).filter(x=>x.ow===k).map(x=>({x,pe:S.pass.map(p=>[p,entry(p,x.dk)])})).filter(({pe})=>pe.some(([p,e],i)=>e.c!==es[i][1].c||e.s!==es[i][1].s));
  const partsHtml=parts.map(({x,pe})=>`<h3 class="entry-part">${esc(x.name)}: свои правила въезда</h3><div class="entry">${pe.map(([p,e])=>row(p,e)).join("")}</div>`).join("");
  return `<section class="blk"><h2>Въезд</h2>${verdict}<div class="entry">${es.map(([p,e])=>row(p,e)).join("")}</div>${partsHtml}
  <div class="src">Для поездки по одному паспорту, без ВНЖ и других виз.${own.length?` ${own.map(pName).join(" и ")}: сверено по Википедии (${own.map(p=>`<a href="${WIKI[p]}" target="_blank" rel="noopener">${pName(p)}</a>`).join(", ")}) и новостям на ${fmtDate(S.visa.updated)}.`:""}${other.length?` ${esc(other.map(pName).join(", "))}: данные <a href="https://www.passportindex.org/" target="_blank" rel="noopener">Passport Index</a> на 17 февраля 2026 года, их стоит перепроверить.`:""} Перед поездкой сверьтесь с сайтом посольства.</div></section>`;
}
function fmtDate(iso){const d=new Date(iso+"T12:00:00");return d.toLocaleDateString("ru-RU",{day:"numeric",month:"long",year:"numeric"})}

function notesBlock(kind,key,title){
  const id=slugId(kind,key);
  return `<section class="blk"><h2>Наши заметки <span class="saved" id="ns-${id}"></span></h2><textarea class="note" id="nt-${id}" data-nid="${id}" data-key="${esc(key)}" data-title="${esc(title)}" placeholder="Мысли, советы друзей, даты, что взять с собой…" ${S.db&&S.canWrite?"":"disabled"}></textarea>${S.db?"":`<div class="hint">Заметки сохраняются, когда страница открыта в Claude.</div>`}</section>`;
}
const noteSubs=new Map();
function bindNotes(){
  document.querySelectorAll("textarea[data-nid]").forEach(ta=>{
    const id=ta.dataset.nid; if(!S.db) return;
    const ref=S.db.doc("notes/"+id); const st=$("#ns-"+id);
    let dirty=false, timer=null, saving=Promise.resolve();
    const unsub=ref.onSnapshot(s=>{ if(dirty||document.activeElement===ta) return; ta.value=s.exists?(s.data().text||""):""; if(s.exists&&s.data().at) st.textContent="изменено "+new Date(s.data().at).toLocaleDateString("ru-RU",{day:"numeric",month:"short"}); },()=>{});
    noteSubs.forEach(u=>u()); noteSubs.clear(); noteSubs.set(id,unsub);
    ta.addEventListener("input",()=>{dirty=true;st.textContent="…";clearTimeout(timer);timer=setTimeout(()=>{
      const text=ta.value; saving=saving.then(()=>ref.set({text,key:ta.dataset.key,title:ta.dataset.title,at:Date.now(),by:S.me||null})).then(()=>{dirty=false;st.textContent="сохранено"}).catch(e=>{st.textContent="не сохранилось";if(e?.code==="invalid_argument"){S.canWrite=false;ta.disabled=true}})},700)});
  });
}

// Bind only the visible page. Large maps should not create hundreds of thumbnail observers.
const placeSets=new Map(),placeViews=new Map();
let placeSerial=0;
function placesBlock(list,title="Наши места",group=null){
  const n=list.length;
  if(!group&&n<=6)return `<section class="blk"><h2>${esc(title)} <span>${n||""}</span></h2>${n?`<div class="list">${list.map(placeItem).join("")}</div>`:'<p class="empty">Пока пусто. Добавь место кнопкой «+ Место».</p>'}</section>`;
  const id="places-"+(++placeSerial);
  const key=JSON.stringify([S.tab,S.sel.type,S.sel.id,S.sel.key,S.sel.k,S.sel.name,title,group?.k,S.plf]);
  placeSets.set(id,{list,group,key});
  return `<section class="blk atlas-stack" data-set="${id}">
    <h2><button class="stack-switch" type="button" aria-controls="${id}" aria-expanded="false">
      <span class="stack-icon">${group?flagImg(group.k)||ic("pin"):ic("pin",20)}</span>
      <span class="stack-name">${esc(title)}</span><span class="stack-count">${n}</span>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </button></h2>
    <div class="stack-content" id="${id}" hidden>
    ${group?.k&&S.cByK.has(group.k)?`<button type="button" class="country-go" data-ck="${esc(group.k)}">Открыть страну на карте ↗</button>`:""}
    ${n>8?'<input class="txt stack-search" type="search" placeholder="Найти место, город или тег" aria-label="Поиск по местам">':""}
    <div class="list"></div>
    <div class="stack-nav">
      <button type="button" data-prev aria-label="Предыдущие места">←</button>
      <span role="status"></span>
      <button type="button" data-next aria-label="Следующие места">→</button>
      <button type="button" data-close>Свернуть ↑</button>
    </div></div></section>`;
}
function bindPlaceSets(){
  for(const block of document.querySelectorAll("[data-set]")){
    const entry=placeSets.get(block.dataset.set);if(!entry)continue;
    const {list,group,key}=entry;
    const view=placeViews.get(key)||{open:!group&&S.sel.type!=="home",page:0};
    const toggle=block.querySelector(".stack-switch"),body=block.querySelector(".stack-content"),search=body.querySelector("input");
    const rows=body.querySelector(".list"),prev=body.querySelector("[data-prev]"),next=body.querySelector("[data-next]");
    let ordered;
    function page(){
      const q=nz(search?.value||"");
      ordered??=group?byLoc(list):list;
      const result=q?ordered.filter(p=>nz([p.name,p.city,p.tags?.join(" "),p.note,S.cByK.get(p.k)?.properties.ru,placeLoc(p).city].join(" ")).includes(q)):ordered;
      const size=8,n=result.length;
      view.page=Math.max(0,Math.min(view.page,Math.ceil(n/size)-1));
      const start=view.page*size;
      rows.innerHTML=n?result.slice(start,start+size).map(placeItem).join(""):'<p class="empty">Ничего не найдено</p>';
      body.querySelector('[role="status"]').textContent=n?(start+1)+"–"+Math.min(n,start+size)+" из "+n:"0 мест";
      prev.hidden=next.hidden=n<=size;
      prev.disabled=!start;next.disabled=start+size>=n;
      bindPlaceRows(rows);
    }
    function open(value){
      view.open=value;toggle.setAttribute("aria-expanded",String(value));body.hidden=!value;
      if(value)page();else rows.replaceChildren();
    }
    function remember(){if(placeViews.size>120)placeViews.clear();placeViews.set(key,view)}
    toggle.onclick=()=>{open(!view.open);remember()};
    body.querySelector("[data-close]").onclick=()=>{open(false);remember();toggle.focus({preventScroll:true});toggle.scrollIntoView({block:"nearest"})};
    if(search)search.oninput=()=>{view.page=0;page()};
    for(const b of [prev,next])b.onclick=()=>{
      view.page+=b===prev?-1:1;page();remember();
      toggle.scrollIntoView({block:"start"});rows.querySelector("button")?.focus({preventScroll:true});
    };
    open(view.open);
  }
  placeSets.clear();
}
// where a place is: its city (or the nearest town), and the region
function placeRegion(p){
  if(!S.adm) return null; if(p.__reg!==undefined) return p.__reg;
  if(!S.admB){S.admB=new Map();S.adm.forEach(f=>S.admB.set(f,d3.geoBounds(f)))}
  let r=null;
  for(const f of S.adm){if(f.properties.k!==p.k)continue;const [[a,b],[c,d]]=S.admB.get(f);if(p.lat<b||p.lat>d||(a<=c?(p.lng<a||p.lng>c):(p.lng<a&&p.lng>c)))continue;if(d3.geoContains(f,[p.lng,p.lat])){r=f.properties;break}}
  return p.__reg=r;
}
function regionOfCityCached(c){S._rc=S._rc||new Map();const key=cityKey(c);if(!S._rc.has(key))S._rc.set(key,regionOfCity(c)?.properties||null);return S._rc.get(key)}
function placeLoc(p){
  if(!isFinite(p.lat)) return {city:"",line:""};
  if(p.__loc) return p.__loc;
  const ck=placeCity(p); let city=ck?cityByKey(ck)?.[0]:"", near=false;
  if(!city){let best=null,bd=60;for(const c of (S.citiesByIso?.get(p.k)||[])){const d=distKm(p.lat,p.lng,c[2],c[3]);if(d<bd){bd=d;best=c}}if(best){city=best[0];near=true}}
  const r=placeRegion(p), reg=r?(r.ru||r.en||""):"";
  // a place outside its nearest city's own region is in that region, near the city
  if(city&&!near&&r){const cc=cityByKey(ck);const cr=cc&&S.adm?regionOfCityCached(cc):null;if(cr&&cr.id!==r.id)near=true}
  const same=reg&&city&&(nz(reg).includes(nz(city))||nz(city).includes(nz(reg)));
  const parts=near?[same?"":reg,city?"рядом с городом "+city:""]:[city||reg];
  const o={city:near?"":city,line:parts.filter(Boolean).join(" · ")}; if(S.adm) p.__loc=o; return o;
}
function byLoc(list){
  const L=new Map(list.map(p=>[p,placeLoc(p)]));const n=d3.rollup(list,v=>v.length,p=>L.get(p).city||"\uffff");
  return list.slice().sort((a,b)=>{const ca=L.get(a).city||"\uffff",cb=L.get(b).city||"\uffff";return (n.get(cb)-n.get(ca))||ca.localeCompare(cb,"ru")||(L.get(a).line).localeCompare(L.get(b).line,"ru")||a.name.localeCompare(b.name,"ru")})
}
function placeItem(p){
  const loc=placeLoc(p).line;
  return `<div class="item"><div class="t"><span class="pl-th" data-th="${esc(p.id)}" aria-hidden="true">${flagImg(p.k)||""}</span><span class="pl-name"><button class="plain" data-place="${esc(p.id)}">${esc(p.name)}</button>${loc?`<span class="pl-loc">${esc(loc)}</span>`:""}</span>${(p.status==="want"||p.status==="been")&&S.db&&S.canWrite?`<button class="badge bsw" data-been="${esc(p.id)}" style="--c:${pinOf(p.status).c}" aria-pressed="${p.status==="been"}" title="${p.status==="been"?"Вернуть в «Хотим»":"Нажмите, когда побываете"}">${p.status==="been"?"✓ Были":"Хотим"}${p.status==="want"&&fansOf(p).length>1?` · ${fansOf(p).length}`:""}</button>`:p.status?`<span class="badge" style="--c:${pinOf(p.status).c}">${esc(pinOf(p.status).label)}</span>`:""}</div>
  ${p.tags?.length||p.note?`<div class="meta">${esc([p.tags?.join(", "),p.note?.slice(0,90)].filter(Boolean).join(" · "))}</div>`:""}</div>`;
}
function bindPlaceLinks(){bindPlaceRows(document);bindPlaceSets();bindLongGroups()}
function bindPlaceRows(root){root.querySelectorAll("[data-place]").forEach(b=>b.onclick=()=>select({type:"place",id:b.dataset.place},true));bindThumbs(root);
  root.querySelectorAll("[data-been]").forEach(b=>b.onclick=()=>{const p=S.places.get(b.dataset.been);if(!p)return;const st=p.status==="been"?"want":"been";
    setPlaceStatus(p,st);b.setAttribute("aria-pressed",st==="been");b.style.setProperty("--c",pinOf(st).c);b.textContent=st==="been"?"✓ Были":"Хотим";b.title=st==="been"?"Вернуть в «Хотим»":"Нажмите, когда побываете";
    b.classList.remove("pop");void b.offsetWidth;b.classList.add("pop");if(st==="been")status(`«${p.name}» — отмечено, что вы тут были`,2200)})}
// change a place's mark from a list (the place card saves through its own form)
function setPlaceStatus(p,st){if(!S.db||!S.canWrite)return;const cur={...(S.places.get(p.id)||p),status:st};const {id,seed,...rest}=cur;
  S.dbPlaces.set(p.id,{...(S.dbPlaces.get(p.id)||{}),...cur});rebuildPlaces();scheduleOverlay();
  S.db.doc("places/"+p.id).set({...rest,edited:Date.now(),...(st==="been"?{beenAt:Date.now()}:{})}).catch(()=>status("Не получилось сохранить"))}

function factsBlock(k){
  const m=S.meta[k]; if(!m) return "";
  const cur=(m.cur||[]).map(c=>{const n=dnCur?.of(c);return n&&n!==c?`${n} (${c})`:c}).join(", ");
  const lang=(m.lang||[]).slice(0,3).map(([code,en])=>{let n=null;try{n=dnLang?.of(code)}catch(e){};return n&&n!==code?n:en}).join(", ");
  const cap=capitalRu(k);
  const f=[["Столица",cap],["Валюта",cur],["Языки",lang],["Телефонный код",m.idd]].filter(x=>x[1]);
  return `<section class="blk"><h2>Коротко</h2><div class="facts">${f.map(([a,b])=>`<div class="fact"><span>${a}</span><b>${esc(b)}</b></div>`).join("")}</div></section>`;
}


// Keep full-size city and country buttons. Existing click handlers stay on the nodes.
function bindLongGroups(){
  for(const list of document.querySelectorAll("#pbody .blk>.chips,#pbody .safe-z")){
    if(list.dataset.paged||list.children.length<=12||!list.querySelector("[data-k],[data-city],[data-reg],[data-list]"))continue;
    list.dataset.paged="1";
    const nodes=[...list.children],nav=document.createElement("div");
    nav.className="stack-nav";
    const size=list.matches(".safe-z")?6:12;
    nav.innerHTML='<button data-prev aria-label="Назад">←</button><span role="status"></span><button data-next aria-label="Дальше">→</button>';
    list.after(nav);
    const [prev,next]=nav.querySelectorAll("button");
    function page(start){
      list.replaceChildren(...nodes.slice(start,start+size));
      prev.disabled=start===0;next.disabled=start+size>=nodes.length;
      nav.querySelector("span").textContent=(start+1)+"–"+Math.min(start+size,nodes.length)+" из "+nodes.length;
      prev.onclick=()=>page(start-size);next.onclick=()=>page(start+size);
    }
    // Allow the caller to bind navigation before removing the hidden pages.
    queueMicrotask(()=>{if(list.isConnected)page(0)});
  }
}
