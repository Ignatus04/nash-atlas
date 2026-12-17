"use strict";
/* ---------- Wikipedia & Commons (standalone only: the browser may reach them) ---------- */
const WPROPS={prop:"extracts|pageimages|coordinates",exintro:"1",explaintext:"1",exsentences:"4",exlimit:"20",piprop:"thumbnail",pithumbsize:"900",pilimit:"20",colimit:"20",redirects:"1"};
let wqErr=0;
async function wq(host,params){let r;try{r=await fetch(`https://${host}/w/api.php?`+new URLSearchParams({action:"query",format:"json",origin:"*",...params}))}catch(e){wqErr++;throw e}return r.json()}
const wnorm=x=>String(x||"").toLowerCase().replace(/[«»"'().,:;!?–—\-]/g," ").replace(/\s+/g," ").trim();
function wsim(a,b){const A=new Set(wnorm(a).split(" ").filter(w=>w.length>2)),B=new Set(wnorm(b).split(" ").filter(w=>w.length>2));let n=0;A.forEach(w=>{if(B.has(w))n++});return n/Math.max(1,Math.min(A.size,B.size))}
async function findArticle(p){
  const langs=/[а-яё]/i.test(p.name)?["ru","en"]:["en","ru"];
  for(const L of langs){
    try{const j=await wq(L+".wikipedia.org",{...WPROPS,titles:p.name});const pg=Object.values(j.query?.pages||{})[0];
      if(pg&&!("missing" in pg)&&pg.extract&&!/may refer to|может означать/.test(pg.extract)){const c=pg.coordinates?.[0];if(!c||distKm(p.lat,p.lng,c.lat,c.lon)<25)return {pg,L}}}catch(e){}
    try{const j=await wq(L+".wikipedia.org",{...WPROPS,generator:"geosearch",ggscoord:p.lat+"|"+p.lng,ggsradius:"500",ggslimit:"12"});
      let best=null,bs=0;for(const x of Object.values(j.query?.pages||{})){if(!x.extract)continue;const c=x.coordinates?.[0];const d=c?distKm(p.lat,p.lng,c.lat,c.lon):1;const sc=wsim(p.name,x.title)*2+(d<0.1?1.1:0);if(sc>bs){bs=sc;best=x}}
      if(best&&bs>=1)return {pg:best,L}}catch(e){}
  }
  return null;
}
function wcredit(md){const strip=h=>String(h||"").replace(/<[^>]*>/g,"").replace(/\s+/g," ").trim();const a=strip(md?.Artist?.value),l=strip(md?.LicenseShortName?.value);return ["Фото"+(a?": "+a.slice(0,60):""),l,"Wikimedia Commons"].filter(Boolean).join(" · ")}
async function commonsPhotos(p){
  const j=await wq("commons.wikimedia.org",{generator:"geosearch",ggsnamespace:"6",ggscoord:p.lat+"|"+p.lng,ggsradius:"250",ggslimit:"20",prop:"imageinfo",iiprop:"url|extmetadata|mime",iiurlwidth:"900"});
  return Object.values(j.query?.pages||{}).filter(x=>x.imageinfo?.[0]&&/jpeg|png|webp/.test(x.imageinfo[0].mime)&&!/map|karte|карта|plan|logo|flag|coat|wappen|diagram/i.test(x.title))
    .sort((a,b)=>(a.index||0)-(b.index||0)).slice(0,7).map(x=>({url:x.imageinfo[0].thumburl||x.imageinfo[0].url,cap:wcredit(x.imageinfo[0].extmetadata),file:x.title}));
}
const wikiPending=new Map();
function ensureWiki(p){
  if(!STANDALONE) return Promise.resolve();
  S.media=S.media||{};
  if(S.media[p.id]) return Promise.resolve();
  const key="atlas-wiki:"+p.id;
  try{const c=JSON.parse(localStorage.getItem(key)||"null");if(c&&Date.now()-c.at<1000*3600*24*60){S.media[p.id]=c;return Promise.resolve()}}catch(e){}
  if(wikiPending.has(p.id)) return wikiPending.get(p.id);
  const pr=(async()=>{
    const e0=wqErr;
    const [art,ph]=await Promise.all([findArticle(p).catch(()=>null),commonsPhotos(p).catch(()=>[])]);
    const m={at:Date.now(),ph:[],cr:[]};
    if(!art&&!ph.length&&wqErr>e0){m.offline=true;S.media[p.id]=m;setTimeout(()=>{if(S.media[p.id]===m)delete S.media[p.id]},20000);return}
    if(art){m.d=art.pg.extract.replace(/\s*\([^()]*\)/,"").trim();m.src=`https://${art.L}.wikipedia.org/wiki/`+encodeURIComponent(art.pg.title.replace(/ /g,"_"));if(art.pg.thumbnail?.source){m.ph.push(art.pg.thumbnail.source);m.cr.push("Фото из статьи Википедии «"+art.pg.title+"»")}}
    for(const x of ph){if(m.ph.length>=7)break;m.ph.push(x.url);m.cr.push(x.cap)}
    S.media[p.id]=m; try{localStorage.setItem(key,JSON.stringify(m))}catch(e){}
  })().finally(()=>wikiPending.delete(p.id));
  wikiPending.set(p.id,pr); return pr;
}

/* Wikimedia serves thumbnails at fixed widths; ask for the nearest one instead of the 900px original */
function wthumb(u,w){return String(u||"").replace(/\/(\d+)px-([^/?]+)(\?.*)?$/,(m,n,f,q)=>+n>w?`/${w}px-${f}${q||""}`:m)}
function fadeImg(box,u,full){const im=new Image();im.decoding="async";im.alt="";
  im.onload=()=>{box.appendChild(im);requestAnimationFrame(()=>box.classList.add("on"))};
  im.onerror=()=>{if(full&&im.src!==full){im.src=full}else box.classList.add("none")};im.src=u}
/* a long list asks Wikipedia about three places at a time */
const wikiQ=[]; let wikiRun=0;
function wikiSoon(p){return new Promise(res=>{wikiQ.push([p,res]);wikiPump()})}
function wikiPump(){while(wikiRun<3&&wikiQ.length){const [p,res]=wikiQ.shift();wikiRun++;ensureWiki(p).catch(()=>{}).finally(()=>{wikiRun--;res();wikiPump()})}}
/* one small photo per place in the lists, loaded when the row scrolls into view */
let thumbIO=null;
function bindThumbs(root=document){
  const els=root.querySelectorAll(".pl-th[data-th]:not([data-b])"); if(!els.length) return;
  if(!thumbIO&&"IntersectionObserver" in window) thumbIO=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){thumbIO.unobserve(e.target);loadThumb(e.target)}}),{rootMargin:"300px 0px"});
  els.forEach(el=>{el.dataset.b="1";const u=S.media?.[el.dataset.th]?.ph?.[0];if(u)fadeImg(el,wthumb(u,250),u);else if(thumbIO)thumbIO.observe(el);else loadThumb(el)});
}
function loadThumb(el){const p=S.places.get(el.dataset.th);if(!p||!STANDALONE)return;
  wikiSoon(p).then(()=>{if(!el.isConnected)return;const u=S.media?.[p.id]?.ph?.[0];if(u)fadeImg(el,wthumb(u,250),u);else el.classList.add("none")})}
