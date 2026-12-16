"use strict";
const importantFeed=(()=>{
  const names={EQ:"Землетрясение",TC:"Тропический циклон",WF:"Природный пожар",FL:"Наводнение",VO:"Извержение вулкана",TS:"Цунами"};
  const sources={gdacs:"GDACS",usgs:"Геологическая служба США"};
  const topics={STRIKE:"Удары или обстрелы",ATTACK:"Вооружённое нападение",EVAC:"Обязательная эвакуация",HEALTH:"Опасная инфекция",FLOOD:"Наводнение или оползень",FIRE:"Природный пожар",STORM:"Разрушительный шторм",QUAKE:"Землетрясение"};
  const hour=3600000;
  // Human-reviewed context stays separate from the rolling news window.
  const conflicts={
    UA:["Украина","Война в Украине. Риск ракетных ударов и атак беспилотников.","https://www.unocha.org/ukraine","The Kyiv Independent","https://kyivindependent.com/russian-attacks-kill-11-injure-96-across-ukraine-as-odesa-comes-under-mass-overnight-strike/"],
    SD:["Судан","Вооружённый конфликт и массовое перемещение жителей, в том числе в штате Голубой Нил.","https://www.unocha.org/sudan","Sudan Tribune","https://sudantribune.com/article/317505"],
    MM:["Мьянма","Боевые действия и авиаудары по населённым районам.","https://www.unocha.org/myanmar","The Irrawaddy","https://www.irrawaddy.com/news/burma/myanmar-junta-airstrikes-kill-100-civilians-during-shift-to-civilian-rule.html"],
    PS:["Сектор Газа","Сектор Газа. Удары угрожают мирным жителям, в том числе вблизи медицинских учреждений.","https://www.ochaopt.org/","WAFA","https://english.wafa.ps/Pages/Details/167815"],
    CD:["Восток ДР Конго","Вооружённые столкновения на востоке ДР Конго, в том числе в провинции Северное Киву.","https://www.unocha.org/democratic-republic-congo","Radio Okapi","https://www.radiookapi.net/2026/07/09/actualite/societe/nord-kivu-violents-affrontements-entre-le-m23-et-les-wazalendo-aux"]
  };
  const reviewed="2026-12-16";
  const publishers={"thelocal.at":"thelocal","thelocal.se":"thelocal","elpais.com":"elpais","english.elpais.com":"elpais"};
  function geography(iso,host){
    const origin=pressEditions[host];
    if(!origin)return 0;
    if(origin===iso)return 3;
    if(pressNeighbours[iso]?.split(" ").includes(origin))return 2;
    if(S.meta[origin]?.sub&&S.meta[origin].sub===S.meta[iso]?.sub)return 1;
    return 0;
  }
  function relevantLinks(x,now){
    const eligible=[];
    for(const l of x.links){
      if(!l||!Object.hasOwn(pressEditions,l.host)||typeof l.url!=="string")continue;
      let u;
      try{u=new URL(l.url)}catch{continue}
      const h=u.hostname.replace(/^www\./,"");
      const aggregator=h==="news.google.com"&&u.pathname.startsWith("/rss/articles/");
      if(u.protocol!=="https:"||u.username||u.password||u.port||(!aggregator&&h!==l.host&&!(l.host==="bbc.com"&&h==="bbc.co.uk")))continue;
      const at=Date.parse(l.at);
      if(!Number.isFinite(at)||at>now||now-at>=72*hour)continue;
      eligible.push({...l,at,rank:geography(x.id,l.host)});
    }
    const selected=[],seen=new Set();
    for(const l of eligible.sort((a,b)=>b.rank-a.rank||b.at-a.at)){
      const keys=[publishers[l.host]||l.host,l.url];
      if(l.fingerprint)keys.push(l.fingerprint);
      if(keys.some(k=>seen.has(k)))continue;
      keys.forEach(k=>seen.add(k));
      selected.push(l);
    }
    return selected.length>=2&&selected[0].rank>0?selected:[];
  }
  const icons={STRIKE:"💥",ATTACK:"⚠️",EVAC:"🚨",HEALTH:"🦠",FLOOD:"🌊",FL:"🌊",TS:"🌊",FIRE:"🔥",WF:"🔥",STORM:"🌀",TC:"🌀",QUAKE:"〰️",EQ:"〰️",VO:"🌋"};
  function ago(t){
    const minutes=Math.floor((Date.now()-t)/60000);
    if(minutes<1)return "только что";
    if(minutes<60)return minutes+" мин назад";
    return minutes<1440?Math.floor(minutes/60)+" ч назад":date(t);
  }
  let rows=[],events=[],focus="",busy=false,started=false,offline=false,last=0;
  const date=t=>new Date(t).toLocaleString("ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
  function normalize(data,now){
    const out=[];
    for(const row of data){
      const src=row.source;
      if(src==="media"&&Date.parse(row.refreshed)>now-24*hour){
        for(const x of row.items||[]){
          const when=Date.parse(x.at);
          if(!Number.isFinite(when)||when>now||now-when>=72*hour||!S.cByK.has(x.id)||!/^[A-Z]{2}$/.test(x.id))continue;
          if(!Object.hasOwn(topics,x.kind)||!Array.isArray(x.links))continue;
          const links=relevantLinks(x,now);
          if(!links.length)continue;
          out.push({...x,src,when:Math.max(...links.map(l=>l.at)),title:topics[x.kind],links,country:true,high:["STRIKE","ATTACK","EVAC"].includes(x.kind),location:S.meta[x.id]?.ru||x.id,key:src+x.id+x.kind});
        }
        continue;
      }
      if(!Object.hasOwn(sources,src)||!(Date.parse(row.refreshed)>now-24*hour)||(row.generated&&!(Date.parse(row.generated)>now-24*hour)))continue;
      for(const x of row.items||[]){
        const when=Date.parse(x.at);
        if(!Number.isFinite(when)||when>now||now-when>=72*hour||!Object.hasOwn(names,x.kind))continue;
        if(!["red","orange"].includes(x.level)||!Number.isFinite(x.lat)||!Number.isFinite(x.lng)||Math.abs(x.lat)>85||Math.abs(x.lng)>180||!(/^[a-zA-Z0-9_-]+$/).test(x.id))continue;
        const iso=countryAt(x.lng,x.lat);
        const location=S.meta[iso]?.ru||"Вдали от суши";
        const url=src==="usgs"?"https://earthquake.usgs.gov/earthquakes/eventpage/"+x.id:"https://www.gdacs.org/report.aspx?eventtype="+x.kind+"&eventid="+x.id;
        out.push({...x,src,when,iso,country:false,location,url,key:src+x.kind+x.id,high:x.level==="red"});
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
    const target=document.getElementById("important-"+x.key);
    const more=target?.closest("details.more");
    if(more)more.open=true;
    target?.scrollIntoView({block:"nearest"});
  }
  const codeOf=x=>x.country?x.id:x.iso;
  function row(x){
    const refs=x.links||[{url:x.url,host:sources[x.src]}];
    const label=["","СМИ региона","СМИ соседней страны","Местное СМИ"][refs[0].rank];
    return `<li id="important-${x.key}" class="${x.high?"severe":""} ${focus===x.key?"focused":""}">
      <span class="ic" aria-hidden="true">${icons[x.kind]||"⚠️"}</span>
      <div><b>${esc(x.title||names[x.kind])}</b>
      <small><time title="${date(x.when)}" data-stamp="${x.when}">${ago(x.when)}</time>${label?" · "+label:""}</small>
      <small>${refs.slice(0,3).map(r=>`<a href="${esc(r.url)}" rel="noopener noreferrer" target="_blank">${esc(r.host)}</a>`).join(" · ")}</small>
      ${x.country?"":`<button class="goto" type="button" data-alert="${x.key}">Показать точку ↗</button>`}</div></li>`;
  }
  const flag=k=>flagImg(k)||esc(S.meta[k]?.flag||"🌐");
  function card(list,inside){
    const x=list[0],iso=codeOf(x);
    const head=iso&&!inside?`<button type="button" data-country="${iso}">${flag(iso)}<strong>${esc(x.location)}</strong><span aria-hidden="true">›</span></button>`:"";
    return `<article class="${list.some(e=>e.high)?"severe":""} ${list.some(e=>e.key===focus)?"current":""}">${head}<ul>${list.map(row).join("")}</ul></article>`;
  }
  function group(list){
    const m=new Map();
    for(const x of list){const k=codeOf(x)||x.key;if(!m.has(k))m.set(k,[]);m.get(k).push(x)}
    return [...m.values()];
  }
  const fmtDateSafe=t=>new Date(t+"T12:00:00Z").toLocaleDateString("ru-RU",{timeZone:"UTC"});
  function paintItems(){
    const box=$("#important");
    if(!box)return;
    const now=Date.now();
    events=normalize(rows,now);
    const media=rows.find(x=>x.source==="media"),coverage=media?.items?.find(x=>x.kind==="COVERAGE");
    const stale=Object.keys(sources).filter(k=>{
      const r=rows.find(a=>a.source===k);
      return !r||r.failed||!(Date.parse(r.refreshed)>now-14*hour)||(r.generated&&Date.parse(r.generated)<now-24*hour);
    });
    if(!coverage||media.failed||now-Date.parse(media.refreshed)>14*hour||coverage.feeds<coverage.total)stale.push("часть СМИ");
    const checked=Date.parse(media?.refreshed);
    const iso=box.dataset?.iso;
    const list=iso?events.filter(x=>codeOf(x)===iso):events;
    const war=iso&&conflicts[iso];
    box.hidden=!!iso&&!list.length&&!war;
    if(box.hidden)return;
    const groups=group(list),open=box.querySelector("details.more")?.open?"open":"";
    const chips=Object.keys(conflicts).filter(k=>S.cByK.has(k)).map(k=>`<button type="button" data-country="${k}" title="${esc(conflicts[k][1])}">${flag(k)}${esc(conflicts[k][0])}</button>`).join("");
    const reviewedDate=fmtDateSafe(reviewed);
    const context=war?`<div class="war"><strong>Вооружённый конфликт</strong><p>${esc(war[1])}</p>
      <small>Обзор от ${reviewedDate} · <a href="${war[2]}" target="_blank" rel="noopener noreferrer">ООН</a> · <a href="${war[4]}" target="_blank" rel="noopener noreferrer">${esc(war[3])}</a></small></div>`:"";
    const renderCard=g=>card(g,!!iso);
    box.innerHTML=`<header><i aria-hidden="true"></i>Важное сейчас${Number.isFinite(checked)?`<em title="${date(checked)}">СМИ · <time data-stamp="${checked}">${ago(checked)}</time></em>`:""}</header>
      ${iso?context:`<h3>Вооружённые конфликты</h3><div class="wars">${chips}</div><h3>За последние 72 часа</h3>`}
      ${groups.slice(0,4).map(renderCard).join("")}
      ${groups.length>4?`<details class="more" ${open}><summary>Ещё ${groups.length-4}</summary>${groups.slice(4).map(renderCard).join("")}</details>`:""}
      ${!groups.length&&!iso?`<p>${busy&&!rows.length?"Проверяем сводку…":offline||!rows.length?"Не удалось получить сводку.":"Подтверждённых тем по фильтру нет. Это не гарантирует безопасность."}</p>`:""}
      ${offline?'<small class="pending">Нет связи с лентой.</small>':stale.length&&rows.length?`<small class="pending">Нет свежих данных · ${stale.map(k=>sources[k]||k).join(", ")}</small>`:""}
      <details><summary>Откуда это</summary>
      <p>СМИ обновляются каждые 12 часов. Нужны два разных издания, включая хотя бы одно из страны события, соседней страны или того же субрегиона. Первыми показаны ближайшие источники. Совпадение темы в заголовках не доказывает, что речь об одном происшествии.</p>
      <p>Природные угрозы поступают от GDACS и Геологической службы США. Знак «!» показывает точку события, код страны открывает её карточку.</p>
      <p>Список конфликтов неполный. Его обновляют вручную, дата обзора — ${reviewedDate}. Сводка может запаздывать. Следуйте местным экстренным оповещениям.</p></details>`;
    box.querySelectorAll("[data-alert]").forEach(b=>b.onclick=()=>show(events.find(x=>x.key===b.dataset.alert)));
    box.querySelectorAll("[data-country]").forEach(b=>b.onclick=()=>select({type:"country",k:b.dataset.country},true));
  }
  async function read(){
    if(busy)return;
    busy=true;
    try{
      const res=await fetch(CFG.supabaseUrl+"/rest/v1/beta_alerts?source=in.(media,usgs,gdacs)&select=source,checked,refreshed,generated,failed,items",{headers:{apikey:CFG.supabaseKey},cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(15000)});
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
        document.querySelectorAll("#important [data-stamp]").forEach(el=>{el.textContent=ago(Number(el.dataset.stamp))});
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
    const represented=new Set(),occupied=[];
    const persistent=Object.entries(conflicts).filter(([id])=>S.cByK.has(id)).map(([id,[location,title]])=>({country:true,id,key:"conflict"+id,location,title,high:true}));
    if(!cityTrip)for(const x of [...persistent,...events]){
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
