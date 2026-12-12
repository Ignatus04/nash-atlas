"use strict";
/* ---------- country finder on the home panel: search, filters, top countries first ---------- */
S.hf={q:"",entry:null,safe:null,scope:"ours",more:false};
const HF_ENTRY=[["F","Без визы"],["EA","Онлайн или по прилёте"],["V","Электронная виза"],["R","Нужна виза"],["X","Закрыт"]];
const HF_SAFE=[[1,"Спокойно"],[2,"Осторожно"],[3,"Только если нужно"],[4,"Не ехать"]];
function hfScope(){if(S.hf.scope==="ours"){const pc=placeCounts();if(![...pc.keys()].some(k=>S.cByK.get(k)))return "all"}return S.hf.scope}
function entryGroup(k){const c=legendCode(codeFor(k));return c==="E"||c==="A"?"EA":c}
function placeCounts(){if(!S._pc||S._pcN!==S.places.size){S._pc=d3.rollup([...S.places.values()],v=>v.length,p=>p.k);S._pcN=S.places.size}return S._pc}
function hfAll(){if(!S._hfAll)S._hfAll=[...new Set(S.countries.map(f=>f.properties.k))].filter(k=>k.length===2&&S.meta[k]&&k!=="AQ"&&S.cByK.get(k));return S._hfAll}
function hfCountries(){const pc=placeCounts();return hfAll()
  .filter(k=>hfScope()==="all"||pc.get(k))}
