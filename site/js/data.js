"use strict";
/* ---------- loading ---------- */
let admPromise=null;
function ensureAdm(){
  if(S.adm) return Promise.resolve();
  if(!admPromise) admPromise=getData("admin1").then(t=>{S.admTopo=t;
    if(!S.contested?.length){S.adm=Object.values(t.objects).flatMap(o=>topojson.feature(t,o).features);return}
    // a region split by the front line ("…-XU" is the occupied part) is one region again once both parts have one owner
    const groups=new Map();
    for(const o of Object.values(t.objects))for(const g of o.geometries){const c=d3.geoCentroid(topojson.feature(t,g)),k=viewK(g.properties.k,c[0],c[1]);
      const key=k+"|"+String(g.properties.id).replace(/-XU$/,"");(groups.get(key)||groups.set(key,[]).get(key)).push({g,k})}
    S.adm=[];const rn=S.wv?.regionNames?.[S.view?.id]||{};
    for(const gs of groups.values()){const main=gs.find(x=>!/-XU$/.test(x.g.properties.id))||gs[0],props={...main.g.properties,k:main.k},nm=rn[String(props.id).replace(/-XU$/,"")];if(nm)props.ru=nm;
      S.adm.push(gs.length>1?{type:"Feature",properties:props,geometry:topojson.merge(t,gs.map(x=>x.g))}:{...topojson.feature(t,main.g),properties:props})}
  }).catch(()=>{});
  return admPromise;
}
