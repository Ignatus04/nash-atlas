"use strict";
// The first screen uses a compact, shared-arc OSM partition. Fetch the detailed
// partition at regional zoom in Europe and at close zoom elsewhere. Drawing
// and hit testing always switch together, using the same native shared edges.
let detailedBordersP, detailedBordersTimer, borderIndex;
const borderGroups=new Map();
let displayedBorders="", borderJob;
function cancelBorderJob(){
  clearTimeout(detailedBordersTimer);
  borderJob?.abort();
  borderJob=null;
  detailedBordersP=null;
}
const EUROPE_BORDER_COUNTRIES=new Set('AX FO GG GI IM JE SJ AD AL AM AT AZ BA BE BG BY CH CY CZ DE DK EE ES FI FR GB GE GR HR HU IE IS IT KZ LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK SM TR UA VA XK'.split(' '));
const EUROPE_BORDER_ZOOM=2, WORLD_BORDER_ZOOM=12;
function requestedBorderGroups(visible,k,index){
  return new Set([...visible].filter(id=>k>=WORLD_BORDER_ZOOM||k>=EUROPE_BORDER_ZOOM&&index.groups[id].countries.some(cc=>EUROPE_BORDER_COUNTRIES.has(cc))));
}
let preciseDisplay=false;
try{preciseDisplay=localStorage.getItem("atlas-precise-display")==="on"}catch{}
function togglePreciseDisplay(){
        if(!preciseDisplay&&!window.confirm("Подробные границы могут замедлить карту, особенно на телефоне. Включить их?"))return;
        preciseDisplay=!preciseDisplay;
        try{localStorage.setItem("atlas-precise-display",preciseDisplay?"on":"off")}catch{}
        if(preciseDisplay)scheduleDetailedBorders();
        else {cancelBorderJob();borderGroups.clear();if(S.borderOverview)rebuildDetailedCountries([])}
        renderBM();
      }
