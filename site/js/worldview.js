"use strict";
function applyWorldview(ct,wv,cc,state=S){
  const o=ct.objects[Object.keys(ct.objects)[0]];
  state.ccNames=new Map(o.geometries.filter(g=>g.properties.k&&g.properties.k[0]!=="~"&&g.properties.k!=="XU"&&g.properties.ru).map(g=>[g.properties.k,g.properties.ru]));
  // the UN view, plus where this country's official position differs from it
  const map=wv?{...wv.intl,...(wv.views[cc]||{})}:{};
  state.view={cc,map,id:wv&&wv.views[cc]?cc:"intl"};state.wv=wv;
  const own=g=>{const k=g.properties.k;return k in map?map[k]:(k[0]==="~"?g.properties.host:k)};
  // every area that changes hands in some view: a place there is filed under its owner in this view, whoever saved it
  const contested=new Set([...Object.keys(wv?.intl||{}),...Object.values(wv?.views||{}).flatMap(Object.keys)]);
  state.flagExcludedKeys=new Set([...contested,...o.geometries.filter(g=>g.properties.k.startsWith("~")).map(g=>g.properties.k)]);
  state.flagExcludedAreas=o.geometries.filter(g=>state.flagExcludedKeys.has(g.properties.k)).map(g=>{const f=topojson.feature(ct,g);return {k:g.properties.k,f,b:d3.geoBounds(f)}});
  state.contested=o.geometries.filter(g=>contested.has(g.properties.k)&&!g.properties.small).map(g=>{const f=topojson.feature(ct,g);return {f,b:d3.geoBounds(f),ow:own(g)}});
  // countries whose shape differs from the de facto map: their written dispute note describes the de facto map, so it gives way to a note about the view
  state.viewChanged=new Set();for(const g of o.geometries){const k=g.properties.k,d=k[0]==="~"?g.properties.host:k,ow=own(g);if(ow!==d){state.viewChanged.add(ow);state.viewChanged.add(d)}}
  // safety never follows the drawn border: every area that joins another country here keeps its own safety rating
  // (de facto holder: a piece's host, otherwise the territory itself); drawn over the owner and listed in its card
  const pn={...(wv?.partNames?.all||{}),...(wv?.partNames?.[state.view.id]||{})};
  // («small» marks tiny countries such as Northern Cyprus or Kosovo: still real areas; a key drawn twice is kept once)
  const seenP=new Set();
  state.safeParts=o.geometries.filter(g=>own(g)!==(g.properties.k[0]==="~"?g.properties.host:g.properties.k)&&!seenP.has(g.properties.k)&&seenP.add(g.properties.k)).map(g=>{
    const k=g.properties.k,dk=k[0]==="~"?g.properties.host:k,f=topojson.feature(ct,g);
    return {k,dk,ow:own(g),f,b:d3.geoBounds(f),name:pn[k]||g.properties.ru||k}});
  const groups=new Map();
  for(const g of o.geometries){const ow=own(g);if(!groups.has(ow))groups.set(ow,[]);groups.get(ow).push(g)}
  const out=[];state.absorbed=new Map();
  for(const [ow,gs] of groups){
    const main=gs.find(g=>g.properties.k===ow&&!g.properties.small)||gs.find(g=>g.properties.k===ow);
    if(!main){out.push(...gs);continue}           // owner not on the map: keep pieces with their holders
    const join=gs.filter(g=>g!==main&&!(g.properties.k===ow&&g.properties.small));
    gs.filter(g=>g!==main&&g.properties.k===ow&&g.properties.small).forEach(g=>out.push(g));
    for(const g of join) state.absorbed.set(g.properties.k,ow);
    if(!join.length){out.push(main);continue}
    const m=topojson.mergeArcs(ct,[main,...join]);m.properties=main.properties;if(main.id!=null)m.id=main.id;
    // the two sources draw a shared border slightly differently; the tiny gaps left between them would show as holes
    const tiny=r=>4*Math.PI-d3.geoArea(topojson.feature(ct,{type:"Polygon",arcs:[r]}))<2e-6;
    m.arcs=m.arcs.map(poly=>[poly[0],...poly.slice(1).filter(r=>!tiny(r))]);out.push(m);
  }
  o.geometries=out;
}
function viewNote(){return "Границы спорных территорий на карте показаны с учётом официальных позиций государств."}
// a place or city stored under a de facto holder → the country it belongs to in this view
function viewK(k,lng,lat){
  if(lng!=null&&S.contested)for(const a of S.contested){const b=a.b;if(lat>=b[0][1]&&lat<=b[1][1]&&(b[0][0]<=b[1][0]?lng>=b[0][0]&&lng<=b[1][0]:lng>=b[0][0]||lng<=b[1][0])&&d3.geoContains(a.f,[lng,lat]))return a.ow}
  return S.absorbed?.get(k)||k}
// City catalogues are merged by stable keys: saved city IDs survive worldview remapping.
