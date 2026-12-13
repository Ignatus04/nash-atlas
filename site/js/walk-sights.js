"use strict";
// Keep public suggestions separate from the user's saved places.
const sightCache=new Map();
function sightCandidates(pages,lang,c){
  const found=[];
  for(const page of pages){
    const point=page.coordinates?.[0],name=page.title,desc=page.description||"";
    if(!name||!point||!Number.isInteger(page.pageid)||!Number.isFinite(point.lat)||!Number.isFinite(point.lon))continue;
    const label=name+" "+desc;
    if(/разрушен|снесён|утрачен|несохранивш|бывш(?:ий|ая) монастыр|станция метро|demolished|destroyed|disambiguation|railway station|metro station|former church|battle of|операция|футбольный клуб/i.test(label))continue;
    const kind=["culture","history","nature"].find(k=>walkThemes[k][1].test(label));
    if(!kind&&!/монумент|памятник|фонтан|достопримечательност|монастыр|базилик|мечет|monument|fountain|landmark|abbey|basilica|mosque/i.test(label))continue;
    const radius=distKm(c[2],c[3],point.lat,point.lon);
    if(!(radius<=5))continue;
    found.push({name,lat:point.lat,lng:point.lon,tags:[desc],sight:'https://'+lang+'.wikipedia.org/?curid='+page.pageid,kind:kind||'history',radius});
  }
  return found.sort((a,b)=>a.radius-b.radius);
}
async function citySights(c,signal){
  const key=c[2]+"|"+c[3];
  if(sightCache.has(key))return sightCache.get(key);
  const hits=[];
  let success=false;
  for(const lang of ["ru","en"]){
    if(signal.aborted)return [];
    const controller=new AbortController(),cancel=()=>controller.abort();
    signal.addEventListener("abort",cancel,{once:true});
    const timer=setTimeout(cancel,6500);
    try{
      const params=new URLSearchParams({action:"query",format:"json",formatversion:"2",origin:"*",generator:"geosearch",ggscoord:key,ggsradius:"5000",ggslimit:"50",prop:"coordinates|description",colimit:"50"});
      const res=await fetch("https://"+lang+".wikipedia.org/w/api.php?"+params,{signal:controller.signal,credentials:"omit",referrerPolicy:"origin"});
      if(!res.ok)continue;
      const data=await res.json();
      if(data.error)continue;
      success=true;
      for(const p of sightCandidates(data.query?.pages||[],lang,c)){
        if(!hits.some(q=>distKm(p.lat,p.lng,q.lat,q.lng)<.065))hits.push(p);
      }
      if(hits.length>=8)break;
    }catch{if(signal.aborted)return []}
    finally{clearTimeout(timer);signal.removeEventListener("abort",cancel)}
  }
  if(!success)throw Error("Wikipedia unavailable");
  if(hits.length){
    if(sightCache.size>=25)sightCache.delete(sightCache.keys().next().value);
    sightCache.set(key,hits);
  }
  return hits;
}
function sightLink(p){
  return p.sight?`<a href="${esc(p.sight)}" target="_blank" rel="noopener noreferrer">Wikipedia ↗</a>`:"";
}
