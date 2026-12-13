"use strict";
// Candidate selection is local. Only coordinates go to the walking router.
const walkThemes={
  all:["Разное",null],
  culture:["Культура",/музе|галере|театр|выстав|museum|gallery|kunst|theat|musée/i],
  history:["История",/замок|крепост|дворец|собор|церков|храм|площад|ратуш|башн|истор|castle|church|palace|cathedral|fortress|tower|slott/i],
  nature:["Природа",/парк|сквер|сад|набереж|озер|пляж|лес|смотров|park|garden|beach|viewpoint|lake/i]
};
const walkPaces={
  easy:["Спокойно",5,4000,1100,330],
  normal:["Обычно",7,6500,1500,420],
  active:["Активно",9,8500,1900,480]
};
function walkPool(c,all,theme){
  const pattern=walkThemes[theme][1];
  const ranked=all.map(p=>{
    const title=[p.name,...(p.tags||[])].join(" ");
    const radius=distKm(c[2],c[3],+p.lat,+p.lng);
    const match=!!pattern?.test(title);
    const bonus=(match?2:0)+(p.status==="want"?1:0)-(p.status==="been"?1.5:0);
    const visit=walkThemes.culture[1].test(title)?75:walkThemes.nature[1].test(title)?40:30;
    return {p,radius,match,bonus,visit};
  }).filter(x=>Number.isFinite(x.radius)&&x.radius<=4).sort((a,b)=>a.radius-b.radius);
  const pool=[];
  // Reserve central candidates even when lots of favourites are outside the centre.
  for(const x of [...ranked.slice(0,8),...ranked.slice(8).sort((a,b)=>b.bonus-a.bonus+a.radius-b.radius)]){
    if(pool.every(y=>distKm(+x.p.lat,+x.p.lng,+y.p.lat,+y.p.lng)>.035))pool.push(x);
    if(pool.length===20)break;
  }
  return pool;
}
function walkPlan(pool,matrix,pace){
  const [,limit,maxMetres,maxLeg,maxMinutes]=walkPaces[pace];
  const usable=i=>matrix.sources?.[i]?.distance<=150&&matrix.destinations?.[i]?.distance<=150;
  const weight=x=>5+x.bonus-.55*x.radius;
  let beam=[];
  for(const [i,x] of pool.entries())if(usable(i))beam.push({ids:[i],score:weight(x)-x.radius,metres:0,mins:x.visit});
  let best=null;
  // Bounded search over open paths. Penalise a side trip that retraces the preceding leg.
  for(let size=2;size<=limit&&beam.length;size++){
    const next=[];
    for(const state of beam){
      const ids=state.ids,last=ids.at(-1),prev=ids.at(-2);
      for(const [i,x] of pool.entries()){
        if(ids.includes(i)||!usable(i))continue;
        const d=matrix.distances[last][i],s=matrix.durations[last][i];
        if(!Number.isFinite(d)||!Number.isFinite(s)||d<15||d>maxLeg)continue;
        const metres=state.metres+d,mins=state.mins+Math.ceil(s/60)+x.visit+(size===4?45:0);
        if(metres>maxMetres||mins>maxMinutes)continue;
        const direct=prev==null?null:matrix.distances[prev][i];
        const extra=Number.isFinite(direct)?Math.max(0,matrix.distances[prev][last]+d-direct):0;
        if(extra>850&&extra>1.3*Math.min(matrix.distances[prev][last],d))continue;
        next.push({ids:ids.concat(i),metres,mins,score:state.score+weight(x)-d/500-extra/300});
      }
    }
    beam=next.sort((a,b)=>b.score-a.score).slice(0,100);
    if(beam.length&&(!best||beam[0].score>best.score))best=beam[0];
  }
  return best?best.ids.map(i=>pool[i]):[];
}
function walkClock(minutes){
  return String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");
}
function walkSchedule(plan,legs,pace,start){
  const [,,maxMetres,maxLeg,maxMinutes]=walkPaces[pace];
  if(legs?.length!==plan.length-1||legs.some(l=>!Number.isFinite(l.distance)||!Number.isFinite(l.duration)||l.distance>maxLeg)||
     legs.reduce((v,l)=>v+l.distance,0)>maxMetres)return null;
  let now=start;
  const rows=plan.map(({p,visit,match},i)=>{
    const leg=legs[i-1],walking=leg?Math.ceil(leg.duration/60):0;
    let html=i===3?'<p class="walk-break">Перерыв на обед · 45 мин</p>':"";
    if(i===3)now+=45;
    if(leg)html+='<small>↓ '+Math.round(leg.distance)+' м · '+walking+' мин пешком</small>';
    now+=walking;
    html+='<div class="trip-stop"><b>'+(i+1)+'</b><span>'+esc(p.name)+'<small>'+walkClock(now)+' – '+walkClock(now+visit)+' · '+visit+' мин'+(match?' · по интересам':'')+'</small></span></div>';
    now+=visit;
    return html;
  });
  return now-start>maxMinutes?null:{end:now,html:rows.join("")};
}
function openSmartWalk(c,places){
  const all=places.filter(p=>p.lat!=null&&p.lng!=null&&Math.abs(+p.lat)<=90&&Math.abs(+p.lng)<=180);
  const body=$("#pbody"),cache=new Map();
  let anchor=null,theme="all",pace="normal",start=600,lastPool,lastMatrix;
  if(TILES&&(basemap==="none"||!tilesOk))setBasemap("otm");
  if(MOB())setSheet("half");
  const observer=new MutationObserver(()=>{
    if(cityTrip?.observer===observer&&!cityTrip.panel.isConnected)closeCityTrip();
  });
  observer.observe(body,{childList:true});
  const options=(set,value)=>Object.entries(set).map(([k,[name]])=>'<option value="'+k+'" '+(k===value?'selected':'')+'>'+name+'</option>').join("");
  async function build(){
    stopTripRequest();
    const origin=anchor?[null,null,anchor.lat,anchor.lng]:c;
    const pool=walkPool(origin,all,theme).filter(x=>!anchor||x.radius<=1.5);
    body.innerHTML=`<section class="trip walk">
      <div class="backrow"><button class="btn small" data-back-city>← К городу</button>${closeCardButton}</div>
      <h2>${esc(c[0])} · Пешком за день</h2>
      ${anchor?`<p>Отдельная прогулка в районе «${esc(anchor.name)}»</p><button class="btn small" data-centre>Вернуться в центр</button>`:""}
      <div class="walk-settings">
        <label>Интересы<select class="btn small" id="walkTheme">${options(walkThemes,theme)}</select></label>
        <label>Темп<select class="btn small" id="walkPace">${options(walkPaces,pace)}</select></label>
        <label>Старт<select class="btn small" id="walkStart">${[8,9,10,11,12].map(h=>`<option value="${h*60}" ${start===h*60?"selected":""}>${h}:00</option>`).join("")}</select></label>
      </div>
      <p>Из мест на карте · до ${walkPaces[pace][2]/1000} км за день · до ${walkPaces[pace][3]/1000} км между точками</p>
      <div class="trip-summary" role="status">${tripWalker} Сравниваем пешие пути…</div>
      <div data-plan></div>
      <button class="btn small" data-manual>Открыть обычный конструктор</button>
    </section>`;
    const panel=body.querySelector(".walk"),out=panel.querySelector("[data-plan]"),msg=panel.querySelector("[role=status]");
    const trip=cityTrip={city:c,observer,key:cityKey(c),panel,stops:[]};
    const active=()=>cityTrip===trip&&panel.isConnected;
    panel.querySelector("[data-back-city]").onclick=()=>closeCityTrip(true);
    panel.querySelector("[data-close-card]").onclick=dismissCard;
    panel.querySelector("[data-manual]").onclick=()=>{closeCityTrip();openCityTrip(c,places)};
    panel.onchange=()=>{theme=$("#walkTheme").value;pace=$("#walkPace").value;start=+$("#walkStart").value;build()};
    panel.onclick=e=>{
      const near=e.target.closest("[data-near]");
      if(near){anchor=all[Number(near.dataset.near)];build()}
      else if(e.target.closest("[data-centre]")){anchor=null;build()}
      else if(e.target.closest('[data-do="retry"]'))build();
    };
    scheduleOverlay();
    const separate=()=>{
      const others=all.filter(p=>!trip.stops.includes(p)).sort((a,b)=>distKm(c[2],c[3],a.lat,a.lng)-distKm(c[2],c[3],b.lat,b.lng));
      // Offer a separate neighbourhood only when there is another place nearby.
      if(!anchor){
        const away=others.filter(p=>distKm(c[2],c[3],p.lat,p.lng)>2);
        const area=away.slice(0,40).find(p=>away.some(q=>{
          const km=distKm(p.lat,p.lng,q.lat,q.lng);
          return km>.035&&km<1;
        }));
        if(area)out.innerHTML+=`<p>Ещё одна группа мест в стороне от центра. Можно погулять там отдельно.</p><button class="btn small" data-near="${all.indexOf(area)}">Прогулка рядом с «${esc(area.name)}»</button>`;
      }
      if(others.length)out.innerHTML+=`<details><summary>Отдельно · ${others.length}</summary><p>Места вне прогулки. Расстояния по прямой от центра.</p>${others.map(p=>`<p>${esc(p.name)} · ${distKm(c[2],c[3],p.lat,p.lng).toFixed(1)} км</p>`).join("")}</details>`;
    };
    const empty=()=>{msg.textContent="Рядом мало мест для прогулки без длинных переходов. Попробуйте другой темп или добавьте места в центре.";separate()};
    if(pool.length<2)return empty();
    const key=pool.map(x=>(+x.p.lng).toFixed(5)+","+(+x.p.lat).toFixed(5)).join(";");
    try{
      if(lastPool!==key){
        const controller=trip.controller=new AbortController();
        await new Promise(resolve=>{trip.timer=setTimeout(resolve,Math.max(200,tripNextFetch-Date.now()))});
        if(!active())return;
        tripNextFetch=Date.now()+1050;
        const timeout=setTimeout(()=>controller.abort(),15000);
        try{
          const res=await fetch("https://routing.openstreetmap.de/routed-foot/table/v1/driving/"+key+"?annotations=distance,duration",{signal:controller.signal,credentials:"omit",referrerPolicy:"origin"});
          if(!res.ok)throw Error();
          const matrix=await res.json();
          if(!active())return;
          if(matrix.code!=="Ok"||!matrix.distances||!matrix.durations||!matrix.sources||!matrix.destinations)throw Error();
          lastPool=key;lastMatrix=matrix;
        }finally{clearTimeout(timeout)}
      }
      const plan=walkPlan(pool,lastMatrix,pace);
      if(!plan.length)return empty();
      trip.stops=plan.map(x=>x.p);
      trip.onWalk=result=>{
        const schedule=walkSchedule(plan,result.legs,pace,start);
        if(!schedule){trip.stops=[];empty();return false}
        out.innerHTML=`<strong>${walkClock(start)} – ${walkClock(schedule.end)} · ${plan.length} мест</strong>
          <p>Примерный план с остановками. Проверьте часы работы перед выходом.</p>
          ${theme!=="all"&&!plan.some(x=>x.match)?"<p>Совпадений по интересам рядом нет. Показываем другие места.</p>":""}
          ${schedule.html}${tripDirections(trip.stops)}`;
        separate();
        return true;
      };
      msg.textContent="Проверяем маршрут по улицам…";
      await walkingTrip(trip,cache,true);
    }catch(error){
      if(active())msg.innerHTML='Не удалось сравнить пути. <button class="btn small" data-do="retry">Повторить</button>';
    }
  }
  build();
  $("#panel").scrollTop=0;
}
