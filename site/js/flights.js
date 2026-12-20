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
      const [data,directory,links,world,week]=await Promise.all([getData("flights"),airportDirectory(),getData("flight-links"),getData("flight-world"),getData("flight-week").catch(()=>null)]);
      explorer(structuredClone(data),directory,links,world,city,week);
      if(city)switchCity(city);
    }
    catch(error){
      console.warn(error);
      loading=false;
      dialog.innerHTML='<button>Не удалось загрузить направления. Закрыть ×</button>';
      dialog.firstChild.onclick=()=>dialog.close();
    }
  };

  function explorer({date,nodes},directory,links,world,city,week){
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
      const current=(a.to+(links[k]||"")+(week?.links[k]||"")).match(/.../g)||[];
      a.verified=new Set(current);
      a.to=[...new Set([...current,...(world.links[k]?.match(/.../g)||[])])].filter(code=>nodes[code]&&code!==k);
      a.country=/^[A-Z]{2}$/.test(a.cc)?countryNames.of(a.cc):a.cc;
      a.key=norm([a.city,a.en,a.country].join(" "));
      const id=a.cc+"|"+(a.id||a.en);
      if(!groups.has(id))groups.set(id,[]);
      groups.get(id).push(k);
      a.group=groups.get(id);
    }
    airports.sort((a,b)=>nodes[b].to.length-nodes[a].to.length);
    let origin=nodes.SVO?.group||[airports[0]], stop=0, routes, results, active;
    const label=ks=>nodes[ks[0]].city+" · "+(ks.length===1?ks[0]:"все аэропорты");
    const level=["Прямой","1 пересадка","2 пересадки"];
    dialog.innerHTML=`
      <section class="fly-side">
        <header><h2>Перелёты</h2><button id="flyClose" aria-label="Закрыть">×</button></header>
        <div class="fly-origin"><label>Откуда<input id="flyFrom" type="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="Город или код аэропорта"></label>
          <div id="flyOptions" hidden></div></div>
        <div id="flyStops" role="group" aria-label="Максимум пересадок">
          <button>Прямые</button><button>До 1</button><button>До 2</button>
        </div>
        <label>Куда<input id="flyTo" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" type="search" placeholder="Город, страна или код аэропорта"></label>
        <div id="flyFare" hidden aria-live="polite"></div>
        <div id="flyCount" aria-live="polite"></div>
        <div id="flyList"></div>
        <footer><details><summary>Источники и даты рейсов</summary>
          ${week?`<a href="https://github.com/omaxim/airline-route-data/tree/main/days" target="_blank" rel="noopener">Табло FlightsFrom</a> · ${week.dates.map(d=>d.slice(5).split("-").reverse().join(".")).join(", ")} (частичные данные)<br>`:""}
          Данные на ${date.split("-").reverse().join(".")} · <a href="https://whatflieswhere.com/data/routes" target="_blank" rel="noopener">WhatFliesWhere</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a><br><a href="https://www.flightsfrom.com/" target="_blank" rel="noopener">FlightsFrom</a> · <a href="https://github.com/Jonty/airline-route-data/tree/ff16a0749fd642e469a5f561a984e77ae3740b7f" target="_blank" rel="noopener">выгрузка ${world.date.split("-").reverse().join(".")}</a> · Авиасейлс. Данные адаптированы.</details></footer>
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
      if(preview){line(focus,"#061932",4);line(focus,"#ffac72",2)}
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
        dot(point,colors[routes.get(point.k).path.length-2],3);
        labels.push(point);
      }
      ctx.globalAlpha=.52;
      for(const point of minor)if(reserve(point))dot(point,colors[routes.get(point.k).path.length-2],2);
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
        const priority=focus.includes(k), title=nodes[k].city;
        if(names.has(title)||(!priority&&active))continue;
        if(names.size>=Math.min(w<600?60:120,Math.max(4,w*h/(t.k<DETAIL_K?48000:18000))))break;
        ctx.font=(priority?"bold 13":"600 12")+"px Manrope,sans-serif";
        const len=ctx.measureText(title).width;
        for(const [l,b] of [[x+8,y+4],[x-len-8,y+4],[x-len/2,y-10],[x-len/2,y+20]]){
          if(l<3||l+len>w-3||b<15||b>h-6||occupied.some(([a,c,d,e])=>l<d+10&&l+len>a-10&&b>c-9&&b-15<e+5))continue;
          ctx.strokeText(title,l,b);ctx.fillStyle=priority?"#ffcd96":"#d4e9ff";ctx.fillText(title,l,b);
          names.add(title);occupied.push([l,b-14,l+len,b+3]);break;
        }
      }
    }
    function hit(e){
      let best=14,k;
      for(const p of points){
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
    // Breadth first by leg count. Break ties by total great-circle distance.
    const refreshed=new Map();
    let revision=0, pinnedCity=null;
    async function updateNetwork(){
      const id=++revision;
      find(".fly-sources").innerHTML='FlightsFrom · '+origin.map(k=>`<a target="_blank" rel="noopener" href="https://www.flightsfrom.com/${k}/destinations">${k}</a>`).join(" ")+
        ' · <a target="_blank" rel="noopener" href="https://www.flightconnections.com/">FlightConnections</a>';
      if(!CFG.supabaseUrl)return;
      await Promise.all(origin.map(async k=>{
        if(Date.now()-(refreshed.get(k)||0)<3600000)return;
        try{
          const r=await fetch(CFG.supabaseUrl+"/functions/v1/beta-flight-prices?mode=direct&from="+k,
            {headers:{apikey:CFG.supabaseKey},signal:AbortSignal.timeout(10000)});
          if(!r.ok)return;
          const {direct,prices}=await r.json();
          if(!Array.isArray(direct))return;
          const a=nodes[k];
          a.live=new Set(direct);
          a.prices=prices||[];
          a.minDirect=new Map(a.prices.filter(([,n])=>n===0).map(([dest,,price])=>[dest,price]));
          a.base??=a.to;
          a.to=[...new Set([...a.base,...direct.filter(code=>Object.hasOwn(nodes,code))])];
          refreshed.set(k,Date.now());
        }catch{/* The local route graph remains usable. */}
      }));
      if(id===revision&&dialog.open)calculate(true);
    }
    function calculate(keep=false){
      routes=new Map();
      let frontier=origin.map(k=>({path:[k],distance:0,older:0}));
      for(let leg=0;leg<=stop;leg++){
        const next=new Map();
        for(const r of frontier){
          const a=nodes[r.path.at(-1)];
          for(const k of a.to){
            if(routes.has(k)||origin.includes(k))continue;
            const distance=r.distance+d3.geoDistance(a.xy,nodes[k].xy);
            const older=r.older+Number(!a.verified.has(k)&&!a.live?.has(k));
            const prev=next.get(k);
            const price=leg===0?(a.minDirect?.get(k)??Infinity):Infinity;
            if(!prev||older<prev.older||(older===prev.older&&(price<prev.price||
              (price===prev.price&&distance<prev.distance))))next.set(k,{path:[...r.path,k],distance,older,price});
          }
        }
        for(const [k,r] of next)routes.set(k,r);
        frontier=[...next.values()];
      }
      if(!keep||menu.hidden)from.value=label(origin);
      [...find("#flyStops").children].forEach((b,i)=>b.setAttribute("aria-pressed",i===stop));
      filter(keep);
    }
    function filter(keep=false){
      hover=null;
      const q=norm(to.value);
      if(!keep&&transform.k!==1)surface.call(zoom.transform,d3.zoomIdentity);
      results=airports.filter(k=>routes.has(k)&&(!pinnedCity||pinnedCity.includes(k))&&(nodes[k].key.includes(q)||k.toLowerCase().startsWith(q)));
      results.sort((a,b)=>Number(norm(b)===q)-Number(norm(a)===q)||routes.get(a).path.length-routes.get(b).path.length);
      if(!keep){list.scrollTop=0}
      const next=keep&&results.includes(active)?active:q&&results.length?results[0]:null;
      if(!keep||active!==next||(next&&routes.get(next).path.join()+":"+routes.get(next).older!==displayed))choose(next);
      else schedule();
      render(keep);
    }
    function render(keep){
      const expanded=new Set(keep?[...list.querySelectorAll("details[open]")].map(d=>d.dataset.cc):[]);
      const y=list.scrollTop, byCountry=new Map(), visible=new Set(results);
      for(const k of results){
        const {cc,country}=nodes[k];
        if(!byCountry.has(cc))byCountry.set(cc,{country,keys:[],low:Infinity,high:0});
        byCountry.get(cc).keys.push(k);
      }
      for(const code of origin)for(const [k,n,lo,hi] of nodes[code].prices||[]){
        if(n>stop||!visible.has(k))continue;
        const group=byCountry.get(nodes[k].cc);
        group.low=Math.min(group.low,lo);
        group.high=Math.max(group.high,hi);
      }
      if(selectedFare&&visible.has(selectedFare.to)&&origin.includes(selectedFare.from)&&selectedFare.stops<=stop){
        const group=byCountry.get(nodes[selectedFare.to].cc);
        group.low=Math.min(group.low,selectedFare.rub);
        group.high=Math.max(group.high,selectedFare.rub);
      }
      const prices=[...byCountry.values()].some(g=>g.high);
      find("#flyCount").innerHTML=`Стран · ${byCountry.size} &nbsp; Аэропортов · ${results.length}`+
        (prices?"<small>Цены из прошлых поисков в одну сторону, на разные даты</small>":"");
      const money=n=>n.toLocaleString("ru");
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
            return `<button data-air="${k}" aria-pressed="${active===k}"><b>${esc(nodes[k].city)} <i>${k}</i></b><small>${level[r.path.length-2]}${r.older?" · уточнить":""}</small></button>`;
          }).join(""));
        };
        d.ontoggle=fill;
        d.open=expanded.has(cc)||(!keep&&(keys.includes(active)||byCountry.size===1));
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
      if(!results.length)list.textContent="Нет совпадений. Попробуй добавить пересадку или выбрать другой аэропорт.";
      if(keep)list.scrollTop=y;
    }
    const fareBox=find("#flyFare");
    let fareTimer,controller,selectedFare;
    function loadFare(route){
      if(selectedFare){
        selectedFare=null;
        render(true);
      }
      clearTimeout(fareTimer);
      controller?.abort();
      fareBox.hidden=!route;
      fareBox.replaceChildren();
      if(!route)return;
      const from=route.path[0],to=route.path.at(-1),stops=route.path.length-2;
      fareBox.textContent="Ищем цены на Авиасейлс…";
      const request=controller=new AbortController();
      fareTimer=setTimeout(async()=>{
        const timeout=setTimeout(()=>request.abort(),13000);
        try{
          const query=new URLSearchParams({from,to,stops});
          const response=await fetch(CFG.supabaseUrl+"/functions/v1/beta-flight-prices?"+query,{
            signal:request.signal,headers:{apikey:CFG.supabaseKey}
          });
          if(!response.ok)throw Error("fare");
          const {url,directUrl,fare,partner,error,day}=await response.json();
          if(controller!==request)return;
          const link=new URL(url);
          if(link.protocol!=="https:"||! /^(www\.aviasales\.ru|tp\.media|[a-z0-9-]+\.tp\.st)$/.test(link.hostname))throw Error("link");
          const date=(fare?.date||day).split("-").reverse().join(".");
          if(Number.isFinite(fare?.rub)&&fare.rub>0){
            selectedFare={from,to,stops,rub:fare.rub};
            render(true);
          }
          const airline=fare?.airline;
          const hasLogo=/^[A-Z0-9]{2}$/.test(airline||"");
          fareBox.innerHTML=`
            <a class="fly-price" target="_blank" rel="noopener noreferrer">
              ${hasLogo?`<img alt="${airline}" title="Код авиакомпании · ${airline}" width="38" height="38" referrerpolicy="no-referrer" src="https://img.wway.io/pics/root/${airline}@png?exar=1&rs=fit:80:80">`:""}
              <div><b>${fare?.flight&&hasLogo?airline+" "+esc(fare.flight)+" · ":""}${fare?"от "+Number(fare.rub).toLocaleString("ru")+" ₽":error?"Цены временно недоступны":"Нет свежей цены"}</b>
              <small>${from} → ${to} · ${date} ${fare?.time?esc(fare.time):""} · в одну сторону</small></div>
            </a>
            <button type="button" class="fly-book">${fare?.ticket?"Открыть билет":"Искать билеты"} на Авиасейлс ↗</button>
            <small>${fare?"Цена из прошлых поисков. ":"Дата поиска через неделю. "}${stops?"Сверь стыковку в билете. ":""}${partner==="ok"?"Партнёрская ссылка.":""}</small>`;
          const direct=new URL(directUrl||link.href);
          const plain=direct.origin==="https://www.aviasales.ru"?direct.href:link.href;
          const price=fareBox.querySelector("a");
          price.href=plain;
          price.title="Перейти напрямую на Авиасейлс";
          price.querySelector("b").append(" ↗");
          fareBox.querySelector("button").onclick=()=>window.open(link.href,"_blank","noopener,noreferrer");
          const logo=fareBox.querySelector("img");
          if(logo)logo.onerror=()=>logo.replaceWith(document.createTextNode(airline));
        }catch{
          if(controller===request){
            fareBox.innerHTML='Цены временно недоступны. <button class="fly-book" type="button">Повторить поиск</button>';
            fareBox.querySelector("button").onclick=()=>loadFare(route);
          }
        }finally{clearTimeout(timeout)}
      },450);
    }
    let displayed="";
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
      displayed=route?route.path.join()+":"+route.older:"";
      loadFare(route);
      find("#flyTrip").innerHTML=(route?`<button id="flyClear" aria-label="Снять выделение">×</button>
        <b>${route.path.map(c=>esc(nodes[c].city)+" "+c).join(" → ")}</b>
        <strong>${level[route.path.length-2]} · ≈ ${Math.round(route.distance*6371).toLocaleString("ru")} км</strong>${route.older?'<small>По данным FlightsFrom за сентябрь. Проверь актуальность рейса.</small>':""}`:
        `<b>Выбери аэропорт на карте или в списке</b>
          <div class="fly-key"><span>Прямые</span>${stop?'<span>1 пересадка</span>':''}${stop===2?'<span>2 пересадки</span>':''}</div>`)+
        '<small>Схема включает будущие рейсы. Даты и время стыковок не проверены. Покрытие неполное.</small>';
      focusRoute(route);
      if(route)find("#flyClear").onclick=()=>choose(null);
      schedule();
    }
    function options(){
      const q=norm(from.value);
      const matches=airports.filter(k=>(nodes[k].to.length||nodes[k].id)&&(nodes[k].key.includes(q)||norm(k).startsWith(q)));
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
      origin=b.dataset.codes.split(",");reset();from.blur();size();calculate();updateNetwork();
    };
    to.oninput=()=>{pinnedCity=null;filter()};
    switchCity=selection=>{
      if(!selection){size();calculate();updateNetwork();return}
      const {codes,arrive}=selection;
      if(arrive&&origin.some(k=>codes.includes(k))){
        origin=nodes.SVO.group.some(k=>codes.includes(k))?nodes.LED.group:nodes.SVO.group;
      }
      if(!arrive)origin=codes;
      pinnedCity=arrive?codes:null;
      to.value=arrive?nodes[codes[0]].city:"";
      stop=arrive?2:0;
      size();calculate();updateNetwork();
    };
    [...find("#flyStops").children].forEach((b,i)=>b.onclick=()=>{stop=i;calculate()});
    list.onclick=e=>{
      const b=e.target.closest("button");if(!b)return;
      choose(b.dataset.air);
    };
    find("#flyClose").onclick=()=>dialog.close();
    dialog.onpointerdown=e=>{if(!e.target.closest(".fly-origin"))reset()};
    dialog.onclose=()=>{reset();if(!dialog.open)choose(null)};
    if(!city)switchCity(null);
  }
  return bindCity;
})();