async function markerCountry(lat,lng){
  if(!window.ATLAS_VER)return countryOf(lat,lng);
  const index=borderIndex ||= await getData("border-index");
  const lon=normLon(lng),size=index.cellDegrees;
  const x=Math.floor((lon+180)/size),y=Math.min(180/size-1,Math.floor((lat+90)/size));
  for(const id of index.cells[x+":"+y]||[]){
    let features=borderGroups.get("borders/"+id)?.features;
    if(!features){
      // Worldview application modifies the topology. Keep marker lookups independent of the renderer.
      const topology=await loadData("borders/"+id);
      applyWorldview(topology,S.wv,S.view.cc,{});
      features=topojson.feature(topology,topology.objects.countries).features;
    }
    for(const feature of features)if(d3.geoContains(feature,[lon,lat]))return feature.properties.k;
  }
  return "";
}
function scheduleDetailedBorders(){
  if(!preciseDisplay||!window.ATLAS_VER)return;
  clearTimeout(detailedBordersTimer);
  detailedBordersTimer=setTimeout(()=>{
    if(!document.body.classList.contains("moving"))ensureDetailedBorders();
  },120);
}
function visibleBorderGroups(){
  const size=borderIndex.cellDegrees,nx=360/size,ny=180/size;
  const center=normLon(proj.invert(T.invert([W/2,H/2]))[0]),span=Math.min(360,360*(W+128)/(mercW()*T.k));
  const top=proj.invert(T.invert([W/2,-64]))[1],bottom=proj.invert(T.invert([W/2,H+64]))[1],out=new Set();
  for(let x=0;x<nx;x++){const lon=-180+(x+.5)*size,delta=Math.abs(normLon(lon-center));if(span<360&&delta>span/2+size/2)continue;
    for(let y=Math.max(0,Math.floor((bottom+90)/size));y<=Math.min(ny-1,Math.floor((top+90)/size));y++)for(const id of borderIndex.cells[`${x}:${y}`]||[])out.add(id)}
  return out;
}
function indexBorderPolygons(features){
  const hits=new Map();
  for(const country of features){const k=country.properties.k;if(k==='AQ')continue;
    const polygons=country.geometry.type==='MultiPolygon'?country.geometry.coordinates:[country.geometry.coordinates];
    for(const coordinates of polygons){const f={type:'Polygon',coordinates},b=d3.geoBounds(f),entry={f,k,b};
      const ys=[Math.max(0,Math.floor((b[0][1]+90)/10)),Math.min(17,Math.floor((b[1][1]+90)/10))];
      const ranges=b[0][0]<=b[1][0]?[[b[0][0],b[1][0]]]:[[b[0][0],180],[-180,b[1][0]]];
      for(const [a,z] of ranges)for(let x=Math.max(0,Math.floor((a+180)/10));x<=Math.min(35,Math.floor((z+180)/10));x++)for(let y=ys[0];y<=ys[1];y++){
        const cell=`${x}:${y}`;if(!hits.has(cell))hits.set(cell,[]);hits.get(cell).push(entry)}}
  }
  return hits;
}
function rebuildDetailedCountries(entries){
  displayedBorders=entries.map(e=>e.key).join(",");
  const base=S.borderOverview,detailed=entries.flatMap(e=>e.features);
  S.detailedKeys=new Set(detailed.map(f=>f.properties.k));S.detailedBorders=!!entries.length;
  S.countries=[...base.countries.filter(f=>!S.detailedKeys.has(f.properties.k)),...detailed];S.cByK.clear();S.gb=null;
  S.countries.forEach(f=>{const r=S.meta[f.properties.k]?.ru;if(r)f.properties.ru=r;const prev=S.cByK.get(f.properties.k);if(!prev||prev.properties.small&&!f.properties.small)S.cByK.set(f.properties.k,f)});
  for(const [field,key] of [['safeParts','k'],['contested','k'],['flagExcludedAreas','k']]){
    const replacements=entries.flatMap(e=>e.state[field]||[]);if(field==='contested'){
      const keys=new Set(replacements.map(x=>x.f.properties.k));S[field]=[...base[field].filter(x=>!keys.has(x.f.properties.k)),...replacements];
    }else{const keys=new Set(replacements.map(x=>x[key]));S[field]=[...base[field].filter(x=>!keys.has(x[key])),...replacements]}}
  S.front=entries.find(e=>e.ids.has('XU'))?.front||base.front;S.ksBorder=entries.find(e=>e.ids.has('XK'))?.ks||base.ksBorder;
  S.countryHits=new Map();
  for(const group of entries)for(const [cell,hits] of group.hits){
    if(!S.countryHits.has(cell))S.countryHits.set(cell,[]);
    for(const hit of hits)S.countryHits.get(cell).push(hit);
  }
  path.digits(7);selOl.clear();seamP.clear();seamC.clear();drawBase();renderAll();scheduleOverlay();
}
async function loadBorderGroup(key,signal){
  const id=key.split("/")[1];
  const response=await fetch(resourceUrl("data/"+key+".json"),{signal});
  if(!response.ok)throw new Error(key+" "+response.status);
  const topology=await response.json();
  signal.throwIfAborted();
  const object=topology.objects.countries;
  const ids=new Set(object.geometries.map(g=>g.properties.k));
  const state={};
  applyWorldview(topology,S.wv,S.view.cc,state);
  const features=topojson.feature(topology,object).features;
  const hits=indexBorderPolygons(features);
  await new Promise(resolve=>setTimeout(resolve,0));
  signal.throwIfAborted();
  for(const feature of features)countryShape(feature);
  const mesh=pair=>topojson.mesh(topology,object,(a,b)=>a!==b&&[a.properties.k,b.properties.k].sort().join()===pair);
  return {key,ids,state,features,hits,used:Date.now(),vertices:borderIndex.groups[id].vertices,
    front:ids.has("XU")?mesh("UA,XU"):null,ks:ids.has("XK")?mesh("RS,XK"):null};
}
function trimBorderCache(needed){
  let vertices=[...borderGroups.values()].reduce((sum,g)=>sum+g.vertices,0);
  for(const group of [...borderGroups.values()].sort((a,b)=>a.used-b.used)){
    if(borderGroups.size<=20&&vertices<=1200000)break;
    if(!needed.has(group.key)){
      borderGroups.delete(group.key);
      vertices-=group.vertices;
    }
  }
}
function ensureDetailedBorders(){
  if(!preciseDisplay)return Promise.resolve();
  if(detailedBordersP)return detailedBordersP;
  if(T.k<EUROPE_BORDER_ZOOM){
    if(displayedBorders)rebuildDetailedCountries([]);
    trimBorderCache(new Set());
    return Promise.resolve();
  }
  const job=borderJob=new AbortController();
  const {signal}=job;
  detailedBordersP=(async()=>{
    borderIndex ||= await getData("border-index");
    signal.throwIfAborted();
    const level=T.k>=WORLD_BORDER_ZOOM?"borders":"borders-regional";
    const ids=requestedBorderGroups(visibleBorderGroups(),T.k,borderIndex);
    const keys=[...ids].sort().map(id=>level+"/"+id);
    if(keys.join(",")===displayedBorders)return;
    const needed=new Set(keys);
    const missing=keys.filter(key=>!borderGroups.has(key));
    let next=0;
    async function prepare(){
      while(next<missing.length){
        const key=missing[next++];
        const group=await loadBorderGroup(key,signal);
        signal.throwIfAborted();
        borderGroups.set(key,group);
      }
    }
    await Promise.all(Array.from({length:Math.min(3,missing.length)},prepare));
    signal.throwIfAborted();
    if(!S.borderOverview)S.borderOverview={countries:S.countries.slice(),safeParts:S.safeParts,contested:S.contested,flagExcludedAreas:S.flagExcludedAreas,front:S.front,ksBorder:S.ksBorder};
    const entries=keys.map(key=>borderGroups.get(key));
    for(const entry of entries)entry.used=Date.now();
    trimBorderCache(needed);
    rebuildDetailedCountries(entries);
  })().catch(error=>{
    if(signal.aborted)return;
    job.abort();
    trimBorderCache(new Set(displayedBorders.split(",")));
    console.warn("detailed borders",error);
    detailedBordersTimer=setTimeout(scheduleDetailedBorders,15000);
  }).finally(()=>{
    if(borderJob===job){borderJob=null;detailedBordersP=null}
  });
  return detailedBordersP;
}
