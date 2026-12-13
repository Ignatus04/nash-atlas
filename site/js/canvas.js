"use strict";
/* ---------- map ---------- */
const svg=d3.select("#map");
svg.append("defs").html('<clipPath id="flagclip" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath>');
const TILES=STANDALONE;
{const defs=svg.append("defs");[3,4].forEach(l=>{const p=defs.append("pattern").attr("id","zh"+l).attr("class","zh").attr("width",8).attr("height",8).attr("patternUnits","userSpaceOnUse").attr("patternTransform","rotate(45)");p.append("rect").attr("width",8).attr("height",8).attr("fill",SAFE[l].c).attr("fill-opacity",.18);p.append("line").attr("x1",0).attr("y1",0).attr("x2",0).attr("y2",8).attr("stroke",SAFE[l].c).attr("stroke-width",3.2)})}
{const pt=svg.append("defs").append("pattern").attr("id","dfHatch").attr("width",7).attr("height",7).attr("patternUnits","userSpaceOnUse").attr("patternTransform","rotate(45)");pt.append("line").attr("x1",0).attr("y1",0).attr("x2",0).attr("y2",7).attr("stroke","rgba(20,25,45,.32)").attr("stroke-width",1.4);}
const root=svg.append("g"), world=root.append("g").attr("id","wrld"), gTiles=world.append("g").attr("class","tiles"), gBase=world.append("g"), gCountries=world.append("g"), gZones=world.append("g").attr("class","zones"), gDF=world.append("g").attr("class","df"), gAreas=world.append("g"), gAdm=world.append("g"), gFocus=world.append("g").attr("class","focus"), gCopies=root.append("g").attr("class","copies"), ovSvg=d3.select("#ov"), overlay=ovSvg.append("g"), gCities=overlay.append("g"), gPins=overlay.append("g"), gWarn=overlay.append("g");
ovSvg.append("defs").html('<clipPath id="flagclip2" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath>');
/* ---------- ?perf: a small smoothness meter for checking on a real phone (hidden otherwise) ---------- */
const PERF=/[?&]perf\b/.test(location.search);
const perfStat={draws:0,drawMs:0,drawMax:0};
function perfDraw(ms){if(!PERF)return;perfStat.draws++;perfStat.drawMs=ms;perfStat.drawMax=Math.max(perfStat.drawMax,ms)}
if(PERF){
  const el=document.createElement("div"); el.id="perfHud";
  el.style.cssText="position:fixed;left:8px;top:calc(var(--safe-top) + 110px);z-index:99;font:600 11px/1.35 ui-monospace,Menlo,monospace;color:#d6f5e3;background:rgba(0,0,0,.72);padding:6px 8px;border-radius:8px;pointer-events:none;white-space:pre";
  document.body.appendChild(el);
  let last=performance.now(); const fr=[];
  const loop=(t)=>{const dt=t-last;last=t;fr.push([t,dt]);while(fr.length&&fr[0][0]<t-3000)fr.shift();
    const s1=fr.filter(f=>f[0]>t-1000), fps=s1.length, worst=Math.max(0,...fr.map(f=>f[1])), long=fr.filter(f=>f[1]>34).length;
    el.textContent=`Canvas · ${fps} fps   худший кадр ${worst.toFixed(0)} мс\nдолгих кадров (3 с) ${long}\nперерисовка ${perfStat.drawMs.toFixed(1)} мс  макс ${perfStat.drawMax.toFixed(1)}\nперерисовок ${perfStat.draws}  k ${T.k.toFixed(1)}  dpr ${devicePixelRatio}`;
    requestAnimationFrame(loop)}; requestAnimationFrame(loop);
}
/* ---------- the map itself is painted on a canvas ----------
   SVG with ~250 detailed country outlines is re-rasterised by iPhone Safari on every pinch step; a canvas is a
   plain bitmap that the GPU just scales, and repainting it from cached Path2D shapes takes a few milliseconds.
   The SVG above it keeps only light, interactive bits (regions of the open country). Paths are in projected
   units; the canvas transform applies the zoom, so line widths are divided by k to stay constant on screen. */