function hfMatch(k){return (!S.hf.entry||entryGroup(k)===S.hf.entry)&&(!S.hf.safe||safeOf(k)?.l===S.hf.safe)}
function hfChip(k,extra=""){const n=placeCounts().get(k)||0;return `<button class="chip link" data-k="${k}">${esc(S.meta[k]?.flag||"")} ${esc(S.cByK.get(k).properties.ru)}${n?` · ${n}`:""}${extra}</button>`}
function finderHTML(){
  const pc=placeCounts(), ours=hfAll().filter(k=>pc.get(k)).length, all=hfAll().length;
  const cnt=(fn)=>hfAll().filter(k=>(hfScope()==="all"||pc.get(k))&&fn(k)).length;
  const ent=HF_ENTRY.map(([g,t])=>[g,t,cnt(k=>entryGroup(k)===g)]).filter(x=>x[2]);
  const saf=S.safety?HF_SAFE.map(([l,t])=>[l,t,cnt(k=>safeOf(k)?.l===l)]).filter(x=>x[2]):[];
  const col=g=>g==="EA"?ST.A.c:ST[g].c;
  return `<section class="blk cfind"><h2>Страны</h2>
    <div class="cf-search"><input id="cfq" type="search" autocomplete="off" placeholder="Страна, город или аэропорт" aria-label="Найти страну по названию, городу или аэропорту" value="${esc(S.hf.q)}" role="combobox" aria-expanded="false" aria-controls="cfdrop" aria-autocomplete="list"><div id="cfdrop" role="listbox" hidden></div></div>
    <div class="cf-scope" role="group" aria-label="Какие страны показывать"><button data-scope="ours" aria-pressed="${hfScope()==="ours"}">С нашими местами · ${ours}</button><button data-scope="all" aria-pressed="${hfScope()==="all"}">Все · ${all}</button></div>
    <div class="cf-row"><span class="cf-lab">Въезд</span><div class="chips">${ent.map(([g,t,n])=>`<button class="chip fchip" data-fe="${g}" aria-pressed="${S.hf.entry===g}"><span class="filter-symbol" style="--filter-c:${col(g)}">${ic(({F:"check",EA:"arrival",V:"online",R:"passport",X:"blocked"})[g],17)}</span>${t} <span class="n">${n}</span></button>`).join("")}</div></div>
    ${saf.length?`<div class="cf-row"><span class="cf-lab">Безопасность</span><div class="chips">${saf.map(([l,t,n])=>`<button class="chip fchip" data-fs="${l}" aria-pressed="${S.hf.safe===l}"><span class="filter-symbol" style="--filter-c:${SAFE[l].c}">${ic(({1:"shield",2:"eye",3:"warning",4:"blocked"})[l],17)}</span>${t} <span class="n">${n}</span></button>`).join("")}</div></div>`:""}
    <div id="cfres" aria-live="polite"></div></section>`;
}
let hfRes=[];
function hfSearch(q){
  const Q=nz(q).trim(); if(!Q) return null;
  const qs=[Q]; const sw=nz(swapLayout(q)).trim(); if(sw&&sw!==Q) qs.push(sw);
  const hit=t=>{t=nz(t);return qs.some(x=>t.startsWith(x)||t.includes(" "+x)||(x.length>=4&&t.includes(x)))};
  const countries=hfAll().map(k=>S.cByK.get(k).properties).filter(p=>(hit(p.ru)||hit(p.en)||hit(S.meta[p.k]?.name_native||"")))
    .sort((a,b)=>(nz(a.ru).startsWith(qs[0])?0:1)-(nz(b.ru).startsWith(qs[0])?0:1)||a.ru.localeCompare(b.ru,"ru")).map(p=>p.k);
  const via=[], seen=new Set();
  if(qs[0].length>=2){
    for(const c of [...S.cities].filter(c=>hit(c[0])||hit(c[1])||hit(c[9]||"")).sort((a,b)=>b[6]-a[6]).slice(0,4)){
      const key="c"+c[0]+c[4]; if(seen.has(key)||!S.cByK.get(c[4]))continue; seen.add(key);
      via.push({k:c[4],icon:"🏙",t:c[0]+(c[9]&&c[9]!==c[0]?` (${c[9]})`:""),sub:"город"})}
  }
  if(S.admNames&&qs[0].length>=3){
    const ws=t=>{t=nz(t);return qs.some(x=>t.startsWith(x)||t.includes(" "+x))};
    for(const a of S.admNames.filter(a=>ws(a[1])||ws(a[2])).sort((a,b)=>(nz(a[1]).startsWith(qs[0])?0:1)-(nz(b[1]).startsWith(qs[0])?0:1)).slice(0,3)){const p={ru:a[1],en:a[2],k:a[3],lat:a[4],lon:a[5]};
      const k=(isFinite(p.lon)&&countryAt(p.lon,p.lat))||p.k; if(!S.cByK.get(k))continue;
      via.push({k,icon:"📍",t:p.ru||p.en,sub:"регион"+(p.en&&p.en!==p.ru?` · ${p.en}`:"")})}
  }
  if(S.airports&&qs[0].length>=3){
    const up=q.trim().toUpperCase(); const ap=[];
    for(const a of S.airports){const exact=a[0]===up;if(exact||hit(a[1])||hit(a[2])||(a[5]&&hit(a[5])))ap.push([exact?0:a[6]?1:2,a])}
    ap.sort((x,y)=>x[0]-y[0]);
    for(const [,a] of ap.slice(0,4)){const k=countryAt(a[4],a[3]);if(!k||!S.cByK.get(k))continue;
      const v={k,icon:"✈",t:`${a[0]} · ${a[1]}`,sub:a[2]||"аэропорт"};if(a[0]===up)via.unshift(v);else via.push(v)}
  }
  const ex=v=>nz(v.t.split(" (")[0]).trim()===qs[0]||v.t.startsWith(q.trim().toUpperCase()+" ·")?1:0;
  via.sort((a,b)=>ex(b)-ex(a));
  return {countries:countries.slice(0,12),via:via.slice(0,6)};
}
function renderFinder(){
  const box=$("#cfres"); if(!box) return;
  renderDrop();
  {
    const pc=placeCounts(), filtered=!!(S.hf.entry||S.hf.safe);
    const ks=hfCountries().filter(hfMatch).sort((a,b)=>(pc.get(b)||0)-(pc.get(a)||0)||S.cByK.get(a).properties.ru.localeCompare(S.cByK.get(b).properties.ru,"ru"));
    const lim=filtered?40:10, show=S.hf.more?ks:ks.slice(0,lim), rest=ks.length-show.length;
    box.innerHTML=ks.length?`${filtered?"":`<p class="cf-cap">${hfScope()==="ours"?"Больше всего наших мест":"Сначала страны, где больше наших мест"}</p>`}<div class="chips">${show.map(k=>hfChip(k)).join("")}</div>
      ${rest>0?`<button class="btn small ghost cf-more" id="cfMore">Ещё ${rest} ${ruPlural(rest,"страна","страны","стран")}</button>`:S.hf.more&&ks.length>lim?`<button class="btn small ghost cf-more" id="cfMore">Свернуть</button>`:""}`
      :`<p class="hint">Таких стран нет${hfScope()==="ours"?" среди тех, где есть наши места. Попробуйте «Все».":"."}</p>`;
    const m=$("#cfMore"); if(m) m.onclick=()=>{S.hf.more=!S.hf.more;renderFinder()};
  }
  box.querySelectorAll("[data-k]").forEach(b=>b.onclick=()=>{select({type:"country",k:b.dataset.k},true)});
}
let hfSel=0;
function renderDrop(){
  const d=$("#cfdrop"), q=$("#cfq"); if(!d) return;
  const r=hfSearch(S.hf.q);
  if(!r){d.hidden=true;d.innerHTML="";q?.setAttribute("aria-expanded","false");hfRes=[];return}
  const pc=placeCounts();
  hfRes=[...r.countries.map(k=>({k})),...r.via];
  hfSel=Math.min(hfSel,Math.max(0,hfRes.length-1));
  const row=(x,i)=>x.icon
    ?`<button class="cf-vrow" role="option" id="cfo${i}" aria-selected="${i===hfSel}" data-k="${x.k}"><span class="ic" aria-hidden="true">${x.icon}</span><span class="t"><b>${esc(x.t)}</b><span>${esc(x.sub)}</span></span><span class="to">→ ${esc(S.meta[x.k]?.flag||"")} ${esc(S.cByK.get(x.k).properties.ru)}</span></button>`
    :`<button class="cf-vrow" role="option" id="cfo${i}" aria-selected="${i===hfSel}" data-k="${x.k}"><span class="ic fl" aria-hidden="true">${esc(S.meta[x.k]?.flag||"")}</span><span class="t"><b>${esc(S.cByK.get(x.k).properties.ru)}</b><span>${esc(ST[legendCode(codeFor(x.k))]?.label||"")}</span></span><span class="to n">${pc.get(x.k)?`${pc.get(x.k)} ${ruPlural(pc.get(x.k),"место","места","мест")}`:""}</span></button>`;
  d.innerHTML=hfRes.length
    ?(r.countries.length?`<div class="cf-dh">Страны</div>`+r.countries.map((k,i)=>row({k},i)).join(""):"")+(r.via.length?`<div class="cf-dh">Города, регионы, аэропорты</div>`+r.via.map((v,j)=>row(v,r.countries.length+j)).join(""):"")
    :`<div class="cf-empty">Не нашли такую страну, город или аэропорт.${S.airports?"":" Аэропорты ещё загружаются."}</div>`;
  d.hidden=false; q?.setAttribute("aria-expanded","true"); q?.setAttribute("aria-activedescendant",hfRes.length?"cfo"+hfSel:"");
  d.querySelectorAll("[data-k]").forEach(b=>{b.onmousedown=e=>e.preventDefault();b.onclick=()=>hfGo(b.dataset.k)});
}
function hfGo(k){S.hf.q="";hfSel=0;const q=$("#cfq");if(q)q.value="";renderDrop();select({type:"country",k},true)}
function hfApplyMap(){
  if(!S.hf.entry&&!S.hf.safe){if(S.filter?.own){S.filter=null;showFilterPill();paint();scheduleOverlay()}return}
  const ks=hfCountries().filter(hfMatch);
  const label=[S.hf.entry&&HF_ENTRY.find(x=>x[0]===S.hf.entry)[1],S.hf.safe&&HF_SAFE.find(x=>x[0]===S.hf.safe)[1]].filter(Boolean).join(" · ")+(hfScope()==="ours"?" · где есть наши места":"");
  S.filter={label,own:true,ks:new Set(ks),ids:null,dim:new Set(ks)}; showFilterPill(); paint(); scheduleOverlay();
}
function bindFinder(){
  const q=$("#cfq"); if(!q) return;
  // names of regions and airports load only when someone starts searching
  const lazy=()=>{if(!S.admNames&&!S._anL){S._anL=1;getData("admnames").then(a=>{
    // regions in this view: owner and name as the owner has them; the two halves of a region split by the front are one entry
    if(S.contested?.length){const rn=S.wv?.regionNames?.[S.view?.id]||{},seen=new Set();
      a=a.map(x=>{const k=viewK(x[3],x[5],x[4]),id=String(x[0]).replace(/-XU$/,"");return [x[0],rn[id]||x[1],x[2],k,x[4],x[5]]}).filter(x=>{const key=x[3]+"|"+String(x[0]).replace(/-XU$/,"");if(seen.has(key))return false;seen.add(key);return true})}
    S.admNames=a;if(S.hf.q)renderDrop()}).catch(()=>{})}
    if(!S.airports&&!S._apL){S._apL=1;getData("airports").then(a=>{S.airports=a;if(S.hf.q)renderDrop()}).catch(()=>{})}};
  q.oninput=()=>{lazy();S.hf.q=q.value;hfSel=0;renderDrop()};
  q.onfocus=()=>{prepareCitySearch();lazy();if(S.hf.q.trim())renderDrop()};
  q.onblur=()=>setTimeout(()=>{const d=$("#cfdrop");if(d&&document.activeElement!==q){d.hidden=true;q.setAttribute("aria-expanded","false")}},120);
  q.onkeydown=e=>{
    if(e.key==="ArrowDown"||e.key==="ArrowUp"){if(!hfRes.length)return;e.preventDefault();hfSel=(hfSel+(e.key==="ArrowDown"?1:-1)+hfRes.length)%hfRes.length;renderDrop();$("#cfo"+hfSel)?.scrollIntoView({block:"nearest"})}
    else if(e.key==="Enter"&&S.hf.q.trim()&&hfRes[hfSel]){e.preventDefault();hfGo(hfRes[hfSel].k)}
    else if(e.key==="Escape"){q.value="";S.hf.q="";hfSel=0;renderDrop()}};
  const sync=()=>{document.querySelectorAll("[data-fe]").forEach(b=>b.setAttribute("aria-pressed",S.hf.entry===b.dataset.fe));document.querySelectorAll("[data-fs]").forEach(b=>b.setAttribute("aria-pressed",S.hf.safe===+b.dataset.fs))};
  document.querySelectorAll("[data-fe]").forEach(b=>b.onclick=()=>{S.hf.entry=S.hf.entry===b.dataset.fe?null:b.dataset.fe;S.hf.more=false;sync();hfApplyMap();renderFinder()});
  document.querySelectorAll("[data-fs]").forEach(b=>b.onclick=()=>{const l=+b.dataset.fs;S.hf.safe=S.hf.safe===l?null:l;S.hf.more=false;sync();hfApplyMap();renderFinder()});
  document.querySelectorAll("[data-scope]").forEach(b=>b.onclick=()=>{S.hf.scope=b.dataset.scope;S.hf.more=false;if(S.hf.entry||S.hf.safe)hfApplyMap();renderHome()});
  renderFinder();
}
function renderList(L,pts){
  const by={};pts.forEach(p=>by[p.status||""]=(by[p.status||""]||0)+1);
  $("#pbody").innerHTML=`${crumbs([{t:"Весь мир",go:{type:"home"}},{t:"Список «"+L.name+"»"}])}
    <div class="p-head"><div class="flag">${S.meta[L.k]?.flag||""}</div><div class="grow"><h1>${esc(L.name)}</h1><p>${pts.length} ${ruPlural(pts.length,"место","места","мест")} из Google Карт · ${Object.entries(by).map(([k,n])=>pinOf(k).label.toLowerCase()+": "+n).join(", ")}</p></div></div>
    <section class="blk"><div class="row2"><button class="btn small" data-go='${esc(JSON.stringify({type:"country",k:L.k}))}'>Карточка страны</button></div></section>
    <section class="blk"><h2>Места</h2><div class="list">${byLoc(pts).map(placeItem).join("")}</div></section>`;
  bindCrumbs();bindPlaceLinks();
}

