"use strict";
const betaWalkCache=new Map();
async function rankCitySights(city,theme,sights,signal,wish=""){
  // The input is the public OSM list, before any personal places are merged.
  const entries=sights.filter(p=>p.sight&&p.name.length<=120).sort((a,b)=>Number(b.kind===theme)-Number(a.kind===theme)).slice(0,20);
  if(entries.length<2)return [];
  const body=JSON.stringify({city:String(city).slice(0,120),theme,names:entries.map(x=>x.name),...(wish?{wish:wish.slice(0,350)}:{}),...(entries.some(x=>x.category)?{categories:entries.map(x=>x.category||"attraction")}:{})});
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
  return items.map(x=>{
    const p=entries[x.id];
    // Only display facts from the map. Generated descriptions can be speculative.
    const why=p.category?walkTypes[p.category][1]+" · "+p.radius.toLocaleString("ru-RU",{maximumFractionDigits:1})+" км от центра по прямой":x.why;
    return {p,why};
  });
}
// Apply common exclusions even if the provider is unavailable. No personal text goes to the model.
function walkPreferences(wish){
  const text=wish.toLowerCase(),exclude=new Set(),prefer=new Set();
  const categories={museum:/музе|museum/i,gallery:/галере|gallery/i,park:/парк|park/i,garden:/сад|garden/i,viewpoint:/смотров|панорам|видов|viewpoint/i,castle:/замк|замок|castle/i,monument:/памятник|monument/i};
  for(const [key,re] of Object.entries(categories)){
    const match=re.exec(text);
    if(!match)continue;
    const before=text.slice(0,match.index).split(/[,.!?;]| но | а /).pop();
    if(/(?:без|кроме|исключ|не хочу|не люблю|не надо|избега|не интерес|никаких|no |without )/.test(before))exclude.add(key);
    else prefer.add(key);
  }
  const types=p=>p.category?[p.category]:Object.keys(categories).filter(k=>categories[k].test([p.name,...(p.tags||[])].join(" ")));
  return {allowed:p=>!types(p).some(k=>exclude.has(k)),liked:p=>types(p).some(k=>prefer.has(k))};
}
