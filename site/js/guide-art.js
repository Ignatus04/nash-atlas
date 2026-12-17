"use strict";
/* ---------- how to use: a welcome, short animated cards, then a tour that lights up the real buttons ----------
   KEEP THIS IN STEP WITH THE SITE: when a feature is added or changed, add or edit a card in GUIDE and/or a stop
   in TOUR with since: GUIDE_VER+1, then raise GUIDE_VER. People who already saw the guide get only what is new.
   Cards: t title, m text, mob text for phones (if it differs), art() the animated picture.
   Tour stops: sel {m: phone selector, d: computer selector}, t title, m text. A stop whose button isn't on screen is skipped. */
/* ---- pictures for the guide, drawn from the real country outlines (simplified once, then reused) ---- */
// Only for tiny guide illustrations and sharing previews. Keep the end of each line.
function thin(out,step){
  let x,y,last;
  return {
    point(a,b){out.point(a,b)},
    lineStart(){
      out.lineStart();
      x=y=NaN;last=null;
      this.point=(a,b)=>{
        if((a-x)**2+(b-y)**2<step*step){last=[a,b];return}
        out.point(a,b);x=a;y=b;last=null;
      };
    },
    lineEnd(){
      if(last)out.point(...last);
      out.lineEnd();this.point=(a,b)=>out.point(a,b);
    },
    polygonStart(){out.polygonStart()},polygonEnd(){out.polygonEnd()},
    sphere(){out.sphere()}
  };
}
let gaGeo=null;
function gaWorld(){
  if(gaGeo||!S.countries?.length||!S.visa) return gaGeo;
  const pj=d3.geoEquirectangular().scale(360/(2*Math.PI)).translate([180,90]);
  const pth=d3.geoPath({stream:o=>pj.stream(thin(o,0.35))});
  gaGeo={pj,list:S.countries.filter(f=>f.properties.k!=="AQ").map(f=>({k:f.properties.k,f,d:pth(f)})).filter(x=>x.d)};
  return gaGeo;
}
const gaEntryC=k=>{const c=codeFor(k);return c==="H"?ST.H.c:(ST[legendCode(c)]?.c||ST.U.c)};
const gaSafeC=k=>{const l=safeOf(k)?.l;return l?SAFE[l].c:SAFE_NONE};
// a flat map of one part of the world; vb = [lon0, lat1, lon1, lat0]
function gaMap(vb,fill,cls=""){
  const g=gaWorld(); if(!g) return `<div class="ga-wait"></div>`;
  const [x0,y1,x1,y0]=vb, X=x0+180, Y=90-y1, Wd=x1-x0, Hd=y1-y0;
  return `<svg class="ga-map ${cls}" viewBox="${X} ${Y} ${Wd} ${Hd}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${g.list.map(c=>`<path data-k="${c.k}" d="${c.d}" style="fill:${fill(c.k)}"/>`).join("")}</svg>`;
}
const gaPt=(lon,lat,vb)=>{const [x0,y1,x1,y0]=vb;return [(lon-x0)/(x1-x0)*100,(y1-lat)/(y1-y0)*100]};
// a spinning globe: the world strip slides behind a round window with sphere shading
function gaGlobe(size){
  const g=gaWorld(); if(!g) return `<div class="ga-globe" style="--s:${size}px"><div class="ga-wait"></div></div>`;
  const strip=`<svg viewBox="0 0 720 180" preserveAspectRatio="none" aria-hidden="true"><g>${g.list.map(c=>`<path d="${c.d}" style="fill:${gaEntryC(c.k)}"/>`).join("")}</g><g transform="translate(360 0)">${g.list.map(c=>`<path d="${c.d}" style="fill:${gaEntryC(c.k)}"/>`).join("")}</g></svg>`;
  return `<div class="ga-globe" style="--s:${size}px"><div class="ga-strip">${strip}</div><i class="ga-shade"></i></div>`;
}
// timers for the little scripted scenes; cleared whenever the page turns or the guide closes
let gaT=[]; function gaClear(){gaT.forEach(t=>{clearTimeout(t);clearInterval(t)});gaT=[]}
const gaLater=(f,ms)=>gaT.push(setTimeout(f,ms));
const gaPointer=()=>MOB()?`<i class="ga-finger"><b></b></i>`:`<i class="ga-finger cur"><i></i><b><svg viewBox="0 0 22 26"><path d="M2 1.5v19.2l5-4.6 3.3 7.6 3.6-1.6-3.3-7.4h6.9Z" fill="#fff" stroke="#0c1626" stroke-width="1.6" stroke-linejoin="round"/></svg></b></i>`;
// where a lon/lat lands inside the picture, in px (the map is cropped to fill the box, so ask the SVG itself)
function gaXY(svg,root,lon,lat){const [X,Y]=gaWorld().pj([lon,lat]);const m=svg.getScreenCTM(),r=root.getBoundingClientRect();if(!m)return null;
  return [m.a*X+m.c*Y+m.e-r.left,m.b*X+m.d*Y+m.f-r.top]}
