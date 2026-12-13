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
function walkPool(c,all,theme,required=new Set()){
  const pattern=walkThemes[theme][1];
  const favourites={culture:0,history:0,nature:0};
  for(const p of all)if(!p.sight&&p.status==="want"){
    for(const k of Object.keys(favourites))if(walkThemes[k][1].test([p.name,...(p.tags||[])].join(" ")))favourites[k]++;
  }
  const ranked=all.map(p=>{
    const title=[p.name,...(p.tags||[])].join(" ");
    const radius=distKm(c[2],c[3],+p.lat,+p.lng);
    const match=!!pattern?.test(title);
    const affinity=p.sight&&theme==="all"?Math.min(1,favourites[p.kind]*.35):0;
    const bonus=(p.aiWhy?3:0)+affinity+(match?2:0)+(p.status==="want"?1:0)-(p.status==="been"?1.5:0);
    const visit=walkThemes.culture[1].test(title)?75:walkThemes.nature[1].test(title)?40:30;
    const topic=p.sight&&theme==="all"?(/церков|собор|храм|church|cathedral/i.test(title)?"church":/театр|theat/i.test(title)?"theatre":/музе|museum/i.test(title)?"museum":p.kind):null;
    return {p,radius,match,bonus,visit,topic,required:required.has(p)};
  }).filter(x=>Number.isFinite(x.radius)).sort((a,b)=>a.radius-b.radius);
  // Score all neighbourhoods locally before sending a limited set to the walking service.
  const bins=new Map(),scale=111*Math.cos(c[2]*Math.PI/180);
  for(const x of ranked){
    x.cell=Math.floor((x.p.lat-c[2])*111)+"|"+Math.floor((x.p.lng-c[3])*scale);
    bins.set(x.cell,(bins.get(x.cell)||0)+1);
  }
  const score=x=>x.bonus+Math.min(3,bins.get(x.cell)*.6)-Math.log1p(x.radius)*.65;
  const byScore=ranked.slice().sort((a,b)=>score(b)-score(a));
  const districts=[...new Map(byScore.slice().reverse().map(x=>[x.cell,x])).values()].sort((a,b)=>score(b)-score(a));
  const pool=[];
  // Reserve central candidates even when lots of favourites are outside the centre.
  for(const x of [...ranked.filter(x=>x.required),...ranked.slice(0,5),...districts.slice(0,8),...byScore]){
    if(!pool.includes(x)&&(x.required||pool.every(y=>distKm(+x.p.lat,+x.p.lng,+y.p.lat,+y.p.lng)>.035)))pool.push(x);
    if(pool.length===20)break;
  }
  return pool.sort((a,b)=>Number(b.required)-Number(a.required)||a.radius-b.radius);
}
function walkPlan(pool,matrix,pace,mixed=false){
  const [,limit,maxMetres,maxLeg,maxMinutes]=walkPaces[pace];
  const usable=i=>matrix.sources?.[i]?.distance<=150&&matrix.destinations?.[i]?.distance<=150;
  const weight=x=>5+x.bonus-Math.min(1.5,.4*x.radius)+(x.required?100:0);
  const km=pool.map(a=>pool.map(b=>distKm(a.p.lat,a.p.lng,b.p.lat,b.p.lng)));
  let beam=[];
  for(const [i,x] of pool.entries())if(mixed||usable(i))beam.push({ids:[i],rides:[],score:weight(x)-Math.min(4,x.radius),metres:0,mins:x.visit});
  let best=null;
  // Search open routes. Transfers consume planning slack, never count as walking.
  for(let size=2;size<=limit&&beam.length;size++){
    const next=[];
    for(const state of beam){
      const ids=state.ids,last=ids.at(-1),prev=ids.at(-2);
      for(const [i,x] of pool.entries()){
        if(ids.includes(i))continue;
        const d=matrix.distances[last][i],s=matrix.durations[last][i];
        const ride=!usable(i)||!usable(last)||!Number.isFinite(d)||!Number.isFinite(s)||d>maxLeg;
        if(ride&&!mixed)continue;
        if(!ride&&d<15)continue;
        const span=km[last][i];
        // Do not go back to a district already left by transport.
        if(ride&&!x.required&&state.rides.some(n=>km[ids[n]][i]<Math.min(1.2,span*.5)))continue;
        const metres=state.metres+(ride?0:d);
        const reserve=ride?Math.ceil(25+span*4):Math.ceil(s/60);
        const mins=state.mins+reserve+x.visit+(size===4?45:0);
        if(metres>maxMetres||(mins>maxMinutes&&size>2))continue;
        const direct=prev==null?null:matrix.distances[prev][i];
        const extra=!ride&&!state.rides.includes(size-3)&&Number.isFinite(direct)?Math.max(0,matrix.distances[prev][last]+d-direct):0;
        if(extra>850&&extra>1.3*Math.min(matrix.distances[prev][last],d))continue;
        const cost=ride?1.65+span*.21:d/500+extra/300;
        const repeat=x.topic?ids.filter(j=>pool[j].topic===x.topic).length:0;
        next.push({ids:ids.concat(i),rides:ride?state.rides.concat(size-2):state.rides,metres,mins,score:state.score+weight(x)-cost-repeat*1.6});
      }
    }
    beam=next.sort((a,b)=>b.score-a.score).slice(0,100);
    if(beam.length&&(!best||beam[0].score>best.score))best=beam[0];
  }
  return best?best.ids.map((i,n)=>best.rides.includes(n-1)?{...pool[i],byTransit:true}:pool[i]):[];
}
function walkClock(minutes){
  return String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");
}
function walkSchedule(plan,legs,pace,start){
  const [,,maxMetres,maxLeg,maxMinutes]=walkPaces[pace];
  if(legs?.length!==plan.length-1||legs.some(l=>!l.transit&&(!Number.isFinite(l.distance)||!Number.isFinite(l.duration)||l.distance>maxLeg))||
     legs.reduce((v,l)=>v+(l.transit?0:l.distance),0)>maxMetres)return null;
  let now=start,afterRide=false;
  const rows=plan.map(({p,visit,match},i)=>{
    const leg=legs[i-1],walking=leg&&!leg.transit?Math.ceil(leg.duration/60):0;
    let html=i===3?'<p class="walk-break">Перерыв на обед · 45 мин</p>':"";
    if(i===3)now+=45;
    if(leg?.transit){
      afterRide=true;
      html+='<p class="walk-break">Общественный транспорт · '+i+' → '+(i+1)+'</p>'+tripDirections([plan[i-1].p,p],true);
    }else if(leg)html+='<small>↓ '+Math.round(leg.distance)+' м · '+walking+' мин пешком</small>';
    now+=walking;
    html+='<div class="trip-stop"><b>'+(i+1)+'</b><span>'+esc(p.name)+'<small>'+(afterRide?'':walkClock(now)+' – '+walkClock(now+visit)+' · ')+visit+' мин'+(match?' · по интересам':'')+(p.sight?' · '+walkThemes[p.kind][0]+' · '+sightLink(p):'')+'</small>'+(p.aiWhy?'<small class="walk-reason">✦ '+esc(p.aiWhy)+'</small>':'')+'</span></div>';
    now+=visit;
    return html;
  });
  return now-start>maxMinutes?null:{end:now,html:rows.join("")};
}
function openSmartWalk(c,places){
  const saved=places.filter(p=>p.lat!=null&&p.lng!=null&&Math.abs(+p.lat)<=90&&Math.abs(+p.lng)<=180);
  const body=$("#pbody"),cache=new Map();
  const required=new Set();
  let ai=false;
  const beta=!!document.querySelector(".beta-badge")&&typeof CFG!=="undefined"&&!!CFG?.supabaseUrl;
  let all=saved,discover=saved.length<2,sights=null,searchFailed=false;
  let anchor=null,mixed=true,theme="all",pace="normal",start=600,lastPool,lastMatrix;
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

    body.innerHTML=`<section class="trip walk">
      <div class="backrow"><button class="btn small" data-back-city>← К городу</button>${closeCardButton}</div>
      <h2>${esc(c[0])} · Маршрут на день</h2>
      ${anchor?`<p>Отдельная прогулка в районе «${esc(anchor.name)}»</p><button class="btn small" data-centre>Вернуться в центр</button>`:""}
      <div class="trip-links"><button class="btn small" data-mode="mixed" aria-pressed="${mixed}">Пешком + транспорт</button><button class="btn small" data-mode="foot" aria-pressed="${!mixed}">Только пешком</button></div>
      <button class="btn small" data-sights aria-pressed="${discover}">${discover?"✓ Достопримечательности Wikipedia":"✦ Что посмотреть в городе?"}</button>
      ${beta?`<div class="walk-ai"><button class="btn small" data-ai aria-pressed="${ai}">${ai?"✓ Отключить ИИ":"✦ Подобрать с ИИ"}</button><small>Cloudflare · GPT-OSS-20B получит город, интерес и названия мест из Wikipedia.</small><div data-ai-result aria-live="polite"></div></div>`:""}
      <div data-sights-list></div>
      <details class="walk-choose"><summary>Выбрать обязательные места · ${required.size}</summary><div data-choice></div></details>
      <div class="walk-settings">
        <label>Интересы<select class="btn small" id="walkTheme">${options(walkThemes,theme)}</select></label>
        <label>Темп<select class="btn small" id="walkPace">${options(walkPaces,pace)}</select></label>
        <label>Старт<select class="btn small" id="walkStart">${[8,9,10,11,12].map(h=>`<option value="${h*60}" ${start===h*60?"selected":""}>${h}:00</option>`).join("")}</select></label>
      </div>
      <p>Пешком · до ${walkPaces[pace][2]/1000} км за день · до ${walkPaces[pace][3]/1000} км между точками</p>
      <div class="trip-summary" role="status">${tripWalker} Сравниваем пешие пути…</div>
      <div data-plan></div>
      ${saved.length>=2?'<button class="btn small" data-manual>Открыть обычный конструктор</button>':""}
    </section>`;
    const panel=body.querySelector(".walk"),out=panel.querySelector("[data-plan]"),msg=panel.querySelector("[role=status]");
    const trip=cityTrip={city:c,observer,key:cityKey(c),panel,stops:[]};
    const active=()=>cityTrip===trip&&panel.isConnected;
    panel.querySelector("[data-back-city]").onclick=()=>closeCityTrip(true);
    panel.querySelector("[data-close-card]").onclick=dismissCard;
    const manual=panel.querySelector("[data-manual]");
    if(manual)manual.onclick=()=>{closeCityTrip();openCityTrip(c,places)};
    panel.onchange=e=>{if(e.target.tagName!=="SELECT")return;theme=$("#walkTheme").value;pace=$("#walkPace").value;start=+$("#walkStart").value;build()};
    panel.onclick=e=>{
      const near=e.target.closest("[data-near]");
      const mode=e.target.closest("[data-mode]"),add=e.target.closest("[data-add-stop]");
      if(e.target.closest("[data-ai]")){
        ai=!ai;
        if(ai)discover=true;
        build();
      }
      else if(e.target.closest("[data-sights]")){
        discover=!discover;if(!discover)ai=false;
        if(!discover){for(const p of required)if(p.sight)required.delete(p);if(anchor?.sight)anchor=null}
        build();
      }
      else if(e.target.closest("[data-apply]")){
        required.clear();
        for(const box of panel.querySelectorAll("[data-pin]:checked"))required.add(all[Number(box.dataset.pin)]);
        mixed=true;anchor=null;build();
      }
      else if(mode){mixed=mode.dataset.mode==="mixed";build()}
      else if(add){required.add(all[Number(add.dataset.addStop)]);anchor=null;mixed=true;build()}
      else if(near){required.clear();anchor=all[Number(near.dataset.near)];build()}
      else if(e.target.closest("[data-centre]")){anchor=null;required.clear();build()}
      else if(e.target.closest('[data-do="retry"]'))build();
    };
    scheduleOverlay();
    if(discover&&!sights){
      const controller=trip.controller=new AbortController();
      msg.textContent="Ищем достопримечательности…";
      try{
        const found=await citySights(c,controller.signal);
        if(!active())return;
        sights=found;searchFailed=false;
      }catch{if(!active())return;searchFailed=true}
    }
    for(const p of sights||[])delete p.aiWhy;
    if(ai){
      const target=panel.querySelector("[data-ai-result]");
      const controller=trip.controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),25000);
      msg.textContent="ИИ выбирает места для прогулки…";
      try{
        const recommendations=await rankCitySights(c[0],theme,sights||[],controller.signal);
        if(!active())return;
        for(const {p,why} of recommendations)p.aiWhy=why;
        target.innerHTML=recommendations.length?
          '<strong>Выбор ИИ</strong>'+recommendations.map(({p,why})=>`<p><b>${esc(p.name)}</b> · ${sightLink(p)}<br>${esc(why)}</p>`).join(""):
          "<p>Мало данных Wikipedia. Используем местный подбор.</p>";
      }catch(error){
        if(!active())return;
        target.textContent=(error.message==="limit"?"Лимит запросов.":"ИИ сейчас недоступен.")+" Используем локальный подбор.";
      }finally{clearTimeout(timeout)}
    }
    const picks=discover?(sights||[]).filter(p=>!saved.some(q=>distKm(p.lat,p.lng,q.lat,q.lng)<.055)):[];
    all=saved.concat(picks);
    const pool=walkPool(origin,all,theme,required).filter(x=>!anchor||x.radius<=1.5);
    const row=(p,i)=>`<label><input type="checkbox" data-pin="${i}" ${required.has(p)?"checked":""}> ${esc(p.name)} ${sightLink(p)}</label>`;
    panel.querySelector("[data-choice]").innerHTML=all.map(row).join("")+'<button class="btn small" data-apply>Применить выбор</button>';
    if(discover)panel.querySelector("[data-sights-list]").innerHTML=searchFailed?
      '<p>Wikipedia недоступна. <button class="btn small" data-do="retry">Повторить поиск</button></p>':
      picks.length?`<p>Новых мест · ${picks.length}. Они участвуют в подборе, но не сохраняются в заметках.</p>`:'<p>Новых достопримечательностей рядом не найдено.</p>';
    const separate=()=>{
      const missed=[...required].filter(p=>!trip.stops.includes(p));
      if(missed.length)out.innerHTML+=`<p class="walk-break">Не вошли в выбранный темп и время · ${missed.map(p=>esc(p.name)).join(", ")}. Попробуйте другой темп или перенесите часть мест на другой день.</p>`;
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
      if(others.length)out.innerHTML+=`<details><summary>Другие места · ${others.length}</summary><p>Места вне прогулки. Расстояния по прямой от центра.</p>${others.map(p=>`<p>${esc(p.name)} · ${distKm(c[2],c[3],p.lat,p.lng).toFixed(1)} км ${sightLink(p)} ${required.has(p)?" · выбрано":`<button class="btn small" data-add-stop="${all.indexOf(p)}">Включить в день</button>`}</p>`).join("")}</details>`;
    };
    const empty=()=>{msg.textContent="Не удалось соединить места пешком в выбранном темпе. Попробуйте режим с транспортом или другой темп.";separate()};
    if(pool.length<2){
      msg.textContent=discover?"Для маршрута нужны два разных места. Добавьте места на карту.":"Выберите «Что посмотреть в городе?» или добавьте два места на карту.";
      separate();
      return;
    }
    msg.textContent="Сравниваем пешие пути…";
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
      const plan=walkPlan(pool,lastMatrix,pace,mixed);
      if(!plan.length)return empty();
      trip.stops=plan.map(x=>x.p);
      trip.rides=plan.flatMap((x,i)=>x.byTransit?[i-1]:[]);
      trip.onWalk=result=>{
        const schedule=walkSchedule(plan,result.legs,pace,start);
        if(!schedule){trip.stops=[];empty();return false}
        let links="",first=0;
        for(const end of [...trip.rides,plan.length-1]){
          if(end>first)links+=(trip.rides.length?`<small>Пешком · ${first+1} → ${end+1}</small>`:"")+tripDirections(trip.stops.slice(first,end+1));
          first=end+1;
        }
        out.innerHTML=`<strong>${trip.rides.length?"Старт в "+walkClock(start)+" · переездов: "+trip.rides.length:walkClock(start)+" – "+walkClock(schedule.end)} · ${plan.length} мест</strong>
          <p>Примерный план с остановками. Проверьте часы работы перед выходом.</p>
          ${theme!=="all"&&!plan.some(x=>x.match)?"<p>Совпадений по интересам рядом нет. Показываем другие места.</p>":""}
          ${trip.rides.length?"<p>Пунктир обозначает переезд условно. Проверьте доступность транспорта и расписание в картах. Время в пути на транспорте не рассчитано.</p>":""}
          ${schedule.html}${links}`;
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
