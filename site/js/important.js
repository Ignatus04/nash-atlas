"use strict";
const importantFeed=(()=>{
  const names={EQ:"Землетрясение",TC:"Тропический циклон",WF:"Природный пожар",FL:"Наводнение",VO:"Извержение вулкана",TS:"Цунами"};
  const sources={gdacs:"GDACS",usgs:"Геологическая служба США"};
  const topics={STRIKE:"Удары или обстрелы",ATTACK:"Вооружённое нападение",EVAC:"Обязательная эвакуация",HEALTH:"Опасная инфекция",FLOOD:"Наводнение или оползень",FIRE:"Природный пожар",STORM:"Разрушительный шторм",QUAKE:"Землетрясение"};
  const hour=3600000,recent=72*hour,month=30*24*hour;
  let monthly=false,allEvents=[];
  let warIndex=0,newsStart=0,extraStart=0;
  const collapsed=new Set();
  let bulletinOpen=false;
  const publishers={"thelocal.at":"thelocal","thelocal.se":"thelocal","elpais.com":"elpais","english.elpais.com":"elpais"};
  function geography(iso,host){
    const origin=pressEditions[host];
    if(!origin)return 0;
    if(origin===iso)return 3;
    if(pressNeighbours[iso]?.split(" ").includes(origin))return 2;
    if(S.meta[origin]?.sub&&S.meta[origin].sub===S.meta[iso]?.sub)return 1;
    return 0;
  }
  function relevantLinks(x,now,span,overview=false){
    const eligible=[];
    for(const l of x.links){
      if(!l||!Object.hasOwn(pressEditions,l.host)||typeof l.url!=="string")continue;
      let u;
      try{u=new URL(l.url)}catch{continue}
      const h=u.hostname.replace(/^www\./,"");
      const aggregator=h==="news.google.com"&&u.pathname.startsWith("/rss/articles/");
      if(u.protocol!=="https:"||u.username||u.password||u.port||(!aggregator&&h!==l.host&&!(l.host==="bbc.com"&&h==="bbc.co.uk")))continue;
      const at=Date.parse(l.at);
      if(!Number.isFinite(at)||at>now||now-at>=span)continue;
      eligible.push({...l,at,rank:geography(x.id,l.host)});
    }
    // A month of results must never turn two weeks-apart reports into a match.
    eligible.sort((a,b)=>b.at-a.at||Number(articlePhoto(b))-Number(articlePhoto(a)));
    for(const first of eligible){
      const selected=[],seen=new Set();
      const windowLinks=eligible.filter(l=>l.at<=first.at&&first.at-l.at<recent);
      // Prefer the publisher's link over aggregator copies within this time window.
      windowLinks.sort((a,b)=>b.rank-a.rank||Number(articlePhoto(b))-Number(articlePhoto(a))||b.at-a.at);
      for(const l of windowLinks){
        const keys=[publishers[l.host]||l.host,l.url];
        if(l.fingerprint)keys.push(l.fingerprint);
        if(keys.some(k=>seen.has(k)))continue;
        keys.forEach(k=>seen.add(k));
        selected.push(l);
      }
      if(overview||(selected.length>=2&&selected.some(l=>l.rank>0)))
        return selected.sort((a,b)=>b.rank-a.rank||b.at-a.at);
    }
    return [];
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
  const feeds={media:"СМИ",gdacs:"Природные бедствия · GDACS",usgs:"Землетрясения · USGS"};
  const cycle=12*hour,minute=60000;
  function needsUpdate(now){
    const start=Math.floor((now-2*minute)/cycle)*cycle;
    if(last<start+2*minute)return true;
    if(offline)return now-last>=5*minute;
    // Let each server attempt finish before checking again in an open tab.
    return Object.keys(feeds).some(key=>{
      const row=rows.find(r=>r.source===key);
      if(!row?.failed&&Date.parse(row?.refreshed)>=start-(key==="media"?10*minute:0))return false;
      return [12,32,57].some(m=>last<start+m*minute&&now>=start+m*minute)||now-last>=hour;
    });
  }
  function normalize(data,now,history=false,includePress=false){
    const span=history?month:recent;
    const out=[];
    for(const row of data){
      const src=row.source;
      if(src==="media"&&Date.parse(row.refreshed)>now-24*hour){
        for(const x of row.items||[]){
          const when=Date.parse(x.at);
          if(!Number.isFinite(when)||when>now||now-when>=span||!S.cByK.has(x.id)||!/^[A-Z]{2}$/.test(x.id))continue;
          if(!Object.hasOwn(topics,x.kind)||!Array.isArray(x.links))continue;
          let links=relevantLinks(x,now,recent);
          if(!links.length&&history)links=relevantLinks(x,now,month);
          const mediaOnly=!links.length;
          if(mediaOnly&&history&&includePress)links=relevantLinks(x,now,month,true);
          if(!links.length)continue;
          const whenLatest=Math.max(...links.map(l=>l.at));
          const report=links.filter(l=>typeof l.ru==="string"&&/[а-яё]{3}/i.test(l.ru)&&l.ru.length<=430)
            .sort((a,b)=>b.at-a.at)[0];
          out.push({...x,src,when:whenLatest,mediaOnly,archive:mediaOnly||links.some(l=>now-l.at>=recent),title:report?.ru||topics[x.kind],report,links,country:true,high:!mediaOnly&&["STRIKE","ATTACK","EVAC"].includes(x.kind),location:S.meta[x.id]?.ru||x.id,key:src+x.id+x.kind});
        }
        continue;
      }
      if(!Object.hasOwn(sources,src)||!(Date.parse(row.refreshed)>now-24*hour)||(row.generated&&!(Date.parse(row.generated)>now-24*hour)))continue;
      for(const x of row.items||[]){
        const when=Date.parse(x.at);
        if(!Number.isFinite(when)||when>now||now-when>=span||!Object.hasOwn(names,x.kind))continue;
        if(!history&&x.active===false)continue;
        if(!["red","orange"].includes(x.level)||!Number.isFinite(x.lat)||!Number.isFinite(x.lng)||Math.abs(x.lat)>85||Math.abs(x.lng)>180||!(/^[a-zA-Z0-9_-]+$/).test(x.id))continue;
        const iso=countryAt(x.lng,x.lat);
        const location=S.meta[iso]?.ru||"Вдали от суши";
        const url=src==="usgs"?"https://earthquake.usgs.gov/earthquakes/eventpage/"+x.id:"https://www.gdacs.org/report.aspx?eventtype="+x.kind+"&eventid="+x.id;
        out.push({...x,src,when,iso,archive:x.active===false||now-when>=recent,country:false,location,url,key:src+x.kind+x.id,high:x.level==="red"});
      }
    }
    const distinct=[];
    for(const x of out.sort((a,b)=>Number(!!a.mediaOnly)-Number(!!b.mediaOnly)||a.archive-b.archive||b.high-a.high||b.when-a.when)){
      if(distinct.some(y=>y.key===x.key||(x.kind==="EQ"&&y.kind==="EQ"&&x.src!==y.src&&Math.abs(x.when-y.when)<hour&&distKm(x.lat,x.lng,y.lat,y.lng)<40)))continue;
      distinct.push(x);
    }
    return distinct;
  }
  function show(x){
    if(!x)return;
    if(x.country){collapsed.delete(x.id);if(x.archive)monthly=true;select({type:"country",k:x.id},true);return}
    focus=x.key;
    collapsed.delete("world");bulletinOpen=true;
    if(x.archive)monthly=true;
    mapOnly(false);
    if(S.sel.type!=="home")select({type:"home"},false);
    if(MOB())setSheet("half");
    const pageGroups=group(allEvents.filter(v=>!v.mediaOnly&&(monthly||!v.archive)));
    newsStart=Math.max(0,Math.floor(pageGroups.findIndex(g=>g.some(v=>v.key===x.key))/2)*2);
    paintItems();
    zoomToPoint(x.lat,x.lng,14);
    const target=document.getElementById("important-"+x.key);
    target?.scrollIntoView({block:"nearest"});
  }
  const codeOf=x=>x.country?x.id:x.iso;
  function row(x){
    const refs=x.links||[{url:x.url,host:sources[x.src]}];
    const label=["","СМИ региона","СМИ соседней страны","Местное СМИ"][refs[0].rank];
    return `<li id="important-${x.key}" class="${x.archive?"past":x.high?"severe":""} ${focus===x.key?"focused":""}">
      <span class="ic" aria-hidden="true">${icons[x.kind]||"⚠️"}</span>
      <div>${headline(x)}
      ${x.mediaOnly?`<small class="press-only">${refs.length===1?"Один источник":"Без местного подтверждения"}</small>`:""}
      ${x.report?"":`<small>${x.archive?"За 30 дней · ":""}<time title="${date(x.when)}" data-stamp="${x.when}">${ago(x.when)}</time>${label?" · "+label:""}</small>`}
      <small>${x.report&&refs.length>1?"По теме · ":""}${refs.filter(r=>r!==x.report).slice(0,3).map(r=>`<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.host)}</a>`).join(" · ")}</small>
      ${x.country?"":`<button class="goto" type="button" data-alert="${x.key}">Показать точку ↗</button>`}</div></li>`;
  }
  const flag=k=>flagImg(k)||esc(S.meta[k]?.flag||"🌐");
  // Only article-specific publisher metadata. Google News links have no trusted thumbnail.
  const imageHosts={
 "bbc.com":["ichef.bbci.co.uk"],"theguardian.com":["i.guim.co.uk"],
 "france24.com":["s.france24.com"],"irrawaddy.com":["www.irrawaddy.com"],
 "dawn.com":["i.dawn.com"],"news.sky.com":["news.sky.com","e3.365dm.com"],
 "abc.net.au":["www.abc.net.au","live-production.wc.abc-cdn.net.au","live-production.wcms.abc-cdn.net.au"],
 "scmp.com":["cdn.i-scmp.com"],"indianexpress.com":["images.indianexpress.com"],
 "rappler.com":["www.rappler.com"],"nypost.com":["nypost.com"],"aljazeera.com":["www.aljazeera.com"],
 "kyivindependent.com":["assets.kyivindependent.com"],"radiookapi.net":["photos.radiookapi.net"],
 "apnews.com":["dims.apnews.com","assets.apnews.com"],"thehindu.com":["th-i.thgim.com"],
 "ndtv.com":["c.ndtvimg.com","i.ndtvimg.com"],"arabnews.com":["www.arabnews.com"],
 "independent.co.uk":["static.independent.co.uk"],"straitstimes.com":["cassette.sphdigital.com.sg","static.straitstimes.com.sg"]
};
  function articlePhoto(l){
    if(!l?.photo||!Object.hasOwn(imageHosts,l.host))return false;
    try{
      const u=new URL(l.photo),link=new URL(l.url),h=link.hostname.replace(/^www\./,"");
      return !u.username&&!u.password&&!u.port&&u.protocol==="https:"&&imageHosts[l.host].includes(u.hostname)
        &&link.protocol==="https:"&&!link.username&&!link.password&&!link.port
        &&(h===l.host||(l.host==="bbc.com"&&h==="bbc.co.uk"));
    }catch{return false}
  }
  // Inline scenery stays behind each photo, including during loading and network errors.
  function illustration(iso,kind){
    const seed=[...(iso||kind||"")].reduce((n,c)=>n*31+c.charCodeAt(0),0)>>>0;
    const bagan=iso==="MM",dunes=["SD","EG","SA","OM","KW","YE","JO"].includes(iso);
    const water=["FL","FLOOD","TC","STORM","TS"].includes(kind);
    const palette=bagan?"bagan":dunes?"sand":water?"sea":["violet","sea","gold","dusk"][seed%4];
    const sun=bagan?217:77+seed%166;
    const spire=(x,y,k)=>`<path transform="translate(${x} ${y}) scale(${k})" d="M-25 0v-4h5v-5h4v-4h3q-2-9 5-15l-2-2 4-2 2-5-2-1 3-2 2-11 1-13 1 13 2 11 3 2-2 1 2 5 4 2-2 2q7 6 5 15h3v4h4v5h5v4Z"/>`;
    const landmarks=bagan?`<g opacity=".56">${spire(52,88,.43)}${spire(144,83,.57)}${spire(233,86,.32)}${spire(263,79,.75)}</g>
       <g>${spire(104,101,1.3)}${spire(162,100,.42)}${spire(193,99,.75)}${spire(296,96,.58)}</g>
       <path fill="#fcb279" opacity=".8" d="M89 83q-2-11 5-16l3 2-4 14Zm-4 6v-3h15v3Zm101 0q1-6 4-9l-2 9Z"/>
       <g transform="translate(155 25)"><path d="M-6 0a6 6 0 1 1 12 0C6 3 2 6 1 8h-2C-2 6-6 3-6 0M-1 9h2v2h-2Z"/></g>`:
      dunes?'<path d="M44 97 98 52l37 45ZM110 97l43-36 32 36ZM159 97l29-21 25 21Z"/><path opacity=".6" fill="#ec9a67" d="m98 52-9 42-45 3ZM153 61l-7 32-36 4Z"/>':
      water?'<path d="M0 74q34-9 75 4t91-2 84-3 70 0v47H0Z"/><path stroke="#bcecf8" stroke-width="1.4" fill="none" opacity=".55" d="M22 88q48-8 90 2t80-1 105 0M75 102q28-6 59 0t58-1"/>':
      '<path d="m0 98 56-46 17 6 37-30 47 44 14-7 46 27 42-41 61 39v30H0Z"/><path fill="#eff5ff" opacity=".62" d="m85 49 25-21 31 29-19-9 3 10-17-15-6 7-1-6ZM242 68l17-17 16 11-13-3-7 7 1-5Z"/>';
    return `<div class="news-art ${palette}" aria-hidden="true">
      <svg viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice">
        <circle cx="${sun}" cy="48" r="52" fill="#fff5c3" opacity=".1"/><circle cx="${sun}" cy="48" r="32" fill="#fff5c3" opacity=".2"/><circle cx="${sun}" cy="48" r="22" fill="#fff3c9"/>
        <path fill="#fff4dd" opacity=".38" d="M0 35h53l42 3H0Zm161 7h70l18 2h-52ZM49 51h78l-47 2Zm151-30h55l65-5v7Z"/>
        <g fill="currentColor">
          <path opacity=".32" d="M0 53Q25 37 74 61T154 60Q174 55 209 66T274 56L320 37V120H0Z"/>
          <path opacity=".49" d="M0 70Q35 55 86 76T185 76T275 66L320 62V120H0Z"/>
          ${landmarks}
          <path d="M0 88Q31 75 68 93T152 95Q215 83 263 93T320 82V120H0Z"/>
          <path fill="#09152b" opacity=".53" d="M0 94Q63 115 119 101T233 108L320 90V120H0Z"/>
        </g>
      </svg><span>Иллюстрация</span></div>`;
  }
  function newsVisual(iso,kind,refs){
    return `<div class="news-visual">${illustration(iso,kind)}${coversFor(refs)}</div>`;
  }
  function coversFor(refs){
    // Each backup has its own matching article link and attribution.
    return refs.filter(articlePhoto).slice(0,3).map((ref,i)=>cover(ref,i>0)).join("");
  }
  function cover(ref,backup=false){
    if(!articlePhoto(ref))return "";
    return `<a class="news-cover" ${backup?"hidden":""} href="${esc(ref.url)}" target="_blank" rel="noopener noreferrer" aria-label="Читать статью · ${esc(ref.host)}"><img alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" ${backup?"data-img":"src"}="${esc(ref.photo)}"><span>${esc(ref.host)}${Number.isFinite(ref.at)?" · "+date(ref.at):""} ↗</span></a>`;
  }
  function loadCovers(box){
    box.querySelectorAll(".news-cover img").forEach(img=>{
      const ready=()=>img.closest(".news-cover")?.classList.add("ready");
      const hide=()=>{
        const a=img.closest(".news-cover"),next=a?.nextElementSibling;
        a?.remove();
        if(!next?.matches(".news-cover[hidden]"))return;
        const backup=next.querySelector("img");
        next.hidden=false;
        backup.src=backup.dataset.img;
      };
      img.addEventListener("load",ready,{once:true});
      img.addEventListener("error",hide,{once:true});
      if(img.hasAttribute("src")&&img.complete)img.naturalWidth?ready():hide();
    });
  }
  function card(list,inside,compact=false){
    const x=list[0],iso=codeOf(x);
    const head=iso&&!inside?`<button type="button" data-country="${iso}">${flag(iso)}<strong>${esc(x.location)}</strong><span aria-hidden="true">›</span></button>`:"";
    const visual=compact?"":newsVisual(iso,x.kind,list.flatMap(e=>e.report?[e.report]:e.links||[]));
    const signal=compact?`<svg class="news-signal" viewBox="0 0 46 22" width="46" height="22" aria-hidden="true">
      <path d="M1 12h10l4-6 5 13 6-16 5 12 3-3h11"/><path class="trace" d="M1 12h10l4-6 5 13 6-16 5 12 3-3h11"/></svg>`:"";
    return `<article class="${compact?"compact ":""}${x.archive?"past":list.some(e=>e.high)?"severe":""} ${list.some(e=>e.key===focus)?"current":""}">${visual}${head}${signal}<ul>${list.map(row).join("")}</ul></article>`;
  }
  function group(list){
    const m=new Map();
    for(const x of list){const k=codeOf(x)||x.key;if(!m.has(k))m.set(k,[]);m.get(k).push(x)}
    return [...m.values()];
  }
  function rankedConflicts(items){
    const conflicts=items.filter(x=>x.country&&!x.mediaOnly&&["STRIKE","ATTACK"].includes(x.kind)&&x.report);
    conflicts.sort((a,b)=>b.report.at-a.report.at||b.links.length-a.links.length);
    return group(conflicts).slice(0,5).map(g=>g[0]);
  }
  function spotlight(stories){
    if(!stories.length)return "";
    warIndex=Math.min(warIndex,stories.length-1);
    const x=stories[warIndex];
    return `<section class="focus-strip" aria-label="Конфликты и нападения">
      <div class="focus-bar"><h3>Конфликты · 30 дней</h3>
      ${stories.length>1?`<button data-flip="-1" aria-label="Предыдущий конфликт">‹</button><span>${warIndex+1} / ${stories.length}</span><button data-flip="1" aria-label="Следующий конфликт">›</button>`:""}</div>
      <div class="focus-item" aria-live="polite">
        ${newsVisual(x.id,x.kind,[x.report])}
        <button data-country="${x.id}">${flag(x.id)}${esc(x.location)} <span>На карте ↗</span></button>
        ${headline(x)}
      </div></section>`;
  }
  function headline(x){
    const l=x.report;
    if(!l)return `<b>${x.country?"Тема · ":""}${esc(x.title||names[x.kind])}</b>`;
    return `<a class="report-title" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.ru)}</a>
      <small class="report-source">${esc(l.host)} · ${date(l.at)}</small>
      ${l.original&&l.original!==l.ru?`<details class="original"><summary>Оригинал заголовка</summary><p dir="auto">${esc(l.original)}</p></details>`:""}`;
  }
  function pager(total,idx,which,size){
    if(total<=size)return "";
    return `<div class="stack-nav" data-pager="${which}">
      <button data-step="-1" aria-label="Предыдущие новости" ${idx?"":"disabled"}>←</button>
      <span role="status">${idx+1}–${Math.min(idx+size,total)} из ${total}</span>
      <button data-step="1" aria-label="Следующие новости" ${idx+size>=total?"disabled":""}>→</button></div>`;
  }
  function paintItems(){
    events=monthly?allEvents:allEvents.filter(x=>!x.archive);
    const box=$("#important");
    if(!box)return;
    const now=Date.now();
    const media=rows.find(x=>x.source==="media"),coverage=media?.items?.find(x=>x.kind==="COVERAGE");
    const stale=Object.keys(sources).filter(k=>{
      const r=rows.find(a=>a.source===k);
      return !r||r.failed||!(Date.parse(r.refreshed)>now-14*hour)||(r.generated&&Date.parse(r.generated)<now-24*hour);
    });
    if(!coverage||media.failed||!(Date.parse(media.refreshed)>now-14*hour)||coverage.feeds<coverage.total)stale.push("media");
    const times=Object.entries(feeds).map(([key,label])=>{
      const t=Date.parse(rows.find(r=>r.source===key)?.refreshed);
      return `<div>${label} — ${Number.isFinite(t)?date(t):"нет данных"}</div>`;
    }).join("");
    const checked=Date.parse(media?.refreshed);
    const iso=box.dataset?.iso;
    const local=iso?allEvents.filter(x=>codeOf(x)===iso):allEvents;
    const fresh=local.filter(x=>!x.archive);
    const list=monthly?local:fresh;
    box.hidden=!!iso&&!local.length;
    if(box.hidden)return;
    const stories=iso?[]:rankedConflicts(allEvents);
    const groups=group(list.filter(x=>!x.mediaOnly));
    const extra=group(list.filter(x=>x.mediaOnly));
    const scope=iso||"world",open=!collapsed.has(scope);
    const previous=box.dataset?.scope;
    if(previous!==scope){newsStart=extraStart=0;if(box.dataset)box.dataset.scope=scope}
    if(newsStart>=groups.length)newsStart=0;
    if(extraStart>=extra.length)extraStart=0;
    const extraOpen=!!box.querySelector(".more-press")?.open;
    const total=Number(coverage?.targets),scanned=Number(coverage?.searched);
    const progress=Date.parse(media?.refreshed)>now-16*hour&&total>0&&Number.isInteger(scanned)&&scanned>=0&&scanned<=total;
    const count=a=>group(a).length;
    const selector=`<div class="period" role="group" aria-label="Период новостей">
      <button type="button" data-days="3" aria-pressed="${!monthly}">72 часа <span>${count(fresh)}</span></button>
      <button type="button" data-days="30" aria-pressed="${monthly}">30 дней <span>${count(local)}</span></button></div>`;
    box.innerHTML=`<header><button type="button" class="feed-switch" aria-expanded="${open}" aria-controls="feed-body">
      <i aria-hidden="true"></i>Важное сейчас <span class="stack-count">${count(list)}</span>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </button></header>
    <div class="feed-stamp">${offline?"Нет связи с лентой":Number.isFinite(checked)?`Проверка СМИ · <time title="${date(checked)}" data-stamp="${checked}">${ago(checked)}</time>`:"Загружаем сводку…"}</div>
    <div id="feed-body" ${open?"":"hidden"}>
      ${spotlight(stories)}
      <details class="all-news" ${iso||bulletinOpen||!stories.length?"open":""}>
      <summary>Все сводки <span>72 часа · 30 дней</span></summary>
      ${selector}
      ${monthly?'<p class="history-note">Сводки за 30 дней и отдельные публикации СМИ. Даты относятся к сообщениям. Ситуация могла измениться.</p>':""}
      <div class="bulletins">${groups.slice(newsStart,newsStart+2).map(g=>card(g,!!iso)).join("")}
        ${pager(groups.length,newsStart,"main",2)}</div>
      ${extra.length?`<details class="more-press" ${extraOpen?"open":""}><summary>Ещё в СМИ · ${extra.length}</summary><p class="history-note">Этим сообщениям пока не хватает подтверждения для предупреждения на карте.</p>
        ${extra.slice(extraStart,extraStart+3).map(g=>card(g,!!iso,true)).join("")}${pager(extra.length,extraStart,"extra",3)}</details>`:""}
      ${!list.length&&(!iso||local.length)?`<p>${busy&&!rows.length?"Проверяем сводку…":offline||!rows.length?"Не удалось получить сводку.":local.length?"За 72 часа новых сообщений нет. Посмотрите сводку за 30 дней.":"По фильтру ничего не найдено. Это не гарантирует безопасность."}</p>`:""}
      </details>
      ${offline?'<small class="pending">Нет связи с лентой.</small>':rows.length?stale.map(k=>`<small class="pending">${k==="media"?"Часть СМИ не ответила":feeds[k]+" · обновление задерживается"}</small>`).join(""):""}
      <details class="about-feed" ${box.querySelector(".about-feed")?.open?"open":""}><summary>Откуда это</summary>
      <div class="feed-times"><strong>Последнее успешное обновление</strong>${times}Время местное. Проверяем каждые 12 часов.</div>
      ${!iso&&progress?`<small class="coverage">Получены ответы на запросы по странам и территориям · ${scanned} из ${total}</small>`:""}
      <p>Счётчик показывает, по скольким странам и территориям удалось получить ленты. Поиск ограничен доступными СМИ и заголовками. Отсутствие сообщений не означает, что угроз нет.</p>
      <p>Проверяем СМИ каждые 12 часов. Счётчик в заголовке показывает число стран и территорий с сообщениями за выбранный период. Для отметки на карте за период до 72 часов о теме должны сообщить два разных издания, включая хотя бы одно из страны события, соседней страны или того же субрегиона. Первыми показаны ближайшие источники. Совпадение темы в заголовках не доказывает, что речь об одном происшествии.</p>
      <p>Природные угрозы поступают от GDACS и Геологической службы США. Ромб отмечает сводку по стране, треугольник — отдельное событие. Если рядом с точкой тесно, пунктир ведёт от значка к её расположению. Приблизьте карту, чтобы увидеть больше меток. Серые метки относятся к обзору за месяц. Фото ведут на страницы изданий. Рисунки с пометкой «Иллюстрация» не изображают само событие.</p>
      <p>В фокусе — до пяти стран с самыми свежими публикациями об ударах и вооружённых нападениях за 30 дней. Дата относится к статье. Автоматический перевод может содержать ошибки. Если заголовок недоступен, показываем тему. Сводка может запаздывать. Следуйте местным экстренным оповещениям.</p></details>
      <button class="feed-close" type="button">Свернуть новости ↑</button></div>`;
    loadCovers(box);
    const all=box.querySelector(".all-news");
    if(all&&!iso&&stories.length)all.ontoggle=()=>{if(all.isConnected)bulletinOpen=all.open};
    const toggle=box.querySelector(".feed-switch");
    if(toggle){
      toggle.onclick=()=>{
        if(collapsed.has(scope))collapsed.delete(scope);else collapsed.add(scope);
        toggle.setAttribute("aria-expanded",String(!collapsed.has(scope)));
        box.querySelector("#feed-body").hidden=collapsed.has(scope);
      };
      box.querySelector(".feed-close").onclick=()=>{toggle.click();toggle.focus({preventScroll:true});toggle.scrollIntoView({block:"nearest"})};
    }
    box.querySelectorAll("[data-flip]").forEach(b=>b.onclick=()=>{
      warIndex=(warIndex+Number(b.dataset.flip)+stories.length)%stories.length;
      paintItems();
      box.querySelector('[data-flip="'+b.dataset.flip+'"]')?.focus({preventScroll:true});
    });
    box.querySelectorAll("[data-step]").forEach(b=>b.onclick=()=>{
      const main=b.parentElement.dataset.pager==="main";
      if(main)newsStart+=2*Number(b.dataset.step);else extraStart+=3*Number(b.dataset.step);
      paintItems();
      const section=box.querySelector(main?".bulletins":".more-press");
      section.scrollIntoView({block:"start"});
      section.querySelector("button:not(:disabled),a")?.focus({preventScroll:true});
    });
    box.querySelectorAll("[data-days]").forEach(b=>b.onclick=()=>{
      if(monthly===(b.dataset.days==="30"))return;
      monthly=!monthly;focus="";newsStart=extraStart=0;
      paintItems();scheduleOverlay();
      box.querySelector('[data-days="'+b.dataset.days+'"]')?.focus({preventScroll:true});
    });
    box.querySelectorAll("[data-alert]").forEach(b=>b.onclick=()=>show(events.find(x=>x.key===b.dataset.alert)));
    box.querySelectorAll("[data-country]").forEach(b=>b.onclick=()=>{
      const k=b.dataset.country;
      collapsed.delete(k);
      if(b.closest(".focus-item")&&stories[warIndex]?.archive)monthly=true;
      select({type:"country",k},true);
    });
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
    finally{busy=false;last=Date.now();allEvents=normalize(rows,last,true,true);paintItems();scheduleOverlay()}
  }
  function bind(){
    if(!document.querySelector(".beta-badge")||!$("#important"))return;
    if(!started){
      started=true;
      read();
      const check=()=>{
        const now=Date.now();
        document.querySelectorAll("#important [data-stamp]").forEach(el=>{el.textContent=ago(Number(el.dataset.stamp))});
        if(needsUpdate(now))read();
        else {
          const next=normalize(rows,now,true,true);
          const signature=a=>a.map(x=>[x.key,x.when,x.archive,x.mediaOnly,x.links?.length].join("/")).join(",");
          if(signature(next)!==signature(allEvents)){allEvents=next;paintItems();scheduleOverlay()}
        }
      };
      setInterval(check,60000);
      document.addEventListener("visibilitychange",()=>{if(!document.hidden)check()});
    }
    paintItems();
  }
  // Only measure at rest. Read all bounds before writing any SVG attributes.
  function obstacles(){
    const svg=document.getElementById("ov");
    if(!svg||cityTrip)return [];
    const frame=svg.getBoundingClientRect(),boxes=[];
    if(!frame.width||!frame.height)return boxes;
    const kx=W/frame.width,ky=H/frame.height;
    const wrap=svg.parentNode;
    for(const n of wrap.querySelectorAll("#ov .ch-bg,#ov .ch-tail,#ov .pn,#ov .cl,#ov .cty,#ov .warn,#ov .found,.topbar>*,.zoomctl,.legend,.attrib,.map-disclaimer")){
      const r=n.getBoundingClientRect();
      if(r.width&&r.height)boxes.push([(r.left-frame.left)*kx-3,(r.top-frame.top)*ky-3,(r.right-frame.left)*kx+3,(r.bottom-frame.top)*ky+3]);
    }
    // Reserve the thin leader itself rather than the whole diagonal rectangle.
    gPins.selectAll("g.ch").each(d=>{
      if(!d.dx&&!d.dy)return;
      const x=sx(d.cx),y=T.applyY(d.cy),n=Math.ceil(Math.hypot(d.dx,d.dy)/7);
      for(let i=0;i<=n;i++){
        const a=x+d.dx*i/n,b=y+d.dy*i/n;
        boxes.push([a-5,b-5,a+5,b+5]);
      }
    });
    return boxes;
  }
  const offsets=[[0,0]];
  for(let r=24;r<=88;r+=8){
    const count=r;
    for(let i=0;i<count;i++){
      const a=i*2*Math.PI/count-Math.PI/2;
      offsets.push([Math.round(r*Math.cos(a)),Math.round(r*Math.sin(a))]);
    }
  }
  function placeAlert(x,y,boxes,w,h){
    if(!Number.isFinite(x+y)||x<0||y<0||x>w||y>h)return;
    const near=boxes.filter(([l,t,r,b])=>l<x+108&&r>x-108&&t<y+108&&b>y-108);
    for(const [dx,dy] of offsets){
      const a=x+dx,b=y+dy;
      if(a<19||b<19||a>w-19||b>h-19)continue;
      if(near.some(([l,t,r,u])=>a+18>=l&&a-18<=r&&b+18>=t&&b-18<=u))continue;
      boxes.push([a-18,b-18,a+18,b+18]);
      return {x:a,y:b,anchorX:x,anchorY:y,shifted:!!(dx||dy)};
    }
  }
  const symbols={
    conflict:"M-5 4H5M-3.5 2V0A3.5 3.5 0 0 1 3.5 0V2ZM0 -6V-5M-5 -4L-4.3 -3.2M5 -4L4.3 -3.2",
    fire:"M0 -6C1 -2 -5 -1 -4 2A4.2 4.2 0 0 0 4 2Q5 0 3 -2L2 0Q3 -4 0 -6ZM0 2V4",
    flood:"M-5 -1Q-3 -3 -1 -1T3 -1L5 -2M-5 3Q-3 1 -1 3T3 3L5 2",
    storm:"M1 -6L-4 1H0L-1 6L4 -1H0Z",
    cyclone:"M-2 5Q6 3 4 -1C2 -5 -3 -3 -2 1S5 3 4 -1M2 -5Q-6 -3 -4 1L-3 2",
    quake:"M-6 0H-3L-1 -5L1 5L3 0H6",
    volcano:"M-6 4L-2 -2H2L6 4ZM0 -4V-6M-4 -5L-3 -4M4 -5L3 -4",
    health:"M-4.5 0H4.5M0 -4.5V4.5",
    exit:"M-2 -5H-5V5H-2M-2 0H5M2 -3L5 0L2 3",
    alert:"M0 -4V1M0 4V4.1"
  };
  const themes={STRIKE:"conflict",ATTACK:"conflict",EVAC:"exit",HEALTH:"health",EQ:"quake",QUAKE:"quake",WF:"fire",FIRE:"fire",VO:"volcano",TC:"cyclone",STORM:"storm",FL:"flood",TS:"flood",FLOOD:"flood"};
  function draw(){
    if(!started)return;
    const points=[],represented=new Set(),boxes=obstacles();
    const width=typeof W==="number"?W:Infinity,height=typeof H==="number"?H:Infinity;
    if(!cityTrip)for(const x of [...events.filter(e=>!e.country),...events.filter(e=>e.country),...rankedConflicts(allEvents)]){
      if(x.mediaOnly||(x.country&&represented.has(x.id)))continue;
      const ll=x.country?S.meta[x.id]?.ll:[x.lat,x.lng];
      if(!ll)continue;
      const q=proj([ll[1],ll[0]]);
      if(!q)continue;
      const spot=placeAlert(sx(q[0]),T.applyY(q[1]),boxes,width,height);
      if(!spot)continue;
      if(x.country)represented.add(x.id);
      points.push({...x,...spot,lat:ll[0],lng:ll[1]});
    }
    overlay.selectAll("g.alert-links").data([0]).join("g").attr("class","alert-links").lower()
      .selectAll("path").data(points.filter(x=>x.shifted),x=>x.key).join("path")
      .attr("d",x=>"M"+x.anchorX+","+x.anchorY+"L"+x.x+","+x.y);
    overlay.selectAll("g.critical-mark").data(points,x=>x.key).join(enter=>{
      const g=enter.append("g").attr("class","critical-mark").attr("role","button").attr("tabindex",0);
      g.append("title");
      g.append("circle").attr("class","hit").attr("r",16);
      g.append("circle").attr("class","echo").attr("aria-hidden","true").attr("r",11);
      g.append("path").attr("class","rim");
      g.append("path").attr("class","core");
      g.append("g").attr("class","glyph").append("path").attr("class","symbol");
      return g;
    }).each(function(x){
      const g=d3.select(this),label=(x.archive?"За 30 дней · ":"")+(x.title||names[x.kind])+" · "+x.location;
      g.classed("past",!!x.archive).attr("transform","translate("+x.x+","+x.y+")").attr("aria-label",label);
      g.select("title").text(label);
      g.attr("data-theme",themes[x.kind]||"alert").classed("urgent",!!x.high).classed("selected",focus===x.key);
      g.selectAll(".rim,.core").attr("d",x.country
        ?"M-3-11Q0-14 3-11L11-3Q14 0 11 3L3 11Q0 14-3 11L-11 3Q-14 0-11-3Z"
        :"M-3-10Q0-15 3-10L12 5Q15 10 9 10H-9Q-15 10-12 5Z");
      g.select(".glyph").attr("transform",x.country?null:"translate(0,2) scale(.93)");
      g.select(".symbol").attr("d",symbols[themes[x.kind]]||symbols.alert);
    }).on("click",(e,x)=>{if(!S.pickCb){e.stopPropagation();show(x)}}).on("keydown",(e,x)=>{if(!S.pickCb&&["Enter"," "].includes(e.key)){e.preventDefault();show(x)}});
  }
  function flightWarnings(){
    const out=new Map();
    for(const x of allEvents)if(!x.archive&&!x.mediaOnly&&x.when>Date.now()-72*3600000&&!out.has(codeOf(x)))
      out.set(codeOf(x),x.title||names[x.kind]||x.location);
    return out;
  }
  return {bind,draw,normalize,flightWarnings};
})();
