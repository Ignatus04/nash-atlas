"use strict";
async function boot(){
  size(); consentApply(); setTimeout(consentBar,1200);
  const ccP=viewerCountry(), wvP=getData("worldviews").catch(()=>null);
  const flagsP=getData("flags").then(f=>{S.flags=f;renderPassBtn();S.flagsReady?.();return f}).catch(()=>null);
  const [ct,cities,meta,visa,lists,va,ap]=await Promise.all(["countries",window.ATLAS_VER?"cities-start":"cities","meta","visa","lists","visa_all","areaplaces"].map(n=>n==="lists"?(window.ATLAS_VER?Promise.resolve([]):getData(n).catch(()=>[])):getData(n))); // the website keeps personal lists in the account
  applyWorldview(ct,await wvP,await ccP);
  S.areaIds=ap||{};
  S.vm={p:va.p,d:va.d,idx:new Map(va.dest.map((k,i)=>[k,i]))};
  S.countries=topojson.feature(ct,ct.objects[Object.keys(ct.objects)[0]]).features;
  {const o=ct.objects[Object.keys(ct.objects)[0]];S.front=topojson.mesh(ct,o,(a,b)=>a!==b&&[a.properties.k,b.properties.k].sort().join()==="UA,XU");
   S.ksBorder=topojson.mesh(ct,o,(a,b)=>a!==b&&[a.properties.k,b.properties.k].sort().join()==="RS,XK");}
  S.countries.forEach(f=>{const r=meta[f.properties.k]?.ru;if(r)f.properties.ru=r;const o=S.cByK.get(f.properties.k);if(!o||o.properties.small&&!f.properties.small)S.cByK.set(f.properties.k,f)});
  S.meta=meta;
  const geoms=ct.objects[Object.keys(ct.objects)[0]].geometries;
  for(const a of AREAS) S.areaGeo.set(a.id,topojson.merge(ct,geoms.filter(g=>areaOf(g.properties.k)===a.id)));
  S.baseLists=lists||[]; applySeed(S.baseLists,true);
  rebuildPlaces();
  // a city that changes country in this view: its local name is the new owner's (Ukrainian names for Ukraine, none for Russian-speaking owners)
  if(S.contested?.length) for(const c of cities){const k=viewK(c[4],c[3],c[2]);if(k!==c[4]){c.k0=c[4];c[4]=k;c[9]=k==="UA"?(S.wv?.cityUk?.[c[1]]||c[9]||""):""}}
  S.cities=cities; S.citiesByIso=d3.group(cities,c=>c[4]); S.cityIdx=new Map(cities.map(c=>[cityKey(c),c])); S.meta=meta; S.visa=visa;
  S.cityMapReady=true;cityMapReadyResolve();
  setupProjection(); setupZoom(); drawBase(); scheduleOverlay(); renderHome();
  if(TILES){
    $("#mapwrap").classList.add("tilesavail");
    renderBM=()=>{$("#bmsel").innerHTML=`<button id="preciseDisplay" aria-pressed="${preciseDisplay}">Точные границы: ${preciseDisplay?"вкл":"выкл"}</button> <button data-bm="${basemap==="otm"?"none":"otm"}" aria-pressed="${basemap==="otm"}" title="Топографическая подложка OpenTopoMap">${basemap==="otm"?"Подложка: вкл":"Подложка: выкл"}</button>`;
      $("#preciseDisplay").onclick=togglePreciseDisplay;
      $("#mapwrap").classList.toggle("tiled",!!BASEMAPS[basemap].url);
      document.querySelectorAll("[data-bm]").forEach(b=>b.onclick=()=>setBasemap(b.dataset.bm))};
    renderBM(); drawTiles();
  }
  // Region geometry is requested by country selection or search, not by a timer.
  if(!STANDALONE) fetch("data/media.json").then(r=>r.ok?r.json():null).then(m=>{if(m)S.media=m}).catch(()=>{});
  Promise.all([getData("safety"),getData("safezones")]).then(([sf,zt])=>{S.safety=sf;renderComparison();S.zones=topojson.feature(zt,zt.objects[Object.keys(zt.objects)[0]]).features;
    drawZones();paint();scheduleOverlay();if(S.sel.type==="country")renderCountry(S.sel.k);else if(S.sel.type==="home")renderHome()}).catch(e=>console.warn("safety",e));
  // Urban outlines are requested only when focusing a city or a place.
  flagsP.then(f=>{if(f){scheduleOverlay();brandFlags()}});
  initClaude();
  addFromUrl();
}
async function initClaude(){
  if(STANDALONE){S.descs=window.__DATA?.descs||{};if(!window.__DATA)getData("descs").then(d=>{S.descs=d||{}}).catch(()=>{});
    let db=null; if(CLOUD){try{db=await openCloud()}catch(e){console.warn(e);status("Аккаунт сейчас недоступен, карта работает только в этом браузере",7000)}}
    if(db){S.db=db;S.assets=CloudAssets;S.canWrite=!db.ro;S.me=S.acct.user?.id||null}else{S.db=new LocalDB();S.assets=LocalAssets;S.canWrite=true}
    renderAcctBtn(); S.media={};subscribePlaces();select(S.sel,false);return}
  try{
    const [db,user,sample,assets]=await Promise.all([claude.use("db"),claude.use("user"),claude.use("sample"),claude.use("assets")]);
    S.db=db; S.user=user; S.sample=sample; S.assets=assets;
    if(user){try{S.me=await user.id()}catch(e){} try{const c=await user.can("data.write");if(c===false)S.canWrite=false}catch(e){}}
    if(db) subscribePlaces();
    select(S.sel,false);
  }catch(e){}
}

