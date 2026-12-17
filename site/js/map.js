"use strict";
/* ---------- endless map: the world repeats left and right, top and bottom never show ---------- */
function worldYs(){return [proj([0,85.05])[1],proj([0,-85.05])[1]]}
function kMin(){if(!TILES)return 1;const [a,b]=worldYs();return Math.max(1,H/(b-a),W/mercW())}
function viewC(t){return (W/2-t.x)/t.k}
function clampT(t){
  if(!TILES) return t;
  let {k,x,y}=t; const km=kMin();
  if(k<km){const c=viewC(t),cy=(H/2-y)/k;k=km;x=W/2-c*k;y=H/2-cy*k}
  const [a,b]=worldYs(); y=Math.min(-k*a,Math.max(H-k*b,y));
  const Wm=mercW(), n=Math.round(((W/2-x)/k-proj.translate()[0])/Wm); x+=n*Wm*k;
  return (x===t.x&&y===t.y&&k===t.k)?t:d3.zoomIdentity.translate(x,y).scale(k);
}
function nearCopy(t){const Wm=mercW(),n=Math.round((viewC(T)-viewC(t))/Wm);return n?d3.zoomIdentity.translate(t.x-n*Wm*t.k,t.y).scale(t.k):t}
function shiftT0(a,b){if(!TILES)return;const n=Math.round((viewC(a)-viewC(b))/mercW());if(n)T0=d3.zoomIdentity.translate(T0.x+n*mercW()*T0.k,T0.y).scale(T0.k)}
// screen x of a projected point, taken from the copy of the world nearest to the view
function sx(px){if(!TILES)return T.applyX(px);const Wm=mercW();return T.applyX(px+Math.round((viewC(T)-px)/Wm)*Wm)}
function updateCopies(){
  if(!TILES){gCopies.selectAll("use").remove();return}
  const Wm=mercW(),c=viewC(T),half=(W/2+OVS)/T.k,t0=proj.translate()[0],ns=[];
  for(let n=Math.ceil((c-half-t0-Wm/2)/Wm);n<=Math.floor((c+half-t0+Wm/2)/Wm);n++) if(n) ns.push(n);
  gCopies.selectAll("use").data(ns,d=>d).join(e=>e.append("use").attr("href","#wrld")
      .on("click",(e)=>{if(S.pickCb)return;const k=hitCountry(e);if(k){e.stopPropagation();select({type:"country",k},true)}})
      .on("mousemove",e=>{const k=hitCountry(e);k?showTip(e,k):hideTip()}).on("mouseleave",hideTip))
    .attr("x",d=>d*Wm);
}
function normLon(l){return ((l+180)%360+360)%360-180}
function hitCountry(e){
  const [x,y]=T.invert(d3.pointer(e,svg.node())); const ll=proj.invert([x,y]); if(!ll) return null;
  return countryAt(normLon(ll[0]),ll[1]);
}
function countryAt(lon,lat){
  const p=[lon,lat];
  if(S.countryHits){
    const candidates=S.countryHits.get(`${Math.min(35,Math.floor((lon+180)/10))}:${Math.min(17,Math.floor((lat+90)/10))}`)||[];
    for(const {f,k,b} of candidates)if(lat>=b[0][1]&&lat<=b[1][1]&&(b[0][0]<=b[1][0]?lon>=b[0][0]&&lon<=b[1][0]:lon>=b[0][0]||lon<=b[1][0])&&d3.geoContains(f,p))return k;
  }
  if(!S.gb){S.gb=new Map();S.countries.forEach(f=>{if(!S.detailedKeys?.has(f.properties.k))S.gb.set(f,d3.geoBounds(f))})}
  for(const f of S.countries){if(f.properties.k==="AQ"||S.detailedKeys?.has(f.properties.k))continue;const [[a,b],[c,d]]=S.gb.get(f);
    if(p[1]<b||p[1]>d) continue; if(a<=c?(p[0]<a||p[0]>c):(p[0]<a&&p[0]>c)) continue;
    if(d3.geoContains(f,p)) return f.properties.k}
  return null;
}
function drawBase(){
  P2.clear();
  if(TILES){const a=proj([-180,85.05]),b=proj([180,-85.05]);const sp=new Path2D();sp.rect(a[0],a[1],b[0]-a[0],b[1]-a[1]);cvShapes.sphere=sp}
  else cvShapes.sphere=p2(path({type:"Sphere"}));
  cvShapes.grat=p2(path(d3.geoGraticule10()));
  
  // territories whose real control differs from the claim: hatched, and the line of control drawn on top
  cvShapes.df=S.countries.filter(f=>DEFACTO.has(f.properties.k)).map(f=>p2(path(f))).filter(Boolean);
  // areas inside another country in this view keep their own entry rules and safety: their own colour wherever it differs
  cvShapes.parts=(S.safeParts||[]).map(x=>({p:p2(path(x.f)),dk:x.dk,ow:x.ow})).filter(x=>x.p);
  cvShapes.front=S.front?p2(path(S.front)):null; cvShapes.ks=S.ksBorder?p2(path(S.ksBorder)):null;
  drawZones(); if(focusGeo) updateFocus();
  cvSetColors(false); if(!bindCanvasPointer.done){bindCanvasPointer.done=1;bindCanvasPointer()}

  const ad=AREAS.filter(a=>S.areaGeo.has(a.id));
  gAreas.selectAll("path").data(ad,d=>d.id).join("path").attr("class","area").attr("d",d=>path(S.areaGeo.get(d.id)))
    .on("mouseenter",(e,d)=>hotArea(d.id)).on("mouseleave",()=>hotArea(null))
    .on("mousemove",(e,d)=>{const t=$("#tip");const r=$("#mapwrap").getBoundingClientRect();const st=areaStats(d.id);t.innerHTML=`<b>${esc(d.name)}</b>${st.free} ${ruPlural(st.free,"страна","страны","стран")} без визы вдвоём${st.places?` · наших мест: ${st.places}`:""}`;t.style.display="block";t.style.left=Math.min(e.clientX-r.left+14,W-270)+"px";t.style.top=(e.clientY-r.top+14)+"px"})
    .on("click",(e,d)=>{if(S.pickCb)return;e.stopPropagation();hideTip();select({type:"area",id:d.id},true)});
  gAreas.selectAll("text").data(ad,d=>d.id).join("text").attr("class","area-lab")
    .attr("transform",d=>{const c=AREA_LABEL[d.id]?proj(AREA_LABEL[d.id]):path.centroid(S.areaGeo.get(d.id));return `translate(${c[0]},${c[1]})`})
    .each(function(d){const t=d3.select(this);t.selectAll("tspan").remove();const L=AREA_LINES[d.id]||[d.name];L.forEach((ln,i)=>t.append("tspan").attr("x",0).attr("dy",i?"1.15em":(-(L.length-1)*0.575+0.35)+"em").text(ln))});
  // nudge labels apart if any still overlap
  const labs=gAreas.selectAll("text").nodes();
  for(let it=0;it<20;it++){let moved=false;
    for(let i=0;i<labs.length;i++)for(let j=i+1;j<labs.length;j++){
      const a=labs[i].getBBox(),b=labs[j].getBBox(),ta=labs[i].transform.baseVal.consolidate().matrix,tb=labs[j].transform.baseVal.consolidate().matrix;
      const A=[a.x+ta.e-4,a.y+ta.f-2,a.x+a.width+ta.e+4,a.y+a.height+ta.f+2],B=[b.x+tb.e-4,b.y+tb.f-2,b.x+b.width+tb.e+4,b.y+b.height+tb.f+2];
      if(A[0]<B[2]&&B[0]<A[2]&&A[1]<B[3]&&B[1]<A[3]){const dy=Math.min(A[3]-B[1],B[3]-A[1])/2+1;const up=ta.f<tb.f;
        labs[i].setAttribute("transform",`translate(${ta.e},${ta.f+(up?-dy:dy)})`);labs[j].setAttribute("transform",`translate(${tb.e},${tb.f+(up?dy:-dy)})`);moved=true}}
    if(!moved)break}
  updateCopies();
  paint();
}
const AREA_LABEL={europe:[12,52],rusca:[92,62],mideast:[40,28],africa:[20,4],southasia:[79,19],eastasia:[114,40],sea:[113,4],oceania:[140,-26],namerica:[-102,47],camerica:[-78,15],samerica:[-60,-16]};
const AREA_LINES={rusca:["Россия и","Центральная Азия"],mideast:["Ближний Восток","и Кавказ"],southasia:["Южная","Азия"],eastasia:["Восточная","Азия"],sea:["Юго-Восточная","Азия"],oceania:["Австралия","и Океания"],namerica:["Северная","Америка"],camerica:["Центральная Америка","и Карибы"],samerica:["Южная","Америка"]};
function hotArea(id){
  gAreas.selectAll("path").classed("hot",d=>d.id===id); gAreas.selectAll("text").classed("hot",d=>d.id===id);
  document.querySelectorAll(".areacard").forEach(c=>c.classList.toggle("hot",c.dataset.area===id));
  if(!id) hideTip();
}
const _areaStats=new Map();
function areaStats(id){
  const ks=S.countries.map(f=>f.properties.k).filter(k=>(id==="world"||areaOf(k)===id)&&k.length===2&&S.meta[k]);
  let free=0,easy=0;ks.forEach(k=>{const c=legendCode(codeFor(k));if(c==="F")free++;else if(c==="E"||c==="A")easy++});
  const places=placesIn(p=>areaOf(p.k)===id).length;
  return {n:ks.length,free,easy,places,ks};
}
function paint(){
  const home=false; // no continent picker: the world map is always live
  const flyingNow=!!zt.node().__transition&&Object.keys(zt.node().__transition).length>0;
  if(home&&flyingNow){gAreas.interrupt().style("opacity",0).style("display","none");pendingAreas=true}
  else gAreas.interrupt().style("display",null).transition().duration(REDUCED?0:400).style("opacity",home?1:0).on("end",function(){if(!home)d3.select(this).style("display","none")});

  $("#legend").classList.toggle("off",home);
  const flying=!!zt.node().__transition&&Object.keys(zt.node().__transition).length>0;
  cvSetColors(!flying&&!document.body.classList.contains("moving"));
  drawLegend();
}
// Check original disputed geometry BEFORE merging it into any viewer's country.
function disputedPoint(ll){
  if(!ll)return true;
  return (S.flagExcludedAreas||[]).some(a=>{const b=a.b;return ll[1]>=b[0][1]&&ll[1]<=b[1][1]&&(b[0][0]<=b[1][0]?ll[0]>=b[0][0]&&ll[0]<=b[1][0]:ll[0]>=b[0][0]||ll[0]<=b[1][0])&&d3.geoContains(a.f,ll)})
}
function hoverFlag(k,ll){return S.flagExcludedKeys?.has(k)||disputedPoint(ll)?"":flagImg(k)}
function showTip(e,k){
  const c=S.cByK.get(k); if(!c||!inA(k)) return hideTip();
  const t=$("#tip"); let sf=safeOf(k), nm=c.properties.ru;
  let ek=k,ll=null;
  try{const [x,y]=T.invert(d3.pointer(e,svg.node()));ll=proj.invert([x,y]);if(ll)ll=[normLon(ll[0]),ll[1]]}catch(_){}
  if(S.safeParts?.length){
    const part=partAt(k,ll);if(part){sf=safeOf(part.dk);nm=part.name;ek=part.dk}}
  const title=`<div class="tip-title">${hoverFlag(k,ll)}<b>${esc(nm)}</b></div>`;
  t.innerHTML=S.layer==="travel"?title+pinSummary(S.journeys.get(k)):S.layer==="safe"?`${title}${sf?.l?esc(SAFE[sf.l].label)+(sf.s?`<br><span style="color:var(--muted)">по оценке: ${esc(SRC[sf.s])}</span>`:""):"Нет оценки"}${zonesIn(k).length?`<br>Опасных районов: ${zonesIn(k).length}`:""}`
    :`${title}${S.pass.map(p=>{const e=entry(p,ek);return `${esc(pName(p))}: ${esc(ST[e.c]?.label||"нет данных")}${e.s?", "+esc(e.s):""}`}).join("<br>")}`;
  const r=$("#mapwrap").getBoundingClientRect();
  t.style.display="block"; t.style.left=Math.min(e.clientX-r.left+14,W-270)+"px"; t.style.top=(e.clientY-r.top+14)+"px";
}
function hideTip(){$("#tip").style.display="none"}
function zonesIn(k){return (S.zones||[]).filter(f=>f.properties.k===k)}
// areas drawn inside another country whose safety differs from it (see applyWorldview)
function safePartsOf(ow){return (S.safeParts||[]).filter(x=>!ow||x.ow===ow).map(x=>({...x,sf:safeOf(x.dk),l:safeOf(x.dk)?.l})).filter(x=>x.l&&x.l!==safeOf(x.ow)?.l)}
function partAt(k,ll){if(!ll)return null;for(const x of (S.safeParts||[]).filter(x=>x.ow===k)){const [[a,b],[c,d]]=x.b;if(ll[1]<b||ll[1]>d)continue;if(d3.geoContains(x.f,ll))return x}return null}
function zoneInfo(id){return S.safety?.z?.[id]||null}
function drawZones(){
  if(!S.zones){requestDraw();return}
  // entry map: only "do not go" regions, as a hatch; safety map: every flagged region
  const vis=S.zones.filter(f=>{const z=zoneInfo(f.properties.id);return z&&z.l&&(S.layer==="safe"||z.l===4)});
  cvShapes.zones=vis.map(f=>{const z=zoneInfo(f.properties.id);return {p:p2(path(f)),l:z.l,hatch:!!(z.p||S.layer!=="safe"),c:SAFE[z.l].c}}).filter(z=>z.p);

  requestDraw();
}
function placeZone(p){if(!S.zones)return null;if(p.__z!==undefined)return p.__z;let best=null;
  for(const f of S.zones){if(f.properties.k!==p.k)continue;const z=zoneInfo(f.properties.id);if(!z?.l||z.l<3)continue;if((!best||z.l>best.z.l)&&d3.geoContains(f,[p.lng,p.lat]))best={f,z}}
  return p.__z=best}
