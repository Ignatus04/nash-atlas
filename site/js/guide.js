"use strict";
/* the cards. opts: welcome (start with the greeting), news (title «Что нового»), tour (stops to light up after) */
function openGuide(start=0,steps=GUIDE,done,opts={}){
  let i=opts.welcome?-1:start, busy=false;
  const tour=opts.tour??TOUR;
  const {el,close}=modal("guideBox",`<div class="gd" id="gdBody"></div>${steps.length>1?`<div class="gd-dots" aria-hidden="true"><span class="lq"></span>${steps.map(()=>"<i></i>").join("")}</div>`:""}`,{labelledby:"gdTitle"});
  el.classList.add("gd-modal");
  el.querySelector(".abox").insertAdjacentHTML("beforeend",`<div class="gd-foot" id="gdFoot"></div>`);
  el.querySelector(".gd-dots")&&el.querySelector("#gdFoot").before(el.querySelector(".gd-dots"));
  const dots=el.querySelector(".gd-dots"), foot=el.querySelector("#gdFoot");
  const end=(toTour)=>{gaClear();guideDone();close();if(toTour&&tour.length)setTimeout(()=>runTour(tour,done),REDUCED?0:260);else done?.()};
  el.querySelectorAll("[data-close]").forEach(x=>x.onclick=()=>end(false));
  el.addEventListener("click",e=>{if(e.target===el){e.stopImmediatePropagation();end(false)}},true);
  el.addEventListener("keydown",e=>{if(e.key==="Escape"){e.stopImmediatePropagation();end(false)}else if(e.key==="ArrowRight")go(i+1,1);else if(e.key==="ArrowLeft"&&i>0)go(i-1,-1)},true);
  const body=el.querySelector("#gdBody");
  const pane=()=>{
    if(i<0) return `<div class="gd-pane"><div class="gd-art">${welcomeArt()}</div>
      <h2 id="gdTitle" class="gd-hello">Привет! Это «Наш атлас»</h2>
      <p class="gd-m">Карта, на которой сразу видно, куда можно поехать по вашему паспорту и где спокойно. Сюда же собираются ваши места: где были, куда хотите и что советуют друзья.</p></div>`;
    const st=steps[i], last=i===steps.length-1;
    return `<div class="gd-pane"><div class="gd-art">${st.art()}</div>
      <p class="gd-k">${opts.news?"Что нового":`${i+1} из ${steps.length}`}</p>
      <h2 id="gdTitle">${esc(st.t)}</h2>${st.install?`${installInstructions()}<p class="install-note">Для работы нужен интернет. Войдите в аккаунт, чтобы открыть свои места.</p>`:`<p class="gd-m">${esc(MOB()&&st.mob?st.mob:st.m)}</p>`}</div>`;
  };
  const footHTML=()=>i<0?`<button class="linkbtn" id="gdSkip">Разберусь сам</button><button class="btn primary" id="gdNext">Показать, как всё устроено</button>`
    :`${i?`<button class="btn" id="gdPrev">Назад</button>`:`<button class="linkbtn" id="gdSkip">Пропустить</button>`}<button class="btn primary" id="gdNext">${i===steps.length-1?(tour.length?"Показать на сайте":"Готово"):"Дальше"}</button>`;
  const draw=(dir=0)=>{
    const old=body.querySelector(".gd-pane");
    body.insertAdjacentHTML("beforeend",pane());
    const nw=body.lastElementChild;
    if(old&&!REDUCED){busy=true;old.classList.add(dir<0?"gd-out-r":"gd-out-l");nw.classList.add(dir<0?"gd-in-l":"gd-in-r");
      setTimeout(()=>{old.remove();busy=false},300)}else old?.remove();
    foot.innerHTML=footHTML();
    const pv=foot.querySelector("#gdPrev"); if(pv) pv.onclick=()=>go(i-1,-1);
    const sk=foot.querySelector("#gdSkip"); if(sk) sk.onclick=()=>end(false);
    foot.querySelector("#gdNext").onclick=()=>i===steps.length-1?end(true):go(i+1,1);
    foot.querySelector("#gdNext").focus({preventScroll:true});
    // the dots: hidden on the greeting, the pill flows to the current one
    if(dots){dots.classList.toggle("off",i<0);if(i>=0)liquid(dots,dots.querySelector(".lq"),dots.querySelectorAll("i")[i])}
    // play the little scene; if the map or the flags are still loading, draw it again once they arrive
    gaClear();
    const art=()=>i<0?welcomeArt():steps[i].art(), run=()=>{if(i>=0)steps[i].run?.(nw.querySelector(".gd-art"))};
    if(i>=0&&steps[i].install)run();
    else if(gaWorld()&&S.flags) run();
    else{let n=0;const t=setInterval(()=>{if((gaWorld()&&S.flags)||++n>40){clearInterval(t);const a=nw.querySelector(".gd-art");if(a?.isConnected&&gaWorld()){a.innerHTML=art();run()}}},250);gaT.push(t)}
  };
  const go=(j,dir)=>{if(busy||j<-1||j>=steps.length||(j<0&&!opts.welcome))return;i=j;draw(dir)};
  // swipe left or right to turn the page
  let sx0=null,sy0=0; el.addEventListener("touchstart",e=>{sx0=e.touches[0].clientX;sy0=e.touches[0].clientY},{passive:true});
  el.addEventListener("touchend",e=>{if(sx0==null)return;const dx=e.changedTouches[0].clientX-sx0,dy=e.changedTouches[0].clientY-sy0;sx0=null;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy))go(i+(dx<0?1:-1),dx<0?1:-1)});
  draw();
}
function welcomeArt(){
  const ks=["IT","FR","PT","TH","BR","AU","CA","MX"];
  return `<div class="ga ga-hi">${gaGlobe(86)}<div class="ga-orbit">${ks.map((k,j)=>`<span style="--a:${j*45}deg"><b>${flagImg(k)||""}</b></span>`).join("")}</div></div>`;
}
/* the tour: dims the page and lights up one real control at a time */
function runTour(all,done){
  const stops=all.map(s=>({...s,q:MOB()?s.sel.m:s.sel.d})).filter(s=>{if(!s.q)return false;const e=document.querySelector(s.q);if(!e)return false;const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight});
  if(!stops.length){done?.();return}
  if(MOB()&&sheet.state==="full") setSheet("half");
  const ov=document.createElement("div"); ov.id="tour"; ov.setAttribute("role","dialog"); ov.setAttribute("aria-modal","true"); ov.setAttribute("aria-labelledby","tourT");
  ov.innerHTML=`<div class="tr-spot"></div><div class="tr-bub" role="document"><p class="gd-k" id="tourN"></p><h3 id="tourT"></h3><p id="tourM"></p><div class="gd-foot"><button class="linkbtn" id="tourSkip">Закончить</button><button class="btn primary" id="tourNext">Дальше</button></div></div>`;
  document.body.appendChild(ov);
  const spot=ov.querySelector(".tr-spot"), bub=ov.querySelector(".tr-bub"); let i=0;
  const finish=()=>{ov.classList.remove("on");document.removeEventListener("keydown",key,true);setTimeout(()=>ov.remove(),REDUCED?0:250);done?.()};
  const key=e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();finish()}else if(e.key==="Enter"||e.key==="ArrowRight"){e.preventDefault();next()}};
  const place=()=>{
    const s=stops[i], r=document.querySelector(s.q).getBoundingClientRect(), pad=6;
    const x=r.left-pad,y=r.top-pad,w=r.width+pad*2,h=r.height+pad*2;
    spot.style.transform=`translate(${x}px,${y}px)`; spot.style.width=w+"px"; spot.style.height=h+"px";
    spot.style.borderRadius=getComputedStyle(document.querySelector(s.q)).borderRadius==="50%"?"50%":"14px";
    ov.querySelector("#tourN").textContent=`${i+1} из ${stops.length}`;
    ov.querySelector("#tourT").textContent=s.t; ov.querySelector("#tourM").textContent=MOB()&&s.mob?s.mob:s.m;
    ov.querySelector("#tourNext").textContent=i===stops.length-1?"Готово":"Дальше";
    const bw=Math.min(320,innerWidth-24), below=y+h+bub.offsetHeight+16<innerHeight&&(y+h/2<innerHeight/2||y<bub.offsetHeight+24);
    const bx=Math.max(12,Math.min(innerWidth-bw-12,x+w/2-bw/2)), by=below?y+h+12:y-bub.offsetHeight-12;
    bub.style.width=bw+"px"; bub.style.transform=`translate(${bx}px,${by}px)`;
    bub.classList.remove("pop"); void bub.offsetWidth; bub.classList.add("pop");
  };
  const next=()=>{if(i>=stops.length-1){finish();return}i++;place()};
  ov.querySelector("#tourNext").onclick=next; ov.querySelector("#tourSkip").onclick=finish;
  ov.addEventListener("click",e=>{if(e.target===ov||e.target===spot)next()});
  document.addEventListener("keydown",key,true);
  place(); requestAnimationFrame(()=>ov.classList.add("on")); ov.querySelector("#tourNext").focus({preventScroll:true});
}
function startIntro(){
  const seen=guideSeen(), after=()=>openPassports(false);
  const cards=GUIDE.filter(g=>g.since>seen), stops=TOUR.filter(t=>t.since>seen);
  if(!seen){openGuide(0,GUIDE,after,{welcome:true});return}
  if(cards.length) openGuide(0,cards,after,{news:true,tour:stops});
  else if(stops.length){guideDone();runTour(stops,after)}
  else after();
}
