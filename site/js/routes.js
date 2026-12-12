"use strict";
let cityTrip=null;

function tripOrder(points){
  const remaining=points.slice(), ordered=[remaining.shift()];
  while(remaining.length){
    const from=ordered[ordered.length-1];
    let best=0, min=Infinity;
    remaining.forEach((p,i)=>{
      const d=distKm(from.lat,from.lng,p.lat,p.lng);
      if(d<min){min=d;best=i}
    });
    ordered.push(remaining.splice(best,1)[0]);
  }
  return ordered;
}

function tripDirections(points){
  const links=[];
  for(let i=0;i<points.length-1;i+=4){
    const coords=points.slice(i,i+5).map(p=>p.lat+","+p.lng);
    const via=coords.slice(1,-1);
    const google="https://www.google.com/maps/dir/?api=1&travelmode=walking&origin="+coords[0]+"&destination="+coords[coords.length-1]+(via.length?"&waypoints="+encodeURIComponent(via.join("|")):"");
    const yandex="https://yandex.ru/maps/?rtt=pd&rtext="+coords.join("~");
    links.push(`<div class="trip-links">${points.length>5?`<span>${i+1}–${i+coords.length}</span>`:""}
      <a class="btn small" href="${google}" target="_blank" rel="noopener noreferrer">Google Карты</a>
      <a class="btn small" href="${yandex}" target="_blank" rel="noopener noreferrer">Яндекс Карты</a></div>`);
  }
  return links.join("");
}

function openCityTrip(c,places){
  const all=places.filter(p=>Number.isFinite(+p.lat)&&Number.isFinite(+p.lng)&&p.lat!=null&&p.lng!=null);
  if(all.length<2)return status("Нужны два места с координатами",3000);
  const body=$("#pbody");
  let list=tripOrder(all), days=1, day=0;
  if(MOB())setSheet("half");
  function show(fit){
    days=Math.min(days,Math.floor(list.length/2));
    day=Math.min(day,days-1);
    const start=Math.floor(day*list.length/days);
    const stops=list.slice(start,Math.floor((day+1)*list.length/days));
    body.innerHTML=`<section class="trip">
      <button class="btn small" data-do="back">← К городу</button>
      <h2>${esc(c[0])} · Маршрут</h2>
      <div class="trip-links"><label>Дней <select class="btn small" id="tripDays">${Array.from({length:Math.min(14,Math.floor(list.length/2))},(_,i)=>`<option ${i+1===days?"selected":""}>${i+1}</option>`).join("")}</select></label>
      <button class="btn small" data-do="sort">По близости от первой</button></div>
      ${days>1?`<div class="trip-links">${Array.from({length:days},(_,i)=>`<button class="btn small" data-do="day" data-i="${i}" aria-pressed="${day===i}">День ${i+1}</button>`).join("")}</div>`:""}
      <p>Линии показывают порядок остановок. Пеший путь по улицам откройте в картах.</p>
      ${tripDirections(stops)}
      ${stops.map((p,j)=>{
        const i=start+j;
        return `<div class="trip-stop"><b>${j+1}</b><span>${esc(p.name)}</span>
        ${[["up","↑","Выше",i===0],["down","↓","Ниже",i===list.length-1],["remove","×","Убрать из маршрута",list.length<=2]].map(([action,label,title,disabled])=>`<button class="btn small" aria-label="${title}" title="${title}" data-do="${action}" data-i="${i}" ${disabled?"disabled":""}>${label}</button>`).join("")}</div>`;
      }).join("")}
      <button class="btn small" data-do="reset">Вернуть исходный маршрут</button>
      </section>`;
    cityTrip={key:cityKey(c),panel:body.querySelector(".trip"),stops};
    cityTrip.panel.onclick=e=>{
      const b=e.target.closest("[data-do]");
      if(!b)return;
      const a=b.dataset.do,i=Number(b.dataset.i);
      if(a==="back"){cityTrip=null;renderCity(c);scheduleOverlay();return}
      if(a==="reset") {list=tripOrder(all);day=0;days=1}
      if(a==="sort")list=tripOrder(list);
      if(a==="day")day=i;
      if(a==="remove")list.splice(i,1);
      if(a==="up"||a==="down"){
        const k=i+(a==="up"?-1:1);
        [list[i],list[k]]=[list[k],list[i]];
        day=Math.ceil((k+1)*days/list.length)-1;
      }
      show(a!=="sort"||days>1);
    };
    $("#tripDays").onchange=e=>{days=Number(e.target.value);day=0;show(true)};
    if(fit)zoomToFeature({type:"MultiPoint",coordinates:stops.map(p=>[+p.lng,+p.lat])},.72,2000);
    scheduleOverlay();
  }
  show(true);
  body.scrollTop=0;
}

function drawCityTrip(){
  if(!cityTrip||!cityTrip.panel.isConnected||S.sel.type!=="city"||S.sel.key!==cityTrip.key){
    cityTrip=null;
    overlay.select(".trip-map").remove();
    gWarn.style("display",null);
    return false;
  }
  for(const g of [gPins,gCities,gWarn])g.style("display","none");
  const layer=overlay.selectAll("g.trip-map").data([0]).join("g").attr("class","trip-map");
  const coords=cityTrip.stops.map(p=>{
    const q=proj([+p.lng,+p.lat]);
    return [sx(q[0]),T.applyY(q[1])];
  });
  layer.selectAll("polyline").data(["#101e31","#ff9057"]).join("polyline")
    .attr("points",coords.join(" ")).attr("fill","none").attr("stroke",d=>d)
    .attr("stroke-width",(_,i)=>i?3:6).attr("stroke-linejoin","round");
  layer.selectAll("g").data(coords).join(enter=>{
    const g=enter.append("g");
    g.append("circle").attr("r",14).attr("fill","#ff9057").attr("stroke","#101e31").attr("stroke-width",2);
    g.append("text").attr("text-anchor","middle").attr("dy",".35em").attr("fill","#101e31").text((_,i)=>i+1);
    return g;
  }).attr("transform",p=>"translate("+p+")");
  return true;
}
