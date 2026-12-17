"use strict";
/* ---------- topographic tiles (standalone only) ---------- */
const BASEMAPS={
  otm:{name:"OpenTopoMap",url:(z,x,y)=>`https://${"abc"[(x+y)%3]}.tile.opentopomap.org/${z}/${x}/${y}.png`,max:17,attr:"© участники OpenStreetMap, SRTM · стиль © OpenTopoMap (CC-BY-SA)"},
  none:{name:"Без подложки"}
};
let renderBM=()=>{};
function setBasemap(bm){basemap=bm;tilesErr=0;tilesLoaded=0;tilesOk=true;$("#tilePane").innerHTML="";tileEls.clear();renderBM();drawTiles();scheduleOverlay()}
// Only the active walking planner owns the basemap.
let basemap="none";
let tilesOk=true, tilesErr=0, tilesLoaded=0;
let tileZFix=null;           // tile zoom frozen while the map moves
function tileZFor(k){const world=2*Math.PI*proj.scale()*k*(window.devicePixelRatio>1?1.5:1);return Math.max(1,Math.min(BASEMAPS[basemap].max||18,Math.round(Math.log2(world/256))))}
function tileZ(){return tileZFix??tileZFor(T.k)}
function mercW(){return 2*Math.PI*proj.scale()}
function tileBox(z,x,y){const n=2**z,w=mercW(),[tx,ty]=proj.translate();return [(x/n-0.5)*w+tx,(y/n-0.5)*w+ty,w/n,w/n]}
function tilesFor(z){
  const n=2**z,w=mercW(),[tx,ty]=proj.translate();
  const [x0,y0]=T.invert([0,0]),[x1,y1]=T.invert([W,H]);
  const X=px=>((px-tx)/w+0.5)*n, Y=py=>((py-ty)/w+0.5)*n;
  const xa=Math.floor(X(x0)),xb=Math.floor(X(x1)),ya=Math.max(0,Math.floor(Y(y0))),yb=Math.min(n-1,Math.floor(Y(y1)));
  const out=[];if(xb<xa||yb<ya||(xb-xa+1)*(yb-ya+1)>220) return out;
  for(let x=xa;x<=xb;x++)for(let y=ya;y<=yb;y++)out.push({z,x,y,ux:((x%n)+n)%n,id:z+"/"+x+"/"+y});
  return out;
}
const tileCache=new Map();   // url -> loaded Image (warms the browser cache)
function prefetchTiles(t){
  if(!TILES||!BASEMAPS[basemap].url) return;
  const keep=T; T=t; const z=tileZFor(t.k); const list=tilesFor(z); T=keep;
  for(const d of list.slice(0,80)){const u=BASEMAPS[basemap].url(d.z,d.ux,d.y);if(tileCache.has(u))continue;const im=new Image();im.src=u;tileCache.set(u,im);if(tileCache.size>1500)tileCache.delete(tileCache.keys().next().value)}
}
let staleTimer=null, T0=d3.zoomIdentity;
const tileEls=new Map();   // key -> img
function placeTile(img,d){const [x,y,w,h]=tileBox(d.z,d.x,d.y);const L=T0.applyX(x),Tp=T0.applyY(y),Wd=w*T0.k,Hd=h*T0.k;
  img.style.left=L+"px";img.style.top=Tp+"px";img.style.width=(Wd+0.6)+"px";img.style.height=(Hd+0.6)+"px"}
