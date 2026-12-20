"use strict";
/* the part of the map not covered by the top bar, the sheet and the tab bar: [top,bottom] in map px.
   A selection opens the sheet halfway on phones, so that is the space it is framed into. */
function viewArea(){
  if(!MOB()) return [40,H];
  const top=Math.round(($(".topbar")?.getBoundingClientRect().bottom||100)-$("#mapwrap").getBoundingClientRect().top+8);
  const cover=sheet.state==="peek"?sumH()+18:sheetVis(sheet.state==="full"?"half":sheet.state);
  return [top,Math.max(top+120,H-tabH()-cover-8)];
}
function zoomToFeature(f,pad=0.85,max=60){
  let [[x0,y0],[x1,y1]]=path.bounds(f);
  // a country across the 180th meridian (Russia, the US, Fiji): measure it the short way round
  if(TILES){const [[l0],[l1]]=d3.geoBounds(f);if(l1<l0){x0=proj([l0,0])[0];x1=x0+(l1+360-l0)/360*mercW()}}
  const [vt,vb]=viewArea(), vh=vb-vt;
  const k=Math.min(max,pad/Math.max((x1-x0)/W,(y1-y0)/vh));
  const t=d3.zoomIdentity.translate(W/2,vt+vh/2).scale(k).translate(-(x0+x1)/2,-(y0+y1)/2);
  fly(t);
}
function zoomToPoint(lat,lng,k=60){
  const [x,y]=proj([lng,lat]);const [vt,vb]=viewArea();
  fly(d3.zoomIdentity.translate(W/2,(vt+vb)/2).scale(k).translate(-x,-y));
}
let ovPending=false;
function scheduleOverlay(){if(ovPending)return;ovPending=true;requestAnimationFrame(()=>{ovPending=false;drawOverlay()})}
function drawOverlay(){
  if(TILES)drawTiles(true);
  drawFound();
  const routing=drawCityTrip();
  const modes=$(".pin-modes");
  if(modes.hidden!==!!routing){modes.hidden=!!routing;topH()}
  if(!routing){
    const home=!S.area;
    gAreas.style("display","none");
    gCities.style("display",home?"none":null);
    gPins.style("display",home?"none":null);
    if(!home){const occ=[];drawWarn(occ);drawPins(occ);drawCities(occ)}
  }
  importantFeed.draw();
}
// Kosovo ↔ Serbia: the one border where the order of the trip matters
const WARN=[{id:"ks",lat:42.989,lng:21.215,k:"XK",title:"Косово → Сербия",text:"Если въехать в Косово из Албании, Северной Македонии или через аэропорт Приштины, а выехать в Сербию, Сербия может не пустить: такой въезд она считает незаконным пересечением своей границы. Из Сербии в Косово и обратно — обычно без проблем."}];
function mapOverview(){return T.k<Math.max(2.2,kMin()*1.25)}
function drawWarn(occ){
  const vis=!mapOverview();
  const g=gWarn.selectAll("g.warn").data(vis?WARN:[],d=>d.id).join(en=>{const g=en.append("g").attr("class","warn");
    g.append("circle").attr("r",13);g.append("text").attr("class","warn-i").attr("y",5).text("!");
    g.on("click",(e,d)=>{e.stopPropagation();hideTip();select({type:"country",k:d.k},true)})
     .on("mousemove",(e,d)=>tipAt(e,`<b>⚠ ${esc(d.title)}</b>${esc(d.text)}`)).on("mouseleave",hideTip);return g});
  g.each(d=>{const q=proj([d.lng,d.lat]);d.px=q[0];d.py=q[1];
    const x=sx(d.px),y=T.applyY(d.py);
    occ.push([x-15,y-15,x+15,y+15]);
  }).attr("transform",d=>`translate(${sx(d.px)},${T.applyY(d.py)})`);
}
function hits(b,occ){return occ.some(o=>!(b[2]<o[0]||b[0]>o[2]||b[3]<o[1]||b[1]>o[3]))}
const _tw=document.createElement("canvas").getContext("2d"),_twc=new Map();
function textW(t,px){const k=px+"|"+t;let v=_twc.get(k);if(v==null){_tw.font=`600 ${px}px Manrope, system-ui, sans-serif`;v=_tw.measureText(t).width;_twc.set(k,v)}return v}
/* With the whole world in view only a few landmark cities are labelled (3–4 per continent) plus the capitals of
   the chosen passports; once a country is open or the map is zoomed in, the usual labels come back. */
