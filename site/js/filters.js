"use strict";
/* ---------- filter view: the map shows only what the search found ---------- */
function applyFilter(F){
  S.filter={label:F.label,q:F.q,ks:F.ks?new Set(F.ks):null,ids:F.ids?new Set(F.ids):null};
  S.filter.dim=S.filter.ks||(S.filter.ids?new Set([...S.filter.ids].map(id=>S.places.get(id)?.k).filter(Boolean)):null);
  showFilterPill(); paint(); scheduleOverlay(); renderFilter();
  // fit what was found
  const pts=S.filter.ids?[...S.filter.ids].map(id=>S.places.get(id)).filter(Boolean).map(p=>[p.lng,p.lat]):null;
  if(pts&&pts.length){if(pts.length===1)zoomToPoint(pts[0][1],pts[0][0],TILES?3000:200);else zoomToFeature({type:"MultiPoint",coordinates:pts},0.85,TILES?6000:120)}
  else if(S.filter.ks&&S.filter.ks.size&&S.filter.ks.size<60){const fs=[...S.filter.ks].map(k=>S.cByK.get(k)).filter(Boolean);zoomToFeature({type:"FeatureCollection",features:fs},0.9,TILES?2000:30)}
  else fly(d3.zoomIdentity);
}
function clearFilter(){const own=S.filter?.own;S.filter=null;showFilterPill();paint();scheduleOverlay();if(S.sel.type==="filter")select({type:"home"},false);
  if(own){S.hf.entry=S.hf.safe=null;if(S.sel.type==="home"&&$("#cfres"))renderFinder()}}
function showFilterPill(){let el=$("#fpill");if(!S.filter){el?.remove();return}
  if(!el){el=document.createElement("div");el.id="fpill";$("#mapwrap").appendChild(el)}
  el.innerHTML=`<span>◎ ${esc(S.filter.label)}</span><button aria-label="Сбросить фильтр">×</button>`;el.querySelector("button").onclick=clearFilter;
  el.querySelector("span").onclick=()=>renderFilter()}
function renderFilter(){
  mapOnly(false);
  if(S.sel?.type!=="filter") rememberView(S.sel,{type:"filter"});
  S.sel={type:"filter"};const F=S.filter;if(!F)return;
  const ks=F.ks?[...F.ks].sort((a,b)=>S.cByK.get(a).properties.ru.localeCompare(S.cByK.get(b).properties.ru,"ru")):[];
  const pl=F.ids?[...F.ids].map(id=>S.places.get(id)).filter(Boolean):[];
  $("#pbody").innerHTML=`${crumbs([{t:"Весь мир",go:{type:"home"}},{t:"Поиск"}])}
    <div class="p-head"><div class="grow"><h1>${esc(F.label)}</h1><p>${pl.length?`${pl.length} ${ruPlural(pl.length,"место","места","мест")}`:""}${pl.length&&ks.length?" в ":""}${ks.length?`${ks.length} ${ruPlural(ks.length,"стране","странах","странах")}`:""} · въезд ${esc(whoText())}</p></div></div>
    <section class="blk"><div class="row2"><button class="btn small ghost" id="fClear">Сбросить фильтр</button></div></section>
    ${pl.length?`<section class="blk"><h2>Места</h2><div class="list">${pl.slice(0,200).map(placeItem).join("")}</div></section>`:""}
    ${!pl.length&&ks.length?`<section class="blk"><h2>Страны</h2><div class="chips">${ks.map(k=>`<button class="chip link" data-k="${k}">${esc(S.meta[k]?.flag||"")} ${esc(S.cByK.get(k).properties.ru)}</button>`).join("")}</div></section>`:""}`;
  bindCrumbs();bindPlaceLinks();$("#fClear").onclick=clearFilter;
  document.querySelectorAll("#pbody [data-k]").forEach(b=>b.onclick=()=>select({type:"country",k:b.dataset.k},true));
  $("#panel").classList.remove("min");$("#panel").scrollTop=0;
}

