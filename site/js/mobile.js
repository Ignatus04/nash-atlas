"use strict";
/* ---------- phone shell: the sheet (peek / half / full), the tab bar, the search toggle ---------- */
const MOB=()=>window.innerWidth<=860;
/* On a phone the card has three states. «peek»: the sheet is tucked away and a small floating card above the
   tab bar sums up what is selected (it updates as the selection changes). «half» and «full»: the sheet is pulled up. */
const sheet={state:"peek"};
function tabH(){return MOB()?($("#tabbar")?.offsetHeight||60):0}
function sumH(){return $("#sumCard")?.offsetHeight||76}
function sheetVis(st){const p=$("#panel"),full=p?p.offsetHeight:600;
  return st==="full"?full:st==="peek"?0:Math.min(full,Math.round((innerHeight-tabH())*0.46))}
function sheetOff(st){const h=$("#panel")?.offsetHeight||0;return st==="peek"?h+24:Math.max(0,h-sheetVis(st))}
function setSheet(st){
  if(st==="peek"&&MOB()&&cityTrip)closeCityTrip(true);
  const p=$("#panel"); if(!p) return; sheet.state=st;
  if(!MOB()){p.style.removeProperty("--off");p.style.removeProperty("--padb");document.body.classList.remove("peek");updateTabs();return}
  const off=sheetOff(st); p.style.setProperty("--off",off+"px"); p.style.setProperty("--padb",(st==="peek"?0:off)+"px"); p.dataset.state=st;
  document.body.classList.toggle("peek",st==="peek"); $("#sumCard").style.removeProperty("--pull");
  if(st!=="peek"&&document.activeElement===$("#sumCard")) p.focus?.({preventScroll:true});
  updateTabs();
}
/* the floating card: a one-glance summary of what is selected */
let sumKey="";
function renderSummary(){
  const el=$("#sumCard"); if(!el||!S.countries) return;
  const s=S.sel, t=S.tab||"countries"; let icon="",title="",sub="",sub2="",x=false;
  const entryLine=k=>{const c=codeFor(k), lc=legendCode(c); if(c==="H")return `<i class="dot" style="background:${ST.H.c}"></i>Своя страна`;
    const p=S.pass.find(p=>legendCode(entry(p,k).c)===lc), st=p?entry(p,k).s:"";
    return `<i class="dot" style="background:${ST[lc]?.c||ST.U.c}"></i>${esc(ST[c]?.label||"Нет данных")}${st?` · ${esc(st)}`:""}`};
  const safeLine=k=>{const l=safeOf(k)?.l;return l>=2?`<i class="dot" style="background:${SAFE[l].c}"></i>${esc(SAFE[l].label)}`:""};
  if(t==="places"){icon=`<span class="sm-ic">${ic("pin",22)}</span>`;title="Мои места";const n=S.places.size;sub=n?`${n} ${ruPlural(n,"место","места","мест")}`:"Пока пусто"}
  else if(t==="profile"){icon=`<span class="sm-ic">${ic("user",22)}</span>`;title="Профиль";sub=CLOUD&&S.acct?.user?esc(S.acct.user.email):"Вход, паспорта, импорт мест"}
  else if(S.found&&t==="countries"){const w=S.found;x=true;icon=flagImg(w.k)||`<span class="sm-ic">${ic("pin",22)}</span>`;title=w.name;sub=esc(w.s||"Найдено на карте мира")}
  else if(s.type==="country"||s.type==="region"||s.type==="city"){
    const k=s.k; if(!k) return; const f=S.cByK.get(k); icon=flagImg(k)||`<span class="sm-ic">${ic("globe",22)}</span>`; x=true;
    if(s.type==="country") title=f?.properties.ru||k;
    else if(s.type==="region") title=admById(s.id)?.properties.ru||"Регион";
    else title=cityByKey(s.key)?.[0]||"Город";
    sub=entryLine(k); sub2=safeLine(k);
    const n=placesIn(p=>p.k===k).length; if(!sub2&&n) sub2=`<i class="dot" style="background:var(--pin-want)"></i>${n} ${ruPlural(n,"наше место","наших места","наших мест")}`;
    if(s.type!=="country"&&f) sub=`${esc(f.properties.ru)} · `+sub;
  } else if(s.type==="place"){const p=S.places.get(s.id); x=true; if(p){icon=flagImg(p.k)||"";title=p.name;sub=`<i class="dot" style="background:${pinOf(p.status).c}"></i>${esc(pinOf(p.status).label)}${placeLoc(p).line?` · ${esc(placeLoc(p).line)}`:""}`}}
  else if(s.type==="list"){x=true;icon=`<span class="sm-ic">${ic("pin",22)}</span>`;title=s.name;const n=placesIn(p=>p.list===s.name).length;sub=`${n} ${ruPlural(n,"место","места","мест")}`}
  else if(S.layer==="travel"){icon=`<span class="sm-ic sm-hi">${ic("map",22)}</span>`;title="Мои путешествия";const progress=tripProgress();sub=`Был · ${progress.been} из ${progress.total}　Хочу · ${progress.want}`}
  else {icon=`<span class="sm-ic sm-hi">${ic("globe",22)}</span>`;title="Куда поедем?";
    const free=S.countries.filter(f=>{const c=codeFor(f.properties.k);return c!=="H"&&legendCode(c)==="F"}).length;
    sub=`<i class="dot" style="background:var(--st-free)"></i>${free} ${ruPlural(free,"страна","страны","стран")} без визы · ${esc(S.pass.map(pName).join(" + "))}`}
  const key=t+"|"+JSON.stringify(s)+(S.found?"|f"+S.found.lat:"");
  el.innerHTML=`<div class="sm-in${key!==sumKey&&sumKey?" sm-new":""}"><div class="sm-l">${icon}</div><div class="sm-t"><b>${esc(title)}</b><span>${sub}</span>${sub2?`<span>${sub2}</span>`:""}</div>
    ${x?`<button class="sm-x" id="smX" aria-label="Закрыть: ко всему миру">${ic("x",18)}</button>`:""}<span class="sm-up" aria-hidden="true">${ic("up",18)}</span></div>`;
  sumKey=key; el.setAttribute("aria-label",`${title}. Открыть карточку`);
  const xb=el.querySelector("#smX"); if(xb) xb.onclick=e=>{e.stopPropagation();select({type:"home"},true)};
}
function topH(){const tb=$(".topbar");if(!tb)return;document.documentElement.style.setProperty("--toph",Math.round(tb.getBoundingClientRect().bottom+8)+"px")}
function updateTabs(){
  const cur=MOB()&&sheet.state==="peek"?"map":(S.tab||"countries");
  let on=null;
  document.querySelectorAll("#tabbar [data-tab]").forEach(b=>{if(b.dataset.tab==="add")return;if(b.dataset.tab===cur){b.setAttribute("aria-current","page");on=b}else b.removeAttribute("aria-current")});
  if(on&&MOB()) liquid($("#tabbar"),$("#tabbar .tb-pill"),on);
  renderSummary();
}
/* Telegram-style selection: the pill flows to the new item — its leading edge sets off first and the trailing
   edge catches up, so it stretches on the way and settles in place. Only two edges move, nothing re-lays out. */
