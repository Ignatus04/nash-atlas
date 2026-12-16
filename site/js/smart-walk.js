"use strict";
// Candidate selection is local. Only coordinates go to the walking router.
const walkThemes={
  all:["Всё",null],
  culture:["Культура",/музе|галере|театр|выстав|museum|gallery|kunst|theat|musée/i],
  history:["История",/замок|крепост|дворец|собор|церков|храм|площад|ратуш|башн|истор|castle|church|palace|cathedral|fortress|tower|slott/i],
  nature:["Природа",/парк|сквер|сад|набереж|озер|пляж|лес|смотров|park|garden|beach|viewpoint|lake/i]
};
const walkPaces={
  easy:["Спокойно",5,4000,1100,330],
  normal:["Обычно",7,6500,1500,420],
  active:["Активно",9,8500,1900,480]
};
function walkPool(c,all,theme,required=new Set(),bounds={}){
  const pattern=walkThemes[theme][1];
  const favourites={culture:0,history:0,nature:0,all:0};
  for(const p of all)if(!p.sight&&p.status==="want"){
    for(const k of Object.keys(favourites))if(walkThemes[k][1]?.test([p.name,...(p.tags||[])].join(" ")))favourites[k]++;
  }
  const ranked=all.map(p=>{
    const title=[p.name,...(p.tags||[])].join(" ");
    const radius=distKm(c[2],c[3],+p.lat,+p.lng);
    const match=!!pattern?.test(title)||(theme!=="all"&&p.kind===theme);
    const affinity=p.sight&&theme==="all"?Math.min(1,favourites[p.kind]*.35):0;
    const bonus=((p.quality||4.5)-4.5)*4+(bounds.liked?.(p)?3:0)+(bounds.reasons?.has(p)?9:0)+(p.sight?0:2)+affinity+(match?2:0)+(p.status==="want"?1:0)-(p.status==="been"?1.5:0);
    const visit=p===bounds.from||p===bounds.to?0:walkThemes.culture[1].test(title)?75:walkThemes.nature[1].test(title)?40:30;
    const topic=p.sight&&theme==="all"?(/церков|собор|храм|church|cathedral/i.test(title)?"church":/театр|theat/i.test(title)?"theatre":/музе|museum/i.test(title)?"museum":p.kind):null;
    return {p,radius,match,bonus,visit,topic,why:bounds.reasons?.get(p),required:required.has(p)};
  }).filter(x=>Number.isFinite(x.radius)).sort((a,b)=>a.radius-b.radius);
  // Score all neighbourhoods locally before sending a limited set to the walking service.
  // Group nearby points around a fixed centre so a long chain cannot swallow several districts.
  const groups=[];
  for(const x of ranked.slice().sort((a,b)=>Number(!!a.p.sight)-Number(!!b.p.sight)||a.radius-b.radius)){
    let nearest=null,min=.95;
    for(const g of groups){
      const d=distKm(x.p.lat,x.p.lng,g.p.lat,g.p.lng);
      if(d<min){min=d;nearest=g}
    }
    if(!nearest){nearest={p:x.p,items:[],id:groups.length};groups.push(nearest)}
    nearest.items.push(x);x.district=nearest.id;
  }
  const score=x=>x.bonus+Math.min(2,groups[x.district].items.length*.45)-Math.log1p(x.radius)*.65;
  const available=ranked.filter(x=>!bounds.allow||bounds.allow(x.p));
  const byScore=available.slice().sort((a,b)=>score(b)-score(a));
  const districts=groups.map(g=>g.items.sort((a,b)=>score(b)-score(a))[0]).sort((a,b)=>score(b)-score(a));
  if(bounds.groups)bounds.groups.push(...groups);
  const pool=[];
  // Reserve central candidates even when lots of favourites are outside the centre.
  for(const x of [...ranked.filter(x=>x.p===bounds.from||x.p===bounds.to),...ranked.filter(x=>x.required),...byScore.filter(x=>!x.p.sight).slice(0,6),...byScore.filter(x=>x.why),...districts.filter(x=>available.includes(x)).slice(0,6),...byScore]){
    if(!pool.includes(x)&&(x.p===bounds.from||x.p===bounds.to||x.required||pool.every(y=>distKm(+x.p.lat,+x.p.lng,+y.p.lat,+y.p.lng)>.035)))pool.push(x);
    if(pool.length===20)break;
  }
  return pool.sort((a,b)=>Number(b.required)-Number(a.required)||a.radius-b.radius);
}
function walkPlan(pool,matrix,pace,mixed=false,bounds={}){
  const [,limit,maxMetres,maxLeg,defaultMinutes]=walkPaces[pace];
  const maxMinutes=bounds.minutes??defaultMinutes;
  const start=pool.findIndex(x=>x.p===bounds.from),end=pool.findIndex(x=>x.p===bounds.to);
  const usable=i=>matrix.sources?.[i]?.distance<=150&&matrix.destinations?.[i]?.distance<=150;
  const weight=x=>x.visit===0?0:5+x.bonus-Math.min(1.5,.4*x.radius)+(x.required?100:0);
  const km=pool.map(a=>pool.map(b=>distKm(a.p.lat,a.p.lng,b.p.lat,b.p.lng)));
  let beam=[],best=null;
  for(const [i,x] of pool.entries()){
    if(start>=0?i!==start:i===end)continue;
    if(mixed||usable(i))beam.push({ids:[i],rides:[],score:weight(x)-Math.min(4,x.radius),metres:0,mins:x.visit,visits:x.visit?1:0});
  }
  for(let size=2;size<=limit+2&&beam.length;size++){
    const next=[];
    for(const state of beam){
      const ids=state.ids,last=ids.at(-1),prev=ids.at(-2);
      for(const [i,x] of pool.entries()){
        const finish=end===i;
        if(ids.includes(i)&&!(finish&&end===start&&size>2))continue;
        const visits=state.visits+(x.visit?1:0);
        if(visits>limit||finish&&!visits)continue;
        const d=matrix.distances[last][i],s=matrix.durations[last][i],span=km[last][i];
        const ride=!usable(i)||!usable(last)||!Number.isFinite(d)||!Number.isFinite(s)||d>maxLeg;
        if(ride&&!mixed||!ride&&d<15&&!finish&&!x.required)continue;
        const metres=state.metres+(ride?0:d),reserve=ride?Math.ceil(25+span*4):Math.ceil(s/60);
        const mins=state.mins+reserve+x.visit+(visits===4&&x.visit?45:0);
        if(metres>maxMetres||mins>maxMinutes)continue;
        const direct=prev==null?null:matrix.distances[prev][i];
        const extra=!finish&&!ride&&!state.rides.includes(size-3)&&Number.isFinite(direct)?Math.max(0,matrix.distances[prev][last]+d-direct):0;
        const changed=x.district!==pool[last].district;
        const backtrack=changed&&!finish&&ids.some(j=>pool[j].district===x.district);
        const cost=(ride?1.65+span*.21:d/500+extra/300)+(backtrack?7:changed ? .35 : 0);
        const repeat=x.topic?ids.filter(j=>pool[j].topic===x.topic).length:0;
        const path={ids:ids.concat(i),rides:ride?state.rides.concat(size-2):state.rides,metres,mins,visits,score:state.score+weight(x)-cost-repeat*1.6};
        if((end<0||finish)&&visits&&(!best||path.score>best.score))best=path;
        if(!finish)next.push(path);
      }
    }
    beam=next.sort((a,b)=>b.score-a.score).slice(0,120);
  }
  return best?best.ids.map((i,n)=>best.rides.includes(n-1)?{...pool[i],byTransit:true}:pool[i]):[];
}
function walkClock(minutes){
  return String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");
}
function walkSchedule(plan,legs,pace,start,minutes,city){
  const [,,maxMetres,maxLeg,maxMinutes]=walkPaces[pace];
  if(legs?.length!==plan.length-1||legs.some(l=>!l.transit&&(!Number.isFinite(l.distance)||!Number.isFinite(l.duration)||l.distance>maxLeg))||
     legs.reduce((v,l)=>v+(l.transit?0:l.distance),0)>maxMetres)return null;
  let now=start,afterRide=false,visits=0;
  const rows=plan.map(({p,visit,match,why},i)=>{
    const leg=legs[i-1],walking=leg&&!leg.transit?Math.ceil(leg.duration/60):0;
    const lunch=visit&&++visits===4;
    let html="";
    if(lunch){
      const previous=plan[i-1].p;
      html=city?`<details class="walk-lunch"><summary>Обед · 45 мин</summary><small>Где поесть рядом с «${esc(previous.name)}»</small>${mapSearchLinks(city,"Кафе рядом с "+previous.name)}</details>`:"";
      now+=45;
    }
    if(leg?.transit){
      now+=Math.ceil(25+4*distKm(plan[i-1].p.lat,plan[i-1].p.lng,p.lat,p.lng));
      afterRide=true;
      html+='<details class="walk-ride"><summary>На транспорте · проверить путь</summary>'+tripDirections([plan[i-1].p,p],true)+'</details>';
    }else if(leg)html+='<div class="walk-leg">'+walking+' мин пешком · '+Math.round(leg.distance)+' м</div>';
    now+=walking;
    const time=afterRide?"":walkClock(now);
    const caption=visit?visit+" мин":i?"Финиш":"Старт";
    html+=`<div class="walk-point"><b>${i+1}</b><div><strong>${esc(p.name)}</strong><small>${caption}${match?" · по интересам":""}${p.sight?' · Google Maps ★ '+p.rating+' ('+p.votes+') · '+sightLink(p):""}</small>${why?`<small class="walk-reason">✦ ИИ · ${esc(why)}</small>`:""}</div>${time?`<time>${time}</time>`:""}</div>`;
    now+=visit;
    return html;
  });
  return now-start>(minutes??maxMinutes)?null:{end:now,html:rows.join("")};
}
function walkFood(p){
  return /(?:^|[^а-яёa-z])(?:кафе|кофейн[яи]|ресторан|кофе|café|cafe|coffee|restaurant|espresso|bistro|пиццерия)(?:$|[^а-яёa-z])/i.test([p.name,...(p.tags||[])].join(" "));
}
function openSmartWalk(c,places,useAI=false){
  let recommendations=new Map(),requestAI=useAI;

  const saved=places.filter(p=>p.lat!=null&&p.lng!=null&&Math.abs(+p.lat)<=90&&Math.abs(+p.lng)<=180);
  const body=$("#pbody"),cache=new Map();
  const required=new Set();
  const keyGoogle=document.querySelector("meta[name=atlas-places-key]")?.content;
  const topics={all:"Достопримечательности",culture:"Музеи и галереи",nature:"Парки и смотровые",history:"Исторические места"};
  const batches=walkBatches(saved);
  const searches=new Map();
  let all=saved,discover=!!keyGoogle&&saved.length<2;
  let anchor=null,mixed=true,theme="all",pace="normal",start=600,lastPool,lastMatrix;
  if(TILES&&(basemap==="none"||!tilesOk))setBasemap("otm");
  if(MOB())setSheet("half");
  const observer=new MutationObserver(()=>{
    if(cityTrip?.observer===observer&&!cityTrip.panel.isConnected)closeCityTrip();
  });
  observer.observe(body,{childList:true});
  const settings=walkSettings(c,saved,build);
  const options=(set,value)=>Object.entries(set).map(([k,[name]])=>'<option value="'+k+'" '+(k===value?'selected':'')+'>'+name+'</option>').join("");
  async function build(){
    stopTripRequest();
    const prefs=settings.state;
    if(prefs.from||prefs.to)anchor=null;
    start=prefs.start;
    const origin=anchor?[null,null,anchor.lat,anchor.lng]:c;

    body.innerHTML=`<section class="trip walk">
      <div class="backrow"><button class="btn small" data-back-city>← К городу</button>${closeCardButton}</div>
      <h2>${esc(c[0])} · Маршрут на день</h2>
      <div class="trip-summary" role="status">${tripWalker} Строим маршрут…</div>
      <small data-ai-state aria-live="polite"></small>
      <details class="walk-edit"><summary>Изменить маршрут</summary>
      ${settings.render()}
      ${anchor?`<p>Отдельная прогулка в районе «${esc(anchor.name)}»</p><button class="btn small" data-centre>Вернуться в центр</button>`:""}
      <div class="trip-links"><button class="btn small" data-mode="mixed" aria-pressed="${mixed}">Пешком + транспорт</button><button class="btn small" data-mode="foot" aria-pressed="${!mixed}">Только пешком</button></div>
      <div class="walk-picks"><strong>Что интересно?</strong>
        <div class="walk-tags">${Object.entries(walkThemes).map(([id,[label]])=>`<button class="btn small" data-theme="${id}" aria-pressed="${theme===id}">${label}</button>`).join("")}</div>
        ${saved.length?`<strong>Собрать из сохранённых</strong><div class="walk-tags">${batches.map(([label,list],i)=>`<button class="btn small" data-batch="${i}">${esc(label)} · ${list.length}</button>`).join("")}</div><small>За один день поместится до ${walkPaces[pace][1]} остановок. Остальные покажем отдельно.</small>`:""}
        ${keyGoogle?'<button class="btn small" data-sights aria-pressed="'+discover+'">Подбор Google Maps · 4,5★ и 100+ оценок</button>':""}
        <details><summary>Найти на картах · ${topics[theme]}</summary>${mapSearchLinks(c,topics[theme])}<small>Добавить свой список</small><div class="walk-tags">${mapListButtons()}</div></details>
        <div data-sights-list></div>
      </div>
      <details class="walk-choose"><summary>Выбрать места · ${required.size}</summary><div data-choice></div></details>
      <div class="walk-settings">
        <label>Темп<select class="btn small" id="walkPace">${options(walkPaces,pace)}</select></label>
      </div>
      <p>Пешком · до ${walkPaces[pace][2]/1000} км за день · до ${walkPaces[pace][3]/1000} км между точками</p>
      ${saved.length>=2?'<button class="btn small" data-manual>Собрать вручную</button>':""}
      </details>
      <div data-plan></div>
    </section>`;
    $("#panel").scrollTop=0;
    const panel=body.querySelector(".walk"),out=panel.querySelector("[data-plan]"),msg=panel.querySelector("[role=status]");
    const edit=panel.querySelector(".walk-edit");
    const trip=cityTrip={city:c,observer,key:cityKey(c),panel,stops:[]};
    const active=()=>cityTrip===trip&&panel.isConnected;
    panel.querySelector("[data-back-city]").onclick=()=>closeCityTrip(true);
    panel.querySelector("[data-close-card]").onclick=dismissCard;
    const manual=panel.querySelector("[data-manual]");
    if(manual)manual.onclick=()=>{closeCityTrip();openCityTrip(c,places)};
    settings.bind(panel,active);
    panel.onchange=e=>{
      if(e.target.hasAttribute("data-pin")){
        const p=all[Number(e.target.dataset.pin)];
        if(e.target.checked)required.add(p);else required.delete(p);
        panel.querySelector(".walk-choose summary").textContent="Выбрано мест · "+required.size;
        return;
      }
      if(e.target.id==="walkPace"){pace=e.target.value;build()}
    };
    panel.onclick=e=>{
      const near=e.target.closest("[data-near]");
      const mode=e.target.closest("[data-mode]"),add=e.target.closest("[data-add-stop]");
      const tag=e.target.closest("[data-theme]"),batch=e.target.closest("[data-batch]"),group=e.target.closest("[data-group]");
      if(tag){
        theme=tag.dataset.theme;
        if(useAI){requestAI=true;recommendations.clear()}
        for(const p of required)if(p.sight)required.delete(p);
        if(anchor?.sight)anchor=null;
        build();
      }
      else if(batch){
        discover=false;anchor=null;required.clear();
        for(const p of batches[+batch.dataset.batch][1])required.add(p);
        build();
      }
      else if(group){
        const boxes=group.closest("details").querySelectorAll("[data-pin]");
        const value=Array.from(boxes).some(b=>!b.checked);
        for(const box of boxes){box.checked=value;box.dispatchEvent(new Event("change",{bubbles:true}))}
      }
      else if(e.target.closest("[data-clear]")){required.clear();anchor=null;build()}
      else if(e.target.closest("[data-sights]")){
        discover=!discover;
        if(!discover){for(const p of required)if(p.sight)required.delete(p);if(anchor?.sight)anchor=null}
        build();
      }
      else if(e.target.closest("[data-apply]")){
        required.clear();
        for(const box of panel.querySelectorAll("[data-pin]:checked"))required.add(all[Number(box.dataset.pin)]);
        anchor=null;build();
      }
      else if(mode){mixed=mode.dataset.mode==="mixed";build()}
      else if(add){required.add(all[Number(add.dataset.addStop)]);anchor=null;mixed=true;build()}
      else if(near){required.clear();anchor=all[Number(near.dataset.near)];build()}
      else if(e.target.closest("[data-centre]")){anchor=null;required.clear();build()}
      else if(e.target.closest('[data-do="retry"]'))build();
    };
    scheduleOverlay();
    const host=panel.querySelector("[data-sights-list]");
    let sights=[],searchFailed=false;
    if(discover){
      const current=theme;
      const controller=trip.controller=new AbortController();
      msg.textContent="Проверяем оценки Google Карт…";
      const timeout=setTimeout(()=>controller.abort(),12000);
      try{
        if(!searches.has(current)){
          const list=await citySights(c,current,topics[current],host,keyGoogle,controller.signal);
          if(!active())return;
          if(controller.signal.aborted)throw Error("timeout");
          searches.set(current,{list,widget:host.firstChild});
        }
        const entry=searches.get(current);
        sights=entry.list;
        if(!host.firstChild&&entry.widget)host.append(entry.widget);
      }catch{if(!active())return;searchFailed=true}
      finally{clearTimeout(timeout)}
    }
    let picks=discover?(sights||[]).filter(p=>!saved.some(q=>distKm(p.lat,p.lng,q.lat,q.lng)<.055)):[];
    all=saved.concat(picks);
    const notice=panel.querySelector("[data-ai-state]");
    const autoPlaces=saved.filter(p=>!walkFood(p));
    if(requestAI){
      const controller=trip.controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),22000);
      msg.textContent="ИИ выбирает остановки…";
      try{
        const ranked=await rankSavedWalk(c[0],theme,autoPlaces.slice().sort((a,b)=>Number(b.status==="want")-Number(a.status==="want")||distKm(c[2],c[3],a.lat,a.lng)-distKm(c[2],c[3],b.lat,b.lng)),controller.signal);
        if(!active())return;
        recommendations=ranked;
        if(!ranked.size)notice.textContent="Мало мест для ИИ. Строим обычный маршрут.";
      }catch(error){
        if(!active())return;
        notice.textContent=(error.message==="limit"?"Лимит ИИ исчерпан.":"ИИ недоступен.")+" Строим маршрут без ИИ.";
      }finally{clearTimeout(timer)}
      requestAI=false;
    }
    const bounds={...prefs,reasons:recommendations,groups:[],liked:p=>theme!=="all"&&walkThemes[theme][1].test(p.name)};
    const candidates=[...new Set([...all,...[prefs.from,prefs.to].filter(Boolean)])];
    const pinned=p=>p===prefs.from||p===prefs.to||required.has(p);
    const pool=walkPool(origin,candidates,theme,required,{...bounds,allow:p=>pinned(p)||(required.size<2&&(autoPlaces.length<2||!walkFood(p))&&(!anchor||distKm(origin[2],origin[3],p.lat,p.lng)<=1.5))});
    const savedSet=new Set(saved);
    const groups=bounds.groups.filter(g=>g.items.some(x=>savedSet.has(x.p)));
    if(saved.length)panel.querySelector("[data-choice]").closest("details").querySelector("summary").textContent="Мои места · "+saved.length+" · групп: "+groups.length+" · выбрано: "+required.size;
    const indexes=new Map(all.map((p,i)=>[p,i]));
    const row=(p,i)=>`<label><input type="checkbox" data-pin="${i}" ${required.has(p)?"checked":""}> ${esc(p.name)} ${sightLink(p)}</label>`;
    panel.querySelector("[data-choice]").innerHTML=bounds.groups.map((g,i)=>`<details><summary>Группа ${i+1} · ${esc(g.p.name)} · ${g.items.length}</summary><button class="btn small" data-group>Выбрать / снять всю группу</button>${g.items.filter(x=>indexes.has(x.p)).map(x=>row(x.p,indexes.get(x.p))).join("")}</details>`).join("")+'<button class="btn small" data-apply>Применить выбор</button><button class="btn small" data-clear>Сбросить</button>';
    if(discover)host.insertAdjacentHTML("beforeend",searchFailed?
      '<p>Поиск Google недоступен. <button class="btn small" data-do="retry">Повторить</button></p>':
      `<small>Новых мест для маршрута · ${picks.length}. В списке Google выше могут быть и другие места.</small>`);
    const separate=()=>{
      const missed=[...required].filter(p=>!trip.stops.includes(p));
      if(missed.length)out.innerHTML+=`<details><summary>На другой день · ${missed.length}</summary><p>${missed.map(p=>esc(p.name)).join(", ")}</p></details>`;
      const others=all.filter(p=>!trip.stops.includes(p)&&!required.has(p)).sort((a,b)=>distKm(c[2],c[3],a.lat,a.lng)-distKm(c[2],c[3],b.lat,b.lng));
      // Offer a separate neighbourhood only when there is another place nearby.
      if(!anchor&&!prefs.from&&!prefs.to){
        const away=others.filter(p=>distKm(c[2],c[3],p.lat,p.lng)>2);
        const area=away.slice(0,40).find(p=>away.some(q=>{
          const km=distKm(p.lat,p.lng,q.lat,q.lng);
          return km>.035&&km<1;
        }));
        if(area)out.innerHTML+=`<p>Ещё одна группа мест в стороне от центра. Можно погулять там отдельно.</p><button class="btn small" data-near="${all.indexOf(area)}">Прогулка рядом с «${esc(area.name)}»</button>`;
      }
      if(others.length)out.innerHTML+=`<details><summary>Другие места · ${others.length}</summary><p>Места вне прогулки. Расстояния по прямой от центра.</p>${others.map(p=>`<p>${esc(p.name)} · ${distKm(c[2],c[3],p.lat,p.lng).toFixed(1)} км ${sightLink(p)} ${required.has(p)?" · выбрано":`<button class="btn small" data-add-stop="${indexes.get(p)}">Включить в день</button>`}</p>`).join("")}</details>`;
    };
    const empty=()=>{edit.open=true;msg.textContent="Маршрут не помещается в выбранные условия. Увеличьте время или измените точки старта и финиша.";separate()};
    if(pool.length<2){
      msg.textContent="Для маршрута нужны два разных места. Добавьте список из карт или измените выбор.";
      edit.open=true;
      const imports=panel.querySelector(".walk-picks details");
      imports.open=true;
      edit.before(imports);
      imports.querySelector("summary").textContent="Добавить места из карт";
      edit.hidden=!saved.length&&!keyGoogle;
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
      const plan=walkPlan(pool,lastMatrix,pace,mixed,bounds);
      if(!plan.length)return empty();
      trip.stops=plan.map(x=>x.p);
      trip.rides=plan.flatMap((x,i)=>x.byTransit?[i-1]:[]);
      trip.onWalk=result=>{
        const schedule=walkSchedule(plan,result.legs,pace,start,prefs.minutes,c);
        if(!schedule){trip.stops=[];empty();return false}
        if(recommendations.size)notice.textContent=plan.some(x=>x.why)?"✦ ИИ отметил места по пути":"Выбор ИИ не поместился в маршрут.";
        let links="",first=0;
        for(const end of [...trip.rides,plan.length-1]){
          if(end>first)links+=(trip.rides.length?`<small>Пешком · ${first+1} → ${end+1}</small>`:"")+tripDirections(trip.stops.slice(first,end+1));
          first=end+1;
        }
        out.innerHTML=`<div class="walk-meta"><strong>${walkClock(start)}${trip.rides.length?" · старт":" – "+walkClock(schedule.end)}</strong><span>Остановок · ${plan.length}</span></div>
          ${theme!=="all"&&!plan.some(x=>x.match)?"<small>Совпадений по интересам рядом нет.</small>":""}
          ${trip.rides.length?"<small>Пунктир — переезд. Уточните расписание в картах.</small>":""}
          <div class="walk-timeline">${schedule.html}</div>
          ${links?`<details class="walk-export"><summary>Открыть пеший маршрут в картах</summary>${links}</details>`:""}
          <small>Время примерное. Проверьте часы работы перед выходом.</small>`;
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
