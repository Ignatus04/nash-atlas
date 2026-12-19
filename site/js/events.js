"use strict";
/* ---------- events ---------- */
document.querySelectorAll(".seg button[data-layer]").forEach(b=>{b.setAttribute("aria-pressed",b.dataset.layer===S.layer);b.onclick=()=>{S.layer=b.dataset.layer;try{localStorage.setItem("atlas-beta-layer",S.layer)}catch(e){}
  document.querySelectorAll(".seg button[data-layer]").forEach(x=>x.setAttribute("aria-pressed",x===b));liquidSeg();paint();drawZones();scheduleOverlay();
  if(S.tab!=="places"&&S.tab!=="profile"){
    if(S.sel.type==="home")renderHome();else if(S.sel.type==="country")renderCountry(S.sel.k);
  }
  renderSummary();
}});
const pinModes=document.querySelectorAll(".pin-modes [data-pins]");
pinModes.forEach(b=>{
  b.setAttribute("aria-pressed",b.dataset.pins===S.pinMode);
  b.onclick=()=>{
    if(S.pinMode===b.dataset.pins)return;
    S.pinMode=b.dataset.pins;
    try{localStorage.setItem("atlas-beta-pins",S.pinMode)}catch{}
    pinModes.forEach(x=>x.setAttribute("aria-pressed",x===b));
    hideTip();
    if(S.layer==="travel")paint();
    scheduleOverlay();
  };
});
function flagImg(p){if(!p)return "";const src=S.flags?.[p.toUpperCase()];return src?`<img class="fimg" src="${src}" alt="">`:""}
function setPass(arr){S.pass=arr;try{localStorage.setItem("atlas-pass",JSON.stringify(arr))}catch(e){}
  renderPassBtn();SIX=null;paint();drawLegend&&drawLegend();
  if(S.sel.type==="home")renderHome();else if(S.sel.type==="country"&&S.cByK.get(S.sel.k))renderCountry(S.sel.k);else if(S.sel.type==="area")renderArea(S.sel.id)}
function renderPassBtn(){const b=$("#passBtn");if(!b)return;b.innerHTML=`<span class="pb-flags">${S.pass.map(p=>flagImg(p)).join("")}</span><span>${esc(S.pass.length>2?S.pass.length+" паспорта":S.pass.map(pName).join(" + "))}</span>`;b.onclick=()=>openPassports(true)}
renderPassBtn();