function pinSummary(n){
  if(!n)return "Нет сохранённых мест";
  return [["want","Хочу"],["been","Уже был"],["none","Без отметки"]].filter(([key])=>n[key]).map(([key,label])=>label+" · "+n[key]).join(" &nbsp; ");
}
function tripSummary(){
  const {been,total,want}=tripProgress();
  return `Посещено ${been} из ${total} стран и территорий · В планах ${want}`;
}
function drawLegend(){
  if(S.layer==="travel"){
    const {been,total,want}=tripProgress();
    $("#legend").innerHTML=`<h3>Мои путешествия</h3>
      <div class="trip-count"><strong>${been}</strong> из ${total} стран и территорий посещено</div>
      <progress class="trip-progress" value="${been}" max="${total||1}" aria-label="Посещено стран и территорий"></progress>
      <ul>${S.pinMode!=="want"?'<li><span class="sw" style="background:var(--pin-been)"></span>Уже был · '+been+'</li>':""}
      ${S.pinMode!=="been"?'<li><span class="sw" style="background:var(--pin-want)"></span>Хочу · '+want+'</li>':""}
      <li><span class="sw" style="background:#52657e"></span>Остальные</li>
      <li><span class="sw" style="background:repeating-linear-gradient(45deg,${SAFE[4].c} 0 3px,transparent 3px 6px)"></span>Опасный район</li></ul>
      ${S.pinMode==="all"?'<div class="pins">Чтобы увидеть планы в посещённых странах,<br>выбери «Хочу».</div>':""}`;
    return;
  }
  if(S.layer==="safe"){
    $("#legend").innerHTML=`<h3>Безопасность — по МИДу, который лучше знает страну</h3><ul>${[1,2,3,4].map(l=>`<li><span class="sw" style="background:${SAFE[l].c}"></span>${SAFE[l].label}</li>`).join("")}<li><span class="sw" style="background:repeating-linear-gradient(45deg,${SAFE[4].c} 0 3px,transparent 3px 6px)"></span>Опасна часть региона</li></ul>
    <div class="pins"><span style="display:flex;gap:6px;align-items:center"><span class="dotc" style="background:transparent;box-shadow:0 0 0 2.5px ${SAFE[4].c}"></span>Наше место в опасном районе</span></div>`;return}
  const counts={};S.countries.forEach(f=>{const c=legendCode(codeFor(f.properties.k));counts[c]=(counts[c]||0)+1});
  const title="Въезд "+whoText()+(S.pass.length>1?" (по более строгому)":"");
  $("#legend").innerHTML=`<h3>${title}</h3><ul>${LEGEND_ORDER.map(c=>`<li><span class="sw" style="background:${ST[c].c}"></span>${ST[c].label}</li>`).join("")}</ul>
  <div class="pins">${[...Object.entries(PIN),["none",NOPIN]].map(([k,v])=>`<span style="display:flex;gap:6px;align-items:center"><span class="dotc" style="background:${v.c}"></span>${v.label}</span>`).join("")}</div>`;
}
function setupZoom(){
  zoom=d3.zoom().scaleExtent([kMin(),TILES?60000:900]);
  if(TILES) zoom.constrain(t=>clampT(t)); else zoom.translateExtent([[-W*0.2,-H*0.2],[W*1.2,H*1.2]]);
  zoom
    .on("start",e=>{cancelBorderJob();if(!cityTrip&&e.sourceEvent&&MOB()&&sheet.state!=="peek"&&e.sourceEvent.type!=="wheel")setSheet("peek");clearTimeout(moveEndT);document.body.classList.add("moving");killBlur();if(TILES&&tileZFix==null)tileZFix=tileZFor(T.k)})
    .on("zoom",e=>{const wrap=TILES&&Math.round((viewC(T)-viewC(e.transform))/mercW())!==0;shiftT0(T,e.transform);T=e.transform;if(wrap)renderAll();else svgMove();if(blurEl)killBlur();moveOverlay();hideTip()})
    .on("end",e=>{if(e.sourceEvent&&T.k>=DETAIL_K&&window.ATLAS_VER)ensureAllCities().catch(x=>console.warn("cities",x));if(TILES){const c=clampT(T);if(c!==T){zt.property("__zoom",c);shiftT0(T,c);T=c;svgMove();moveOverlay()}}clearTimeout(moveEndT);moveEndT=setTimeout(()=>{renderAll();svg.classed("moving",false);world.classed("moving",false);document.body.classList.remove("moving");if(pendingAreas){pendingAreas=false;if(!S.area)gAreas.style("display",null).transition().duration(REDUCED?0:450).style("opacity",1)}updateFocusBlur();d3.selectAll("#dfHatch,.zh").attr("patternTransform",`rotate(45) scale(${1/T.k})`);tileZFix=null;if(TILES)drawTiles(true);scheduleOverlay()},90)});
  zoom.filter(e=>(!e.ctrlKey||e.type==="wheel")&&!e.button&&!!e.target.closest&&!!e.target.closest("#map,#ov,#tileLayer"));
  zt.call(zoom).on("dblclick.zoom",null);
  if(TILES){const c=clampT(T);if(c!==T){zt.property("__zoom",c);T=c}}
  renderAll();
  svg.on("click",e=>{
    if(S.pickCb){const [x,y]=T.invert(d3.pointer(e));const ll=proj.invert([x,y]);if(ll){const cb=S.pickCb;endPick();cb(ll[1],normLon(ll[0]))}}
  });
}
const REDUCED=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
function fly(t){
  const k0=T.k,k1=t.k; const span=Math.abs(Math.log2(k1/k0));
  const dur=REDUCED?0:Math.round(Math.min(1500,Math.max(700,600+span*140)));
  killBlur();
  if(TILES) t=nearCopy(clampT(t));
  if(TILES){prefetchTiles(t);tileZFix=Math.min(tileZFor(T.k),tileZFor(t.k))}
  zt.interrupt().transition().duration(dur).ease(d3.easeCubicInOut).call(zoom.transform,t);
}
let movePending=false, moveEndT=null;