/* country card: photos of the capital and the largest cities, from their Wikipedia articles */
function topCities(k){const all=S.citiesByIso?.get(k)||[];
  return [...all.filter(c=>c[8]===1).slice(0,1),...all.filter(c=>c[8]!==1).sort((a,b)=>(b[6]||0)-(a[6]||0))].slice(0,6)}
function cityPhotosHTML(k){const cs=topCities(k); if(!cs.length) return "";
  return `<div class="gallery cgal" role="list" aria-label="Города">${cs.map(c=>`<button class="cg" role="listitem" data-city="${esc(cityKey(c))}"><span class="cg-ph"></span><span class="cg-n">${esc(c[0])}</span>${c[8]===1?`<span class="cg-s">столица</span>`:""}</button>`).join("")}</div>`}
const cphMem=new Map();
async function cityPhotos(k){
  if(cphMem.has(k)) return cphMem.get(k);
  const key="atlas-cph:"+k;
  try{const c=JSON.parse(localStorage.getItem(key)||"null");if(c&&Date.now()-c.at<1000*3600*24*60){cphMem.set(k,c.ph);return c.ph}}catch(e){}
  const cs=topCities(k), ph={}, e0=wqErr;
  // ask each language once for all the cities: English names first, then Russian ones for what is left
  for(const [L,col] of [["en",1],["ru",0]]){
    const left=cs.filter(c=>!ph[cityKey(c)]&&c[col]); if(!left.length) break;
    try{const j=await wq(L+".wikipedia.org",{prop:"pageimages|coordinates|pageprops",ppprop:"disambiguation",piprop:"thumbnail",pithumbsize:"500",pilimit:"20",colimit:"20",redirects:"1",titles:left.map(c=>c[col]).join("|")});
      const to=new Map(); [...(j.query?.normalized||[]),...(j.query?.redirects||[])].forEach(x=>to.set(x.from,x.to));
      const pages=new Map(Object.values(j.query?.pages||{}).map(x=>[x.title,x]));
      for(const c of left){let t=c[col];for(let i=0;i<3&&to.has(t);i++)t=to.get(t);const pg=pages.get(t);
        if(!pg||"missing" in pg||pg.pageprops?.disambiguation!==undefined||!pg.thumbnail?.source) continue;
        // a city, not its province or emirate; a photo, not a flag or a locator map
        if(/province|emirate|governorate|prefecture|county|department|region|oblast|провинция|эмират|область|губернаторство/i.test(pg.title)||/\.svg|flag|map|locator|karte|карта/i.test(pg.thumbnail.source)) continue;
        const co=pg.coordinates?.[0]; if(co&&distKm(c[2],c[3],co.lat,co.lon)>60) continue;
        ph[cityKey(c)]={u:pg.thumbnail.source,t:`https://${L}.wikipedia.org/wiki/`+encodeURIComponent(pg.title.replace(/ /g,"_"))}}
    }catch(e){}
  }
  if(!Object.keys(ph).length&&wqErr>e0) return ph; // offline: try again next time
  cphMem.set(k,ph); try{localStorage.setItem(key,JSON.stringify({at:Date.now(),ph}))}catch(e){}
  return ph;
}
function fillCityPhotos(k){const box=document.querySelector(".cgal"); if(!box||!STANDALONE) return;
  cityPhotos(k).then(ph=>{if(!box.isConnected)return;box.querySelectorAll(".cg").forEach(b=>{const x=ph[b.dataset.city],el=b.querySelector(".cg-ph");if(!el||el.dataset.b)return;el.dataset.b="1";
    if(x){fadeImg(el,x.u);b.title=b.querySelector(".cg-n").textContent+" · фото из Википедии"}else b.remove()});
    if(!box.querySelector(".cg"))box.remove()})}