/* ---------- passport picker: real covers (Wikimedia Commons), any of 199 passports ---------- */
const POPULAR=["ru","by","kz","ua","am","ge","uz","kg","az","md","tj","il","tr","rs","de","us","gb","cn","in"];
function genericCover(P){return `<span class="pp-gen"><span class="pp-gen-f">${flagImg(P)}</span><span class="pp-gen-t">PASSPORT</span><span class="pp-gen-n">${esc(S.cByK.get(P)?.properties.en||P)}</span></span>`}
async function openPassports(force){
  let skip=false;try{skip=localStorage.getItem("atlas-pass-skip")==="1"}catch(e){}
  if(skip&&!force) return;
  if(document.getElementById("ppick")) return;
  const pick=new Set(S.pass);
  const el=document.createElement("div");el.id="ppick";el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");el.setAttribute("aria-labelledby","ppTitle");
  el.innerHTML=`<div class="pp-box">
    <div class="pp-headrow"><div><h1 id="ppTitle">С какими паспортами едем?</h1>
    <p class="pp-lead">Выберите один или несколько, до четырёх. Если паспортов несколько, страна красится по самым строгим правилам из них.</p></div></div>
    <div class="pp-tools"><input class="pp-q" type="search" placeholder="Найти страну паспорта" aria-label="Найти страну паспорта"><div class="pp-sel" aria-live="polite"></div></div>
    <div class="pp-grid" role="listbox" aria-multiselectable="true"><div class="pp-loading">Загружаю обложки…</div></div>
    <div class="pp-foot"><label class="pp-skip"><input type="checkbox" ${skip?"checked":""}> Больше не спрашивать при запуске</label>
      <span class="pp-sum"></span><button class="pp-go">Поехали</button></div>
    <p class="pp-cred">Фото обложек — Wikimedia Commons. <a href="/passport-sources.html" target="_blank" rel="noopener">Авторы, источники и лицензии</a>. Правила въезда: для РФ и РБ — наша сверка, для остальных — Passport Index (февраль 2026).</p></div>`;
  document.body.appendChild(el); requestAnimationFrame(()=>el.classList.add("on"));
  if(!S.vm||!S.flags||!S.countries.length) await new Promise(r=>{const t=setInterval(()=>{if(S.vm&&S.flags&&S.countries.length){clearInterval(t);r()}},120)});
  let covers={};
  const coversP=getData("passports").catch(()=>({}));
  const all=Object.keys(S.vm?.p||{}).map(P=>P.toLowerCase()).filter(p=>S.cByK.get(p.toUpperCase())||PASS_SHORT[p]);
  const nameOf=p=>S.cByK.get(p.toUpperCase())?.properties.ru||p.toUpperCase();
  const order=[...POPULAR.filter(p=>all.includes(p)),...all.filter(p=>!POPULAR.includes(p)).sort((a,b)=>nameOf(a).localeCompare(nameOf(b),"ru"))];
  const grid=el.querySelector(".pp-grid");
  const card=p=>{const P=p.toUpperCase(),c=covers[P];
    return `<button class="pp-card" role="option" data-pp="${p}" aria-pressed="${pick.has(p)}" aria-selected="${pick.has(p)}" title="${c?esc(`${nameOf(p)}: фото ${c.by||"Wikimedia Commons"}, ${c.lic||""}`):esc(nameOf(p)+": фото обложки нет")}">
      <span class="pp-cover">${c?`<img class="pp-img" src="${safeUrl(c.img.startsWith("passports/")?new URL(c.img,location.href).href:c.img)}" alt="Обложка паспорта: ${esc(nameOf(p))}" loading="${POPULAR.slice(0,6).includes(p)?"eager":"lazy"}" decoding="async">`:genericCover(P)}${flagImg(p).replace('class="fimg"','class="pp-flag"')}<span class="pp-check" aria-hidden="true">✓</span></span>
      <span class="pp-name">${esc(nameOf(p))}</span></button>`};
  const draw=()=>{const q=nz(el.querySelector(".pp-q").value);
    const list=q?order.filter(p=>{const f=S.cByK.get(p.toUpperCase())?.properties;return nz(f?.ru).includes(q)||nz(f?.en).includes(q)||nz(PASS_SHORT[p]).includes(q)||(q.length>2&&nz(swapLayout(q))&&nz(f?.ru).includes(swapLayout(q)))}):order;
    const head=q?"":`<div class="pp-sec">Частые</div>`, mid=q?"":`<div class="pp-sec">Все паспорта</div>`;
    grid.innerHTML=list.length?(q?list.map(card).join(""):head+list.slice(0,POPULAR.filter(p=>all.includes(p)).length).map(card).join("")+mid+list.slice(POPULAR.filter(p=>all.includes(p)).length).map(card).join("")):`<div class="pp-loading">Не нашли такой паспорт</div>`;
    grid.querySelectorAll(".pp-card").forEach(b=>b.onclick=()=>toggle(b.dataset.pp))};
  const sum=()=>{el.querySelector(".pp-sel").innerHTML=[...pick].map(p=>`<span class="pp-chip">${flagImg(p)}${esc(nameOf(p))}<button data-rm="${p}" aria-label="Убрать">×</button></span>`).join("")||`<span class="pp-hint">Ничего не выбрано</span>`;
    el.querySelectorAll("[data-rm]").forEach(b=>b.onclick=()=>toggle(b.dataset.rm));
    el.querySelector(".pp-go").disabled=!pick.size;
    el.querySelector(".pp-sum").textContent=pick.size>=4?"Максимум четыре паспорта":""};
  const toggle=p=>{if(pick.has(p))pick.delete(p);else{if(pick.size>=4){el.querySelector(".pp-sum").textContent="Максимум четыре паспорта";return}pick.add(p)}
    grid.querySelectorAll(`[data-pp="${p}"]`).forEach(b=>{b.setAttribute("aria-pressed",pick.has(p));b.setAttribute("aria-selected",pick.has(p))});sum()};
  const close=()=>{if(!pick.size)return;try{localStorage.setItem("atlas-pass-skip",el.querySelector(".pp-skip input").checked?"1":"0")}catch(e){}
    const ord=[...pick];setPass(ord);el.classList.add("out");setTimeout(()=>el.remove(),REDUCED?0:380)};
  el.querySelector(".pp-q").oninput=draw; el.querySelector(".pp-go").onclick=close;
  el.addEventListener("keydown",e=>{if(e.key==="Escape"&&pick.size)close()});
  el.addEventListener("click",e=>{if(e.target===el&&pick.size)close()});
  draw(); sum(); setTimeout(()=>{if(el.isConnected)el.querySelector(".pp-q").focus()},60);
  coversP.then(c=>{if(!el.isConnected)return;covers=c;const scroll=grid.scrollTop;draw();grid.scrollTop=scroll});
}
bindShell();
Promise.resolve().then(()=>{if(document.readyState!=="loading")startIntro();else addEventListener("DOMContentLoaded",startIntro)});
$("#q").addEventListener("input",e=>{resArr=searchAll(e.target.value);resSel=resArr.length?0:-1;renderResults()});
$("#q").addEventListener("focus",e=>{prepareCitySearch();ensureAdm();resArr=searchAll(e.target.value);resSel=-1;renderResults()});
document.addEventListener("keydown",e=>{if((e.key==="/"&&!/input|textarea/i.test(document.activeElement?.tagName))||((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k")){e.preventDefault();$("#q").focus()}});
$("#q").addEventListener("keydown",e=>{if(e.key==="ArrowDown"){resSel=Math.min(resSel+1,resArr.length-1);renderResults();e.preventDefault()}else if(e.key==="ArrowUp"){resSel=Math.max(resSel-1,0);renderResults();e.preventDefault()}else if(e.key==="Enter"){pick(resSel<0?0:resSel)}else if(e.key==="Escape"){resArr=[];renderResults()}});
$("#q").addEventListener("blur",()=>setTimeout(()=>{resArr=[];renderResults()},150));
$("#zin").onclick=()=>zt.transition().duration(450).ease(d3.easeCubicOut).call(zoom.scaleBy,1.8);
$("#zout").onclick=()=>zt.transition().duration(450).ease(d3.easeCubicOut).call(zoom.scaleBy,1/1.8);
$("#zhome").onclick=()=>select({type:"home"},false);
$("#brand").onclick=()=>select({type:"home"},false);
// logo: flags of the countries we collect places in; one of them changes now and then
function brandFlags(){
  const el=document.querySelector(".bflags"); if(!el||!S.flags) return;
  const cnt=d3.rollup([...S.places.values()],v=>v.length,p=>p.k);
  let pool=[...cnt.keys()].filter(k=>S.flags[k]&&k!=="XX").sort((a,b)=>cnt.get(b)-cnt.get(a)); if(pool.length<6) pool=Object.keys(S.flags).filter(k=>k.length===2&&k!=="XX");
  pool=pool.sort(()=>Math.random()-.5);
  el.innerHTML=pool.slice(0,5).map(k=>`<img src="${S.flags[k]}" alt="" data-k="${k}">`).join("");
  if(REDUCED||pool.length<6) return;
  let next=5; clearInterval(brandFlags.t);
  brandFlags.t=setInterval(()=>{if(document.hidden||document.body.classList.contains("moving"))return;
    const imgs=el.querySelectorAll("img"); const i=Math.floor(Math.random()*imgs.length), img=imgs[i];
    img.classList.add("out"); setTimeout(()=>{img.src=S.flags[pool[next%pool.length]];next++;img.classList.remove("out")},500)},3200);
}
$("#addBtn").onclick=openAdd;
$("#addCancel").onclick=closeAdd;
let addExp=0;
$("#addUrl").addEventListener("input",async e=>{const sp=splitShared(e.target.value);if(sp.url!==e.target.value.trim()){e.target.value=sp.url;if(sp.name&&!$("#addName").value)$("#addName").value=sp.name}
  let g=parseGoogle(e.target.value);
  if(g.lat==null&&g.short){const my=++addExp;$("#addParse").className="hint";$("#addParse").textContent="Определяю место по ссылке…";
    const full=await expandLink(e.target.value.trim()); if(my!==addExp) return;
    if(full){const g2=parseGoogle(full);if(g2.lat!=null)g={...g2,short:false};else g={...g,name:g2.name||g.name,addr:g2.addr}}}
  let byAddr=false;
  if(g.lat==null&&g.addr&&/\d|,/.test(g.addr)){const my=++addExp;$("#addParse").className="hint";$("#addParse").textContent="Ищу точку по адресу…";
    const ll=await geocodeAddr(g.addr); if(my!==addExp) return; if(ll){g={...g,...ll};byAddr=true}}
  if(g.lat!=null){setAddLL(g.lat,g.lng);$("#addParse").className="ok";$("#addParse").textContent=byAddr?"Точка найдена по адресу из ссылки. Если она неточная, поправь кнопкой «Указать точку на карте»":"Координаты нашлись в ссылке"}
  else if(e.target.value.trim()){ $("#addParse").className=g.short?"err":"hint"; $("#addParse").textContent=g.short?"По этой ссылке не получилось найти точку. Укажите её на карте кнопкой ниже.":"Координат в ссылке нет. Укажи точку на карте."}
  if(g.name&&!$("#addName").value) $("#addName").value=g.name;});
$("#addPick").onclick=()=>{$("#addModal").classList.remove("on");S.pickFromAdd=true;startPick((lat,lng)=>{S.pickFromAdd=false;setAddLL(lat,lng);$("#addModal").classList.add("on")})};
$("#pickCancel").onclick=()=>{endPick();if(S.pickFromAdd){S.pickFromAdd=false;$("#addModal").classList.add("on")}};
$("#addForm").addEventListener("submit",async e=>{e.preventDefault();
  if(!addLL){$("#addErr").textContent="Нужна точка: вставь полную ссылку с координатами или укажи место на карте";return}
  const name=$("#addName").value.trim(); if(!name){$("#addErr").textContent="Добавь название";return}
  $("#addSave").disabled=true;
  const p0={name,lat:addLL.lat,lng:addLL.lng,status:selectedMark($("#addStatus")),tags:splitTags($("#addTags").value),note:$("#addNote").value,url:$("#addUrl").value.trim()};
  $("#addStatus").disabled=true;
  const target=!$("#addMapL").hidden?$("#addMap").value:null;
  try{
    if(target&&target!==S.acct?.map?.id){const {error}=await sb.from("docs").upsert({map_id:target,path:"places/"+newId("c"),data:await placeDoc(p0),updated_at:new Date().toISOString()});if(error)throw error;
      closeAdd();const m=S.acct.maps.find(x=>x.id===target);status(`«${name}» добавлено в карту «${m?.name||""}»`,4000)}
    else{const id=await addPlace(p0);closeAdd();select({type:"place",id},true)}}
  catch(err){$("#addErr").textContent=err?.code==="quota_exceeded"?"В базе закончилось место":"Не получилось сохранить, попробуй ещё раз"}
  $("#addStatus").disabled=false;$("#addSave").disabled=false;});
$("#shareBtn").onclick=openShareMenu; $("#shareTop").onclick=openShareMenu;
$("#importBtn").onclick=()=>{
  if(S.db&&!S.canWrite){status("У тебя доступ только на просмотр");return}
  if(!$("#impFile").disabled){
    impReadId++;
    impItems=[];$("#impFile").value="";$("#impInfo").innerHTML="";$("#impGo").disabled=true;
    setupMark($("#impMark"),"Отметка для всех новых мест");
    $("#impMark").hidden=true;
  }
  $("#impModal").classList.add("on");
};
$("#impCancel").onclick=()=>$("#impModal").classList.remove("on");
$("#impFile").onchange=async e=>{
  const request=++impReadId;
  impItems=[];$("#impGo").disabled=true;$("#impMark").hidden=true;
  $("#impInfo").innerHTML="<p>Читаю файл…</p>";
  try{
    const items=await readImport([...e.target.files]);
    if(request!==impReadId)return;
    impItems=items;renderImp();
  }catch(x){
    if(request===impReadId)$("#impInfo").innerHTML='<p class="err">Не получилось прочитать файл. Подойдёт архив Takeout или .csv/.json из него.</p>';
  }
};
$("#impGo").onclick=runImport;
$("#sheetToggle").onclick=()=>{if(cityTrip)closeCityTrip(true);$("#panel").classList.toggle("min");$("#sheetToggle").textContent=$("#panel").classList.contains("min")?"▴":"▾"};
$("#lbX").onclick=closeLB; $("#lbP").onclick=()=>openLB(lbI-1); $("#lbN").onclick=()=>openLB(lbI+1);
$("#lb").addEventListener("click",e=>{if(e.target.id==="lb")closeLB()});
document.addEventListener("keydown",e=>{if($("#lb").classList.contains("on")){if(e.key==="ArrowLeft")openLB(lbI-1);if(e.key==="ArrowRight")openLB(lbI+1)}});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){closeLB();if(S.pickCb)endPick();$("#addModal").classList.remove("on");$("#impModal").classList.remove("on")}});
let rt; window.addEventListener("resize",()=>{clearTimeout(rt);rt=setTimeout(()=>{size();setupProjection();setupZoom();drawBase();S.admShown=null;showAdmin(S.sel.k||null);markAdm();zt.call(zoom.transform,clampT(d3.zoomIdentity));scheduleOverlay();updateFocus()},200)});

boot().catch(e=>{$("#pbody").innerHTML=`<p class="err">Карта не загрузилась. Обнови страницу.</p>`;console.error(e)});
