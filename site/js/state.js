"use strict";
/* ---------- state ---------- */
const S = {pass:(()=>{try{const a=JSON.parse(localStorage.getItem("atlas-pass")||"null");if(Array.isArray(a)&&a.length)return a;const m=localStorage.getItem("atlas-mode");if(m==="ru"||m==="by")return [m]}catch(e){}return ["ru","by"]})(), layer:mapPreference("layer",["entry","safe","travel"]), pinMode:mapPreference("pins",["all","want","been"]), journeys:new Map(), sel:{type:"home"}, area:null, areaGeo:new Map(), countries:[], cByK:new Map(), adm:null, cities:[], meta:{}, visa:null,
  places:new Map(), seed:new Map(), dbPlaces:new Map(), lists:[], pickCb:null, db:null, user:null, sample:null, me:null, canWrite:true, admShown:null};

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
// links and pictures that came from people (a place's link, a photo): only http(s), and pictures also as data:image.
// esc() alone is not enough for an href: «javascript:…» has nothing to escape and would run on click.
const safeUrl=(u,img)=>{u=String(u??"").trim();if(/^https?:\/\//i.test(u))return u;if(img&&/^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+\/=\s]+$/i.test(u))return u;return ""};
function fnv(str){let h=0x811c9dc5;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,0x01000193)}return (h>>>0).toString(36)}
function slugId(prefix,key){return prefix+"-"+fnv(key)}
function status(msg,ms=2600){const el=$("#status");el.textContent=msg;el.classList.add("on");clearTimeout(status.t);if(ms)status.t=setTimeout(()=>el.classList.remove("on"),ms)}
function ruPlural(n,a,b,c){n=Math.abs(n)%100;const n1=n%10;if(n>10&&n<20)return c;if(n1>1&&n1<5)return b;if(n1===1)return a;return c}
function fmtPop(n){if(!n)return"";if(n>=1e6)return (n/1e6).toFixed(n>=1e7?0:1).replace(".",",")+" млн";if(n>=1e3)return Math.round(n/1e3)+" тыс.";return String(n)}
function gmapsSearch(q){return "https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(q)}
function gmapsLL(lat,lng){return "https://www.google.com/maps/search/?api=1&query="+lat+","+lng}

function mapPreference(key,allowed){
  try{
    const v=localStorage.getItem("atlas-beta-"+key)??(key==="layer"?localStorage.getItem("atlas-layer"):null);
    if(allowed.includes(v))return v;
  }catch{}
  return allowed[0];
}
function pinCounts(items){
  const n={want:0,been:0,none:0};
  for(const p of items)n[p.status==="want"||p.status==="been"?p.status:"none"]++;
  return n;
}
function journeyStats(places){
  const groups=new Map();
  for(const p of places){
    if(!p.k||!Number.isFinite(+p.lat)||!Number.isFinite(+p.lng))continue;
    if(!groups.has(p.k))groups.set(p.k,[]);
    groups.get(p.k).push(p);
  }
  return new Map(Array.from(groups,([k,items])=>[k,pinCounts(items)]));
}
function tripProgress(){
  let total=0,been=0,want=0;
  for(const k of S.cByK.keys()){
    if(k==="AQ")continue;
    total++;
    const counts=S.journeys.get(k);
    if(counts?.been)been++;
    if(counts?.want)want++;
  }
  return {total,been,want};
}
function journeyColor(k){
  const n=S.journeys.get(k);
  if(n?.been&&S.pinMode!=="want")return "var(--pin-been)";
  if(n?.want&&S.pinMode!=="been")return "var(--pin-want)";
  return "#52657e";
}
function rebuildPlaces(){
  SIX=null; if(S.flags&&!document.querySelector(".bflags img[data-k]"))setTimeout(brandFlags,0);
  const m=new Map();
  for(const [id,p] of S.seed){const o=S.dbPlaces.get(id);if(o&&o.deleted)continue;if(S.areaIds?.[id]&&!o)continue;/* a saved city or region itself: its places are what matters */m.set(id,o?{...p,...o,id,seed:true}:p)}
  for(const [id,p] of S.dbPlaces){if(!S.seed.has(id)&&!p.deleted)m.set(id,p)}
  for(const [id,p] of m) if(p.status&&!PIN[p.status]) m.set(id,{...p,status:""});
  if(S.contested?.length) for(const [id,p] of m){const k=viewK(p.k,+p.lng,+p.lat);if(k&&k!==p.k)m.set(id,{...m.get(id),k})}
  S.places=m;
  S.journeys=journeyStats(m.values());
  if(S.visa&&S.area&&S.layer==="travel"){
    cvSetColors(true);drawLegend();renderSummary();
  }
}
// RU and BY: our own checked rules (with notes); any other passport: Passport Index matrix
const PASS_SHORT={ru:"РФ",by:"РБ"};
function pName(p){return PASS_SHORT[p]||S.cByK.get(p.toUpperCase())?.properties.ru||p.toUpperCase()}
function whoText(){const ps=S.pass;if(ps.length===1)return "по паспорту "+pName(ps[0]);if(ps.length===2&&ps.includes("ru")&&ps.includes("by"))return "вдвоём, по паспортам РФ и РБ";return "по паспортам: "+ps.map(pName).join(", ")}
function entry(p,k){
  if(S.visa?.[p]) return S.visa[p][k]||{c:"U",s:"",n:"",src:""};
  const P=p.toUpperCase(); if(P===k) return {c:"H",s:"",n:"",src:""};
  const vm=S.vm; const i=vm?.idx.get(k); if(!vm||i==null||!vm.p[P]) return {c:"U",s:"",n:"",src:""};
  const c=vm.p[P][i]||"U", d=vm.d[P][i];
  return {c,s:d?`${d} ${ruPlural(d,"день","дня","дней")}`:"",n:"",src:"pi26"};
}
function codeFor(k){
  const cs=S.pass.map(p=>entry(p,k).c), non=cs.filter(c=>c!=="H");
  if(!non.length) return "H";
  const worst=non.reduce((a,b)=>(ST[a]?.r??9)>=(ST[b]?.r??9)?a:b);
  return worst;
}
function legendCode(c){return c==="M"||c==="H"?"F":c}
function colorFor(k){if(!S.area)return "#22324c";if(!inA(k))return "#17243a";if(S.filter&&!(S.filter.dim||S.filter.ks)?.has(k))return "#1b273d";if(S.layer==="travel")return journeyColor(k);if(S.layer==="safe"){const l=safeOf(k)?.l;return l?SAFE[l].c:SAFE_NONE}if(k==="AQ")return ST.U.c;const c=codeFor(k);return c==="H"?ST.H.c:ST[legendCode(c)]?.c||ST.U.c}

