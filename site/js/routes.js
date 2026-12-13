"use strict";
let cityTrip=null;
const tripWalker=`<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="14" cy="4" r="2" fill="currentColor" stroke="none"/><path d="m6 12 1-3 5-2 2 4 4 2m-6-6-2 7 4 3 1 5m-5-8-2 5-4 2"/></svg>`;

function closeCityTrip(returnToCity=false){
  if(!cityTrip)return;
  const {city,observer}=cityTrip;
  observer.disconnect();
  stopTripRequest();
  cityTrip=null;
  overlay.select(".trip-map").remove();
  gWarn.style("display",null);
  if(TILES&&basemap!=="none")setBasemap("none");
  if(returnToCity)renderCity(city);
  scheduleOverlay();
}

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

function tripDirections(points,transit=false){
  const links=[];
  for(let i=0;i<points.length-1;i+=4){
    const coords=points.slice(i,i+5).map(p=>p.lat+","+p.lng);
    const via=coords.slice(1,-1);
    const google="https://www.google.com/maps/dir/?api=1&travelmode="+(transit?"transit":"walking")+"&origin="+coords[0]+"&destination="+coords[coords.length-1]+(via.length?"&waypoints="+encodeURIComponent(via.join("|")):"");
    const yandex="https://yandex.ru/maps/?rtt="+(transit?"mt":"pd")+"&rtext="+coords.join("~");
    links.push(`<div class="trip-links">${points.length>5?`<span>${i+1}–${i+coords.length}</span>`:""}
      <a class="btn small" href="${google}" target="_blank" rel="noopener noreferrer">${mapPinIcon("google")}Google Карты</a>
      <a class="btn small" href="${yandex}" target="_blank" rel="noopener noreferrer">${mapPinIcon("yandex")}Яндекс Карты</a></div>`);
  }
  return links.join("");
}

// One request per second across edits and days. Keep only this planner's recent paths.
let tripNextFetch=0;
function stopTripRequest(){
  if(!cityTrip)return;
  clearTimeout(cityTrip.timer);
  cityTrip.controller?.abort();
}

async function walkingTrip(trip,cache,fit){
  const active=()=>cityTrip===trip&&trip.panel.isConnected;
  const message=trip.panel.querySelector("[role=status]");
  const pairs=trip.stops.map(p=>(+p.lng).toFixed(5)+","+(+p.lat).toFixed(5));
  const rides=trip.rides||[];
  const key=pairs.join(";")+"|"+rides.join(",");
  const controller=trip.controller=new AbortController();
  try{
    let result=cache.get(key);
    if(!result){
      result={line:[],distance:0,duration:0,legs:[],segments:[]};
      for(let i=0;i<pairs.length-1;){
        if(rides.includes(i)){
          result.legs.push({transit:true});
          result.segments.push({transit:true,points:trip.stops.slice(i,i+2).map(p=>[+p.lng,+p.lat])});
          i++;
          continue;
        }
        const end=Math.min(i+19,rides.find(n=>n>i)??pairs.length-1);
        const part=pairs.slice(i,end+1);
        i=end;
        await new Promise(resolve=>{trip.timer=setTimeout(resolve,Math.max(0,tripNextFetch-Date.now()))});
        if(!active()||controller.signal.aborted)return;
        tripNextFetch=Date.now()+1050;
        const timeout=setTimeout(()=>controller.abort(),15000);
        let route;
        try{
          const response=await fetch("https://routing.openstreetmap.de/routed-foot/route/v1/driving/"+part.join(";")+"?overview=full&geometries=geojson&steps=false",{
            signal:controller.signal,credentials:"omit",referrerPolicy:"origin"
          });
          if(!response.ok)throw Error("HTTP "+response.status);
          const data=await response.json();
          route=data.routes?.[0];
          if(data.code!=="Ok"||route?.geometry?.type!=="LineString"||route.geometry.coordinates.length<2||
             !Number.isFinite(route.distance)||!Number.isFinite(route.duration)||
             data.waypoints?.some(w=>w.distance>250))throw Error("No walking path");
        }finally{clearTimeout(timeout)}
        if(!active())return;
        result.segments.push({points:route.geometry.coordinates});
        result.line=result.line.concat(route.geometry.coordinates);
        if(trip.onWalk)result.legs.push(...route.legs);
        result.distance+=route.distance;
        result.duration+=route.duration;
      }
      if(cache.size>=12)cache.delete(cache.keys().next().value);
      cache.set(key,result);
    }
    if(!active())return;
    if(trip.onWalk&&!trip.onWalk(result))return;
    trip.line=result.line;
    if(rides.length)trip.segments=result.segments;
    const min=Math.max(1,Math.round(result.duration/60));
    const time=min<60?min+" мин":Math.floor(min/60)+" ч "+min%60+" мин";
    const distance=result.distance<1000?Math.round(result.distance)+" м":(result.distance/1000).toLocaleString("ru-RU",{maximumFractionDigits:1})+" км";
    message.innerHTML=`${tripWalker}<div><small>Пешком</small><strong>${distance}</strong></div><div><small>Без остановок</small><strong>≈ ${time}</strong></div>`;
    if(rides.length)message.innerHTML=`<div><small>Пешие участки</small><strong>${result.distance?distance+" · "+time:"Нет"}</strong></div><div><small>Переезды</small><strong>${rides.length}</strong></div>`;
    if(fit)zoomToFeature({type:"MultiPoint",coordinates:trip.line.concat(trip.stops.map(p=>[+p.lng,+p.lat]))},.72,20000);
    scheduleOverlay();
  }catch(error){
    if(!active())return;
    message.innerHTML='Не удалось построить пеший путь. <button class="btn small" data-do="retry">Повторить</button>';
  }
}