function paneTransform(){const p=$("#tilePane");if(!p)return;const s=T.k/T0.k;p.style.transform=`translate(${T.x-T0.x*s}px,${T.y-T0.y*s}px) scale(${s})`}
function drawTiles(final){
  if(!TILES) return;
  const bm=BASEMAPS[basemap], on=!!bm.url&&tilesOk;
  svg.classed("hastiles",on); world.classed("hastiles",on); document.body.classList.toggle("hastiles",on); document.body.classList.toggle("tilesmode",!!bm.url);
  const pane=$("#tilePane");
  const attribution=$("#attrib");
  if(attribution.dataset.mode!==basemap){
    attribution.dataset.mode=basemap;
    attribution.innerHTML=`<a href="map-data.html" target="_blank" rel="noopener">Границы: © OpenStreetMap · Terrae · ODbL</a>${bm.attr?`<br>${esc(bm.attr)}<br><a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noopener">OSRM · FOSSGIS</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">Исправить карту</a>`:""}`;
  }
  if(!bm.url){pane.innerHTML="";tileEls.clear();applyOverlayOpacity();return}
  if(final){T0=T;pane.style.transform="none";drawPaneFocus()}
  const z=tileZ(), back=Math.max(1,z-4);
  const want=[...tilesFor(back).map(t=>({...t,lvl:"b"})),...tilesFor(z).map(t=>({...t,lvl:"f"}))];
  const keys=new Set();
  for(const d of want){
    const key=d.lvl+d.id; keys.add(key);
    let img=tileEls.get(key);
    if(!img){
      img=new Image(); img.decoding="async"; img.alt=""; img.draggable=false;
      img.onload=()=>{tilesLoaded++;img.classList.add("ld");if(!tilesOk){tilesOk=true;drawTiles()}scheduleStaleSweep()};
      img.onerror=()=>{img.classList.add("ld","err");if(++tilesErr>12&&!tilesLoaded){tilesOk=false;svg.classed("hastiles",false);world.classed("hastiles",false);document.body.classList.remove("hastiles");applyOverlayOpacity()}scheduleStaleSweep()};
      img.src=bm.url(d.z,d.ux,d.y); img._d=d; tileEls.set(key,img); pane.appendChild(img);
    }
    img.className=(img.classList.contains("ld")?"ld ":"")+(d.lvl==="b"?"b":"f")+(img.classList.contains("err")?" err":"");
    if(final||!img._placed){placeTile(img,d);img._placed=true}
  }
  for(const [key,img] of tileEls){ if(!keys.has(key)){ if(final) placeTile(img,img._d); img.classList.remove("f"); img.classList.add("s"); img._stale=true } else img._stale=false }
  if(!final) paneTransform();
  scheduleStaleSweep(final?1600:0);
  applyOverlayOpacity();
}
function scheduleStaleSweep(force){
  clearTimeout(staleTimer);
  staleTimer=setTimeout(()=>{
    let pending=0; for(const img of tileEls.values()) if(!img._stale&&!img.classList.contains("ld")) pending++;
    if(pending&&!force) return;
    for(const [key,img] of [...tileEls]) if(img._stale){img.remove();tileEls.delete(key)}
  },force||150);
}
function applyOverlayOpacity(){
  if(!TILES) return;
  const on=tilesOk&&!!BASEMAPS[basemap].url, k=T.k;
  const op=!S.area?0.06:k<6?0.55:k<30?0.45:k<120?0.3:k<500?0.12:0;
  // repaint only when the see-through level actually changes (this runs on every tile refresh)
  const key=on?op:-1; if(key!==applyOverlayOpacity.last){applyOverlayOpacity.last=key;requestDraw()}
}
function moveOverlay(){
  if(movePending) return; movePending=true;
  requestAnimationFrame(()=>{movePending=false; if(TILES){paneTransform();const now=performance.now();if(now-(moveOverlay.lt||0)>220){moveOverlay.lt=now;drawTiles()}}
    // mid-move the labels and pins travel with the map picture (see svgMove); they are re-placed only when the map is redrawn
    if(ovR===T) placeOverlay()});
}
function placeOverlay(){ if(!S.area) return;
    gCities.selectAll("g.cty").attr("transform",d=>`translate(${sx(d.px)},${T.applyY(d.py)})`);
    gPins.selectAll("g.pn").attr("transform",d=>`translate(${sx(d.px)},${T.applyY(d.py)}) scale(${S.sel.type==="place"&&S.sel.id===d.p.id?1.25:1})`);
    gPins.selectAll("g.cl").attr("transform",d=>`translate(${sx(d.cx)},${T.applyY(d.cy)})`);
    gPins.selectAll("g.ch").attr("transform",d=>`translate(${sx(d.cx)+(d.dx||0)},${T.applyY(d.cy)+(d.dy||0)})`);
    gWarn.selectAll("g.warn").attr("transform",d=>`translate(${sx(d.px)},${T.applyY(d.py)})`);
    gWarn.selectAll("g.found").attr("transform",d=>`translate(${sx(d.px)},${T.applyY(d.py)})`);
    if(!ovPending)importantFeed.draw();
}
