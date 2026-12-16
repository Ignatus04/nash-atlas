"use strict";
function walkSource(url){
  try{
    const u=new URL(url);
    if(u.protocol!=="https:")return "";
    if(u.hostname==="maps.app.goo.gl"||(/^(www\.|maps\.)?google\.com$/.test(u.hostname)&&u.pathname.startsWith("/maps")))return "Google Карты";
    if(/^(www\.)?yandex\.(ru|com|by|kz)$/.test(u.hostname)&&u.pathname.startsWith("/maps"))return "Яндекс Карты";
  }catch{}
  return "";
}
function sightLink(p){
  const url=p.sight||p.url,source=walkSource(url);
  return source?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${source} ↗</a>`:"";
}
function mapSearchLinks(c,topic){
  const query=encodeURIComponent(topic+" "+c[0]);
  return `<div class="trip-links"><a class="btn small" href="https://www.google.com/maps/search/?api=1&query=${query}" target="_blank" rel="noopener noreferrer">${mapPinIcon("google")}Google</a><a class="btn small" href="https://yandex.ru/maps/?text=${query}&amp;ll=${+c[3]}%2C${+c[2]}&amp;z=13" target="_blank" rel="noopener noreferrer">${mapPinIcon("yandex")}Яндекс</a></div>`;
}
function walkBatches(saved){
  const lists=new Map();
  for(const p of saved)if(p.list){if(!lists.has(p.list))lists.set(p.list,[]);lists.get(p.list).push(p)}
  return [["Все мои",saved],["Хочу",saved.filter(p=>p.status==="want")],...["Google Карты","Яндекс Карты"].map(label=>[label,saved.filter(p=>walkSource(p.url)===label)]),...lists].filter(([,items],i)=>items.length&&(!i||items.length<saved.length));
}
// Only accept Places UI Kit results with both quality signals. No Places API fallback.
function sightCandidates(places,c,kind){
  const result=[];
  for(const p of places){
    const lat=p.location?.lat(),lng=p.location?.lng(),name=p.displayName;
    if(!name||!p.id||!Number.isFinite(lat)||!Number.isFinite(lng)||!Number.isFinite(p.rating)||p.rating<4.5||p.rating>5||!Number.isInteger(p.userRatingCount)||p.userRatingCount<100)continue;
    const radius=distKm(c[2],c[3],lat,lng);
    if(radius>10)continue;
    const sight="https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(name)+"&query_place_id="+encodeURIComponent(p.id);
    const quality=(p.rating*p.userRatingCount+450)/(p.userRatingCount+100);
    result.push({googleId:p.id,lat,lng,name,sight,kind,radius,quality,rating:p.rating,votes:p.userRatingCount,tags:[]});
  }
  const unique=[];
  for(const p of result.sort((a,b)=>b.quality-a.quality||a.radius-b.radius)){
    if(!unique.some(q=>q.sight===p.sight||distKm(q.lat,q.lng,p.lat,p.lng)<.035))unique.push(p);
  }
  return unique;
}
let walkMapsReady;
async function citySights(c,kind,query,host,key,signal){
  if(!walkMapsReady)walkMapsReady=new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="https://maps.googleapis.com/maps/api/js?language=ru&v=weekly&key="+encodeURIComponent(key);
    script.onload=()=>window.google?.maps?.importLibrary?resolve(window.google.maps.importLibrary("places")):reject(Error("Maps unavailable"));
    script.onerror=()=>reject(Error("Maps unavailable"));
    document.head.append(script);
  }).catch(e=>{walkMapsReady=null;throw e});
  await Promise.race([walkMapsReady,new Promise((_,reject)=>signal.addEventListener("abort",()=>reject(Error("timeout")),{once:true}))]);
  if(signal.aborted)return [];
  const widget=document.createElement("gmp-place-search");
  const request=document.createElement("gmp-place-text-search-request");
  request.textQuery=query+" "+c[0];
  request.minRating=4.5;
  request.locationBias={center:{lat:+c[2],lng:+c[3]},radius:4000};
  widget.append(request);
  return new Promise((resolve,reject)=>{
    const fail=()=>{widget.remove();reject(Error("Search unavailable"))};
    signal.addEventListener("abort",fail,{once:true});
    widget.addEventListener("gmp-error",fail,{once:true});
    widget.addEventListener("gmp-load",()=>{
      signal.removeEventListener("abort",fail);
      try{resolve(sightCandidates(widget.places,c,kind))}catch{fail()}
    },{once:true});
    host.replaceChildren(widget);
  });
}
