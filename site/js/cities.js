"use strict";
let allCitiesP, cityMapReadyResolve;
const cityMapReady=new Promise(resolve=>{cityMapReadyResolve=resolve});
const countryCitiesP=new Map(), cityCountriesReady=new Set();
function mergeCityRows(rows){
  const rowKey=c=>cityKey(c)+"|"+c[2]+"|"+c[3];
  const indexed=new Map(S.cities.map(c=>[rowKey(c),c]));
  for(const raw of rows){const c=raw.slice(),k=viewK(c[4],c[3],c[2]);if(k!==c[4]){c.k0=c[4];c[4]=k;c[9]=k==="UA"?(S.wv?.cityUk?.[c[1]]||c[9]||""):""}indexed.set(rowKey(c),c)}
  S.cities=[...indexed.values()].sort((a,b)=>(b[6]||0)-(a[6]||0));
  S.citiesByIso=d3.group(S.cities,c=>c[4]);S.cityIdx=new Map(S.cities.map(c=>[cityKey(c),c]));
  _pc.clear();scheduleOverlay();
}
function ensureAllCities(){
  if(!S.cityMapReady)return cityMapReady.then(ensureAllCities);
  if(S.allCitiesReady)return Promise.resolve();
  if(!allCitiesP)allCitiesP=getData("cities").then(rows=>{mergeCityRows(rows);S.allCitiesReady=true}).catch(e=>{allCitiesP=null;throw e});
  return allCitiesP;
}
function ensureCountryCities(k){
  if(!S.cityMapReady)return cityMapReady.then(()=>ensureCountryCities(k));
  if(!window.ATLAS_VER||S.allCitiesReady||cityCountriesReady.has(k))return Promise.resolve();
  if(!countryCitiesP.has(k)){
    const keys=new Set([k]);
    for(const [source,owner] of S.absorbed||[])if(owner===k)keys.add(source);
    for(const part of S.contested||[])if(part.ow===k){const p=part.f.properties;keys.add(p.k[0]==="~"?p.host:p.k)}
    const names=[...keys].map(x=>"cities/"+x).filter(n=>window.ATLAS_ASSETS?.["data/"+n+".json"]);
    const pending=Promise.all(names.map(getData)).then(groups=>{for(const rows of groups)mergeCityRows(rows);cityCountriesReady.add(k)}).catch(e=>{countryCitiesP.delete(k);throw e});
    countryCitiesP.set(k,pending);
  }
  return countryCitiesP.get(k);
}
function prepareCitySearch(){
  if(!window.ATLAS_VER||S.allCitiesReady)return;
  ensureAllCities().then(()=>{if(document.activeElement===$("#q")){resArr=searchAll($("#q").value);resSel=-1;renderResults()}if(document.activeElement===$("#cfq"))$("#cfq").dispatchEvent(new Event("input"))}).catch(e=>console.warn("cities",e));
}
let selectionRequest=0;
