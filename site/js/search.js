"use strict";
/* ---------- search ---------- */
/* ---------- search: names, places, notes and smart filters in one box ---------- */
const nz=t=>(t||"").toLowerCase().replace(/ё/g,"е").replace(/й/g,"\u0001").normalize("NFKD").replace(/[̀-ͯ]/g,"").replace(/\u0001/g,"й").replace(/[«»"'’().,!?:;·—–-]+/g," ").replace(/\s+/g," ").trim();
// typed with the wrong keyboard layout: "nfbkfyl" → "таиланд" and back
const EN="qwertyuiop[]asdfghjkl;'zxcvbnm,.`", RU="йцукенгшщзхъфывапролджэячсмитьбюё";
const swapLayout=t=>[...t].map(ch=>{const i=EN.indexOf(ch);if(i>=0)return RU[i];const j=RU.indexOf(ch);return j>=0?EN[j]:ch}).join("");
function lev(a,b,max){if(Math.abs(a.length-b.length)>max)return max+1;let prev=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){const cur=[i];let best=i;for(let j=1;j<=b.length;j++){cur[j]=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])cur[j]=Math.min(cur[j],prev[j-2]+1);best=Math.min(best,cur[j])}if(best>max)return max+1;prev=cur}return prev[b.length]}
// 0 — starts with, 1 — a word starts with, 2 — contains, 3 — close spelling; null — no match
function matchScore(q,keys){let best=null;for(const k of keys){if(!k)continue;let sc=null;
  if(k.startsWith(q))sc=0;else if(k.includes(" "+q))sc=1;else if(q.length>=3&&k.includes(q))sc=2;
  else if(q.length>=5){const w=k.split(" ");for(const x of w.length>1?[k,...w]:[k]){const part=x.slice(0,Math.max(q.length,Math.min(x.length,q.length+1)));const d=lev(q,part,q.length>=7?2:1);if(d<=(q.length>=7?2:1)){sc=3;break}}}
  if(sc!=null&&(best==null||sc<best))best=sc;if(best===0)break}return best}