const cvs=document.createElement("canvas"); cvs.id="cmap"; cvs.setAttribute("aria-hidden","true");
document.getElementById("mapwrap").insertBefore(cvs,document.getElementById("map"));
const cx=cvs.getContext("2d");
let CDPR=1;
function sizeCanvas(){const w=W+2*OVS,h=H+2*OVS;
  // the phone's own density (3 on iPhone), lowered only if the canvas would get too big for Safari
  CDPR=Math.min(window.devicePixelRatio||1,3,Math.sqrt(1.3e7/(w*h)));
  Object.assign(cvs.style,{left:-OVS+"px",top:-OVS+"px",width:w+"px",height:h+"px",transformOrigin:`${OVS}px ${OVS}px`});
  cvs.width=Math.round(w*CDPR); cvs.height=Math.round(h*CDPR)}
// CSS colours ("var(--st-free)") resolved once for the canvas
const cssC=new Map();
function rc(v){if(!v||!v.startsWith("var("))return v;let c=cssC.get(v);if(c==null){c=getComputedStyle(document.documentElement).getPropertyValue(v.slice(4,-1)).trim()||"#3d4a60";cssC.set(v,c)}return c}
// Cache projected SVG paths for overlays.
const P2=new Map(); // string -> Path2D
const p2=d=>{if(!d)return null;let p=P2.get(d);if(!p){p=new Path2D(d);P2.set(d,p)}return p};
let cvShapes={grat:null,sphere:null,df:[],front:null,ks:null,zones:[],focus:null};
let cvColors=new Map(), cvFrom=null, cvAnim=null, hoverK=null;
// hatches drawn at screen scale whatever the zoom
const hatchCache=new Map();
function hatch(key,draw,size){let pat=hatchCache.get(key);if(!pat){const c=document.createElement("canvas"),n=Math.round(size*CDPR);c.width=c.height=n;const g=c.getContext("2d");g.scale(CDPR,CDPR);draw(g,size);pat=cx.createPattern(c,"repeat");hatchCache.set(key,pat)}return pat}
function zoneHatch(l){return hatch("z"+l+CDPR,(g,s)=>{g.fillStyle=SAFE[l].c;g.globalAlpha=.18;g.fillRect(0,0,s,s);g.globalAlpha=1;g.strokeStyle=SAFE[l].c;g.lineWidth=3.2;g.beginPath();g.moveTo(0,-1);g.lineTo(0,s+1);g.stroke()},8)}
function dfHatch(){return hatch("df"+CDPR,(g,s)=>{g.strokeStyle="rgba(20,25,45,.32)";g.lineWidth=1.4;g.beginPath();g.moveTo(0,-1);g.lineTo(0,s+1);g.stroke()},7)}
function patAt(pat,k){if(pat.setTransform)pat.setTransform(new DOMMatrix().scaleSelf(1/(CDPR*k)).rotateSelf(45));return pat}
// the outline of the open country without the seam where the data cuts it at the date line
const selOl=new Map();
function selOutline(f){if(selOl.has(f))return selOl.get(f);
  const g=f.geometry, polys=g.type==="Polygon"?[g.coordinates]:g.type==="MultiPolygon"?g.coordinates:[], lines=[];
  const seam=(a,b)=>Math.abs(a[0])>179.99&&Math.abs(b[0])>179.99;
  for(const poly of polys)for(const ring of poly){let cur=[ring[0]];for(let i=1;i<ring.length;i++){if(seam(ring[i-1],ring[i])){if(cur.length>1)lines.push(cur);cur=[ring[i]]}else cur.push(ring[i])}if(cur.length>1)lines.push(cur)}
  const d=path({type:"MultiLineString",coordinates:lines}), p=d?new Path2D(d):null; selOl.set(f,p); return p}
