"use strict";
const cityFlights=(()=>{
  const fold=s=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[\s-]/g,"");
  async function airportDirectory(){
    const [main,extra]=await Promise.all([getData("flight-airports"),getData("flight-extra")]);
    return {...extra,...main};
  }
  async function bindCity(c,box){
    try{
      const data=await airportDirectory();
      if(!box.isConnected)return;
      const names=[fold(c[0]),fold(c[1])];
      const codes=Object.keys(data).filter(k=>{
        const [,cc,ru,en,x,y]=data[k];
        return cc===(c.k0||c[4])&&(names.includes(fold(ru))||names.includes(fold(en)))&&distKm(c[2],c[3],y,x)<140;
      });
      if(!codes.length){
        const {nodes}=await getData("flights");
        if(!box.isConnected)return;
        for(const [k,a] of Object.entries(nodes)){
          if(a.cc===(c.k0||c[4])&&(names.includes(fold(a.city))||names.includes(fold(a.en)))&&distKm(c[2],c[3],a.xy[1],a.xy[0])<120)codes.push(k);
        }
      }
      if(!codes.length)return;
      box.hidden=false;
      box.innerHTML=`<b>✈︎ Перелёты <small>${codes.join(" · ")}</small></b><button>Сюда</button><button>Отсюда</button>`;
      box.children[1].onclick=()=>open({codes,arrive:true});
      box.children[2].onclick=()=>open({codes,arrive:false});
    }catch{ /* City cards also work offline without airport metadata. */ }
  }
  const launch=$("#flyOpen");
  let dialog,loading,switchCity;
  launch.onclick=()=>open();
  async function open(city){
    if(!dialog){
      dialog=document.createElement("dialog");
      dialog.id="flights";
      dialog.setAttribute("aria-label","Перелёты");
      dialog.onkeydown=e=>e.stopPropagation();
      document.body.append(dialog);
    }
    dialog.showModal();
    if(loading){if(city)switchCity?.(city);else if(switchCity)switchCity(null);return}
    loading=true;
    dialog.innerHTML='<button autofocus>Загружаем направления… ×</button>';
    dialog.firstChild.onclick=()=>dialog.close();
    try{
      const [data,directory,world,week,climate]=await Promise.all([
        getData("flights"),airportDirectory(),getData("flight-world"),getData("flight-week").catch(()=>null),
        getData("compare-climate").catch(()=>({})),ensureAllCities().catch(()=>null)]);
      explorer(structuredClone(data),directory,world,city,week,climate);
      if(city)switchCity(city);
    }
    catch(error){
      console.warn(error);
      loading=false;
      dialog.innerHTML='<button>Не удалось загрузить направления. Закрыть ×</button>';
      dialog.firstChild.onclick=()=>dialog.close();
    }
  };

  function explorer({date,nodes},directory,world,city,week,climate){
    if(!(Date.parse(week?.dates?.at(-1))>Date.now()-21*86400000))week=null;
    for(const [code,[id,cc,city,en,x,y]] of Object.entries(directory)){
      if(nodes[code]&&nodes[code].cc!==cc)continue;
      nodes[code]={id,cc,city,en,xy:nodes[code]?.xy||[x,y],to:nodes[code]?.to||""};
    }
    const find=s=>dialog.querySelector(s), airports=Object.keys(nodes);
    const norm=s=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[\s-]/g,"");
    const groups=new Map(), countryNames=new Intl.DisplayNames(["ru"],{type:"region"});
    for(const k of airports){
      const a=nodes[k];
      // Airport metadata and label ranking only. No historical edges.
      a.rank=(week?.service?.[k]?.length||0)/5;
      delete a.to;
      a.country=/^[A-Z]{2}$/.test(a.cc)?countryNames.of(a.cc):a.cc;
      a.key=norm([a.city,a.en,a.country].join(" "));
      const id=a.cc+"|"+(a.id||a.en);
      if(!groups.has(id))groups.set(id,[]);
      groups.get(id).push(k);
      a.group=groups.get(id);
    }
    airports.sort((a,b)=>nodes[b].rank-nodes[a].rank);
    let origin=nodes.SVO?.group||[airports[0]], stop=0, routes, results, active;
    const label=ks=>nodes[ks[0]].city+" · "+(ks.length===1?ks[0]:"все аэропорты");
    const level=["Прямой","1 пересадка","2 пересадки"];
    const months=Array.from({length:12},(_,i)=>{
      const now=new Date(),date=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+i,1));
      return '<option value="'+date.toISOString().slice(0,7)+'">'+date.toLocaleDateString("ru",{month:"long",year:"numeric",timeZone:"UTC"})+'</option>';
    }).join("");
    dialog.innerHTML=`
      <section class="fly-side">
        <header><h2>Перелёты</h2><button id="flyClose" aria-label="Закрыть">×</button></header>
        <div class="fly-origin"><label>Откуда<input id="flyFrom" type="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="Город или код аэропорта"></label>
          <div id="flyOptions" hidden></div></div>
        <div class="fly-when"><label>Вылет<select id="flyMonth">${months}</select></label>
          <label>До, ₽ <input id="flyBudget" type="number" inputmode="numeric" min="1" autocomplete="off" placeholder="Без лимита"></label></div>
        <div id="flyStops" role="group" aria-label="Максимум пересадок">
          <button>Прямые</button><button>До 1</button><button>До 2</button>
        </div>
        <label>Куда<input id="flyTo" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" type="search" placeholder="Город, страна или код аэропорта"></label>
        <details id="flyExplore"><summary>Куда улететь? <span></span></summary>
          <div class="fly-chips">${Object.entries({free:"Без визы",calm:"Обычные меры",warm:"От +20 °C",new:"Ещё не был",want:"Хочу посетить"}).map(([id,title])=>`<button data-filter="${id}" aria-pressed="false">${title}</button>`).join("")}</div>
          <small id="flyHint"></small>
        </details>
        <div id="flyFare" hidden aria-live="polite"></div>
        <div id="flyCount" aria-live="polite"></div>
        <div id="flyList"></div>
        <footer><details><summary>Источники и даты рейсов</summary>
          <a href="https://www.flightsfrom.com/" target="_blank" rel="noopener">FlightsFrom</a> ·
          <a href="https://github.com/omaxim/airline-route-data/tree/main/days" target="_blank" rel="noopener">Частичные табло</a>
          ${week?.dates?.map(d=>d.slice(5).split("-").reverse().join(".")).join(", ")||"недоступны"}.
          Авиасейлс · находки за 48 ч, в одну сторону. Наличие и стыковки проверяй перед покупкой.
          Аэропорты · <a href="https://whatflieswhere.com/data/routes" target="_blank" rel="noopener">WhatFliesWhere</a> ${date} · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Данные адаптированы.
        </details></footer>
      </section>
      <section class="fly-world">
        <canvas aria-label="Карта доступных аэропортов"></canvas>
        <div class="fly-tools"><button aria-label="Приблизить">+</button><button aria-label="Отдалить">−</button><button aria-label="Весь мир">◎</button></div>
        <div class="fly-sources"></div>
        <div id="flyTrip"></div>
      </section>`;
    const from=find("#flyFrom"), to=find("#flyTo"), menu=find("#flyOptions"), list=find("#flyList");
    const canvas=find("canvas"), ctx=canvas.getContext("2d");
    let transform=d3.zoomIdentity, projection, points=[], frame;
    let land,hover=null;
    const positions=new Map();
    function labelAllowed(k,scale,home){
      const a=nodes[k],[rank,capital,en]=world.ranks[k]||[9,false,a.en];
      if(worldCityVisible(a.cc,en,capital,home))return true;
      return scale>=DETAIL_K&&(capital||rank<=cityRankAtScale(scale)||scale>=20);
    }
    const zoom=d3.zoom().scaleExtent([1,32]).on("zoom",e=>{hover=null;transform=e.transform;schedule()});
    const surface=d3.select(canvas).call(zoom);
    function size(){
      const w=canvas.clientWidth,h=canvas.clientHeight,scale=Math.min(devicePixelRatio,2);
      if(!w||!h)return;
      canvas.width=w*scale;canvas.height=h*scale;
      ctx.setTransform(scale,0,0,scale,0,0);
      projection=d3.geoNaturalEarth1().rotate([-nodes[origin[0]].xy[0],0])
        .fitExtent([[10,10],[w-10,h-10]],{type:"Sphere"});
      positions.clear();
      for(const k of airports)positions.set(k,projection(nodes[k].xy));
      land=new Path2D(d3.geoPath(projection)({type:"FeatureCollection",features:S.countries})||"");
      zoom.translateExtent([[0,0],[w,h]]);
      focusRoute(routes?.get(active));
    }
    new ResizeObserver(size).observe(canvas);
    find(".fly-tools").onclick=e=>{
      const i=[...e.currentTarget.children].indexOf(e.target);
      if(i===2)surface.call(zoom.transform,d3.zoomIdentity);
      else if(i>=0){
        const [x,y]=transform.apply(positions.get(origin[0]));
        const inView=x>=0&&y>=0&&x<canvas.clientWidth&&y<canvas.clientHeight;
        surface.call(zoom.scaleBy,i===0?1.7:1/1.7,!active&&inView?[x,y]:undefined);
      }
    };
    function schedule(){if(!frame)frame=requestAnimationFrame(draw)}
    function draw(){
      frame=0;
      if(!dialog.open||!projection)return;
      const w=canvas.clientWidth,h=canvas.clientHeight,t=transform;
      ctx.clearRect(0,0,w,h);
      ctx.save();ctx.translate(t.x,t.y);ctx.scale(t.k,t.k);
      const path=d3.geoPath(projection,ctx);
      ctx.fillStyle="#233f59";ctx.fill(land,"evenodd");ctx.strokeStyle="#10243b";ctx.lineWidth=.65/t.k;ctx.stroke(land);
      function line(ks,color,width){
        ctx.beginPath();path({type:"LineString",coordinates:ks.map(k=>nodes[k].xy)});
        ctx.strokeStyle=color;ctx.lineWidth=width/t.k;ctx.stroke();
      }
      const preview=active||hover;
      const focus=preview&&routes.has(preview)?routes.get(preview).path:origin;
      if(preview&&routes.get(preview)?.stops===0){line(focus,"#061932",4);line(focus,"#ffac72",2)}
      ctx.restore();
      points=[];
      const home=new Set(S.pass.map(p=>p.toUpperCase()));
      const spacing=t.k<2?24:t.k<DETAIL_K?17:t.k<8?10:t.k<16?6:2;
      const cells=new Set(),important=[],minor=[];
      function locate(k){
        const [x,y]=t.apply(positions.get(k));
        if(x<0||y<0||x>w||y>h)return;
        return {k,x,y};
      }
      const selected=[...new Set(focus)].map(locate).filter(Boolean);
      function reserve({x,y}){
        const cell=Math.floor(x/spacing)+":"+Math.floor(y/spacing);
        if(cells.has(cell))return false;
        cells.add(cell);return true;
      }
      for(const point of selected)reserve(point);
      if(!active)for(const k of results){
        const point=locate(k);
        if(point&&!focus.includes(k))(labelAllowed(k,t.k,home)?important:minor).push(point);
      }
      function dot(point,color,r,tag){
        const {x,y}=point;
        ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
        if(tag){ctx.strokeStyle="#fff";ctx.lineWidth=1.6;ctx.stroke()}
        points.push(point);
      }
      const colors=["#5de4c8","#64bbff","#c598ff"];
      const labels=[...selected];
      for(const point of important)if(reserve(point)){
        dot(point,colors[routes.get(point.k).stops],3);
        labels.push(point);
      }
      ctx.globalAlpha=.52;
      for(const point of minor)if(reserve(point))dot(point,colors[routes.get(point.k).stops],2);
      ctx.globalAlpha=1;
      for(const point of selected)dot(point,"#ff925c",5,true);
      const occupied=[], names=new Set();
      const bounds=canvas.getBoundingClientRect();
      for(const el of dialog.querySelectorAll(".fly-tools,.fly-sources,#flyTrip")){
        const r=el.getBoundingClientRect();
        occupied.push([r.left-bounds.left,r.top-bounds.top,r.right-bounds.left,r.bottom-bounds.top]);
      }
      ctx.lineJoin="round";ctx.lineWidth=3.5;ctx.strokeStyle="#091a2c";
      for(const point of labels){
        const {x,y,k}=point;
        const priority=focus.includes(k), title=nodes[k].city+(routes.get(k)?.rub?" · "+money(routes.get(k).rub)+" ₽":"");
        if(names.has(title)||(!priority&&active))continue;
        if(names.size>=Math.min(w<600?60:120,Math.max(4,w*h/(t.k<DETAIL_K?48000:18000))))break;
        ctx.font=(priority?"bold 13":"600 12")+"px Manrope,sans-serif";
        const len=ctx.measureText(title).width;
        for(const [l,b] of [[x+8,y+4],[x-len-8,y+4],[x-len/2,y-10],[x-len/2,y+20]]){
          if(l<3||l+len>w-3||b<15||b>h-6||occupied.some(([a,c,d,e])=>l<d+10&&l+len>a-10&&b>c-9&&b-15<e+5))continue;
          ctx.strokeText(title,l,b);ctx.fillStyle=priority?"#ffcd96":"#d4e9ff";ctx.fillText(title,l,b);
          point.rect=[l,b-14,l+len,b+3];names.add(title);occupied.push([l,b-14,l+len,b+3]);break;
        }
      }
    }
    function hit(e){
      let best=14,k;
      for(const p of points){
        if(p.rect&&e.offsetX>=p.rect[0]&&e.offsetX<=p.rect[2]&&e.offsetY>=p.rect[1]&&e.offsetY<=p.rect[3])return p.k;
        const d=Math.hypot(p.x-e.offsetX,p.y-e.offsetY);
        if(d<=best){k=p.k;best=d}
      }
      return k;
    }
    canvas.onmousemove=e=>{
      const k=hit(e);canvas.style.cursor=k?"pointer":"grab";
      canvas.title=k?label([k]):"";
      const next=!active&&routes.has(k)?k:null;
      if(hover!==next){hover=next;schedule()}
    };
    canvas.onmouseleave=()=>{hover=null;schedule()};
    canvas.onclick=e=>{const k=hit(e);choose(routes.has(k)?k:null,true)};
    const month=find("#flyMonth"),budget=find("#flyBudget"),filters=new Set();
    const money=n=>n.toLocaleString("ru"), formatDay=d=>d.slice(5).split("-").reverse().join(".");
    const cache=new Map(), cities=new Map(), marks=new Map(), facts=new Map();
    const cityId=(cc,name)=>cc+"|"+norm(name);
    let pinnedCity=null,revision=0,lookupTimer,expiry,pending=false,failed=false,feeds=new Map();
    function indexPlaces(){
      cities.clear();marks.clear();
      for(const c of S.cities)for(const name of [c[0],c[1]])if(name){
        const id=cityId(c.k0||c[4],name);
        if(!cities.has(id))cities.set(id,[]);
        cities.get(id).push(c);
      }
      for(const p of S.places.values()){
        const key=placeCity(p);
        if(!key)continue;
        if(!marks.has(key))marks.set(key,{want:0,been:0,count:0});
        const m=marks.get(key);m.count++;
        if(p.status==="want"||p.status==="been")m[p.status]++;
      }
    }
    function describe(k,warnings){
      if(facts.has(k))return facts.get(k);
      const a=nodes[k],cc=a.cc;
      const city=[...(cities.get(cityId(cc,a.city))||[]),...(cities.get(cityId(cc,a.en))||[])]
        .find(c=>distKm(c[2],c[3],a.xy[1],a.xy[0])<140);
      const saved=city&&marks.get(cityKey(city));
      const names=[a.city,city?.[0]].filter(Boolean).map(norm);
      const temp=climate[cc]?.find(c=>names.includes(norm(c[0])))?.[1]?.[+month.value.slice(-2)-1];
      const entryCode=codeFor(cc);
      const value={city,want:saved?.want||0,been:saved?.been||0,count:saved?.count||0,
        free:legendCode(entryCode)==="F",entryCode,safety:safeOf(cc)?.l,temp,warning:warnings.get(cc)};
      facts.set(k,value);return value;
    }
    function signature(r){return r?[r.from,r.to,r.stops,r.day,r.rub,r.url?.href,r.scheduled,...r.days].join("|"):""}
    const exactNames=new Map();
    for(const k of airports)for(const n of new Set([norm(nodes[k].city),norm(nodes[k].en)])){
      if(!exactNames.has(n))exactNames.set(n,[]);
      exactNames.get(n).push(k);
    }
    function exact(){
      const q=norm(to.value);
      if(pinnedCity)return pinnedCity;
      if(!q)return [];
      if(Object.hasOwn(nodes,q.toUpperCase()))return [q.toUpperCase()];
      const found=exactNames.get(q)||[];
      return found.length&&found.every(k=>nodes[k].group===nodes[found[0]].group)?found:[];
    }
    async function request(from,destination=""){
      const params=new URLSearchParams({from,mode:"discover",month:month.value});
      if(destination)params.set("to",destination);
      const key=params.toString(),hit=cache.get(key);
      if(hit&&Date.now()-hit.checkedAt<1800000)return hit;
      const response=await fetch(CFG.supabaseUrl+"/functions/v1/beta-flight-prices?"+key,
        {headers:{apikey:CFG.supabaseKey},signal:AbortSignal.timeout(10500)});
      if(!response.ok)throw Error("price request");
      const data=await response.json();
      if(!Array.isArray(data.offers)||!Number.isFinite(data.checkedAt))throw Error("offer format");
      if(cache.size>=30)cache.delete(cache.keys().next().value);
      cache.set(key,data);return data;
    }
    async function updateNetwork(){
      const id=++revision;
      clearTimeout(expiry);clearTimeout(lookupTimer);
      find(".fly-sources").innerHTML='FlightsFrom · '+origin.map(k=>`<a target="_blank" rel="noopener" href="https://www.flightsfrom.com/${k}/destinations">${k}</a>`).join(" ")+
        ' · <a target="_blank" rel="noopener" href="https://www.flightconnections.com/">FlightConnections</a>';
      feeds=new Map(origin.map(k=>[k,[]]));
      failed=false;pending=true;calculate();
      const out=await Promise.allSettled(origin.map(k=>request(k)));
      if(id!==revision||!dialog.open)return;
      out.forEach((v,i)=>{if(v.status==="fulfilled")feeds.get(origin[i]).push(v.value);else failed=true});
      pending=false;calculate(true);lookupExact();
      expiry=setTimeout(()=>{if(dialog.open)updateNetwork()},1800000);
    }
    function lookupExact(){
      clearTimeout(lookupTimer);
      const dest=exact().filter(k=>!origin.includes(k));
      if(pending||!dest.length)return;
      const id=revision;
      lookupTimer=setTimeout(async()=>{
        const calls=[];
        for(const k of origin)for(const b of dest.slice(0,Math.max(1,Math.floor(8/origin.length)))){
          if(feeds.get(k).some(f=>f.pair===b))continue;
          calls.push(request(k,b).then(v=>{
            if(id===revision)feeds.get(k).push({...v,pair:b});
          }));
        }
        if(!calls.length)return;
        const out=await Promise.allSettled(calls);
        if(id!==revision||!dialog.open)return;
        if(out.some(v=>v.status==="rejected"))failed=true;
        calculate(true);
      },450);
    }
    function calculate(keep=false){
      routes=flightOptions({origin,week,feeds,month:month.value,maxStops:stop,budget:Math.max(0,+budget.value)});
      facts.clear();
      const warnings=importantFeed.flightWarnings();
      for(const k of routes.keys())if(!nodes[k]||!flightMatches(describe(k,warnings),filters))routes.delete(k);
      if(menu.hidden)from.value=label(origin);
      [...find("#flyStops").children].forEach((b,i)=>b.setAttribute("aria-pressed",i===stop));
      filter(keep);
    }
    function filter(keep=false){
      hover=null;
      const q=norm(to.value);
      const only=exact();
      results=airports.filter(k=>routes.has(k)&&(only.length?only.includes(k):nodes[k].key.includes(q)||k.toLowerCase().startsWith(q)));
      results.sort((a,b)=>Number(norm(b)===q)-Number(norm(a)===q)||
        Number(!!facts.get(b).want)-Number(!!facts.get(a).want)||
        routes.get(a).stops-routes.get(b).stops||((routes.get(a).rub||Infinity)-(routes.get(b).rub||Infinity)));
      const wanted=new Map();
      for(const k of results){
        const f=facts.get(k);
        if(f.want)wanted.set(cityKey(f.city),f.free);
      }
      const minWanted=Math.min(...results.filter(k=>facts.get(k).want).map(k=>routes.get(k).rub||Infinity));
      const note=wanted.size?`Из «Хочу» · ${wanted.size} · без визы ${[...wanted.values()].filter(Boolean).length}${Number.isFinite(minWanted)?" · от "+money(minWanted)+" ₽":""}`:"";
      find("#flyHint").textContent="Паспорта · "+S.pass.map(p=>p.toUpperCase()).join(", ")+". По отметкам этой карты. Климат — среднее за месяц.";
      find("#flyExplore summary span").textContent=filters.size?"Фильтры · "+filters.size:wanted.size?"♥ "+wanted.size:"";
      const next=keep&&results.includes(active)?active:q&&results.length&&(only.length||results.length===1)?results[0]:null;
      if(!keep||active!==next||signature(routes.get(next))!==displayed||!next)choose(next);
      else schedule();
      if(note&&!next&&!filters.has("want")){
        const btn=document.createElement("button");btn.id="flyWanted";btn.textContent=note;
        btn.onclick=()=>{find("#flyExplore").open=true;find('[data-filter="want"]').click()};
        find("#flyTrip").append(btn);
      }
      render(keep);
    }
    function render(keep){
      const expanded=new Set(keep?[...list.querySelectorAll("details[open]")].map(d=>d.dataset.cc):[]);
      const y=list.scrollTop, byCountry=new Map();
      for(const k of results){
        const {cc,country}=nodes[k];
        if(!byCountry.has(cc))byCountry.set(cc,{country,keys:[],low:Infinity,high:0});
        byCountry.get(cc).keys.push(k);
      }
      for(const k of results){
        const group=byCountry.get(nodes[k].cc),r=routes.get(k);
        group.low=Math.min(group.low,r.low);
        group.high=Math.max(group.high,r.high);
      }
      const prices=[...byCountry.values()].some(g=>g.high);
      find("#flyCount").innerHTML=`Стран · ${byCountry.size} &nbsp; Аэропортов · ${results.length}`+
        `<small>${pending?"Проверяем предложения…":failed?"Часть цен недоступна · <button id='flyRetry'>Повторить</button>":prices?"Цены за 48 ч · в одну сторону":results.length?"Только данные табло":"По выбранным условиям"}</small>`;
      if(find("#flyRetry"))find("#flyRetry").onclick=updateNetwork;
      const fragment=document.createDocumentFragment();
      for(const [cc,{country,keys,low,high}] of byCountry){
        const d=document.createElement("details");
        d.dataset.cc=cc;
        const range=high?(money(low)+(low===high?"":"–"+money(high))+" ₽"):"";
        d.innerHTML=`<summary>${flagImg(cc)||"<span>✈</span>"}<span>${esc(country)} <em>${keys.length}</em>${range?`<small>${range}</small>`:""}</span></summary>`;
        const fill=()=>{
          if(!d.open||d.children.length>1)return;
          d.insertAdjacentHTML("beforeend",keys.map(k=>{
            const r=routes.get(k);
            return `<button data-air="${k}" aria-pressed="${active===k}"><b>${esc(nodes[k].city)} <i>${k}</i></b><small>${level[r.stops]} · ${formatDay(r.day)} · ${r.rub?money(r.rub)+" ₽":"табло"}</small></button>`;
          }).join(""));
        };
        d.ontoggle=fill;
        d.open=expanded.has(cc)||keys.includes(active)||byCountry.size===1;
        fill();
        fragment.append(d);
      }
      const focused=list.contains(document.activeElement)?document.activeElement:null;
      const focusCC=focused?.closest("details")?.dataset.cc;
      list.replaceChildren(fragment);
      if(focusCC){
        const group=[...list.children].find(d=>d.dataset.cc===focusCC);
        group?.querySelector(focused.dataset.air?'[data-air="'+focused.dataset.air+'"]':"summary")?.focus({preventScroll:true});
      }
      if(!results.length){
        list.textContent=pending?"Ищем варианты…":"Не нашли подходящих рейсов. Данные неполные. Измени месяц или условия поиска.";
        const keys=exact();
        if(keys.length&&stop<2&&!pending){
          const alternatives=maxStops=>flightOptions({origin,week,feeds,month:month.value,maxStops,budget:Math.max(0,+budget.value)});
          const one=stop===0?alternatives(1):null;
          const more=one&&keys.some(k=>one.has(k))?one:alternatives(2);
          const warnings=importantFeed.flightWarnings();
          for(const k of keys){
            const r=more.get(k);
            if(!r||r.stops<=stop||!flightMatches(describe(k,warnings),filters))continue;
            const btn=document.createElement("button");
            btn.textContent="Показать · "+level[r.stops]+" · "+money(r.rub)+" ₽";
            btn.onclick=()=>find("#flyStops").children[r.stops].click();
            list.textContent="Предложение из недавних поисков на выбранный месяц.";
            trip.replaceChildren(document.createTextNode(stop?"До одной пересадки не нашли.":"Прямых на этот месяц не нашли."),btn);
            break;
          }
        }
      }
      if(keep)list.scrollTop=y;
    }
    const fareBox=find("#flyFare"),trip=find("#flyTrip");
    let displayed="",controller,fareTimer;
    function showCard(r){
      clearTimeout(fareTimer);controller?.abort();
      fareBox.hidden=!r;fareBox.replaceChildren();
      if(!r){
        if(!results.length){
          trip.innerHTML=pending?"Проверяем рейсы…":"Нет подходящих рейсов по доступным данным";
          return;
        }
        trip.innerHTML='<b>Выбери город на карте или в списке</b>'+
          '<div class="fly-key"><span>Прямые</span>'+(stop?'<span>1 пересадка</span>':'')+(stop===2?'<span>2 пересадки</span>':'')+'</div>'+
          '<small>Табло и недавние поиски. Показаны только известные варианты на выбранный месяц.</small>';
        return;
      }
      const {from,to,stops,day,rub,checked,minutes}=r,a=nodes[to],m=facts.get(to);
      const duration=minutes>0?` · ${Math.floor(minutes/60)} ч ${minutes%60} мин`:"";
      const dates=[...r.days].filter(x=>x.startsWith(from)).map(x=>formatDay(x.slice(3))).sort();
      const scheduled=!stops&&dates.length?"Табло · "+dates.join(", "):"";
      const cost=householdPrices2024[a.cc];
      trip.innerHTML=`<button id="flyClear" aria-label="Снять выделение">×</button>
        <b>${flagImg(a.cc)} ${esc(nodes[from].city)} → ${esc(a.city)}</b>
        <strong>${level[stops]}${duration}</strong>
        <div class="fly-facts"><span>${esc(ST[m.entryCode]?.label||"Въезд не уточнён")}</span>
        <span>${esc(SAFE[m.safety]?.label||"Нет оценки риска")}</span>
        ${Number.isFinite(m.temp)?`<span>${cmpMonths[+month.value.slice(-2)-1]} · в среднем ${cmpDegrees(m.temp)}</span>`:""}
        ${m.count?`<span>Моих мест · ${m.count} · Хочу ${m.want} · Был ${m.been}</span>`:""}</div>
        ${m.warning?`<small class="fly-warning">⚠ В стране · ${esc(m.warning)}</small>`:""}
        ${stops?"<small>Место пересадки уточни на Авиасейлс. Проверь условия транзита.</small>":""}
        ${scheduled?`<small>${scheduled} · возможны другие даты</small>`:""}
        ${cost?`<small>Расходы в стране · индекс ${cost} (США = 100, 2024 г.)</small>`:""}
        <button id="flyCity">${m.city?"Посмотреть город":"Посмотреть страну"} ↗</button>`;
      find("#flyCity").onclick=()=>{
        dialog.close();
        select(m.city?{type:"city",key:cityKey(m.city)}:{type:"country",k:a.cc},true);
      };
      const target=r.url||new URL("https://www.aviasales.ru/search/"+from+day.slice(8)+day.slice(5,7)+to+"1");
      const logo=r.airline&&/^[A-Z0-9]{2}$/.test(r.airline);
      fareBox.innerHTML=`<a class="fly-price" target="_blank" rel="noopener noreferrer">
        ${logo?`<img alt="${r.airline}" width="38" height="38" src="https://img.wway.io/pics/root/${r.airline}@png?exar=1&rs=fit:80:80">`:""}
        <div><b>${rub?money(rub)+" ₽ ↗":"Вылет по расписанию"}</b>
        <small>${from} → ${to} · ${day.split("-").reverse().join(".")} ${esc(r.departure?.slice(11,16))} ${!stops&&logo?esc(r.airline+" "+r.flight):""}</small></div></a>
        <button type="button" class="fly-book">${rub?"Открыть билет":"Искать билеты"} на Авиасейлс ↗</button>
        <small class="fly-age">${rub?"В одну сторону · из поисков за 48 ч. Получено "+new Date(checked).toLocaleString("ru",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})+". Цена может измениться.":"Наличие билетов не подтверждено. Поиск на дату табло."}</small>`;
      const anchor=fareBox.querySelector("a"),button=fareBox.querySelector("button"),img=fareBox.querySelector("img");
      if(img)img.onerror=()=>img.remove();
      anchor.href=target.href;
      button.onclick=()=>window.open(target.href,"_blank","noopener,noreferrer");
      // Only switch to a partner link if it preserves this exact offer.
      if(innerWidth<=860)fareBox.scrollIntoView({block:"nearest"});
      if(!rub)return;
      const request=controller=new AbortController();
      fareTimer=setTimeout(async()=>{
        try{
          const q=new URLSearchParams({from,to,stops,day});
          const response=await fetch(CFG.supabaseUrl+"/functions/v1/beta-flight-prices?"+q,{headers:{apikey:CFG.supabaseKey},signal:request.signal});
          if(!response.ok||request.signal.aborted)return;
          const {url,partner}=await response.json();
          if(partner!=="ok"||request.signal.aborted)return;
          const link=new URL(url);
          if(link.origin!=="https://tp.media")return;
          const dest=new URL(link.searchParams.get("u"));
          if(dest.origin!==target.origin||dest.pathname!==target.pathname||dest.searchParams.get("t")!==target.searchParams.get("t"))return;
          button.onclick=()=>window.open(link.href,"_blank","noopener,noreferrer");
          find(".fly-age").append(" Партнёрская ссылка.");
        }catch{/* The original ticket remains available. */}
      },500);
    }
    function focusRoute(route){
      if(!projection||!dialog.open)return;
      if(!route){surface.call(zoom.transform,d3.zoomIdentity);return}
      const [[x0,y0],[x1,y1]]=d3.geoPath(projection).bounds({type:"LineString",coordinates:route.path.map(c=>nodes[c].xy)});
      const w=canvas.clientWidth,h=canvas.clientHeight;
      const available=h-find("#flyTrip").offsetHeight-64;
      const k=Math.max(1,Math.min(14,(w-96)/Math.max(x1-x0,1),(available-40)/Math.max(y1-y0,1)));
      const tx=Math.min(0,Math.max(w*(1-k),w/2-k*(x0+x1)/2));
      const ty=Math.min(0,Math.max(h*(1-k),42+available/2-k*(y0+y1)/2));
      surface.call(zoom.transform,d3.zoomIdentity.translate(tx,ty).scale(k));
    }
    function choose(k,reveal=false){
      if(k&&reveal){
        const group=[...list.children].find(d=>d.dataset.cc===nodes[k].cc);
        if(group){
          group.open=true;
          group.ontoggle();
          group.querySelector('[data-air="'+k+'"]').scrollIntoView({block:"nearest"});
        }
      }
      active=k;
      for(const b of list.querySelectorAll("[data-air]"))b.setAttribute("aria-pressed",b.dataset.air===k);
      const route=routes.get(k);
      hover=null;
      displayed=signature(route);
      showCard(route);
      if(!route&&dialog.open&&innerWidth<=860&&document.activeElement!==budget&&document.activeElement!==to)find(".fly-side").scrollTop=0;
      focusRoute(route);
      if(route)find("#flyClear").onclick=()=>choose(null);
      schedule();
    }
    function options(){
      const q=norm(from.value);
      const matches=airports.filter(k=>(nodes[k].rank||nodes[k].id||nodes[k].city)&&(nodes[k].key.includes(q)||norm(k).startsWith(q)));
      matches.sort((a,b)=>Number(norm(b)===q)-Number(norm(a)===q));
      const rows=[],seen=new Set();
      for(const k of matches.slice(0,30)){
        const a=nodes[k];
        if(a.group.length>1&&!seen.has(a.group)&&norm(k)!==q)rows.push(a.group);
        seen.add(a.group);rows.push([k]);
      }
      menu.innerHTML=rows.map(ks=>`<button data-codes="${ks.join(",")}">${esc(label(ks))}<small>${esc(nodes[ks[0]].country)}</small></button>`).join("")||"Нет совпадений";
      menu.hidden=false;menu.scrollTop=0;
    }
    function reset(){delete menu.dataset.touch;menu.hidden=true;from.value=label(origin)}
    from.onfocus=()=>{from.value="";options()};
    from.oninput=options;
    from.onkeydown=e=>{
      if(e.key==="Enter")menu.querySelector("button")?.click();
      if(e.key==="Escape"){e.preventDefault();reset();from.blur()}
    };
    find(".fly-origin").onfocusout=e=>{if(!menu.dataset.touch&&!e.currentTarget.contains(e.relatedTarget))reset()};
    menu.onmousedown=e=>e.preventDefault();
    menu.onpointerdown=()=>{menu.dataset.touch="1"};
    menu.onpointercancel=()=>delete menu.dataset.touch;
    menu.onclick=e=>{
      const b=e.target.closest("button");if(!b)return;
      origin=b.dataset.codes.split(",");reset();from.blur();size();updateNetwork();
    };
    to.oninput=()=>{pinnedCity=null;filter();lookupExact()};
    month.onchange=updateNetwork;
    budget.oninput=()=>calculate();
    find(".fly-chips").onclick=e=>{
      const id=e.target.dataset.filter;if(!id)return;
      if(filters.has(id))filters.delete(id);else filters.add(id);
      e.target.setAttribute("aria-pressed",filters.has(id));
      calculate();
    };
    switchCity=selection=>{
      indexPlaces();
      if(!selection){size();updateNetwork();return}
      filters.clear();budget.value="";
      find(".fly-chips").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed","false"));
      const {codes,arrive}=selection;
      if(arrive&&origin.some(k=>codes.includes(k))){
        origin=nodes.SVO.group.some(k=>codes.includes(k))?nodes.LED.group:nodes.SVO.group;
      }
      if(!arrive)origin=codes;
      pinnedCity=arrive?codes:null;
      to.value=arrive?nodes[codes[0]].city:"";
      stop=arrive?2:0;
      size();updateNetwork();
    };
    [...find("#flyStops").children].forEach((b,i)=>b.onclick=()=>{stop=i;calculate()});
    list.onclick=e=>{
      const b=e.target.closest("button");if(!b)return;
      choose(b.dataset.air);
    };
    find("#flyClose").onclick=()=>dialog.close();
    dialog.onpointerdown=e=>{if(!e.target.closest(".fly-origin"))reset()};
    dialog.onclose=()=>{if(!dialog.open){revision++;clearTimeout(lookupTimer);clearTimeout(expiry);reset();choose(null)}};
    if(!city)switchCity(null);
  }
  return bindCity;
})();
