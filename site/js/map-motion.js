"use strict";
/* Fast moves. Redrawing ~250 country outlines on every frame is what made the map stutter on phones.
   While the map moves, the drawing made at R is shifted and scaled as a picture (the GPU does that);
   it is redrawn at T when the move ends, or sooner if the picture has drifted too far or blurred.
   The drawing extends OVS px past each edge so a drag doesn't uncover empty space. Gestures are
   caught by the container (zt), which never moves. */
const zt=d3.select("#mapwrap"); let R=d3.zoomIdentity, OVS=0, lastDraw=0;
function renderAt(){R=T;lastDraw=performance.now();root.attr("transform",T);svg.style("transform",null);cvs.style.transform="";updateCopies();drawCanvas();scheduleDetailedBorders()}
/* the labels and pins keep their own anchor (ovR) for the whole gesture: they ride as one picture and are
   re-placed once, when the move ends — however many places there are */
let ovR=d3.zoomIdentity;
function ovMove(){if(ovR===T){ovSvg.style("transform",null);return}const s=T.k/ovR.k;ovSvg.style("transform",`translate(${T.x-ovR.x*s}px,${T.y-ovR.y*s}px) scale(${s})`)}
function renderAll(){renderAt();ovR=T;ovSvg.style("transform",null);placeOverlay()}
function svgMove(){
  const s=T.k/R.k, dx=T.x-R.x*s, dy=T.y-R.y*s;
  const far=s>1.25||s<0.65||Math.abs(dx)>OVS*0.75||Math.abs(dy)>OVS*0.75;
  if(far&&performance.now()-lastDraw>(s>1?60:120)){svg.classed("moving",true);world.classed("moving",true);renderAt();ovMove();return}
  const tf=`translate(${dx}px,${dy}px) scale(${s})`; svg.style("transform",tf); cvs.style.transform=tf; ovMove();
}
function size(){const r=$("#mapwrap").getBoundingClientRect();W=r.width;H=r.height;
  OVS=Math.round(Math.min(300,Math.min(W,H)*0.4));
  svg.attr("viewBox",[-OVS,-OVS,W+2*OVS,H+2*OVS]).style("left",-OVS+"px").style("top",-OVS+"px").style("width",W+2*OVS+"px").style("height",H+2*OVS+"px").style("transform-origin",`${OVS}px ${OVS}px`);
  d3.select("#ov").attr("viewBox",[0,0,W,H]); if(typeof sizeCanvas==="function")sizeCanvas()}
function setupProjection(){
  countryShapes=new WeakMap();
  const mob=MOB(), [vt,vb]=mob?viewArea():[70,H];
  const ext=mob?[[8,vt],[W-8,vb]]:[[10,70],[W-10,H-10]];
  proj=TILES?d3.geoMercator().fitExtent(ext,{type:"MultiPoint",coordinates:[[-179.9,-56],[179.9,78]]}):d3.geoNaturalEarth1().fitExtent(ext,{type:"Sphere"});
  path=d3.geoPath(proj).digits(S.detailedBorders?7:3); if(typeof selOl!=="undefined"){selOl.clear();seamP.clear()}
}
