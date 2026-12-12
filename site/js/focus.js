"use strict";
/* ---------- focus: dim + blur everything outside the current area/country/region/city ---------- */
let focusGeo=null;
function focusFor(sel){
  if(!S.area||sel.type==="home") return null;
  if(sel.type==="area") return S.areaGeo.get(sel.id)||null;
  if(sel.type==="country"||sel.type==="list") return S.cByK.get(sel.k)||null;
  if(sel.type==="region") return admById(sel.id)||null;
  if(sel.type==="city"||sel.type==="place"){
    let c=null;
    if(sel.type==="city") c=cityByKey(sel.key);
    else {const p=S.places.get(sel.id); if(p){const ck=placeCity(p); c=ck?cityByKey(ck):null; if(!c) return d3.geoCircle().center([p.lng,p.lat]).radius(3/111)()}}
    if(!c) return null;
    const ck=cityKey(c);
    const ug=S.urban?.[ck]; if(ug) return {type:"Feature",properties:{},geometry:ug};
    let r=0;
    for(const p of S.places.values()) if(placeCity(p)===ck) r=Math.max(r,distKm(c[2],c[3],p.lat,p.lng)*1.15+0.6);
    if(!r) r=c[6]>2e6?12:c[6]>5e5?7:4;
    return d3.geoCircle().center([c[3],c[2]]).radius(r/111).precision(2)();
  }
  return null;
}
function worldRect(){const a=proj.invert?null:null;const w=mercOrSphere();return `M${w[0]},${w[1]}H${w[2]}V${w[3]}H${w[0]}Z`}
function mercOrSphere(){const pad=Math.max(W,H)*3;return [-pad,-pad,W+pad,H+pad]}
let urbanP;
function ensureUrban(){if(!urbanP)urbanP=getData("urban").then(u=>{S.urban=u;if(S.sel.type==="city"||S.sel.type==="place")updateFocus()}).catch(e=>{urbanP=null;console.warn("urban",e)});return urbanP}
function updateFocus(){
  if(!S.urban&&(S.sel.type==="city"||S.sel.type==="place"))ensureUrban();
  const g=focusFor(S.sel); focusGeo=g;
  const isCountry=S.sel.type==="country"||S.sel.type==="list";
  const hole=g&&(isCountry?countryShape(g).outline:p2(simplePath(g,focusZoomFor(S.sel))));
  const had=cvShapes.focus; cvShapes.focus=hole?{h:hole,a:had?1:0,isCountry}:null;
  if(cvShapes.focus&&!had&&!REDUCED){const f=cvShapes.focus,t0=performance.now();(function st(){if(cvShapes.focus!==f)return;f.a=Math.min(1,(performance.now()-t0)/400);drawCanvas();if(f.a<1)requestAnimationFrame(st)})()}
  else requestDraw();
  if(TILES&&document.body.classList.contains("tilesmode")&&!(zt.node().__transition&&Object.keys(zt.node().__transition).length)) drawPaneFocus();
  updateFocusBlur();
}
function focusZoomFor(sel){return sel.type==="area"?3:sel.type==="country"||sel.type==="list"?12:sel.type==="region"?40:400}
// project + Douglas–Peucker so the dim mask stays light at the zoom it is viewed at
function simplePath(g,k,pj){
  const tol=0.7/k, rings=[]; let cur=null;
  const ctx={moveTo(x,y){cur=[[x,y]];rings.push(cur)},lineTo(x,y){cur.push([x,y])},closePath(){},arc(){},rect(){}};
  d3.geoPath(pj||proj,ctx)(g);
  const sq=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2;
  function rdp(pts){if(pts.length<4)return pts;const keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1;const st=[[0,pts.length-1]];
    while(st.length){const [i,j]=st.pop();let md=0,mi=-1;const [ax,ay]=pts[i],[bx,by]=pts[j],dx=bx-ax,dy=by-ay,L=dx*dx+dy*dy||1e-12;
      for(let m=i+1;m<j;m++){const t=Math.max(0,Math.min(1,((pts[m][0]-ax)*dx+(pts[m][1]-ay)*dy)/L));const d=(ax+t*dx-pts[m][0])**2+(ay+t*dy-pts[m][1])**2;if(d>md){md=d;mi=m}}
      if(md>tol*tol&&mi>0){keep[mi]=1;st.push([i,mi],[mi,j])}}
    return pts.filter((_,i)=>keep[i])}
  let out="";
  for(const r of rings){if(r.length<3)continue;let mnx=1e9,mny=1e9,mxx=-1e9,mxy=-1e9;for(const p of r){if(p[0]<mnx)mnx=p[0];if(p[0]>mxx)mxx=p[0];if(p[1]<mny)mny=p[1];if(p[1]>mxy)mxy=p[1]}
    if((mxx-mnx)<tol*3&&(mxy-mny)<tol*3)continue;
    const q=rdp(r);if(q.length<3)continue;out+="M"+q.map(p=>p[0].toFixed(3)+","+p[1].toFixed(3)).join("L")+"Z"}
  return out;
}
function screenProj(t){return (TILES?d3.geoMercator():d3.geoNaturalEarth1()).scale(proj.scale()*t.k).translate([proj.translate()[0]*t.k+t.x,proj.translate()[1]*t.k+t.y])}
function drawPaneFocus(){
  const cv=$("#paneFocus"); if(!cv) return;
  const on=focusGeo&&document.body.classList.contains("tilesmode");
  if(!on){cv.width=1;cv.height=1;cv.style.display="none";return}
  const m=Math.round(Math.max(W,H)*0.5), dpr=cvShapes.focus?.isCountry?1:0.5;
  const cw=W+2*m, ch=H+2*m;
  cv.style.display="block"; cv.style.left=-m+"px"; cv.style.top=-m+"px"; cv.style.width=cw+"px"; cv.style.height=ch+"px";
  cv.width=Math.round(cw*dpr); cv.height=Math.round(ch*dpr);
  const ctx=cv.getContext("2d"); ctx.setTransform(dpr,0,0,dpr,m*dpr,m*dpr);
  ctx.clearRect(-m,-m,cw,ch);
  if(cvShapes.focus?.isCountry){
    const mask=new Path2D();
    mask.rect(-m,-m,cw,ch);
    const width=mercW()*T0.k,center=T0.applyX(proj.translate()[0]);
    const first=Math.ceil((-m-center)/width-.5),last=Math.floor((W+m-center)/width+.5);
    for(let n=first;n<=last;n++)
      mask.addPath(cvShapes.focus.h,new DOMMatrix([T0.k,0,0,T0.k,T0.x+n*width,T0.y]));
    ctx.fillStyle="rgba(58,66,84,.55)";ctx.fill(mask,"evenodd");
    return;
  }
  const feather=Math.max(6,Math.min(26,Math.min(W,H)*0.02));
  ctx.filter=`blur(${feather*dpr}px)`;
  ctx.beginPath(); ctx.rect(-m,-m,cw,ch);
  d3.geoPath(screenProj(T0),ctx)(focusGeo);
  ctx.fillStyle="rgba(58,66,84,.55)"; ctx.fill("evenodd");
  ctx.filter="none";
}
let blurEl=null, pendingAreas=false;
function killBlur(){const el=$("#focusBlur");if(el)el.remove();blurEl=null}
function updateFocusBlur(){
  killBlur(); return; // backdrop blur dropped: too costly for smooth animation; the mask below is feathered instead
  const animating=!!zt.node().__transition&&Object.keys(zt.node().__transition).length>0;
  if(!focusGeo||REDUCED||document.body.classList.contains("moving")||animating) return;
  const hole=simplePath(focusGeo,1,screenProj(T));
  const el=document.createElement("div"); el.id="focusBlur"; el.setAttribute("aria-hidden","true");
  el.style.clipPath=el.style.webkitClipPath=`path(evenodd, "M-50,-50H${W+50}V${H+50}H-50Z ${hole}")`;
  $("#mapwrap").insertBefore(el,$("#ov")); blurEl=el;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{if(el.isConnected&&!document.body.classList.contains("moving"))el.classList.add("on")}));
}

