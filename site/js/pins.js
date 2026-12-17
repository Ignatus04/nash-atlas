"use strict";
function drawPins(occ){
  const selId=S.sel.type==="place"?S.sel.id:null;
  const pts=[],total=new Map();
  for(const p of S.places.values()){
    if(S.pinMode!=="all"&&p.status!==S.pinMode)continue;
    if(!isFinite(p.lat)||!isFinite(p.lng)) continue;
    if(!inA(p.k)&&p.id!==selId) continue;
    if(S.filter?.ids&&!S.filter.ids.has(p.id)&&p.id!==selId) continue;
    if(S.filter&&!S.filter.ids&&S.filter.ks&&!S.filter.ks.has(p.k)&&p.id!==selId) continue;
    total.set(p.k,(total.get(p.k)||0)+1);
    const q=proj([p.lng,p.lat]); if(!q) continue;
    const x=sx(q[0]), y=T.applyY(q[1]);
    if(x<-60||y<-60||x>W+60||y>H+80) continue;
    pts.push({p,x,y,px:q[0],py:q[1]});
  }
  // chips: a country far away collapses into one country chip; inside the focus, places in one city collapse into a city chip
  const chips=[];
  {
    const sk=S.sel.k||(S.sel.type==="place"?S.places.get(S.sel.id)?.k:S.sel.type==="city"?cityByKey(S.sel.key)?.[4]:S.sel.type==="region"?admById(S.sel.id)?.properties.k:S.sel.type==="list"?S.lists?.find?.(L=>L.name===S.sel.name)?.k:null);
    const spreadOf=m=>{const xs=m.map(o=>o.x),ys=m.map(o=>o.y);return Math.hypot(d3.max(xs)-d3.min(xs),d3.max(ys)-d3.min(ys))};
    const cand=[];
    const overview=mapOverview(); // whole-world zoom: every country is one chip
    // country chips: the whole country is small on screen and is not the one being looked at
    const byK=d3.group(pts,o=>o.p.k);
    const inCountry=new Set();
    for(const [k,m] of byK){
      if(!k||k===sk||m.length<(overview?2:3)||m.some(o=>o.p.id===selId)||!S.cByK.get(k)) continue;
      // on a continent view every country is one chip; deeper in, only neighbours that are small on screen
      if(spreadOf(m)>(overview?900:240)) continue;
      if(m.length<(overview?0.8:1)*(total.get(k)||0)) continue; // a chip for half a country would undercount
      const mx=d3.median(m,o=>o.px),my=d3.median(m,o=>o.py);
      // possible anchors: real places, nearest to the middle of the country's places first
      const alt=m.slice().sort((a,b)=>Math.hypot(a.px-mx,a.py-my)-Math.hypot(b.px-mx,b.py-my));
      const anchors=[];for(const o of alt){if(anchors.length>=24)break;if(anchors.every(a=>Math.hypot(a.x-o.x,a.y-o.y)>12))anchors.push(o)}
      cand.push({kind:"country",k,label:S.cByK.get(k).properties.ru,compact:overview,m,anchors,id:"country:"+k});
      m.forEach(o=>inCountry.add(o));
    }
    // city chips for the rest
    const byCity=new Map();
    for(const o of pts){if(inCountry.has(o))continue;const ck=placeCity(o.p);if(!ck)continue;(byCity.get(ck)||byCity.set(ck,[]).get(ck)).push(o)}
    for(const [ck,m] of byCity){
      if(ck===S.sel.key||T.k>100||m.length<2||m.some(o=>o.p.id===selId)) continue;
      if(spreadOf(m)>130) continue;
      const c=cityByKey(ck); const q=proj([c[3],c[2]]);
      cand.push({kind:"city",ck,c,k:c[4],label:c[0],nat:c[9]||"",m,x:sx(q[0]),y:T.applyY(q[1]),cx:q[0],cy:q[1],id:"city:"+ck});
    }
    // biggest first; a chip that would overlap another is dropped back into ordinary clustering
    cand.sort((a,b)=>b.m.length-a.m.length);
    const take=new Set(),busy=occ.slice();
    if(cand.length){
      const grouped=new Set(cand.flatMap(c=>c.m));
      for(const o of pts)if(!grouped.has(o))busy.push([o.x-16,o.y+pinY(o.p)-16,o.x+13,o.y+3]);
      const frame=$("#mapwrap").getBoundingClientRect();
      for(const el of document.querySelectorAll(".topbar>*,#attrib,#legend,.zoomctl")){
        const r=el.getBoundingClientRect();
        if(r.width&&r.height)busy.push([r.left-frame.left,r.top-frame.top,r.right-frame.left,r.bottom-frame.top]);
      }
    }
    const OFFS=[[0,0],[0,-40],[0,40],[70,-38],[-70,-38],[70,38],[-70,38],[0,-76],[0,76],[110,0],[-110,0]];
    for(const c of cand){c.stats=pinCounts(c.m.map(o=>o.p));const w=chipW(c)+8;
      const spots=c.anchors||[{x:c.x,y:c.y,px:c.cx,py:c.cy}];
      let got=null;
      // try every anchor in place first, then lifted above or dropped below it on a short leader
      for(const [dx,dy] of (c.kind==="country"?OFFS:OFFS.slice(0,1))){
        for(const a of spots){const x=a.x+dx,y=a.y+dy;const tall=c.nat?6:0;const bx=[x-w/2,y-18-tall,x+w/2,y+24+tall];
          if(x-w/2<4||x+w/2>W-4||y<24||y>H-10) continue;
          if(!hits(bx,busy)){got={a,dx,dy,bx};break}}
        if(got)break}
      if(!got)continue;
      Object.assign(c,{x:got.a.x+got.dx,y:got.a.y+got.dy,cx:got.a.px,cy:got.a.py,dx:got.dx,dy:got.dy,bx:got.bx});
      busy.push(c.bx);chips.push(c);c.m.forEach(o=>take.add(o))}
    for(let i=pts.length-1;i>=0;i--) if(take.has(pts[i])) pts.splice(i,1);
  }
  // greedy grid clustering in screen space
  const R=40, noCluster=T.k>=(TILES?9000:700), grid=new Map(), used=new Uint8Array(pts.length), groups=[];
  pts.forEach((o,i)=>{const key=Math.floor(o.x/R)+","+Math.floor(o.y/R);(grid.get(key)||grid.set(key,[]).get(key)).push(i)});
  const order=pts.map((_,i)=>i).sort((a,b)=>(pts[a].p.id===selId?-1:0)-(pts[b].p.id===selId?-1:0));
  for(const i of order){
    if(used[i]) continue; used[i]=1; const m=[pts[i]];
    if(!noCluster&&pts[i].p.id!==selId){
      const cx=Math.floor(pts[i].x/R), cy=Math.floor(pts[i].y/R);
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
        for(const j of grid.get((cx+dx)+","+(cy+dy))||[]){
          if(used[j]||pts[j].p.id===selId) continue;
          if(Math.hypot(pts[j].x-pts[i].x,pts[j].y-pts[i].y)<R){used[j]=1;m.push(pts[j])}
        }
      }
    }
    groups.push(m);
  }
  // merge groups whose markers would overlap
  if(!noCluster){
    let changed=true,guard=0;
    const cen=g=>({x:d3.mean(g,o=>o.x),y:d3.mean(g,o=>o.y),r:g.length>1?clR(g.length)+3:14});
    while(changed&&guard++<8){
      changed=false;
      for(let i=0;i<groups.length;i++){const A=cen(groups[i]);
        for(let j=i+1;j<groups.length;j++){
          if(groups[i].some(o=>o.p.id===selId)||groups[j].some(o=>o.p.id===selId)) continue;
          const B=cen(groups[j]);
          if(Math.hypot(A.x-B.x,A.y-B.y)<A.r+B.r){groups[i]=groups[i].concat(groups[j]);groups.splice(j,1);changed=true;j--;}
        }}
    }
  }
  const singles=groups.filter(g=>g.length===1).map(g=>g[0]);
  const clusters=groups.filter(g=>g.length>1).map(m=>{
    const x=d3.mean(m,o=>o.x), y=d3.mean(m,o=>o.y);
    const cnt=d3.rollups(m,v=>v.length,o=>o.p.k).sort((a,b)=>b[1]-a[1]);
    const stats=pinCounts(m.map(o=>o.p));
    return {m,x,y,cx:d3.mean(m,o=>o.px),cy:d3.mean(m,o=>o.py),k:cnt[0][0],multi:cnt.length>1,stats,id:"c"+m.map(o=>o.p.id).sort()[0]+m.length};
  });
  // city chips render
  chips.forEach(c=>{const w=chipW(c),h=c.nat?20:15;occ.push([c.x-w/2,c.y-h,c.x+w/2,c.y+h])});
  const gch=gPins.selectAll("g.ch").data(chips,d=>d.id).join(enter=>{
    const g=enter.append("g").attr("class","ch").attr("opacity",0);
    g.transition().duration(REDUCED?0:300).attr("opacity",1);
    g.append("rect").attr("class","ch-bg").attr("rx",15).attr("ry",15).attr("height",30).attr("y",-15);
    g.append("g").attr("class","ch-flag");
    g.append("g").attr("class","ch-status");
    g.append("text").attr("class","ch-t").attr("y",4.5);
    g.append("path").attr("class","ch-tail").attr("d","M-6,14 L0,22 L6,14Z");
    g.insert("path",":first-child").attr("class","ch-lead");
    g.on("click",(e,d)=>{if(S.pickCb)return;e.stopPropagation();hideTip();select(d.kind==="country"?{type:"country",k:d.k}:{type:"city",key:d.ck},true)})
     .on("mousemove",(e,d)=>tipAt(e,`<b>${esc(d.label)}: ${d.m.length} ${ruPlural(d.m.length,"место","места","мест")}</b>${pinSummary(d.stats)}<br>${esc(d.m.slice(0,6).map(o=>o.p.name).join(", "))}${d.m.length>6?"…":""}<br><span style="color:var(--muted)">Нажми, чтобы открыть ${d.kind==="country"?"страну":"карту города"}</span>`))
     .on("mouseleave",hideTip);
    return g;},revivePins,fadePins);
  gch.attr("transform",d=>`translate(${d.x},${d.y})`);
  gch.select(".ch-bg").attr("x",d=>-chipW(d)/2).attr("width",d=>chipW(d)).attr("y",d=>d.nat?-20:-15).attr("height",d=>d.nat?40:30).attr("rx",d=>d.nat?14:15).attr("ry",d=>d.nat?14:15);
  gch.select(".ch-flag").attr("transform",d=>`translate(${-chipW(d)/2+16},0)`).each(function(d){const el=d3.select(this);placeFlag(el,d.k,8)});
  gch.select(".ch-status").attr("transform",d=>`translate(${-chipW(d)/2+16},0)`).each(function(d){statusRing(this,d.stats,10.5,2.6)});
  gch.classed("ch-country",d=>d.kind==="country").classed("visited-soft",softGroup);
  // chip lifted off its place: tail flips toward it and a short leader ends in a dot on the place
  gch.select(".ch-tail").attr("display",d=>d.dx||d.dy?"none":null).attr("d",d=>d.nat?"M-6,19 L0,27 L6,19Z":"M-6,14 L0,22 L6,14Z");
  gch.select(".ch-lead").attr("d",d=>!(d.dx||d.dy)?"":`M0,0 L${-(d.dx||0)},${-(d.dy||0)} m-3,0 a3,3 0 1,0 6,0 a3,3 0 1,0 -6,0`);
  gch.select(".ch-t").each(function(d){
    const x=-chipW(d)/2+30, key=chipTop(d)+"|"+d.nat+"|"+x; if(this.__k===key) return; this.__k=key;
    const t=d3.select(this); t.selectAll("tspan").remove(); t.text(null);
    t.attr("x",x).attr("y",d.nat?-1.5:4.5);
    if(!d.compact)t.append("tspan").text(chipName(d));
    for(const [key,mark,ink] of PIN_SEGMENTS){
      if(d.stats[key])t.append("tspan").attr("fill",ink).text(mark+d.stats[key]+" ");
    }
    if(d.nat)t.append("tspan").attr("class","ch-ru").attr("x",x).attr("dy",13).text(d.label);
  });
  // occupancy: markers first
  singles.forEach(o=>occ.push([o.x-18,o.y+pinY(o.p)-17,o.x+12,o.y+3]));
  clusters.forEach(c=>{const r=clR(c.m.length);occ.push([c.x-r,c.y-r,c.x+r,c.y+r])});
  // clusters
  const gc=gPins.selectAll("g.cl").data(clusters,d=>d.id).join(enter=>{
    const g=enter.append("g").attr("class","cl").attr("opacity",0);
    g.transition().duration(REDUCED?0:300).attr("opacity",1);
    g.append("circle").attr("class","cl-ring");
    g.append("circle").attr("class","cl-body");
    g.append("g").attr("class","cl-status");
    g.append("text").attr("class","cl-n");
    g.append("g").attr("class","cl-flag");
    g.on("click",(e,d)=>{if(S.pickCb)return;e.stopPropagation();hideTip();zoomCluster(d.m)})
     .on("mousemove",(e,d)=>tipAt(e,`<b>${d.m.length} ${ruPlural(d.m.length,"место","места","мест")}</b>${pinSummary(d.stats)}<br>${esc(d.m.slice(0,5).map(o=>o.p.name).join(", "))}${d.m.length>5?"…":""}<br><span style="color:var(--muted)">Нажми, чтобы приблизить</span>`))
     .on("mouseleave",hideTip);
    return g;},revivePins,fadePins);
  gc.attr("transform",d=>`translate(${d.x},${d.y})`);
  gc.classed("visited-soft",softGroup);
  gc.select(".cl-ring").attr("r",d=>clR(d.m.length)+5).attr("fill","#0c1626").attr("opacity",.75);
  gc.select(".cl-body").attr("r",d=>clR(d.m.length)).attr("fill","#f6f9ff");
  gc.select(".cl-status").each(function(d){statusRing(this,d.stats,clR(d.m.length)+2,3.5)});
  gc.select(".cl-n").attr("y",4.5).text(d=>d.m.length);
  gc.select(".cl-flag").attr("transform",d=>{const r=clR(d.m.length);return `translate(${-r*0.72},${-r*0.72})`}).each(function(d){placeFlag(d3.select(this),d.k,7)});
  // singles
  const gs=gPins.selectAll("g.pn").data(singles,d=>d.p.id).join(enter=>{
    const g=enter.append("g").attr("class","pn").attr("opacity",0);
    g.transition().duration(REDUCED?0:300).attr("opacity",1);
    g.append("circle").attr("class","pin-hit").attr("fill","transparent").attr("r",16);
    g.append("ellipse").attr("class","pin-shadow").attr("cx",0).attr("cy",0).attr("rx",5).attr("ry",1.8);
    g.append("circle").attr("class","pin-warn").attr("cy",-22).attr("r",14.5);
    g.append("path").attr("class","pin").attr("d",PIN_PATH);
    g.append("path").attr("class","pin-symbol");
    g.append("g").attr("class","pin-flag");
    g.append("text").attr("class","pin-lab");
    g.on("click",(e,d)=>{if(S.pickCb)return;e.stopPropagation();select({type:"place",id:d.p.id},false)})
     .on("mousemove",(e,d)=>tipAt(e,`<b>${esc(d.p.name)}</b>${placeZone(d.p)?`<span style="color:${SAFE[placeZone(d.p).z.l].c}">⚠ ${esc(SAFE[placeZone(d.p).z.l].label)}${placeZone(d.p).z.p?" (часть региона)":""}</span><br>`:""}${esc(PIN[d.p.status]?.label||"")}${d.p.list?" · список «"+esc(d.p.list)+"»":""}${d.p.tags?.length?" · "+esc(d.p.tags.join(", ")):""}`))
     .on("mouseleave",hideTip);
    return g;},revivePins,fadePins);
  gs.attr("transform",d=>`translate(${d.x},${d.y}) scale(${d.p.id===selId?1.25:1})`);
  gs.classed("visited-soft",d=>S.pinMode==="all"&&d.p.status==="been"&&d.p.id!==selId);
  gs.select(".pin-hit").attr("cy",d=>pinY(d.p));
  gs.select(".pin").attr("fill",d=>pinOf(d.p.status).c).attr("d",d=>d.p.status==="want"?PIN_PATH:
    d.p.status==="been"?"M-11,-11a11,11 0 1,0 22,0a11,11 0 1,0 -22,0":"M-5,-5a5,5 0 1,0 10,0a5,5 0 1,0 -10,0");
  gs.select(".pin-symbol").attr("d",d=>d.p.status==="want"?"M0,-16 L-5.8,-22 C-10,-27 -3,-31 0,-26 C3,-31 10,-27 5.8,-22Z":
    d.p.status==="been"?"M-5,-11 L-1.6,-7.5 L5,-15":null)
    .attr("fill",d=>d.p.status==="want"?"#172338":"none").attr("stroke",d=>d.p.status==="been"?"#0c2433":"none")
    .attr("stroke-width",2.8).attr("stroke-linecap","round").attr("stroke-linejoin","round");
  gs.select(".pin-warn").attr("cy",d=>pinY(d.p)).attr("r",d=>d.p.status?15:8)
    .attr("stroke",d=>{const z=placeZone(d.p);return z?SAFE[z.z.l].c:"none"});
  gs.select(".pin-flag").attr("transform",d=>`translate(-10,${pinY(d.p)-10})`)
    .each(function(d){placeFlag(d3.select(this),d.p.k,5.5)});
  // labels where they fit
  gs.select(".pin-lab").attr("x",15).attr("y",d=>pinY(d.p)+4).text(d=>{
    const name=d.p.name.length>34?d.p.name.slice(0,33)+"…":d.p.name;
    const y=d.y+pinY(d.p),b=[d.x+13,y-8,d.x+16+name.length*6.6,y+8];
    if(d.p.id!==selId&&(b[0]>W||b[2]<0||hits(b,occ))) return "";
    occ.push(b); return name;
  });
  gPins.selectAll("g.ch").raise(); gPins.selectAll("g.pn").filter(d=>d.p.id===selId).raise();
}
const PIN_SEGMENTS=[["want","♥","#b04111"],["been","✓","#007262"],["none","•","#53627a"]];
function chipName(c){return c.compact?"":(c.nat||c.label)+"  "}
function chipTop(c){return chipName(c)+PIN_SEGMENTS.map(([key,mark])=>c.stats[key]?mark+c.stats[key]+" ":"").join("")}
function chipW(c){return 40+Math.max(textW(chipTop(c),12.5)*1.08,c.nat?textW(c.label,10.5):0)}
function pinY(p){return p.status==="want"?-22:p.status==="been"?-11:-5}
function softGroup(d){return S.pinMode==="all"&&d.stats.been===d.m.length}
function revivePins(u){
  u.filter(".leaving").interrupt().classed("leaving",false).style("pointer-events",null)
    .transition().duration(REDUCED?0:160).attr("opacity",1);
  return u;
}
function fadePins(ex){
  ex.filter(":not(.leaving)").classed("leaving",true).style("pointer-events","none")
    .transition().duration(REDUCED?0:200).attr("opacity",0).remove();
}
function placeFlag(el,k,r){
  const key=k+"|"+!!S.flags?.[k];
  if(el.attr("data-k")===key)return;
  el.attr("data-k",key);
  flagNode(el,k,r);
}
function statusRing(node,n,r,width){
  const key=[r,n.want,n.been,n.none].join("/");
  if(node.__ring===key)return;
  node.__ring=key;
  const length=2*Math.PI*r,total=n.want+n.been+n.none;
  let offset=0;
  const arcs=[];
  for(const [status] of PIN_SEGMENTS){
    if(!n[status])continue;
    const size=length*n[status]/total;
    arcs.push({status,size,offset});offset+=size;
  }
  d3.select(node).selectAll("circle").data(arcs).join("circle")
    .attr("r",r).attr("fill","none").attr("transform","rotate(-90)").attr("stroke-width",width)
    .attr("stroke",a=>pinOf(a.status).c).attr("stroke-dasharray",a=>a.size+" "+length)
    .attr("stroke-dashoffset",a=>-a.offset);
}
const _pc=new Map();
function placeCity(p){
  if(_pc.has(p.id)) return _pc.get(p.id);
  let best=null,bs=1e9;
  for(const c of (S.citiesByIso?.get(p.k)||[])){const pop=c[6]||0;const lim=pop>2e6?35:pop>5e5?22:pop>1e5?14:pop>2e4?8:4;const d=distKm(p.lat,p.lng,c[2],c[3]);if(d<lim){const sc=d/Math.log10(Math.max(pop,1000));if(sc<bs){bs=sc;best=c}}}
  const ck=best?cityKey(best):null; _pc.set(p.id,ck); return ck;
}
function clR(n){return 13+Math.min(9,Math.log2(n)*2.4)}
function zoomCluster(m){
  const xs=m.map(o=>o.px), ys=m.map(o=>o.py);
  const x0=d3.min(xs),x1=d3.max(xs),y0=d3.min(ys),y1=d3.max(ys);
  const [vt,vb]=viewArea(), vh=vb-vt;
  const KMAX=TILES?20000:900;
  let k=Math.min(KMAX,0.7/Math.max((x1-x0)/W,(y1-y0)/vh,1e-6));
  k=Math.max(k,T.k*2.2); k=Math.min(k,KMAX);
  fly(d3.zoomIdentity.translate(W/2,vt+vh/2).scale(k).translate(-(x0+x1)/2,-(y0+y1)/2));
}
function showAdmin(k){
  if(!S.adm){gAdm.selectAll("*").remove();return}
  if(S.admShown===k) return; S.admShown=k;
  const feats=k?S.adm.filter(f=>f.properties.k===k):[];
  const obj=k&&S.admTopo?.objects[k];
  const small=!!S.cByK.get(k)?.properties.small;
  const mesh=obj&&!small?[noSeam(topojson.mesh(S.admTopo,obj,(a,b)=>a!==b))]:[];
  gAdm.selectAll("path.adm-line").data(mesh).join("path").attr("class","adm-line").attr("d",path)
    .attr("opacity",0).transition().duration(REDUCED?0:450).attr("opacity",1);
  gAdm.selectAll("path.adm1").data(feats,d=>d.properties.id).join("path").attr("class","adm1").attr("d",path)
    .on("click",(e,d)=>{if(S.pickCb)return;e.stopPropagation();select({type:"region",id:d.properties.id},true)})
    .on("mousemove",(e,d)=>{const t=$("#tip");const r=$("#mapwrap").getBoundingClientRect();t.innerHTML=`<b>${esc(d.properties.ru)}</b>${esc(ADM_T[d.properties.t]||"")}`;t.style.display="block";t.style.left=Math.min(e.clientX-r.left+14,W-270)+"px";t.style.top=(e.clientY-r.top+14)+"px"})
    .on("mouseleave",hideTip);
}
function markAdm(){gAdm.selectAll("path.adm1").classed("sel",d=>S.sel.type==="region"&&S.sel.id===d.properties.id)}