// the middle of a country's biggest piece (France's centroid with its overseas parts would land in the ocean)
function gaCenter(f){const g=f.geometry;if(g.type!=="MultiPolygon")return d3.geoCentroid(f);
  let best=null,ba=-1;for(const c of g.coordinates){const p={type:"Polygon",coordinates:c},a=d3.geoArea(p);if(a>ba){ba=a;best=p}}return d3.geoCentroid(best)}
// scene: a finger taps a country, it lights up, its entry rule pops up next to it
function gaTapScene(root,vb,list,withCard){
  const svg=root.querySelector(".ga-map"); if(!svg) return;
  const tap=root.querySelector(".ga-finger"), tip=root.querySelector(".ga-tip"), card=root.querySelector(".ga-sheet");
  const W=root.clientWidth,H=root.clientHeight, low=withCard?H*.55:H*.9;
  // keep only countries whose middle is well inside the visible part of the map
  const pts=list.map(k=>{const f=S.cByK.get(k);if(!f)return null;const [lon,lat]=gaCenter(f),q=gaXY(svg,root,lon,lat);
    return q&&q[0]>W*.1&&q[0]<W*.9&&q[1]>H*.14&&q[1]<low?{k,f,x:q[0],y:q[1]}:null}).filter(Boolean);
  if(!pts.length) return;
  tap.style.transition="none"; tap.style.transform=`translate(${W/2}px,${H+30}px)`; void tap.offsetWidth; tap.style.transition="";
  let i=0;
  const step=()=>{
    const {k,f,x,y}=pts[i%pts.length]; i++;
    svg.querySelectorAll(".hl").forEach(p=>p.classList.remove("hl"));
    tip?.classList.remove("on"); card?.classList.remove("on");
    tap.style.transform=`translate(${x}px,${y}px)`;
    gaLater(()=>{tap.classList.remove("press");void tap.offsetWidth;tap.classList.add("press");svg.querySelector(`[data-k="${k}"]`)?.classList.add("hl");
      const c=codeFor(k), lc=legendCode(c), p=S.pass.find(p=>legendCode(entry(p,k).c)===lc), st=p?entry(p,k).s:"";
      const row=`<i style="background:${gaEntryC(k)}"></i>${esc(ST[c]?.label||"")}${st?` · ${esc(st)}`:""}`;
      if(tip){tip.innerHTML=`<div>${flagImg(k)}<b>${esc(f.properties.ru)}</b><span>${row}</span></div>`;
        const tw=tip.offsetWidth,th=tip.offsetHeight, tx=Math.max(6,Math.min(x-tw/2,W-tw-6)), ty=y-th-22<6?y+20:y-th-22;
        tip.style.transform=`translate(${tx}px,${ty}px)`;tip.classList.add("on")}
      if(card){const l=safeOf(k)?.l, n=placesIn(q=>q.k===k).length;
        card.innerHTML=`<b class="ga-h">${flagImg(k)}${esc(f.properties.ru)}</b><span class="ga-row" style="--i:0">${row}</span>${l?`<span class="ga-row" style="--i:1"><i style="background:${SAFE[l].c}"></i>${esc(SAFE[l].label)}</span>`:""}<span class="ga-row" style="--i:2"><i style="background:var(--pin-want)"></i>${n?`${n} ${ruPlural(n,"ваше место","ваших места","ваших мест")}`:"Ваши места появятся здесь"}</span>`;
        gaLater(()=>card.classList.add("on"),200)}
    },760);
    gaLater(step,withCard?3800:2800);
  };
  gaLater(step,250);
}
// scene: open «Мои места», tap the map name, add a new map, then open another one
function gaMapsScene(root){
  const g=root.querySelector(".ga-mp"); if(!g) return;
  const tap=g.querySelector(".ga-finger"), W=root.clientWidth, H=root.clientHeight;
  const at=sel=>{const e=g.querySelector(sel),r=e.getBoundingClientRect(),o=root.getBoundingClientRect();return [r.left-o.left+Math.min(r.width*.35,70),r.top-o.top+r.height/2]};
  const go=([x,y])=>{tap.style.transform=`translate(${x}px,${y}px)`};
  const press=()=>{tap.classList.remove("press");void tap.offsetWidth;tap.classList.add("press")};
  const cycle=()=>{
    g.classList.remove("open","added","sw2");g.querySelectorAll(".ga-mp-o").forEach((o,i)=>o.classList.toggle("on",i===0));
    tap.style.transition="none";go([W/2,H+30]);void tap.offsetWidth;tap.style.transition="";
    gaLater(()=>go(at(".ga-mp-sw")),250);
    gaLater(()=>{press();g.classList.add("open")},1000);
    gaLater(()=>go(at(".ga-mp-a")),1900);
    gaLater(()=>{press();g.classList.add("added")},2650);
    gaLater(()=>go(at(".ga-mp-o.two")),3500);
    gaLater(()=>{press();g.querySelectorAll(".ga-mp-o").forEach(o=>o.classList.toggle("on",o.classList.contains("two")))},4250);
    gaLater(()=>{g.classList.remove("open");g.classList.add("sw2");go([W*.82,H+30])},4900);
    gaLater(cycle,7600);
  };
  cycle();
}
// scene: the layer switch flips and the same map repaints by safety
function gaSafeScene(root){
  const seg=root.querySelector(".ga-seg2"), pill=seg?.querySelector(".lq"), btns=seg?.querySelectorAll("span:not(.lq)"), top=root.querySelector(".ga-map.ga-top");
  if(!seg||!top) return; let on=false;
  const flip=()=>{on=!on;top.classList.toggle("on",on);btns.forEach((b,j)=>b.classList.toggle("act",(j===1)===on));liquid(seg,pill,btns[on?1:0]);gaLater(flip,2400)};
  btns.forEach((b,j)=>b.classList.toggle("act",j===0)); liquid(seg,pill,btns[0]); gaLater(flip,1400);
}
// a still globe turned towards Europe, with flag pins at real cities
const GA_PINS=[["US",-118.24,34.05,"want"],["MX",-99.13,19.43,"want"],["CU",-82.37,23.13,"want"],["CO",-74.08,4.71,"want"]];
function gaStillGlobe(size){
  if(!gaWorld()) return `<div class="ga-globe" style="--s:${size}px"><div class="ga-wait"></div></div>`;
  const pj=d3.geoOrthographic().rotate([100,-20]).scale(size*.85).translate([size/2,size/2]).clipAngle(90), pth=d3.geoPath({stream:o=>pj.stream(thin(o,0.5))});
  const land=S.countries.filter(f=>f.properties.k!=="AQ").map(f=>{const d=pth(f);return d?`<path d="${d}" style="fill:${gaEntryC(f.properties.k)}"/>`:""}).join("");
  const pins=GA_PINS.map(([k,lon,lat,st],i)=>{const [x,y]=pj([lon,lat]);return `<i class="ga-pin2" style="--x:${(x-size/2).toFixed(1)}px;--y:${(y-size/2).toFixed(1)}px;--c:${PIN[st].c}"><svg viewBox="-13 -36 26 37"><path d="${PIN_PATH}"/></svg>${flagImg(k)}</i>`}).join("");
  return `<div class="ga-globe ga-still" style="--s:${size}px"><svg viewBox="0 0 ${size} ${size}" aria-hidden="true">${land}</svg><i class="ga-shade"></i></div>${pins}`;
}
// scene: pins with flags drop one by one, rest, and start over
function gaPinScene(root){
  const pins=[...root.querySelectorAll(".ga-pin2")]; let i=0;
  const drop=()=>{const p=pins[i];p.classList.remove("on");void p.offsetWidth;p.classList.add("on");i++;
    if(i>=pins.length){i=0;gaLater(()=>{pins.forEach(q=>q.classList.remove("on"));gaLater(drop,600)},2600)}else gaLater(drop,480)};
  gaLater(drop,350);
}
const GUIDE_VER=25;
const gdBlobs=(n,cls)=>Array.from({length:n},(_,i)=>`<i class="${cls}" style="--i:${i}"></i>`).join("");
// examples use only countries whose borders nobody disputes
// every frame shows only borders nobody (or almost nobody) disputes: Western Europe, West Africa, the Americas
const GUIDE_VB={col:[-10,56,20,39],card:[-8,55,18,40],safe:[-18,20,16,4]};
const GUIDE=[
  {since:24,t:"Границы на карте",m:"На всех масштабах показаны упрощённые контуры OpenStreetMap. Для определения флага при добавлении и переносе места используются подробные границы. Источники и лицензия ODbL доступны по подписи на карте.",art:()=>ic("layers",64)},
  {since:20,t:"Обратная связь",m:"На карте рядом с поддержкой автора есть кнопка «Пожелания и замечания». Она открывает Telegram автора: напишите об ошибке или предложите улучшение.",art:()=>`<div style="display:grid;place-items:center;height:160px">${ic("help",64)}</div>`},
  {since:19,t:"Поддержать автора",m:"На главном экране карты появилась небольшая кнопка «Поддержать автора» для перевода через СБП. По кнопке откроется ссылка для добровольной материальной поддержки автора через Альфа-Банк.",art:()=>`<div style="display:grid;place-items:center;height:160px">${ic("heart",64)}</div>`},
  {since:17,t:"Атлас как приложение",
    m:"Добавьте «Наш атлас» на главный экран и открывайте карту по иконке.",
    install:true,art:installArt,run:playInstallScene},
  {since:18, t:"Цвет страны — правила въезда",
    m:"Карта раскрашена по вашему паспорту. В шапке паспорт обозначает въезд, щит — безопасность. При наведении виден флаг страны; на спорных территориях флаг не показывается. Зелёные страны — без визы, жёлтые — виза онлайн или по прилёте, оранжевые — электронная виза, фиолетовые — обычная виза, красные — въезд закрыт. Нажмите на страну, чтобы узнать подробности.",
    art:()=>`<div class="ga ga-q">${gaMap(GUIDE_VB.col,gaEntryC)}${gaPointer()}<div class="ga-tip"></div></div>`,
    run:r=>gaTapScene(r,GUIDE_VB.col,["FR","IT","ES","NL","AT","DE","CH","BE"],false)},
  {since:1, t:"Паспорта — ваши или всех, кто едет",
    m:"Если едете вдвоём или компанией, отметьте все паспорта. Тогда страна раскрасится по самому строгому правилу из них. Паспорта меняются в любой момент.",
    mob:"Если едете вдвоём или компанией, отметьте все паспорта. Тогда страна раскрасится по самому строгому правилу из них. Паспорта меняются в Профиле.",
    art:()=>`<div class="ga ga-pass">${["RU","BY","KZ"].map((k,i)=>`<div class="ga-pp" style="--i:${i}">${flagImg(k)||""}<b></b><b></b></div>`).join("")}<div class="ga-res">Самое строгое правило</div></div>`},
  {since:1, t:"Страна открывается касанием",
    m:"Нажмите на страну на карте или найдите её в списке справа. Выедет карточка: условия въезда, срок пребывания, опасные районы и ваши места в этой стране.",
    mob:"Нажмите на страну на карте или найдите её в разделе «Страны». Внизу появится карточка: условия въезда, срок, опасные районы и ваши места. Потяните её вверх, чтобы прочитать всё.",
    art:()=>`<div class="ga ga-q">${gaMap(GUIDE_VB.card,gaEntryC)}${gaPointer()}<div class="ga-sheet"></div></div>`,
    run:r=>gaTapScene(r,GUIDE_VB.card,["FR","IT","DE","NL","AT","ES"],true)},
  {since:1, t:"Въезд или безопасность",
    m:"Переключатель «Въезд / Безопасность» сверху перекрашивает карту по советам МИДов: где спокойно, где стоит быть осторожнее, а куда лучше не ехать.",
    art:()=>`<div class="ga ga-q">${gaMap(GUIDE_VB.safe,gaEntryC)}${gaMap(GUIDE_VB.safe,gaSafeC,"ga-top")}<div class="ga-seg2"><span class="lq"></span><span>Въезд</span><span>Безопасность</span></div></div>`,
    run:r=>gaSafeScene(r)},
  {since:1, t:"Ваши места и общая карта",
    m:"Кнопка «+ Место» добавляет место по ссылке из Google Карт или точкой на карте. Каждое место — булавка с флагом страны. Войдите в аккаунт, и карта сохранится на всех устройствах. Ей можно поделиться с тем, с кем едете.",
    mob:"Кнопка «+» внизу добавляет место по ссылке из Google Карт или точкой на карте. Каждое место — булавка с флагом страны, все они собраны в «Моих местах». Войдите в Профиле, и карта сохранится на всех устройствах.",
    art:()=>`<div class="ga ga-pl">${gaStillGlobe(140)}<i class="ga-plus">${ic("plus",22)}</i></div>`,
    run:r=>{if(!MOB())gaPinScene(r)}},
  {since:6, t:"Поделиться и позвать друзей",
    m:"В «Моих местах» и в Профиле — «Поделиться картой»: соберётся картинка для сторис с картой, числом стран и флагами, вместе со ссылкой на вашу карту. «Пригласить друзей» отправляет ссылку, по которой друг войдёт и будет отмечать места вместе с вами. В карточке места кнопка «Я тоже хочу» показывает, кто ещё хочет туда поехать. ",
    art:()=>`<div class="ga ga-sh"><div class="ga-story"><b>Хочу побывать</b><em>23</em><i></i><span>nash-atlas.ru</span></div><div class="ga-fans">${["И","М","А"].map((x,i)=>`<span class="av" style="--i:${i}">${x}</span>`).join("")}<b>Я тоже хочу</b></div></div>`},
  {since:13, t:"Несколько карт",
    m:"Места можно разложить по разным картам, например «Мой атлас» и «Отпуск вдвоём». Откройте «Мои места» и нажмите на название карты наверху: там все ваши карты и кнопка «Новая карта». Когда добавляете место, выберите, в какую карту его положить. Переименовать открытую карту можно в меню аккаунта. Общая карта, в которую вас позвали, появится в том же списке, а ваша останется на месте.",
    art:()=>`<div class="ga ga-mp"><div class="ga-mp-p">
      <div class="ga-mp-sw"><small>Карта</small><span class="ga-mp-nm"><b>Мой атлас</b><b>Отпуск вдвоём</b></span><i>▾</i></div>
      <div class="ga-mp-r"><i></i><b style="--w:62%"></b></div><div class="ga-mp-r"><i></i><b style="--w:45%"></b></div><div class="ga-mp-r"><i></i><b style="--w:70%"></b></div></div>
      <div class="ga-mp-s"><div class="ga-mp-o on">${ic("map",14)}Мой атлас<small>ваша</small></div><div class="ga-mp-o two">${ic("user",14)}Отпуск вдвоём<small>общая</small></div>
        <div class="ga-mp-o nw">${ic("map",14)}Новая карта<small>ваша</small></div><div class="ga-mp-a">${ic("plus",14)}Новая карта</div></div>
      ${gaPointer()}</div>`,
    run:r=>gaMapsScene(r)},
];
const TOUR=[
  {since:2, sel:{m:'.seg[aria-label="Что показывать на карте"]',d:'.seg[aria-label="Что показывать на карте"]'}, t:"Цвета карты", m:"Выбери правила въезда, безопасность или карту своих поездок."},
  {since:25, sel:{m:".pin-modes",d:".pin-modes"}, t:"Планы и поездки", m:"Сердце отмечает планы, галочка — посещённые места. Выбери «Хочу» или «Уже был», чтобы оставить на карте только нужные точки. В «Поездках» фильтр меняет и цвет стран."},
  {since:2, sel:{m:"#srchBtn",d:"#q"}, t:"Поиск", m:"Страны, города, регионы и аэропорты, а через «Найти на карте мира» — любое место: музей, пляж, парк."},
  {since:2, sel:{m:'#tabbar [data-tab="countries"]',d:"#cfq"}, t:"Страны", m:"Список стран с фильтрами: без визы, по прилёте, только безопасные."},
  {since:2, sel:{m:'#tabbar [data-tab="add"]',d:"#addBtn"}, t:"Добавить место", m:"По ссылке из Google Карт, через поиск или точкой на карте."},
  {since:2, sel:{m:'#tabbar [data-tab="places"]',d:"#placesBtn"}, t:"Мои места", m:"Все ваши места по странам, с фильтром «Хотим» и «Были»."},
  {since:2, sel:{m:'#tabbar [data-tab="profile"]',d:"#passBtn"}, t:"Профиль", mob:"Вход в аккаунт, паспорта, импорт списков и эта инструкция.", m:"Здесь выбираются паспорта, по которым раскрашена карта."},
  {since:3, sel:{m:"#sumCard",d:null}, t:"Карточка выбранного", m:"Здесь коротко о том, что вы выбрали на карте. Нажмите или потяните вверх, чтобы открыть всё. Когда двигаете карту, карточка сама уходит вниз."},
  {since:7, sel:{m:"#shareBtn",d:"#shareTop"}, t:"Поделиться", m:"Картинка для сторис с вашей картой и приглашение для друзей, чтобы отмечать места вместе."},
];
function guideSeen(){try{return +localStorage.getItem("atlas-guide")||0}catch(e){return 0}}
function guideDone(){try{localStorage.setItem("atlas-guide",String(GUIDE_VER))}catch(e){}}