const ALIAS={US:["сша","америка","штаты"],GB:["британия","англия","великобритания","uk","шотландия"],AE:["оаэ","эмираты","дубай"],KR:["корея","южная корея"],KP:["кндр","северная корея"],CN:["кнр"],CZ:["чехия"],NL:["голландия"],TR:["турция","тюркие"],BY:["белоруссия","беларусь","рб"],RU:["россия","рф"],XU:["крым","донбасс","днр","лнр"],MM:["бирма"],CI:["кот д ивуар"],TW:["тайвань","китайская республика"],CD:["конго заир","др конго"],XK:["косово"],XN:["северный кипр","трск"],XT:["пмр"],LK:["шри ланка","цейлон"],MK:["македония"],SZ:["свазиленд"],CV:["кабо верде"],TL:["тимор"],VA:["ватикан"]};
const AREA_WORDS=[["европ",["europe"]],["африк",["africa"]],["азия",["southasia","eastasia","sea","rusca"]],["азии",["southasia","eastasia","sea","rusca"]],["юго восточн",["sea"]],["восточная азия",["eastasia"]],["южная азия",["southasia"]],["ближний восток",["mideast"]],["кавказ",["mideast"]],["средняя азия",["rusca"]],["центральная азия",["rusca"]],["океани",["oceania"]],["латинск",["camerica","samerica"]],["южная америк",["samerica"]],["северная америк",["namerica"]],["центральная америк",["camerica"]],["кариб",["camerica"]],["америк",["namerica","camerica","samerica"]]];
const ENTRY_WORDS=[["без виз",["F"]],["безвиз",["F"]],["виза не нужна",["F"]],["по прилет",["A"]],["на границе",["A"]],["электронн",["E","V"]],["e visa",["V"]],["евиз",["V"]],["онлайн",["E","V"]],["нужна виза",["R"]],["визов",["R"]],["закрыт",["X"]],["легкий въезд",["F","E","A"]],["просто въехать",["F","E","A"]]];
const SAFE_WORDS=[["безопасн",[1]],["спокойн",[1]],["осторожн",[2]],["опасн",[3,4]],["не ехать",[4]],["воюет",[4]],["война",[4]]];
const STATUS_WORDS=[["хотим",["want"]],["хочу",["want"]],["были",["been"]],["был",["been"]]];
let SIX=null;
const SYN={пляж:["beach","playa","praia","plage","plaj","strand","spiaggia"],музей:["museum","muzesi","musee","museo"],храм:["temple","wat","church","pagoda"],водопад:["waterfall","falls","selale"],озеро:["lake","lago","golu","gol"],гора:["mount","mountain","dag","peak"],парк:["park","parque"],рынок:["market","bazaar","bazar","mercado","pazar"],кофе:["coffee","cafe","kahve"],кафе:["cafe","coffee"],замок:["castle","kale","castillo","schloss"],собор:["cathedral","catedral"],мечеть:["mosque","camii","masjid"],остров:["island","isla","koh","ada"],пещера:["cave","cueva","magara"],каньон:["canyon","kanyon"],вулкан:["volcano","volcan"],дворец:["palace","palacio","saray"],монастырь:["monastery","monastir"],мост:["bridge","kopru","puente"],ресторан:["restaurant"],бар:["bar","pub"],смотровая:["viewpoint","mirador"],крепость:["fortress","fort","kalesi"],сад:["garden","bahce"],пустыня:["desert"],заповедник:["reserve","national park"]};
const synOf=t=>{const out=[t];for(const [k,v] of Object.entries(SYN))if(t.startsWith(k.slice(0,Math.max(4,k.length-1)))||k.startsWith(t)&&t.length>=4)out.push(k,...v);return [...new Set(out)]};
const L3={eng:"en",spa:"es",fra:"fr",por:"pt",ara:"ar",rus:"ru",deu:"de",ita:"it",zho:"zh",jpn:"ja",kor:"ko",tur:"tr",fas:"fa",hin:"hi",ben:"bn",urd:"ur",msa:"ms",ind:"id",tha:"th",vie:"vi",nld:"nl",swe:"sv",nor:"no",nob:"nb",nno:"nn",dan:"da",fin:"fi",pol:"pl",ces:"cs",slk:"sk",hun:"hu",ron:"ro",bul:"bg",srp:"sr",hrv:"hr",bos:"bs",slv:"sl",ell:"el",heb:"he",kat:"ka",hye:"hy",aze:"az",kaz:"kk",uzb:"uz",kir:"ky",tgk:"tg",tuk:"tk",mon:"mn",ukr:"uk",bel:"be",lit:"lt",lav:"lv",est:"et",sqi:"sq",mkd:"mk",swa:"sw",amh:"am",khm:"km",lao:"lo",mya:"my",nep:"ne",sin:"si",tam:"ta",fil:"fil",tgl:"tl",mlt:"mt",isl:"is",gle:"ga",cym:"cy",cat:"ca",eus:"eu",glg:"gl",lat:"la",afr:"af",zul:"zu",xho:"xh",som:"so",hat:"ht",mlg:"mg",kin:"rw",run:"rn",prs:"fa",pus:"ps",kur:"ku",abk:"ab",oss:"os",ltz:"lb",smo:"sm",ton:"to",fij:"fj",mri:"mi",dzo:"dz",div:"dv",tir:"ti"};
const langRu=c=>{try{const n=dnLang&&dnLang.of(L3[c]||c);return n&&n!==c&&n!==L3[c]?n:""}catch(e){return ""}};
function buildSearch(){
  const C=[];
  for(const f of S.countries){const p=f.properties,m=S.meta[p.k]||{};
    C.push({k:p.k,keys:[nz(p.ru),nz(p.en),...(ALIAS[p.k]||[]).map(nz),nz((m.cap||[])[0])].filter(Boolean),
      cur:(m.cur||[]).map(c=>nz((dnCur&&dnCur.of(c))||c)+" "+nz(c)).join(" "),lang:(m.lang||[]).map(l=>nz(langRu(l[0]))+" "+nz(l[1])).join(" ")})}
  const tags=new Map();for(const p of S.places.values())for(const t of p.tags||[]){const n=nz(t);if(n.length>1)tags.set(n,(tags.get(n)||0)+1)}
  const curNouns=new Set();for(const f of S.countries)for(const c of (S.meta[f.properties.k]?.cur||[])){const n=nz((dnCur&&dnCur.of(c))||"").split(" ");if(n.length&&n[0])curNouns.add(n.length>1&&/(ий|ый|ой|ая|ское)$/.test(n[0])?n[n.length-1]:n[0])}
  SIX={C,tags,curWords:[...curNouns].filter(w=>w.length>=3),langWords:[...new Set(C.flatMap(c=>c.lang.split(" ")).filter(w=>w.length>3))]};
}
// pull the "smart" words out of the query; what's left is searched as names
function parseQuery(raw){
  let q=" "+nz(raw)+" "; const f={entry:null,safe:null,areas:null,status:null,cur:null,lang:null,tags:[],countries:null,ours:false};
  const take=(list,cb)=>{for(const [w,v] of list){const re=new RegExp(" "+w.replace(/ /g," ")+"\\S*","g");if(re.test(q)){q=q.replace(re," ");cb(v,w)}}};
  take(ENTRY_WORDS,v=>f.entry=[...(f.entry||[]),...v]);
  take(SAFE_WORDS,v=>f.safe=[...(f.safe||[]),...v]);
  take(STATUS_WORDS,v=>f.status=[...(f.status||[]),...v]);
  take(AREA_WORDS,v=>f.areas=[...(f.areas||[]),...v]);
  if(/ (наши|мои|с местами) /.test(q)){f.ours=true;q=q.replace(/ (наши|мои|с местами) /," ")}
  // currency / language words: "евро", "доллар", "испанский"
  const words=q.trim().split(" ").filter(Boolean), rest=[];
  for(const w of words){
    const stem=w.length>5?w.slice(0,w.length-2):w;
    if(w.length>=3&&SIX.curWords.some(c=>c===w||(w.length>=4&&c.startsWith(stem)))&&!SIX.C.some(c=>c.keys.some(k=>k.startsWith(w)))){f.cur=stem;continue}
    if(w.length>=5&&SIX.langWords.some(c=>c.startsWith(w.slice(0,w.length-2)))&&/(ск|ий|ая|ом|ски)$/.test(w)){f.lang=w.slice(0,w.length-2);continue}
    if(w.length>=3&&[...SIX.tags.keys()].some(t=>t===w||t.startsWith(w))&&!SIX.C.some(c=>c.keys.some(k=>k.startsWith(w)))){f.tags.push(w);continue}
    rest.push(w)}
  // a country named next to place words ("пляж таиланд", "хотим турция") narrows the places
  let restQ=rest.join(" ");
  if(restQ&&(f.status||f.tags.length)){const hit=SIX.C.filter(c=>matchScore(restQ,c.keys)!=null&&matchScore(restQ,c.keys)<=1);if(hit.length){f.countries=new Set(hit.map(c=>c.k));return {f,rest:""}}}
  if(rest.length>=2){
    for(const w of rest){if(w.length<4)continue;const hit=SIX.C.filter(c=>c.keys.some(k=>k===w||k.startsWith(w)&&w.length>=5||(k.split(" ").includes(w))));
      if(hit.length&&hit.length<=3){f.countries=new Set(hit.map(c=>c.k));f.text=rest.filter(x=>x!==w).join(" ");return {f,rest:f.text}}}}
  return {f,rest:restQ};
}
function facetsActive(f){return !!(f.entry||f.safe||f.areas||f.status||f.cur||f.lang||f.tags.length||f.ours||f.countries)}
function filterCountries(f){
  if(!(f.entry||f.safe||f.areas||f.cur||f.lang||f.ours)) return null;
  const withPlaces=f.ours?new Set([...S.places.values()].map(p=>p.k)):null;
  return SIX.C.filter(c=>{
    if(f.entry&&!f.entry.includes(legendCode(codeFor(c.k)))) return false;
    if(f.safe&&!f.safe.includes(safeOf(c.k)?.l)) return false;
    if(f.areas&&!f.areas.includes(areaOf(c.k))) return false;
    if(f.cur&&!c.cur.includes(f.cur)) return false;
    if(f.lang&&!c.lang.includes(f.lang)) return false;
    if(withPlaces&&!withPlaces.has(c.k)) return false;
    return !!S.meta[c.k];
  }).map(c=>c.k);
}
function filterPlaces(f,ks){
  if(!(f.status||f.tags.length||f.countries||(ks&&(f.ours||f.status||f.tags.length)))) return null;
  const kset=f.countries||(ks?new Set(ks):null);
  return [...S.places.values()].filter(p=>{
    if(f.status&&!f.status.includes(p.status)) return false;
    if(f.text){const ts=synOf(f.text);if(!ts.some(t=>nz(p.name).includes(t)||nz(p.note).includes(t)||nz(p.city).includes(t)||(p.tags||[]).some(x=>nz(x).startsWith(t))))return false}
    if(f.tags.length&&!f.tags.every(t=>(p.tags||[]).some(x=>nz(x).startsWith(t))||nz(p.note).includes(t)||nz(p.why).includes(t))) return false;
    if(kset&&!kset.has(p.k)) return false;
    return true});
}
function facetLabel(f){const parts=[];
  if(f.entry)parts.push([...new Set(f.entry.map(c=>c==="E"||c==="V"?"электронная виза или разрешение":ST[c]?.label.toLowerCase()))].join(" / "));
  if(f.safe)parts.push(f.safe.map(l=>SAFE[l].label.toLowerCase()).join(" / "));
  if(f.status)parts.push(f.status.map(x=>pinOf(x).label.toLowerCase()).join(" / "));
  if(f.tags.length)parts.push("«"+f.tags.join(", ")+"»");
  if(f.areas)parts.push(AREAS.filter(a=>f.areas.includes(a.id)).map(a=>a.name).join(", "));
  if(f.cur)parts.push("валюта: "+f.cur+"…");
  if(f.lang)parts.push("язык: "+f.lang+"…");
  if(f.text)parts.unshift("«"+f.text+"»");
  if(f.countries)parts.push((f.text?"в: ":"")+[...f.countries].map(k=>S.cByK.get(k)?.properties.ru).join(", "));
  if(f.ours)parts.push("где есть наши места");
  const s=parts.join(" · ");return s.charAt(0).toUpperCase()+s.slice(1)}