// lines with the stretch along the date line taken out (the data cuts Chukotka, Fiji and others there)
function noSeam(ml){const out=[];for(const line of ml.coordinates){let cur=[line[0]];for(let i=1;i<line.length;i++){if(Math.abs(line[i][0])>179.99&&Math.abs(line[i-1][0])>179.99){if(cur.length>1)out.push(cur);cur=[line[i]]}else cur.push(line[i])}if(cur.length>1)out.push(cur)}return {type:"MultiLineString",coordinates:out}}
// the stretch of a country's outline that runs along the date line, painted over in the country's colour
const seamP=new Map();
function seamPath(f){let p=seamP.get(f);if(!p){const g=f.geometry,polys=g.type==="Polygon"?[g.coordinates]:g.coordinates,ls=[];
  for(const poly of polys)for(const ring of poly)for(let i=1;i<ring.length;i++)if(Math.abs(ring[i][0])>179.99&&Math.abs(ring[i-1][0])>179.99)ls.push([ring[i-1],ring[i]]);
  p=new Path2D(path({type:"MultiLineString",coordinates:ls})||"");seamP.set(f,p)}return p}
const seamC=new Map();
function seamCountry(f){let v=seamC.get(f);if(v==null){v=false;const g=f.geometry;const polys=g.type==="Polygon"?[g.coordinates]:g.type==="MultiPolygon"?g.coordinates:[];
  outer:for(const poly of polys)for(const ring of poly)for(let i=1;i<ring.length;i++)if(Math.abs(ring[i][0])>179.99&&Math.abs(ring[i-1][0])>179.99){v=true;break outer}seamC.set(f,v)}return v}