const WORLD_CITIES=new Set(["GB|London","FR|Paris","IT|Rome","TR|Istanbul","JP|Tokyo","CN|Beijing","AE|Dubai","TH|Bangkok",
  "EG|Cairo","NG|Lagos","KE|Nairobi","ZA|Cape Town","US|New York","US|Los Angeles","MX|Mexico City","CA|Toronto",
  "BR|Rio de Janeiro","AR|Buenos Aires","PE|Lima","CL|Santiago","AU|Sydney","NZ|Auckland"]);
const DETAIL_K=4;
function worldCityVisible(iso,en,cap,home){
  return WORLD_CITIES.has(iso+"|"+en)||(cap&&home.has(iso));
}
function cityRankAtScale(k){return Math.min(10,Math.floor(1+Math.log2(k)*1.35))}
function drawCities(occ){
  if(TILES&&tilesOk&&BASEMAPS[basemap].url&&T.k>=14){gCities.selectAll("g.cty").remove();return}
  const k=T.k, maxRank=cityRankAtScale(k), selK=S.sel.k;
  const out=[]; let budget=window.innerWidth<=860?60:120;
  const world=!selK&&k<DETAIL_K, home=new Set(S.pass.map(p=>p.toUpperCase()));
  for(const c of S.cities){
    const [ru,en,lat,lon,iso,adm,pop,rank,cap]=c;
    if(world){if(!worldCityVisible(iso,en,cap,home))continue}
    else if(!inA(iso)) continue;
    const boost=(selK&&iso===selK)?2:0;
    if(!world&&rank>maxRank+boost && !(cap&&k>2.2)) continue;
    const p=proj([lon,lat]); if(!p) continue;
    const x=sx(p[0]), y=T.applyY(p[1]);
    if(x<-20||y<-20||x>W+20||y>H+20) continue;
    const big=cap||pop>3e6, nat=c[9]||"";
    // native name on top, Russian underneath in the same style a size smaller
    const w=Math.max(textW(nat||ru,big?12.5:11),nat?textW(ru,big?10.5:9.5):0)+10, h=nat?26:14;
    const box=[x-4,y-7,x+6+w,y-7+h];
    if(hits(box,occ)) continue;
    occ.push(box); out.push({c,x,y,big,cap,px:p[0],py:p[1]});
    if(--budget<=0) break;
  }
  const sel=S.sel.type==="city"?S.sel.key:null;
  const g=gCities.selectAll("g.cty").data(out,d=>d.c[4]+d.c[1]).join(enter=>{
    const g=enter.append("g").attr("class","cty").attr("opacity",0);
    g.transition().duration(REDUCED?0:280).attr("opacity",1);
    g.append("circle").attr("class","c-dot");
    g.append("text").attr("class","c-lab");
    g.on("click",(e,d)=>{if(S.pickCb)return;e.stopPropagation();select({type:"city",key:cityKey(d.c)},true)});
    return g;},u=>u,ex=>ex.transition().duration(REDUCED?0:180).attr("opacity",0).remove());
  g.attr("transform",d=>`translate(${d.x},${d.y})`);
  g.select("circle").attr("r",d=>d.cap?3.4:2.6).classed("cap",d=>d.cap).classed("sel",d=>cityKey(d.c)===sel);
  g.select("text").attr("x",6).attr("y",4).classed("big",d=>d.big).classed("sel",d=>cityKey(d.c)===sel).each(function(d){
    const nat=d.c[9]||"", key=nat+"|"+d.c[0]; if(this.__k===key) return; this.__k=key;
    const t=d3.select(this); t.selectAll("tspan").remove(); t.text(null);
    if(!nat){t.text(d.c[0]);return}
    t.append("tspan").attr("x",6).attr("dy",0).text(nat);
    t.append("tspan").attr("class","c-ru").attr("x",6).attr("dy",d.big?12:11).text(d.c[0]);
  });
}
const PIN_PATH="M0,0 C-2,-6 -12,-12 -12,-22 A12,12 0 1,1 12,-22 C12,-12 2,-6 0,0Z";
function tipAt(e,html){const t=$("#tip");const r=$("#mapwrap").getBoundingClientRect();t.innerHTML=html;t.style.display="block";t.style.left=Math.min(e.clientX-r.left+14,W-270)+"px";t.style.top=(e.clientY-r.top+14)+"px"}
function flagNode(sel,k,r){
  sel.selectAll("*").remove();
  const src=S.flags?.[k];
  sel.append("circle").attr("r",r+1.5).attr("fill","#fff");
  if(src) sel.append("image").attr("href",src).attr("x",-r).attr("y",-r).attr("width",2*r).attr("height",2*r).attr("clip-path","url(#flagclip2)").attr("preserveAspectRatio","xMidYMid slice");
  else sel.append("text").attr("class","flag-code").attr("y",3.5).text((k||"?").slice(0,2));
}