function searchAll(raw){
  if(!SIX) buildSearch();
  const q0=nz(raw); if(q0.length<2) return suggestions();
  const {f,rest}=parseQuery(raw); const out=[];
  if(facetsActive(f)){
    const ks=filterCountries(f), pl=filterPlaces(f,ks);
    const n=(pl?pl.length:ks?.length)||0;
    out.push({g:"Показать на карте",t:facetLabel(f),s:pl?`${n} ${ruPlural(n,"место","места","мест")}`:`${n} ${ruPlural(n,"страна","страны","стран")}`,ic:"filter",sel:{type:"filter",q:raw.trim(),label:facetLabel(f),ks,ids:pl?pl.map(p=>p.id):null},sc:-1});
  }
  const q=rest; if(q.length>=2){
    const qs=[q]; const sw=swapLayout(q); if(sw!==q&&/[a-z]/.test(q)!==/[a-z]/.test(sw)) qs.push(sw);
    const best=(keys)=>{let b=null;qs.forEach((x,i)=>{const sc=matchScore(x,keys);if(sc!=null){const v=sc+(i?0.5:0);if(b==null||v<b)b=v}});return b};
    for(const c of SIX.C){if(f.countries&&f.text)break;const sc=best(c.keys);if(sc!=null)out.push({g:"Страны",t:S.cByK.get(c.k).properties.ru,k:c.k,ic:"country",s:countryHint(c.k),sel:{type:"country",k:c.k},sc:sc})}
    const syn=synOf(q).slice(1);
    let n=0;for(const p of S.places.values()){if(f.countries&&!f.countries.has(p.k))continue;let sc=best([nz(p.name),nz(p.city)]);if(sc==null&&syn.length&&syn.some(t=>nz(p.name).includes(t)))sc=1.8;const note=sc==null&&q.length>=3&&(nz(p.note).includes(q)||(p.tags||[]).some(t=>nz(t).startsWith(q)))?2.5:null;const v=sc??note;
      if(v!=null){out.push({g:"Наши места",t:p.name,k:p.k,ic:"place",st:p.status,zone:placeZone(p),s:[p.city||S.cByK.get(p.k)?.properties.ru,p.list?"«"+p.list+"»":"",note!=null&&sc==null?"в заметке или метках":""].filter(Boolean).join(" · "),sel:{type:"place",id:p.id},sc:v+0.2});if(++n>40)break}}
    n=0;for(const c of S.cities){if(f.countries&&!f.countries.has(c[4]))continue;const sc=best([nz(c[0]),nz(c[1]),nz(c[9])]);if(sc!=null){out.push({g:"Города",t:c[0],k:c[4],ic:"city",s:[c[9]&&c[9]!==c[0]?c[9]:"",S.cByK.get(c[4])?.properties.ru].filter(Boolean).join(" · "),sel:{type:"city",key:cityKey(c)},sc:sc+0.4-(c[8]?0.2:0)-Math.min(c[6]||0,2e7)/1e8});if(++n>30)break}}
    if(S.adm){n=0;for(const a of S.adm){const p=a.properties;const sc=best([nz(p.ru),nz(p.en)]);if(sc!=null){out.push({g:"Регионы",t:p.ru||p.en,k:p.k,ic:"region",s:[ADM_T[p.t],S.cByK.get(p.k)?.properties.ru].filter(Boolean).join(" · "),zone:zoneInfo(p.id),sel:{type:"region",id:p.id},sc:sc+0.6});if(++n>20)break}}}
    for(const L of S.lists){const sc=best([nz(L.name)]);if(sc!=null){const m=placesIn(p=>p.list===L.name).length;out.push({g:"Списки из Google",t:L.name,k:L.k,ic:"list",s:`${m} ${ruPlural(m,"место","места","мест")}`,sel:{type:"list",name:L.name},sc:sc+0.3})}}
    for(const [t,m] of SIX.tags){if(matchScore(q,[t])!=null&&matchScore(q,[t])<=1)out.push({g:"Метки",t:"#"+t,ic:"tag",s:`${m} ${ruPlural(m,"место","места","мест")}`,sel:{type:"filter",q:t,label:"Метка «"+t+"»",ks:null,ids:[...S.places.values()].filter(p=>(p.tags||[]).some(x=>nz(x)===t)).map(p=>p.id)},sc:1.5})}
  }
  // grouped, best groups first, a few per group
  const G=["Показать на карте","Страны","Наши места","Города","Регионы","Списки из Google","Метки"], LIM={"Показать на карте":1,"Страны":5,"Наши места":6,"Города":5,"Регионы":4,"Списки из Google":3,"Метки":3};
  const by={};out.sort((a,b)=>a.sc-b.sc).forEach(x=>{(by[x.g]=by[x.g]||[]).push(x)});
  const order=G.filter(g=>by[g]).sort((a,b)=>(a==="Показать на карте"?-9:by[a][0].sc)-(b==="Показать на карте"?-9:by[b][0].sc));
  const res=[];order.forEach(g=>by[g].slice(0,LIM[g]).forEach(x=>res.push(x)));
  // any place in the world: a search on OpenStreetMap, only when asked (Nominatim allows no search-as-you-type)
  const wq=rest.trim();
  if(wq.length>=3){const w=WORLD.get(nz(wq));
    if(w&&w!=="wait"&&w.length) w.forEach(x=>res.push(x));
    else res.push({g:"В мире",t:w==="wait"?"Ищу…":w?`Ничего не нашлось на карте мира`:`Найти «${wq}» на карте мира`,s:w?"":"музеи, пляжи, парки, улицы, кафе",ic:"globe",world:wq,sc:50});}
  if(!res.length) res.push({g:"",t:"Ничего не нашлось",s:"попробуй «без визы европа», «пляж таиланд», «хотим», «безопасно»",ic:"none",sel:null,sc:9});
  return res;
}
// search results from OpenStreetMap (Nominatim), kept for the session: query → items | "wait"
const WORLD=new Map();
const OSM_T={museum:"музей",gallery:"галерея",attraction:"достопримечательность",viewpoint:"смотровая площадка",artwork:"арт-объект",zoo:"зоопарк",theme_park:"парк развлечений",aquarium:"океанариум",
  beach:"пляж",peak:"вершина",volcano:"вулкан",waterfall:"водопад",cave_entrance:"пещера",bay:"залив",island:"остров",islet:"остров",lake:"озеро",water:"водоём",spring:"источник",glacier:"ледник",cape:"мыс",
  castle:"замок",fort:"крепость",ruins:"руины",monument:"памятник",memorial:"мемориал",archaeological_site:"раскопки",palace:"дворец",place_of_worship:"храм",church:"церковь",cathedral:"собор",mosque:"мечеть",temple:"храм",monastery:"монастырь",
  park:"парк",garden:"сад",nature_reserve:"заповедник",national_park:"национальный парк",protected_area:"охраняемая территория",square:"площадь",pedestrian:"пешеходная улица",
  restaurant:"ресторан",cafe:"кафе",bar:"бар",pub:"паб",fast_food:"фастфуд",hotel:"отель",hostel:"хостел",guest_house:"гостевой дом",camp_site:"кемпинг",
  city:"город",town:"город",village:"посёлок",hamlet:"деревня",suburb:"район",neighbourhood:"квартал",
  aerodrome:"аэропорт",station:"станция",ski:"горнолыжный курорт",winter_sports:"горнолыжный курорт",stadium:"стадион",theatre:"театр",marketplace:"рынок",mall:"торговый центр",university:"университет",bridge:"мост",lighthouse:"маяк",tower:"башня"};
