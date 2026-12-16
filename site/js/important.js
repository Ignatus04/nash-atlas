"use strict";
const importantFeed=(()=>{
  const names={EQ:"Землетрясение",TC:"Тропический циклон",WF:"Природный пожар",FL:"Наводнение",VO:"Извержение вулкана",TS:"Цунами",CA:"Канада рекомендует отказаться от любых поездок"};
  const sources={gdacs:"GDACS",usgs:"Геологическая служба США",ca:"МИД Канады"};
  const hour=3600000;
  let rows=[],events=[],focus="",busy=false,started=false,offline=false,last=0;
  const date=t=>new Date(t).toLocaleString("ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
  function normalize(data,now){
    const out=[];
    for(const row of data){
      const src=row.source;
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
    if(x.country){select({type:"country",k:x.id},true);return}
    focus=x.key;
    mapOnly(false);
    if(S.sel.type!=="home")select({type:"home"},false);
    if(MOB())setSheet("half");
    paintItems();
    zoomToPoint(x.lat,x.lng,14);
    document.getElementById("important-"+x.key)?.scrollIntoView({block:"nearest"});
  }
  function paintItems(){
    const box=$("#important");
    if(!box)return;
    const now=Date.now();
    events=normalize(rows,now);
    const stale=Object.keys(sources).filter(k=>{
      const r=rows.find(a=>a.source===k);
      return !r||r.failed||!(Date.parse(r.refreshed)>now-14*hour)||(r.generated&&Date.parse(r.generated)<now-24*hour);
    });
    const checked=Math.max(...rows.map(x=>Date.parse(x.checked)));
    const title=events.length?events.length:"";
    const details=box.querySelector("details")?.open;
    box.innerHTML=`<header><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3 2 21h20Z M12 9v5m0 2v2"/></svg>Важное сейчас <b>${title}</b></header>
      ${events.map(x=>`<article id="important-${x.key}" class="${x.high?"severe":""} ${focus===x.key?"current":""}">
      <button type="button" data-alert="${x.key}"><strong>${esc(x.location)}</strong> · ${names[x.kind]}<span>${x.country?"Показать страну":"Показать на карте"} ↗</span></button>
      <small>${date(x.when)} · <a href="${x.url}" rel="noopener noreferrer" target="_blank">${sources[x.src]}</a></small></article>`).join("")||
      '<p>'+(busy&&!rows.length?"Проверяем сводку…":offline||stale.length===3?"Не удалось получить актуальную сводку.":"В доступных сводках нет новых критических событий за 72 часа.")+'</p>'}
      ${offline?'<small class="pending">Нет связи с лентой.</small>':stale.length&&rows.length?'<small class="pending">Нет свежих данных · '+stale.map(k=>sources[k]).join(", ")+'</small>':""}
      <details ${details?"open":""}><summary>${Number.isFinite(checked)?"Проверка "+date(checked)+" · ":""}Каждые 12 ч</summary>
      <p>Серьёзные природные угрозы по данным GDACS и Геологической службы США, а также новые рекомендации Канады отказаться от всех поездок в страну. Точка обозначает место события. Границы опасной зоны уточняйте у местных служб.</p>
      <p>Сводка может запаздывать. Следуйте экстренным оповещениям местных властей.</p></details>`;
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
    if(!$("#important"))return;
    if(!started){
      started=true;
      read();
      const check=()=>{
        const now=Date.now(),cycle=12*hour;
        if(Math.floor((now-120000)/cycle)>Math.floor((last-120000)/cycle)||(offline&&now-last>hour))read();
        else if(events.some(x=>now-x.when>=72*hour)||events.length!==normalize(rows,now).length){events=normalize(rows,now);paintItems();scheduleOverlay()}
      };
      setInterval(check,60000);
      document.addEventListener("visibilitychange",()=>{if(!document.hidden)check()});
    }
    paintItems();
  }
  function draw(){
    if(!started)return;
    const points=cityTrip?[]:events.filter(x=>!x.country);
    overlay.selectAll("g.critical-mark").data(points,x=>x.key).join(enter=>{
      const g=enter.append("g").attr("class","critical-mark").attr("role","button").attr("tabindex",0);
      g.append("circle").attr("r",14);
      g.append("text").attr("y",5).attr("text-anchor","middle").text("!");
      g.append("title");
      return g;
    }).each(function(x){
      const p=proj([x.lng,x.lat]),g=d3.select(this),label=names[x.kind]+" · "+x.location;
      g.attr("transform",`translate(${sx(p[0])},${T.applyY(p[1])})`).attr("aria-label",label);
      g.select("title").text(label);
      g.select("circle").attr("fill",x.high?"#bb273e":"#b34a05").attr("stroke-width",focus===x.key?4:2);
    }).on("click",(e,x)=>{e.stopPropagation();show(x)}).on("keydown",(e,x)=>{if(["Enter"," "].includes(e.key)){e.preventDefault();show(x)}});
  }
  return {bind,draw,normalize};
})();