/* city card: photos from the city's Wikipedia article, with what is in them as the caption */
const cgMem=new Map();
const wstrip=h=>String(h||"").replace(/<[^>]*>/g,"").replace(/\s+/g," ").trim();
async function cityGallery(c){
  const ck=cityKey(c); if(cgMem.has(ck)) return cgMem.get(ck);
  const key="atlas-cg3:"+ck;
  try{const x=JSON.parse(localStorage.getItem(key)||"null");if(x&&Date.now()-x.at<1000*3600*24*60){cgMem.set(ck,x.ph);return x.ph}}catch(e){}
  const e0=wqErr; let out=[];
  // photos in the order the article shows them (the infobox collage first), Russian article first
  for(const [L,col] of [["ru",0],["en",1]]){
    if(!c[col]) continue;
    try{let r;try{r=await fetch(`https://${L}.wikipedia.org/api/rest_v1/page/media-list/${encodeURIComponent(c[col].replace(/ /g,"_"))}?redirect=true`)}catch(e){wqErr++;throw e}
      if(!r.ok) continue; const j=await r.json();
      const bad=/тэц|гэс|аэс|завод|фабрик|комбинат|труб|пожар|дым|авари|разруш|наводнен|депо|трамва|троллейб|автобус|маршрут|электрич|станци|подстанц|котельн|мусор|свалк|очистн|стадион|трибун|матч|пробк|магистрал|шоссе|трасс|развязк|больниц|клиник|поликлин|реконструкц|план |план,|почтов|марка|по адресу|памятная монета/i;
      const old=/гравюр|картин|кисти|портрет|рисун|карта|схема|спутник|герб|флаг|климат|1[0-8]\d\d|19[0-4]\d|\s(I|V|X)[IVX]*\s?век|век[ае]?(?![а-яё])/i;
      const items=(j.items||[]).filter(x=>x.type==="image"&&x.showInGallery!==false&&/\.(jpe?g|webp)$/i.test(x.title)
        &&!/map|karte|flag|coat|wappen|logo|seal|locator|emblem|climate|nasa|satellite|portrait|collage|1[0-8]\d\d|19[0-4]\d/i.test(x.title)
        &&!old.test(x.caption?.text||"")&&!bad.test(x.caption?.text||"")&&!/thermal|power.?(plant|station)|factory|chimney|tram|trolley|bus\b/i.test(x.title));
      // the article's opening photos are its best; further down only those whose caption says what they are
      const lead=items.filter(x=>x.section_id===0), body=items.filter(x=>x.section_id!==0&&x.caption?.text);
      items.splice(0,items.length,...lead,...body); items.length=Math.min(items.length,8);
      if(items.length<2) continue;
      // what the photo shows: the article's caption, or the file's Russian description
      const need=items.filter(x=>!x.caption?.text);
      const desc=new Map();
      if(need.length){try{const m=await wq("commons.wikimedia.org",{titles:need.map(x=>"File:"+x.title.replace(/^[^:]+:/,"")).join("|"),prop:"imageinfo",iiprop:"extmetadata",iiextmetadatafilter:"ImageDescription|ObjectName",iiextmetadatalanguage:"ru"});
        const to=new Map((m.query?.normalized||[]).map(x=>[x.to,x.from]));
        Object.values(m.query?.pages||{}).forEach(pg=>{const md=pg.imageinfo?.[0]?.extmetadata;const t=[wstrip(md?.ImageDescription?.value),wstrip(md?.ObjectName?.value)].find(x=>/[а-яё]{3}/i.test(x)&&!/[a-z]{4}/i.test(x));if(t)desc.set(pg.title.replace(/^[^:]+:/,""),t)})}catch(e){}}
      out=items.map(x=>{const f=x.title.replace(/^[^:]+:/,"").replace(/_/g," ");let cap=wstrip(x.caption?.text)||desc.get(f)||"";
        cap=cap.replace(/\s*\(.*?\)\s*/g," ").replace(/\.$/,"").trim();
        if(/загружен|конкурс|лицензи|передний план|на заднем плане$/i.test(cap)||nz(cap)===nz(c[0]))cap=""; if(cap.length>70)cap=cap.slice(0,68).replace(/\s\S*$/,"")+"…";
        const src=(x.srcset?.[0]?.src||"").replace(/^\/\//,"https://");return {u:wthumb(src,500),cap}}).filter(x=>x.u);
      if(out.length) break;
    }catch(e){}
  }
  if(!out.length&&wqErr>e0) return out;
  cgMem.set(ck,out); try{localStorage.setItem(key,JSON.stringify({at:Date.now(),ph:out}))}catch(e){}
  return out;
}
function cityGalleryHTML(){return STANDALONE?`<div class="gallery cgal" id="cityGal" aria-label="Фото города">${'<span class="cg"><span class="cg-ph"></span></span>'.repeat(3)}</div>`:""}
function fillCityGallery(c){const box=$("#cityGal"); if(!box) return;
  cityGallery(c).then(ph=>{if(!box.isConnected)return; if(!ph.length){box.remove();return}
    box.innerHTML=ph.map((x,i)=>`<span class="cg" title="Фото из Википедии"><span class="cg-ph" data-i="${i}"></span>${x.cap?`<span class="cg-c">${esc(x.cap)}</span>`:""}</span>`).join("");
    box.querySelectorAll(".cg-ph").forEach(el=>fadeImg(el,ph[+el.dataset.i].u))})}

/* written descriptions of capitals and region centres, and which city is each region's centre (loaded when first needed) */
let cdescP=null;
function ensureCityDescs(){if(!cdescP)cdescP=Promise.all([getData("citydescs").catch(()=>({})),getData("centers").catch(()=>({reg:{}}))]).then(([d,c])=>{S.cdesc=d;S.centers=c});return cdescP}
function cityDesc(c){return S.cdesc?.[cityKey(c)]||""}
function firstSentence(t){const m=String(t).match(/^.*?[.!?](\s|$)/);return (m?m[0]:t).trim()}
/* the regions of a country as a list to scan: centre, a line about it, our places there, safety */
function regionNavHTML(k,regs){
  if(!regs.length) return "";
  const cnt=new Map(); for(const p of S.places.values()) if(p.k===k){const r=placeRegion(p);if(r)cnt.set(r.id,(cnt.get(r.id)||0)+1)}
  const rows=regs.map(f=>{const p=f.properties,ck=S.centers?.reg?.[p.id],c=ck?cityByKey(ck):null;return {p,c,n:cnt.get(p.id)||0,z:zoneInfo(p.id)?.l||0,pop:c?.[6]||0}})
    .sort((a,b)=>b.n-a.n||b.pop-a.pop||(a.p.ru||"").localeCompare(b.p.ru||"","ru"));
  const row=x=>{const d=x.c?firstSentence(cityDesc(x.c)):"";
    return `<div class="rg" data-q="${esc(nz((x.p.ru||"")+" "+(x.c?.[0]||"")))}"><button class="rg-main" data-reg="${esc(x.p.id)}"><span class="rg-t"><b>${esc(x.p.ru||x.p.en)}</b>${x.z>1?`<i class="rg-z" style="background:${SAFE[x.z].c}" title="${esc(SAFE[x.z].label)}"></i>`:""}${x.n?`<span class="rg-n">${x.n} ${ruPlural(x.n,"место","места","мест")}</span>`:""}</span>${d?`<span class="rg-d">${esc(d)}</span>`:""}</button>${x.c&&x.c[0]!==x.p.ru?`<button class="rg-c" data-city="${esc(cityKey(x.c))}">${x.c[8]===1?"столица":"центр"}: ${esc(x.c[0])}</button>`:""}</div>`};
  const many=rows.length>6;
  return `<section class="blk rgs"><h2>Регионы <span>${rows.length}</span></h2>
    ${rows.length>15?`<input class="txt rg-q" type="search" placeholder="Найти регион или город" aria-label="Найти регион или город">`:""}
    <div class="rg-list${many?" short":""}">${rows.map(row).join("")}</div>
    ${many?`<button class="btn small ghost rg-all">Все ${rows.length} ${ruPlural(rows.length,"регион","региона","регионов")}</button>`:""}</section>`;
}
function bindRegionNav(){
  const box=document.querySelector(".rgs"); if(!box) return;
  const list=box.querySelector(".rg-list"), all=box.querySelector(".rg-all"), q=box.querySelector(".rg-q");
  let expanded=false;
  if(all){
    const label=all.textContent;
    all.setAttribute("aria-expanded","false");
    all.onclick=()=>{
      expanded=!expanded;list.classList.toggle("short",!expanded);
      all.textContent=expanded?"Свернуть регионы ↑":label;
      all.setAttribute("aria-expanded",String(expanded));
      if(!expanded)box.scrollIntoView({block:"nearest"});
    };
  }
  if(q) q.oninput=()=>{const v=nz(q.value);if(all)all.hidden=!!v;list.classList.toggle("short",!v&&!expanded&&!!all);list.querySelectorAll(".rg").forEach(r=>r.hidden=!!v&&!r.dataset.q.includes(v))};
}