async function worldSearch(q){const key=nz(q);if(WORLD.get(key)&&WORLD.get(key)!=="wait")return;WORLD.set(key,"wait");
  // famous places first from Russian Wikipedia (it knows «Эрмитаж» is the museum), then anything else from OpenStreetMap
  const wiki=(async()=>{const out=[];try{const r=await fetch(`https://ru.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=8&prop=coordinates|description&coprimary=primary&format=json&formatversion=2&origin=*`);
    if(r.ok){const j=await r.json();for(const p of (j.query?.pages||[]).sort((a,b)=>a.index-b.index)){const c=p.coordinates?.[0];if(!c||c.globe&&c.globe!=="earth")continue;
      const pm=p.title.match(/^(.*?)\s*\(([^)]*)\)$/);const name=!pm?p.title:/^(пляж|озеро|гора|остров|вулкан|водопад|парк|музей|залив|мыс|пещера|храм|собор|монастырь)$/i.test(pm[2])?pm[2][0].toUpperCase()+pm[2].slice(1)+" "+pm[1]:pm[1];const k=countryOf(c.lat,c.lon);const d=String(p.description||"").replace(/\s+/g," ");
      out.push({g:"В мире",t:name,k,ic:k?"city":"globe",s:[d.length>70?d.slice(0,68)+"…":d,k&&!d.includes(S.cByK.get(k)?.properties.ru||"@@")?S.cByK.get(k)?.properties.ru:""].filter(Boolean).join(" · "),wsel:{src:"wiki",s:d,where:S.cByK.get(k)?.properties.ru||"",name,lat:c.lat,lng:c.lon,k,type:/город|посёлок|село|остров|озеро|район|провинц|област|национальный парк/i.test(d)?"city":""},sc:51});if(out.length>=4)break}}}catch(e){}return out})();
  const osm=(async()=>{const out=[];try{const r=await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=8&accept-language=ru&q=${encodeURIComponent(q)}`);
    if(r.ok){const j=await r.json();
      for(const x of j){const lat=+x.lat,lng=+x.lon;if(!isFinite(lat)||!isFinite(lng))continue;
        const a=x.address||{},name=x.name||String(x.display_name||"").split(",")[0];if(!name)continue;
        const where=a.city||a.town||a.village||a.municipality||a.county||a.state||"";const k=countryOf(lat,lng);
        out.push({g:"В мире",t:name,k,ic:k?"city":"globe",s:[OSM_T[x.type]||OSM_T[x.addresstype]||"",where!==name?where:"",a.country||""].filter(Boolean).join(" · "),wsel:{src:"osm",s:[OSM_T[x.type]||OSM_T[x.addresstype]||"",where!==name?where:"",a.country||""].filter(Boolean).join(" · "),where:[where!==name?where:"",a.country||""].filter(Boolean).join(", "),name,lat,lng,k,type:x.type},sc:52})}}}catch(e){}return out})();
  const [w,o]=await Promise.all([wiki,osm]);const items=[];
  const near=(x,y)=>Math.abs(x.wsel.lat-y.wsel.lat)<0.004&&Math.abs(x.wsel.lng-y.wsel.lng)<0.006;
  for(const x of [...w,...o]){if(items.some(y=>near(x,y)&&(nz(y.t).includes(nz(x.t))||nz(x.t).includes(nz(y.t)))))continue;items.push(x);if(items.length>=8)break}
  WORLD.set(key,items);
  if(nz(parseQuery($("#q").value).rest.trim())===key&&document.activeElement===$("#q")){resArr=searchAll($("#q").value);resSel=resArr.findIndex(x=>x.wsel);renderResults()}}
// a place found in the world: first just show it (a pin on the map and a card), adding is a button on the card
function drawFound(){
  const g=gWarn.selectAll("g.found").data(S.found?[S.found]:[],d=>d.lat+","+d.lng).join(en=>{const g=en.append("g").attr("class","found");
    g.append("path").attr("d","M0 0 C-3 -9 -12 -13 -12 -22 A12 12 0 1 1 12 -22 C12 -13 3 -9 0 0Z");g.append("circle").attr("cy",-22).attr("r",4.5);return g});
  g.each(d=>{const q=proj([d.lng,d.lat]);d.px=q[0];d.py=q[1]}).attr("transform",d=>`translate(${sx(d.px)},${T.applyY(d.py)})`)}
function showFound(w){
  if(w.k&&S.cByK.get(w.k))select({type:"country",k:w.k},false); else select({type:"home"},false);
  S.found=w; drawFound();
  const big=/^(city|town|island|lake|national_park|nature_reserve|protected_area|bay|glacier)$/.test(w.type||"");
  const tl=TILES&&tilesOk&&BASEMAPS[basemap]?.url;setTimeout(()=>zoomToPoint(w.lat,w.lng,tl?(big?600:4000):(big?30:80)),60);
  renderFound(w);
  if(MOB()&&typeof setSheet==="function")setSheet("half");
  if(typeof renderSummary==="function")renderSummary();
}
function renderFound(w){
  const cf=w.k&&S.cByK.get(w.k), near=placesIn(x=>distKm(w.lat,w.lng,x.lat,x.lng)<3);
  const ro=S.db&&!S.canWrite&&!writableMaps().length;
  $("#pbody").innerHTML=`
    ${crumbs([{t:"Весь мир",go:{type:"home"}},...(cf?[{t:cf.properties.ru,go:{type:"country",k:w.k}}]:[]),{t:w.name}])}
    <div class="p-head"><div class="flag">${S.meta[w.k]?.flag||"📍"}</div><div class="grow"><h1>${esc(w.name)}</h1><p>${esc(w.s||"")}</p></div></div>
    <section class="blk"><div class="row2">
      ${ro?"":`<button class="btn primary" id="fAdd">+ Добавить в мои места</button>`}
      <a class="btn small ghost" href="${gmapsSearch(w.name+(w.where?", "+w.where:""))}" target="_blank" rel="noopener">Открыть в Google Картах</a></div></section>
    ${cf?compareButton(w.k):""}
    ${near.length?placesBlock(near,"Наши места рядом"):""}
    <p class="src-n">Найдено в ${w.src==="wiki"?"Википедии":"OpenStreetMap"}. ${w.lat.toFixed(5)}, ${w.lng.toFixed(5)}</p>`;
  bindCrumbs();bindPlaceLinks();$("#panel").scrollTop=0;
  $("#fAdd")&&($("#fAdd").onclick=()=>addFromWorld(w));
}
function addFromWorld(w){
  openAdd(); $("#addName").value=w.name; setAddLL(w.lat,w.lng);
  $("#addParse").className="ok"; $("#addParse").textContent="Точка уже стоит. Ссылку можно не вставлять"}
function countryHint(k){const c=legendCode(codeFor(k)), sf=safeOf(k), n=placesIn(p=>p.k===k).length;
  return [ST[c]?.label,sf?.l?SAFE[sf.l].label.toLowerCase():"",n?`${n} ${ruPlural(n,"место","места","мест")}`:""].filter(Boolean).join(" · ")}
const QUICK=[["без визы","Без визы вдвоём"],["без визы безопасно","Без визы и спокойно"],["хотим","Где хотим побывать"],["были","Где уже были"],["пляж","Пляжи"],["безвиз европа","Безвиз в Европе"],["евро","Страны с евро"],["испанский","Говорят по-испански"],["не ехать","Куда лучше не ехать"]];
function suggestions(){let recent=[];try{recent=JSON.parse(localStorage.getItem("atlas-recent")||"[]")}catch(e){}
  return [...recent.slice(0,4).map(r=>({g:"Недавние",t:r,ic:"recent",s:"",fill:r,sc:0})),...QUICK.map(([q,t])=>({g:"Попробуй",t,ic:"spark",s:q,fill:q,sc:1}))]}
let resSel=-1,resArr=[];
const RES_IC={globe:"⌕",filter:"◎",place:"",city:"●",region:"▦",list:"☰",tag:"#",recent:"↺",spark:"✦",none:"…"};
function hl(t,q){const n=nz(q).split(" ").filter(w=>w.length>1);if(!n.length)return esc(t);const low=nz(t);let best=-1,len=0;for(const w of n){const i=low.indexOf(w);if(i>=0&&w.length>len){best=i;len=w.length}}
  if(best<0||low.length!==t.length)return esc(t);return esc(t.slice(0,best))+"<mark>"+esc(t.slice(best,best+len))+"</mark>"+esc(t.slice(best+len))}
function resIcon(x){
  if(x.ic==="country"||x.ic==="list"||(x.ic==="city"&&x.k)||(x.ic==="region"&&x.k)){const src=S.flags?.[x.k];return src?`<img class="ri-flag" src="${src}" alt="">`:`<span class="ri">${S.meta[x.k]?.flag||"●"}</span>`}
  if(x.ic==="place")return `<span class="ri-pin" style="background:${pinOf(x.st).c}"></span>`;
  return `<span class="ri">${RES_IC[x.ic]||"·"}</span>`}
function renderResults(){const r=$("#results");const q=$("#q").value;let g0=null;
  r.innerHTML=resArr.map((x,i)=>{const head=x.g!==g0?`<div class="rg">${esc(x.g)}</div>`:"";g0=x.g;
    const badge=x.ic==="country"?`<span class="rb" style="--c:${ST[legendCode(codeFor(x.k))]?.c}"></span>${safeOf(x.k)?.l?`<span class="rb" style="--c:${SAFE[safeOf(x.k).l].c}"></span>`:""}`:x.zone?.l>=3?`<span class="rb warn" style="--c:${SAFE[x.zone.l].c}" title="${esc(SAFE[x.zone.l].label)}">!</span>`:"";
    return `${head}<button role="option" class="${i===resSel?"hl":""}${x.ic==="filter"?" rf":""}" data-i="${i}">${resIcon(x)}<span class="rt"><span>${hl(x.t,q)}</span><small>${esc(x.s||"")}</small></span>${badge}</button>`}).join("")
    +(resArr.some(x=>x.wsel)?`<div class="rfoot osm"><span>Данные: Википедия и © участники <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></span></div>`:"")
    +(resArr.length?`<div class="rfoot"><span>↑↓ выбрать · Enter открыть · Esc закрыть</span><span>/ — поиск</span></div>`:"");
  r.classList.toggle("on",resArr.length>0);
  r.querySelectorAll("button").forEach(b=>b.onmousedown=e=>{e.preventDefault();pick(+b.dataset.i)});
  r.querySelector("button.hl")?.scrollIntoView({block:"nearest"})}
function remember(q){q=q.trim();if(q.length<2)return;try{let r=JSON.parse(localStorage.getItem("atlas-recent")||"[]");r=[q,...r.filter(x=>x!==q)].slice(0,6);localStorage.setItem("atlas-recent",JSON.stringify(r))}catch(e){}}
function pick(i){const x=resArr[i];if(!x)return;
  if(x.fill!=null){$("#q").value=x.fill;resArr=searchAll(x.fill);resSel=0;renderResults();return}
  if(x.world){if(WORLD.get(nz(x.world))==null){worldSearch(x.world);resArr=searchAll($("#q").value);resSel=resArr.findIndex(y=>y.world);renderResults()}return}
  if(x.wsel){remember($("#q").value);$("#q").value="";resArr=[];renderResults();$("#q").blur();if(typeof closeSearch==="function")closeSearch();showFound(x.wsel);return}
  if(!x.sel)return;
  remember($("#q").value);$("#q").value="";resArr=[];renderResults();$("#q").blur();
  if(x.sel.type==="filter"){applyFilter(x.sel);return}
  if(x.sel.type==="region") ensureAdm().then(()=>select(x.sel,true)); else select(x.sel,true)}