let drawQ=false;
function requestDraw(){if(drawQ)return;drawQ=true;requestAnimationFrame(()=>{drawQ=false;drawCanvas()})}
function drawCanvas(){
  if(!S.countries?.length||!proj) return;
  const t0=performance.now(), t=R, k=t.k, lw=1/k, tiles=svg.classed("hastiles"), moving=svg.classed("moving");
  cx.setTransform(1,0,0,1,0,0); cx.clearRect(0,0,cvs.width,cvs.height);
  const op=tiles?(()=>{const kk=T.k;return !S.area?0.06:kk<6?0.55:kk<30?0.45:kk<120?0.3:kk<500?0.12:0})():1;
  // which copies of the world reach into the drawn area
  const offs=[0]; if(TILES){const Wm=mercW(),c=(W/2-t.x)/k,half=(W/2+OVS)/k,t0x=proj.translate()[0];
    for(let n=Math.ceil((c-half-t0x-Wm/2)/Wm);n<=Math.floor((c+half-t0x+Wm/2)/Wm);n++) if(n) offs.push(n)}
  const cols=cvColors, sel=S.sel.k;
  for(const n of offs){
    const ox=TILES?n*mercW():0;
    const lod=visibleCountryPaths(t,ox);
    cx.setTransform(CDPR*k,0,0,CDPR*k,CDPR*(OVS+t.x+ox*k),CDPR*(OVS+t.y));
    if(!tiles&&cvShapes.sphere){cx.fillStyle=rc("var(--ocean-2)");cx.fill(cvShapes.sphere)}
    if(!tiles&&cvShapes.grat){cx.strokeStyle="#1a2a42";cx.lineWidth=.6*lw;cx.stroke(cvShapes.grat)}
    cx.globalAlpha=op;
    for(const [f,pth] of lod){const kk=f.properties.k;cx.fillStyle=cols.get(kk)||"#22324c";
      if(kk===hoverK){cx.globalAlpha=op*(tiles?.7:.82);cx.fill(pth);cx.globalAlpha=op}else cx.fill(pth)}
    cx.globalAlpha=1;
    {cx.strokeStyle=tiles?"rgba(30,35,55,.45)":rc("var(--ocean)");cx.lineWidth=(tiles?1:.6)*lw;cx.lineJoin="round";
      for(const pth of lod.values()) cx.stroke(pth);
      // countries the data cuts at the date line are filled once more, so the cut doesn't show as a border
      cx.globalAlpha=op; for(const [f,pth] of lod) if(seamCountry(f)){const c=cols.get(f.properties.k)||"#22324c";cx.fillStyle=c;cx.fill(pth);cx.strokeStyle=c;cx.lineWidth=3*lw;cx.stroke(seamPath(f))} cx.globalAlpha=1}
    // zones (safety), disputed territories, lines of control
    cx.globalAlpha=op;for(const x of cvShapes.parts||[]){const c=cols.get(x.dk);if(c&&c!==cols.get(x.ow)){cx.fillStyle=c;cx.fill(x.p)}}cx.globalAlpha=1;
    const zOp=tiles?Math.max(op,.35):1;
    for(const z of cvShapes.zones){cx.globalAlpha=zOp;cx.fillStyle=z.hatch?patAt(zoneHatch(z.l),k):z.c;cx.fill(z.p);
      cx.globalAlpha=.9;cx.strokeStyle=SAFE[z.l].c;cx.lineWidth=1.2*lw;cx.stroke(z.p)}
    cx.globalAlpha=1;
    for(const p of cvShapes.df){cx.fillStyle=patAt(dfHatch(),k);cx.fill(p)}
    if(cvShapes.front){cx.setLineDash([6*lw,3*lw]);cx.strokeStyle="#b3261e";cx.lineWidth=2*lw;cx.stroke(cvShapes.front);cx.setLineDash([])}
    if(cvShapes.ks){cx.setLineDash([7*lw,4*lw]);cx.strokeStyle="#f2a93b";cx.lineWidth=3*lw;cx.stroke(cvShapes.ks);cx.setLineDash([])}
    // the open country gets a light outline
    if(sel){const f=S.cByK.get(sel),pth=f&&(seamCountry(f)?selOutline(f):countryShape(f).outline);if(pth){cx.strokeStyle=tiles?"#14213a":"#fff";cx.lineWidth=(tiles?2:1.6)*lw;cx.stroke(pth)}}
  }
  // everything outside the focused area is dimmed (drawn once, not per copy: the mask covers the whole canvas)
  // the hole is cut in every copy of the world, so a country across the date line (Chukotka, Fiji) stays lit on both sides
  if(cvShapes.focus&&!document.body.classList.contains("tilesmode")){
    cx.setTransform(CDPR*k,0,0,CDPR*k,CDPR*(OVS+t.x),CDPR*(OVS+t.y));
    const fp=new Path2D(), x0=(-OVS-t.x)/k-1, y0=(-OVS-t.y)/k-1;
    fp.rect(x0,y0,(W+2*OVS)/k+2,(H+2*OVS)/k+2);
    for(const n of offs) fp.addPath(cvShapes.focus.h,new DOMMatrix([1,0,0,1,TILES?n*mercW():0,0]));
    cx.globalAlpha=cvShapes.focus.a; cx.fillStyle=tiles?"rgba(18,26,44,.38)":"rgba(6,12,24,.5)"; cx.fill(fp,"evenodd");
    if(!moving&&!cvShapes.focus.isCountry){cx.strokeStyle=tiles?"rgba(18,26,44,.18)":"rgba(6,12,24,.25)";cx.lineWidth=10*lw;cx.lineJoin="round";
      for(const n of offs){if(n){cx.save();cx.translate(TILES?n*mercW():0,0);cx.stroke(cvShapes.focus.h);cx.restore()}else cx.stroke(cvShapes.focus.h)}}
    cx.globalAlpha=1}
  perfDraw(performance.now()-t0);
}
// The mask, fill and outline share a native canvas path. Bounds include every
// projected vertex, including intersections added by the projection's clipping.
let countryShapes=new WeakMap();
function countryShape(feature){
  let shape=countryShapes.get(feature);
  if(shape)return shape;
  const outline=new Path2D();
  shape={outline,left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
  function include(x,y){
    shape.left=Math.min(shape.left,x);shape.right=Math.max(shape.right,x);
    shape.top=Math.min(shape.top,y);shape.bottom=Math.max(shape.bottom,y);
  }
  const context={
    moveTo(x,y){include(x,y);outline.moveTo(x,y)},
    lineTo(x,y){include(x,y);outline.lineTo(x,y)},
    closePath(){outline.closePath()}
  };
  d3.geoPath(proj,context)(feature);
  countryShapes.set(feature,shape);
  return shape;
}
function visibleCountryPaths(t,offset){
  const pad=OVS+4,left=(-pad-t.x)/t.k-offset,right=(W+pad-t.x)/t.k-offset;
  const top=(-pad-t.y)/t.k,bottom=(H+pad-t.y)/t.k;
  const visible=new Map();
  for(const feature of cvCountries()){
    const shape=countryShape(feature);
    if(shape.right>=left&&shape.left<=right&&shape.bottom>=top&&shape.top<=bottom)
      visible.set(feature,shape.outline);
  }
  return visible;
}
function cvCountries(){return TILES?S.countries.filter(f=>f.properties.k!=="AQ"):S.countries}
// colours: fade from the old to the new over half a second when the layer or the selection changes
function cvSetColors(animate){
  const next=new Map(cvCountries().map(f=>[f.properties.k,rc(colorFor(f.properties.k))]));
  for(const x of S.safeParts||[]) if(!next.has(x.dk)) next.set(x.dk,rc(colorFor(x.dk)));
  if(!animate||REDUCED||!cvColors.size){cvColors=next;cvAnim=null;requestDraw();return}
  const from=cvColors, ks=[...next.keys()].filter(k=>from.get(k)!==next.get(k)); if(!ks.length){cvColors=next;requestDraw();return}
  const ip=new Map(ks.map(k=>[k,d3.interpolateRgb(from.get(k)||next.get(k),next.get(k))])), t0=performance.now(), me={};
  cvAnim=me;
  (function step(){if(cvAnim!==me)return;const u=Math.min(1,(performance.now()-t0)/500),e=d3.easeCubicInOut(u);
    const m=new Map(next);for(const [k,f] of ip)m.set(k,f(e));cvColors=m;drawCanvas();if(u<1)requestAnimationFrame(step);else{cvColors=next;cvAnim=null}})();
}
// pointer: countries are found by geometry, not by DOM elements
let hoverQ=null;
function bindCanvasPointer(){
  svg.on("click.cty",e=>{if(S.pickCb||e.defaultPrevented)return;if(e.target.closest&&e.target.closest(".adm1"))return;const k=hitCountry(e);if(k)select({type:"country",k},true)});
  if(matchMedia("(hover:hover)").matches){
    svg.on("mousemove.cty",e=>{if(document.body.classList.contains("moving"))return;hoverQ=e;requestAnimationFrame(()=>{if(!hoverQ)return;const ev=hoverQ;hoverQ=null;
      const k=ev.target.closest&&ev.target.closest(".adm1")?S.sel.k:hitCountry(ev);
      if(k!==hoverK){hoverK=k;svg.style("cursor",k?"pointer":null);requestDraw()}
      if(k&&!(ev.target.closest&&ev.target.closest(".adm1")))showTip(ev,k);else if(!k)hideTip()})});
    svg.on("mouseleave.cty",()=>{hoverQ=null;if(hoverK){hoverK=null;requestDraw()}hideTip()});
  }
}
let W=0,H=0,proj,path,zoom,T=d3.zoomIdentity;
