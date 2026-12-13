"use strict";
const betaWalkCache=new Map();
async function rankCitySights(city,theme,sights,signal){
  // The input is the public Wikipedia list, before any personal places are merged.
  const entries=sights.filter(p=>p.sight&&p.name.length<=120).slice(0,20);
  if(entries.length<2)return [];
  const body=JSON.stringify({city:String(city).slice(0,120),theme,names:entries.map(x=>x.name)});
  let items=betaWalkCache.get(body);
  if(!items){
    const res=await fetch(CFG.supabaseUrl+"/functions/v1/beta-walk-ai",{
      method:"POST",headers:{apikey:CFG.supabaseKey,"Content-Type":"application/json"},
      credentials:"omit",signal,body
    });
    if(!res.ok)throw Error(res.status===429?"limit":"unavailable");
    const payload=await res.json();
    items=payload.items?.filter(x=>Number.isInteger(x.id)&&entries[x.id]&&typeof x.why==="string").slice(0,4);
    if(!items?.length)throw Error("empty");
    if(betaWalkCache.size>=40)betaWalkCache.clear();
    betaWalkCache.set(body,items);
  }
  return items.map(x=>({p:entries[x.id],why:x.why}));
}
