"use strict";
function renderCity(c){
  setCountryArt(c[4]);
  const [ru,en,lat,lon,iso,adm,pop]=c, cf=S.cByK.get(iso), reg=regionOfCity(c);
  const ck=cityKey(c); const pl=placesIn(x=>placeCity(x)===ck||distKm(lat,lon,x.lat,x.lng)<3);
  const canRank=!!document.querySelector(".beta-badge")&&!!CFG.supabaseUrl&&pl.filter(p=>!walkFood(p)).length>=2;
  const crumb=[{t:"Весь мир",go:{type:"home"}},{t:cf?.properties.ru||iso,go:{type:"country",k:iso}}];
  if(reg) crumb.push({t:reg.properties.ru,go:{type:"region",id:reg.properties.id}}); crumb.push({t:ru});
  $("#pbody").innerHTML=`
    ${crumbs(crumb)}
    <div class="p-head card-art"><div class="flag">${S.meta[iso]?.flag||""}</div><div class="grow"><h1>${esc(ru)}</h1><p>${esc([en!==ru?en:"",pop?"население около "+fmtPop(pop):""].filter(Boolean).join(" · "))}</p></div></div>
    <button class="btn" id="smartWalk"><span aria-hidden="true">✦</span><strong>${canRank?"Собрать с ИИ":"Маршрут на день"}<small>${canRank?"Прогулка на день по моим местам":pl.length>=2?"Собрать из моих мест":"Выбрать места для прогулки"}</small></strong><span aria-hidden="true">→</span></button>
    ${canRank?'<small class="walk-disclosure">При нажатии ИИ Cloudflare получит город и до 20 названий мест. Заметки и координаты ему не отправляются.</small><button class="btn small" id="localWalk">Маршрут без ИИ</button>':""}
    ${pl.length>=2?'<button class="btn" id="cityTrip"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="18" r="3"/><circle cx="19" cy="6" r="3"/><path d="M8 18h10a3 3 0 0 0 0-6H6a3 3 0 0 1 0-6h10"/></svg>Собрать вручную<span aria-hidden="true">→</span></button>':""}
    <p class="trip-info"><small>Для расчёта пешего пути координаты мест (до 20 кандидатов в умном режиме) передаются <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noopener">FOSSGIS</a> и сохраняются в журнале сервера.</small></p>
    ${cityDesc(c)?`<p class="lead-d">${esc(cityDesc(c))}</p>`:""}
    ${cityGalleryHTML()}
    ${entryMini(iso)}
    ${notesBlock("city",cityKey(c),ru)}
    ${placesBlock(pl,"Наши места рядом")}

    <section class="blk"><div class="row2"><a class="btn small" href="${gmapsSearch(en+", "+(cf?.properties.en||""))}" target="_blank" rel="noopener">Открыть в Google Картах</a></div></section>`;
  bindCrumbs();bindNotes();bindPlaceLinks();fillCityGallery(c);
  if($("#smartWalk")) $("#smartWalk").onclick=()=>openSmartWalk(c,pl,canRank);
  if($("#localWalk"))$("#localWalk").onclick=()=>openSmartWalk(c,pl);
  if($("#cityTrip")) $("#cityTrip").onclick=()=>openCityTrip(c,pl);
  if(!S.cdesc) ensureCityDescs().then(()=>{if(cityDesc(c)&&S.sel.type==="city"&&S.sel.key===ck){const h=document.querySelector("#pbody .p-head");if(h&&!document.querySelector(".lead-d"))h.insertAdjacentHTML("afterend",`<p class="lead-d">${esc(cityDesc(c))}</p>`)}});
}
function renderPlace(p){
  const cf=S.cByK.get(p.k);
  const ro=!(S.db&&S.canWrite);
  $("#pbody").innerHTML=`
    ${crumbs([{t:"Весь мир",go:{type:"home"}},...(cf?[{t:cf.properties.ru,go:{type:"country",k:p.k}}]:[]),{t:p.name}])}
    <section class="blk" id="pMedia">${galleryHTML(p,[])}</section>
    ${(()=>{const z=placeZone(p);return z?`<section class="blk"><div class="warn-box" style="border-color:${SAFE[z.z.l].c}"><span class="wi" style="background:${SAFE[z.z.l].c}">!</span><div><b style="color:${SAFE[z.z.l].c}">${esc(SAFE[z.z.l].label)}${z.z.p?": опасна часть региона":""}</b><p>${esc(z.z.r||"")}${z.z.n?" — "+esc(z.z.n):""}.${z.z.p?" Опасна только часть региона — проверьте по ссылкам в карточке страны, попадает ли туда место.":""}</p></div></div></section>`:""})()}
    <div class="p-head"><div class="flag">${S.meta[p.k]?.flag||""}</div><div class="grow"><h1>${esc(p.name)}</h1><p>${esc([p.city,cf?.properties.ru,p.list?("список «"+p.list+"»"):"",p.approx?"координаты примерные":""].filter(Boolean).join(" · "))}</p></div></div>
    <section class="blk"><h2>О месте <span class="saved" id="dSrc"></span></h2><div id="pDesc"><div class="skel" style="width:96%"></div><div class="skel" style="width:88%"></div><div class="skel" style="width:70%"></div></div></section>
    ${fansHTML(p)}
    <section class="blk"><h2>Отметка</h2><div class="chips" id="pStatus">${Object.entries(PIN).map(([k,v])=>`<button class="chip" data-st="${k}" aria-pressed="${p.status===k}" ${ro?"disabled":""}><span class="dot" style="background:${v.c}"></span>${v.label}</button>`).join("")}</div></section>
    <section class="blk"><h2>Вайб и метки</h2><input class="txt" id="pTags" value="${esc((p.tags||[]).join(", "))}" placeholder="через запятую" ${ro?"disabled":""}></section>
    <section class="blk"><h2>Заметка <span class="saved" id="pSaved"></span></h2><textarea class="note" id="pNote" ${ro?"disabled":""}>${esc(p.note||"")}</textarea></section>
    ${p.why?`<section class="blk"><h2>Почему Claude советовал</h2><p style="margin:0">${esc(p.why)}</p></section>`:""}
    <section class="blk"><div class="row2">
      <a class="btn small" href="${safeUrl(p.url)?esc(safeUrl(p.url)):gmapsSearch(p.name+(p.city?", "+p.city:""))}" target="_blank" rel="noopener">Открыть в Google Картах</a>
      <button class="btn small" id="pMove" ${ro?"disabled":""}>Передвинуть точку</button>
      <button class="btn small ghost" id="pDel" ${ro?"disabled":""}>Удалить</button></div>
      <div class="hint">${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}${p.approx?" · точку подобрал Claude по названию, она может быть неточной":""}</div>
      <div id="pDelConfirm"></div></section>`;
  bindCrumbs();
  if(STANDALONE&&!S.media?.[p.id]){bindGallery(p,[]);if(S.descs?.[p.id])loadDesc(p);ensureWiki(p).then(()=>{if(S.sel.type==="place"&&S.sel.id===p.id){$("#pMedia").innerHTML=galleryHTML(p,[]);loadMedia(p);loadDesc(p)}})}
  else {loadMedia(p); loadDesc(p);}
  if(ro) return;
  const ref=S.db.doc("places/"+p.id); let chain=Promise.resolve();
  const full=()=>{const {id,seed,...rest}=p;return {...rest,edited:Date.now()}};
  const save=(patch,label)=>{Object.assign(p,patch);chain=chain.then(()=>ref.set(full())).then(()=>{$("#pSaved")&&( $("#pSaved").textContent=label||"сохранено");scheduleOverlay()}).catch(()=>status("Не получилось сохранить"))};
  document.querySelectorAll("[data-st]").forEach(b=>b.onclick=()=>{const off=b.getAttribute("aria-pressed")==="true",st=off?"":b.dataset.st;document.querySelectorAll("[data-st]").forEach(x=>x.setAttribute("aria-pressed",!off&&x===b));save({status:st})});
  bindFans(p,save);
  let tt; $("#pTags").oninput=e=>{clearTimeout(tt);tt=setTimeout(()=>save({tags:splitTags(e.target.value)}),700)};
  let nt; $("#pNote").oninput=e=>{$("#pSaved").textContent="…";clearTimeout(nt);nt=setTimeout(()=>save({note:e.target.value}),700)};
  $("#pMove").onclick=()=>startPick(async(lat,lng)=>{try{const k=await markerCountry(lat,lng);save({lat,lng,approx:false,k:k||""});select({type:"place",id:p.id},false)}catch{status("Не удалось загрузить границу. Попробуйте ещё раз.",5000)}});
  $("#pDel").onclick=()=>{$("#pDelConfirm").innerHTML=`<div class="row2" style="margin-top:8px"><span>Удалить «${esc(p.name)}»?</span><button class="btn small" id="pDelYes">Да, удалить</button><button class="btn small ghost" id="pDelNo">Нет</button></div>`;
    $("#pDelNo").onclick=()=>$("#pDelConfirm").innerHTML="";
    $("#pDelYes").onclick=()=>(p.seed?ref.set({deleted:true,name:p.name}):ref.delete()).then(()=>{S.dbPlaces.set(p.id,{id:p.id,deleted:true});rebuildPlaces();select(cf?{type:"country",k:p.k}:{type:"home"},false)}).catch(()=>status("Не получилось удалить"));};
}
