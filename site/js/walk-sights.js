"use strict";
const sightCache=new Map();
const walkTypes={museum:["culture","Музей"],gallery:["culture","Галерея"],attraction:["history","Достопримечательность"],viewpoint:["nature","Смотровая площадка"],castle:["history","Замок"],fort:["history","Форт"],palace:["history","Дворец"],monument:["history","Памятник"],park:["nature","Парк"],garden:["nature","Сад"]};
function sightCandidates(elements,c){
  const found=[];
  for(const e of elements){
    const t=e.tags||{},point=e.center||e,name=t["name:ru"]||t.name;
    const category=[t.historic,t.leisure,t.tourism].find(k=>Object.hasOwn(walkTypes,k));
    if(!category||!name||!Number.isSafeInteger(e.id)||!["node","way","relation"].includes(e.type)||
       !Number.isFinite(point.lat)||!Number.isFinite(point.lon)||["private","no"].includes(t.access)||t.disused==="yes")continue;
    const [kind,label]=walkTypes[category],radius=distKm(c[2],c[3],point.lat,point.lon);
    if(radius>5)continue;
    found.push({name,lat:point.lat,lng:point.lon,tags:[label],sight:'https://www.openstreetmap.org/'+e.type+'/'+e.id,kind,category,radius,
      hours:t.opening_hours||"",priority:(t.wikidata?2:0)+(t.website?1:0)+(t["name:ru"]?1:0)-radius*.45});
  }
  const unique=[];
  for(const p of found.sort((a,b)=>b.priority-a.priority)){
    if(!unique.some(q=>distKm(p.lat,p.lng,q.lat,q.lng)<(p.name===q.name ? .25:.035)))unique.push(p);
  }
  return unique;
}
async function citySights(c,signal){
  const lat=Number(c[2]),lng=Number(c[3]),dy=.032,dx=dy/Math.max(.12,Math.cos(lat*Math.PI/180));
  const box=[lat-dy,lng-dx,lat+dy,lng+dx].map(v=>v.toFixed(4)).join(",");
  const hit=sightCache.get(box);
  if(hit&&hit.until>Date.now())return hit.places.map(x=>({...x}));
  const query='[out:json][timeout:8][bbox:'+box+'];(nwr[tourism~"^(museum|gallery|attraction|viewpoint)$"][name];nwr[historic~"^(castle|fort|palace|monument)$"][name];nwr[leisure~"^(garden|park)$"][name];);out center 400;';
  for(const host of ["overpass.openstreetmap.fr","overpass-api.de"]){
    if(signal.aborted)return [];
    const controller=new AbortController(),cancel=()=>controller.abort();
    signal.addEventListener("abort",cancel,{once:true});
    const timer=setTimeout(cancel,9500);
    try{
      const res=await fetch("https://"+host+"/api/interpreter?"+new URLSearchParams({data:query}),{signal:controller.signal,credentials:"omit",referrerPolicy:"origin"});
      if(!res.ok)continue;
      const data=await res.json();
      if(!Array.isArray(data.elements)||data.remark)continue;
      const places=sightCandidates(data.elements,c);
      if(sightCache.size>=25)sightCache.clear();
      sightCache.set(box,{places,until:Date.now()+3600000});
      return places.map(x=>({...x}));
    }catch{if(signal.aborted)return []}
    finally{clearTimeout(timer);signal.removeEventListener("abort",cancel)}
  }
  throw Error("OSM unavailable");
}
function sightLink(p){
  return p.sight?`<a href="${esc(p.sight)}" target="_blank" rel="noopener noreferrer">OSM ↗</a>`:"";
}