function openCityTrip(c,places){
  const all=places.filter(p=>Number.isFinite(+p.lat)&&Number.isFinite(+p.lng)&&p.lat!=null&&p.lng!=null);
  if(all.length<2)return status("Нужны два места с координатами",3000);
  const body=$("#pbody");
  if(TILES&&(basemap==="none"||!tilesOk))setBasemap("otm");
  const observer=new MutationObserver(()=>{
    if(cityTrip?.observer===observer&&!cityTrip.panel.isConnected)closeCityTrip();
  });
  observer.observe(body,{childList:true});
  const cache=new Map();
  let list=tripOrder(all), days=1, day=0;
  if(MOB())setSheet("half");
  function show(fit){
    stopTripRequest();
    days=Math.min(days,Math.floor(list.length/2));
    day=Math.min(day,days-1);
    const start=Math.floor(day*list.length/days);
    const stops=list.slice(start,Math.floor((day+1)*list.length/days));
    body.innerHTML=`<section class="trip">
      <div class="backrow"><button class="btn small" data-do="back">← К городу</button>${closeCardButton}</div>
      <h2>${esc(c[0])} · Маршрут</h2>
      <div class="trip-summary" role="status">${tripWalker} Строим пеший маршрут…</div>
      <div class="trip-links"><label>Дней <select class="btn small" id="tripDays">${Array.from({length:Math.min(14,Math.floor(list.length/2))},(_,i)=>`<option ${i+1===days?"selected":""}>${i+1}</option>`).join("")}</select></label>
      <button class="btn small" data-do="sort">По близости от первой</button></div>
      ${days>1?`<div class="trip-links">${Array.from({length:days},(_,i)=>`<button class="btn small" data-do="day" data-i="${i}" aria-pressed="${day===i}">День ${i+1}</button>`).join("")}</div>`:""}
      ${tripDirections(stops)}
      ${stops.map((p,j)=>{
        const i=start+j;
        return `<div class="trip-stop"><b>${j+1}</b><span>${esc(p.name)}</span>
        ${[["up","↑","Выше",i===0],["down","↓","Ниже",i===list.length-1],["remove","×","Убрать из маршрута",list.length<=2]].map(([action,label,title,disabled])=>`<button class="btn small" aria-label="${title}" title="${title}" data-do="${action}" data-i="${i}" ${disabled?"disabled":""}>${label}</button>`).join("")}</div>`;
      }).join("")}
      <button class="btn small" data-do="reset">Вернуть исходный маршрут</button>
      </section>`;
    cityTrip={city:c,observer,key:cityKey(c),panel:body.querySelector(".trip"),stops};
    cityTrip.panel.querySelector("[data-close-card]").onclick=dismissCard;
    cityTrip.panel.onclick=e=>{
      const b=e.target.closest("[data-do]");
      if(!b)return;
      const a=b.dataset.do,i=Number(b.dataset.i);
      if(a==="back"){closeCityTrip(true);return}
      if(a==="reset") {list=tripOrder(all);day=0;days=1}
      if(a==="sort")list=tripOrder(list);
      if(a==="day")day=i;
      if(a==="remove")list.splice(i,1);
      if(a==="up"||a==="down"){
        const k=i+(a==="up"?-1:1);
        [list[i],list[k]]=[list[k],list[i]];
        day=Math.ceil((k+1)*days/list.length)-1;
      }
      show(true);
    };
    $("#tripDays").onchange=e=>{days=Number(e.target.value);day=0;show(true)};
    const trip=cityTrip;
    trip.timer=setTimeout(()=>walkingTrip(trip,cache,fit),250);
    scheduleOverlay();
  }
  show(true);
  body.scrollTop=0;
  $("#panel").scrollTop=0;
}

function drawCityTrip(){
  if(!cityTrip||!cityTrip.panel.isConnected||S.sel.type!=="city"||S.sel.key!==cityTrip.key){
    closeCityTrip();
    return false;
  }
  for(const g of [gPins,gCities,gWarn])g.style("display","none");
  const layer=overlay.selectAll("g.trip-map").data([0]).join("g").attr("class","trip-map");
  const coords=cityTrip.stops.map(p=>{
    const q=proj([+p.lng,+p.lat]);
    return [sx(q[0]),T.applyY(q[1])];
  });
  const segments=cityTrip.segments||(cityTrip.line?[{points:cityTrip.line}]:[]);
  const lines=segments.flatMap(segment=>{
    const points=segment.points.map(pair=>{
      const q=proj(pair);
      return sx(q[0]).toFixed(1)+","+T.applyY(q[1]).toFixed(1);
    }).join(" ");
    return [{points,color:"#fff",width:7},{points,color:segment.transit?"#ad490a":"#145ede",width:4}]
      .map(line=>({...line,dash:segment.transit?"7 10":null}));
  });
  layer.selectAll("polyline").data(lines).join(enter=>enter.insert("polyline","g"))
    .attr("points",d=>d.points).attr("fill","none").attr("stroke",d=>d.color)
    .attr("stroke-width",d=>d.width).attr("stroke-dasharray",d=>d.dash)
    .attr("stroke-linejoin","round").attr("stroke-linecap","round");
  layer.selectAll("g").data(coords).join(enter=>{
    const g=enter.append("g");
    g.append("circle").attr("r",14).attr("fill","#ff9057").attr("stroke","#101e31").attr("stroke-width",2);
    g.append("text").attr("text-anchor","middle").attr("dy",".35em").attr("fill","#101e31").text((_,i)=>i+1);
    return g;
  }).attr("transform",p=>"translate("+p+")");
  return true;
}
