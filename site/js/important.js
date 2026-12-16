"use strict";
const importantFeed=(()=>{
  const names={EQ:"Землетрясение",TC:"Тропический циклон",WF:"Природный пожар",FL:"Наводнение",VO:"Извержение вулкана",TS:"Цунами",CA:"Канада рекомендует отказаться от любых поездок"};
  const sources={gdacs:"GDACS",usgs:"Геологическая служба США",ca:"МИД Канады"};
  const topics={STRIKE:"Удары или обстрелы",ATTACK:"Вооружённое нападение",EVAC:"Обязательная эвакуация",HEALTH:"Опасная инфекция",FLOOD:"Наводнение или оползень",FIRE:"Природный пожар",STORM:"Разрушительный шторм",QUAKE:"Землетрясение"};
  const hour=3600000;
  let rows=[],events=[],focus="",busy=false,started=false,offline=false,last=0;
  const date=t=>new Date(t).toLocaleString("ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
  function normalize(data,now){
    const out=[];
    for(const row of data){
      const src=row.source;
      if(src==="ongoing"||src==="media"){
        const ongoing=src==="ongoing";
        for(const x of row.items||[]){
          const when=Date.parse(x.at);
          if(!Number.isFinite(when)||when>now||!S.cByK.has(x.id)||!/^[A-Z]{2}$/.test(x.id))continue;
          let links,title;
          if(ongoing){
            if(x.kind!=="CA"||!/^[a-z0-9-]+$/.test(x.slug))continue;
            title=x.id==="UA"?"Война в Украине. Риск ракетных ударов и атак беспилотников.":names.CA+".";
            links=[{host:sources.ca,url:"https://travel.gc.ca/destinations/"+x.slug}];
            if(x.id==="UA")links.push({host:"МИД Великобритании",url:"https://www.gov.uk/foreign-travel-advice/ukraine"});
          }else{
            if(!Object.hasOwn(topics,x.kind)||now-when>=72*hour||!Array.isArray(x.links))continue;
            links=x.links.filter(l=>/^[a-z0-9.-]+$/.test(l.host)&&/^https:\/\/(?:news\.google\.com\/rss\/articles|nypost\.com|(?:www\.)?bbc\.(?:co\.uk|com)|www\.aljazeera\.com)\//.test(l.url));
            if(new Set(links.map(l=>l.host)).size<2)continue;
            title=topics[x.kind];
          }
          out.push({...x,src,when,ongoing,title,links,country:true,high:ongoing,location:S.meta[x.id]?.ru||x.id,key:src+x.id+x.kind});
        }
        continue;
      }
      if(!Object.hasOwn(sources,src)||!(Date.parse(row.refreshed)>now-24*hour)||(row.generated&&!(Date.parse(row.generated)>now-24*hour)))continue;
      for(const x of row.items||[]){
        const when=Date.parse(x.at),country=src==="ca";
        if(!Number.isFinite(when)||when>now||now-when>=72*hour||!Object.hasOwn(names,x.kind))continue;
        if(country){
          if(x.kind!=="CA"||!/^([A-Z]{2})$/.test(x.id)||!S.cByK.has(x.id)||!/^[a-z0-9-]+$/.test(x.slug))continue;
        }else if(x.kind==="CA"||!["red","orange"].includes(x.level)||!Number.isFinite(x.lat)||!Number.isFinite(x.lng)||Math.abs(x.lat)>85||Math.abs(x.lng)>180||!(/^[a-zA-Z0-9_-]+$/).test(x.id))continue;
        const iso=country?x.id:countryAt(x.lng,x.lat);
        const location=S.meta[iso]?.ru||(x.lat.toFixed(2)+"°, "+x.lng.toFixed(2)+"°");
        const url=country?"https://travel.gc.ca/destinations/"+x.slug:src==="usgs"?"https://earthquake.usgs.gov/earthquakes/eventpage/"+x.id:"https://www.gdacs.org/report.aspx?eventtype="+x.kind+"&eventid="+x.id;
        out.push({...x,src,when,country,location,url,key:src+x.kind+x.id,high:country||x.level==="red"});
      }
    }
    const distinct=[];
    for(const x of out.sort((a,b)=>b.high-a.high||b.when-a.when)){
      if(distinct.some(y=>y.key===x.key||(x.kind==="EQ"&&y.kind==="EQ"&&x.src!==y.src&&Math.abs(x.when-y.when)<hour&&distKm(x.lat,x.lng,y.lat,y.lng)<40)))continue;
      distinct.push(x);
    }
    return distinct;
  }
  function show(x){
    if(!x)return;
    if(x.country){select({type:"country",k:x.id},true);return}
    focus=x.key;
    mapOnly(false);
    if(S.sel.type!=="home")select({type:"home"},false);
    if(MOB())setSheet("half");
    paintItems();
    zoomToPoint(x.lat,x.lng,14);
    document.getElementById("important-"+x.key)?.scrollIntoView({block:"nearest"});
  }
  function article(x,inside=false){
    const refs=x.links||[{url:x.url,host:sources[x.src]}];
    const text=esc(x.title||names[x.kind]);
    return `<article id="important-${x.key}" class="${x.high?"severe":""} ${focus===x.key?"current":""}">
      ${inside?`<strong>${text}</strong>`:`<button type="button" data-alert="${x.key}"><strong>${esc(x.location)}</strong> · ${text}<span>${x.country?"Показать страну":"Показать на карте"} ↗</span></button>`}
      <small>${x.ongoing?"Рекомендация от ":x.src==="media"?"СМИ · ":""}${date(x.when)} · ${refs.slice(0,3).map(r=>`<a href="${esc(r.url)}" rel="noopener noreferrer" target="_blank">${esc(r.host)}</a>`).join(" · ")}</small></article>`;
  }
  function paintItems(){
    const box=$("#important");
    if(!box)return;
    const now=Date.now();
    events=normalize(rows,now);
    const ongoing=events.filter(x=>x.ongoing).sort((a,b)=>Number(b.id==="UA")-Number(a.id==="UA")||a.location.localeCompare(b.location,"ru"));
    const fresh=events.filter(x=>!x.ongoing&&!(x.src==="ca"&&ongoing.some(y=>y.id===x.id)));
    const media=rows.find(x=>x.source==="media"),coverage=media?.items?.find(x=>x.kind==="COVERAGE");
    const ca=rows.find(x=>x.source==="ongoing");
    const partial=!coverage||media.failed||now-Date.parse(media.refreshed)>14*hour||coverage.feeds<coverage.total;
    const stale=Object.keys(sources).filter(k=>{
      const r=rows.find(a=>a.source===k);
      return !r||r.failed||!(Date.parse(r.refreshed)>now-14*hour)||(r.generated&&Date.parse(r.generated)<now-24*hour);
    });
    if(partial)stale.push("часть СМИ");
    const checked=Math.max(...rows.map(x=>Date.parse(x.checked)));
    const iso=box.dataset?.iso;
    const expand=(list,n,label,key)=>list.slice(0,n).map(x=>article(x)).join("")+(list.length>n?`<details data-section="${key}" ${box.querySelector('[data-section="'+key+'"]')?.open?"open":""}><summary>${label} · ${list.length-n}</summary>${list.slice(n).map(x=>article(x)).join("")}</details>`:"");
    const local=iso?[...ongoing,...fresh].filter(x=>x.country&&x.id===iso):[];
    box.hidden=!!iso&&!local.length;
    if(box.hidden)return;
    box.innerHTML=`<header><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3 2 21h20Z M12 9v5m0 2v2"/></svg>Важное сейчас</header>
      ${iso?local.map(x=>article(x,true)).join(""):`
      ${ongoing.length?`<h3>Длительные угрозы · ${ongoing.length}</h3>${expand(ongoing,1,"Ещё страны","ongoing")}`:""}
      <h3>За последние 72 часа · ${fresh.length}</h3>
      ${expand(fresh,3,"Все остальные сообщения","reports")||'<p>'+(busy&&!rows.length?"Проверяем сводку…":offline||!rows.length?"Не удалось получить сводку.":"Новых сообщений по фильтру нет. Это не гарантирует безопасность.")+'</p>'}`}
      ${offline?'<small class="pending">Нет связи с лентой.</small>':stale.length&&rows.length?`<small class="pending">Нет свежих данных · ${stale.map(k=>sources[k]||k).join(", ")}</small>`:""}
      <details><summary>${Number.isFinite(checked)?"Проверка "+date(checked)+" · ":""}Каждые 12 ч</summary>
      <p>Длительные угрозы — страны, куда МИД Канады рекомендует исключить любые поездки${ca?.generated?" по сводке от "+date(ca.generated):""}. Значок страны не указывает место удара.</p>
      <p>Источники — GDACS, Геологическая служба США, мировые и местные СМИ. ${coverage?"Изданий со свежими заголовками в выборке · "+Number(coverage.outlets)+".":""} Показываем темы, которые встречаются в заголовках хотя бы двух изданий в одной стране за 72 часа. Это могут быть разные происшествия. Страна определяется автоматически. Это сообщения редакций, возможны ошибки и пропуски.</p>
      <p>Следуйте экстренным оповещениям местных властей.</p></details>`;
    box.querySelectorAll("[data-alert]").forEach(b=>b.onclick=()=>show(events.find(x=>x.key===b.dataset.alert)));
  }
  async function read(){
    if(busy)return;
    busy=true;
    try{
      const res=await fetch(CFG.supabaseUrl+"/rest/v1/beta_alerts?select=source,checked,refreshed,generated,failed,items",{headers:{apikey:CFG.supabaseKey},cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(15000)});
      if(!res.ok)throw Error();
      const data=await res.json();
      if(!Array.isArray(data)||!data.length)throw Error();
      rows=data;offline=false;
    }catch{offline=true}
    finally{busy=false;last=Date.now();events=normalize(rows,last);paintItems();scheduleOverlay()}
  }
  function bind(){
    if(!document.querySelector(".beta-badge")||!$("#important"))return;
    if(!started){
      started=true;
      read();
      const check=()=>{
        const now=Date.now(),cycle=12*hour;
        if(Math.floor((now-120000)/cycle)>Math.floor((last-120000)/cycle)||(offline&&now-last>hour))read();
        else if(events.some(x=>!x.ongoing&&now-x.when>=72*hour)||events.length!==normalize(rows,now).length){events=normalize(rows,now);paintItems();scheduleOverlay()}
      };
      setInterval(check,60000);
      document.addEventListener("visibilitychange",()=>{if(!document.hidden)check()});
    }
    paintItems();
  }
  function draw(){
    if(!started)return;
    const points=cityTrip?[]:events.filter(x=>!x.country);
    const represented=new Set(),occupied=[];
    if(!cityTrip)for(const x of [...events].sort((a,b)=>Number(b.id==="UA")-Number(a.id==="UA")||Number(!!b.ongoing)-Number(!!a.ongoing))){
      const ll=S.meta[x.id]?.ll;
      if(!x.country||!ll||represented.has(x.id))continue;
      const q=proj([ll[1],ll[0]]),px=sx(q[0]),py=T.applyY(q[1]);
      if(occupied.some(([a,b])=>Math.hypot(a-px,b-py)<31))continue;
      occupied.push([px,py]);
      represented.add(x.id);
      points.push({...x,lat:ll[0],lng:ll[1]});
    }
    overlay.selectAll("g.critical-mark").data(points,x=>x.key).join(enter=>{
      const g=enter.append("g").attr("class","critical-mark").attr("role","button").attr("tabindex",0);
      g.append("circle").attr("r",14);
      g.append("text").attr("y",5).attr("text-anchor","middle").text("!");
      g.append("title");
      return g;
    }).each(function(x){
      const p=proj([x.lng,x.lat]),g=d3.select(this),label=(x.title||names[x.kind])+" · "+x.location;
      g.attr("transform",`translate(${sx(p[0])},${T.applyY(p[1])})`).attr("aria-label",label);
      g.select("title").text(label);
      g.select("text").text(x.country?x.id:"!").attr("font-size",x.country?11:16);
      g.select("circle").attr("fill",x.high?"#bb273e":"#b34a05").attr("stroke-width",focus===x.key?4:2);
    }).on("click",(e,x)=>{e.stopPropagation();show(x)}).on("keydown",(e,x)=>{if(["Enter"," "].includes(e.key)){e.preventDefault();show(x)}});
  }
  return {bind,draw,normalize};
})();