function liquid(box,pill,target){
  if(!box||!pill||!target) return;
  const c=box.getBoundingClientRect(), r=target.getBoundingClientRect(); if(!r.width) return;
  const L=r.left-c.left, R=c.right-r.right, prev=pill._L;
  if(prev==null||REDUCED){pill.style.transition="none";pill.style.left=L+"px";pill.style.right=R+"px";pill._L=L;void pill.offsetWidth;pill.style.transition="";return}
  const dir=Math.sign(L-prev);
  pill.style.transitionDelay=dir>0?".08s,0s":dir<0?"0s,.08s":"0s,0s";
  pill.style.left=L+"px"; pill.style.right=R+"px"; pill._L=L;
}
function showSel(){const s=S.sel;
  if(s.type==="country")renderCountry(s.k);else if(s.type==="region"){const f=admById(s.id);f?renderRegion(f):renderHome()}
  else if(s.type==="city"){const c=cityByKey(s.key);c?renderCity(c):renderHome()}else if(s.type==="place"){const q=S.places.get(s.id);q?renderPlace(q):renderHome()}
  else if(s.type==="list"){const L=S.lists.find(l=>l.name===s.name);L?renderList(L,placesIn(p=>p.list===L.name)):renderHome()}else renderHome()}
function openTab(t){
  closeSearch();
  if(t==="add"){openAdd();return}
  if(t==="map"){if(MOB()){if(sheet.state==="peek")select({type:"home"},true);else setSheet("peek")}return}
  mapOnly(false);
  const again=S.tab===t&&(!MOB()||sheet.state!=="peek");
  if(t==="countries"){if(again&&S.sel.type!=="home")select({type:"home"},true);else{S.tab="countries";showSel()}}
  else if(t==="places"){S.tab="places";renderPlacesTab()}
  else if(t==="profile"){S.tab="profile";renderProfile()}
  $("#panel").scrollTop=0;
  if(MOB()&&sheet.state==="peek")setSheet("half");else updateTabs();
}
function openSheetFromCard(){if(sheet.state==="peek")setSheet("half")}
function bindShell(){
  document.querySelectorAll("[data-layer-icon]").forEach(e=>e.innerHTML=ic(e.dataset.layerIcon,17));
  document.querySelectorAll("[data-ic]").forEach(e=>e.innerHTML=ic(e.dataset.ic,e.classList.contains("tb-plus")?24:22));
  $("#srchBtn").innerHTML=ic("search",20); $("#shareBtn").innerHTML=ic("share",19); $("#shareTop").innerHTML=ic("share",19); $("#importBtn").innerHTML=ic("import",19);
  document.querySelectorAll("#tabbar [data-tab]").forEach(b=>b.onclick=()=>openTab(b.dataset.tab));
  $("#showCountries").onclick=()=>{
    mapOnly(false);
    $("#pbody").querySelector("button,input")?.focus({preventScroll:true});
  };
  $("#placesBtn").onclick=()=>openTab("places");
  $("#srchBtn").onclick=()=>{$(".topbar").classList.add("searching");topH();setTimeout(()=>$("#q").focus(),30)};
  $("#srchX").onclick=closeSearch;
  // the sheet follows the finger: from the handle always, from the content when it is scrolled to the top
  const p=$("#panel"); let y0=0,off0=0,drag=false,decided=false,fromGrab=false,lastY=0,lastT=0,vel=0;
  const cur=()=>parseFloat(p.style.getPropertyValue("--off"))||0;
  p.addEventListener("touchstart",e=>{if(!MOB()||e.touches.length>1)return;const t=e.touches[0];y0=lastY=t.clientY;lastT=e.timeStamp;off0=cur();drag=false;decided=false;vel=0;
    fromGrab=!!e.target.closest(".grab")},{passive:true});
  p.addEventListener("touchmove",e=>{if(!MOB())return;const t=e.touches[0],dy=t.clientY-y0;
    if(!decided){if(Math.abs(dy)<7)return;decided=true;
      const inScroller=e.target.closest(".results,#cfdrop,input,textarea,select,.gallery");
      drag=fromGrab||(!inScroller&&((dy>0&&p.scrollTop<=0)||(dy<0&&sheet.state!=="full")));
      if(drag)p.classList.add("dragging")}
    if(!drag)return; e.preventDefault();
    const max=sheetOff("peek"); let off=off0+dy; if(off<0)off=off/3; if(off>max)off=max+(off-max)/3;
    p.style.setProperty("--off",off+"px");
    const dt=Math.max(1,e.timeStamp-lastT); vel=0.7*vel+0.3*((t.clientY-lastY)/dt); lastY=t.clientY; lastT=e.timeStamp},{passive:false});
  const end=()=>{if(!drag)return;drag=false;p.classList.remove("dragging");
    const off=cur(), order=["full","half","peek"], offs=order.map(sheetOff);
    let i=offs.reduce((bi,o,j)=>Math.abs(o-off)<Math.abs(offs[bi]-off)?j:bi,0);
    if(Math.abs(vel)>0.45){const from=order.indexOf(sheet.state);i=vel>0?Math.min(2,Math.max(from+1,i)):Math.max(0,Math.min(from-1,i))}
    setSheet(order[i])};
  p.addEventListener("touchend",end);p.addEventListener("touchcancel",end);
  // a tap on the handle opens a peeking sheet, or tucks it away; a mouse can drag it too
  $("#grab").addEventListener("click",()=>setSheet(sheet.state==="peek"?"half":"peek"));
  addEventListener("resize",()=>{if(MOB())mapOnly(false);topH();setSheet(sheet.state)});
  // the floating card: tap or pull it up to open the sheet
  const sc=$("#sumCard");
  sc.addEventListener("click",openSheetFromCard);
  sc.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openSheetFromCard()}});
  let cy0=null,cdrag=false;
  sc.addEventListener("touchstart",e=>{cy0=e.touches[0].clientY;cdrag=false;off0=sheetOff("peek");p.classList.add("dragging")},{passive:true});
  sc.addEventListener("touchmove",e=>{if(cy0==null)return;const dy=e.touches[0].clientY-cy0;if(!cdrag&&Math.abs(dy)<6)return;cdrag=true;e.preventDefault();
    const hv=sheetOff("half"), off=Math.max(0,off0+Math.min(0,dy)*1.6+Math.max(0,dy)*.2);p.style.setProperty("--off",off+"px");
    sc.style.setProperty("--pull",Math.min(1,Math.max(0,-dy/90)).toFixed(3))},{passive:false});
  sc.addEventListener("touchend",e=>{if(cy0==null)return;const dy=e.changedTouches[0].clientY-cy0;cy0=null;p.classList.remove("dragging");
    if(cdrag){e.preventDefault();setSheet(dy<-140?"full":dy<-24?"half":"peek")}});
  sc.addEventListener("touchcancel",()=>{cy0=null;p.classList.remove("dragging");setSheet(sheet.state)});
  topH(); setSheet(MOB()?"peek":sheet.state);
  liquidSeg(); addEventListener("resize",()=>{liquidSeg();updateTabs()});
}
function liquidSeg(){const sg=document.querySelector('.seg[aria-label="Что показывать на карте"]');if(!sg)return;
  let pl=sg.querySelector(".lq");if(!pl){pl=document.createElement("span");pl.className="lq seg-pill";pl.setAttribute("aria-hidden","true");sg.prepend(pl);sg.classList.add("has-lq")}
  liquid(sg,pl,sg.querySelector('[aria-pressed="true"]'))}
function closeSearch(){const tb=$(".topbar");if(!tb?.classList.contains("searching"))return;tb.classList.remove("searching");$("#q").value="";$("#q").dispatchEvent(new Event("input"));topH()}
