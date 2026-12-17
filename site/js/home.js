"use strict";
function renderHome(){
  const manual=placesIn(p=>!p.seed);
  $("#pbody").innerHTML=`
    ${shareBanner()}${migrateBanner()}
    ${areaHTML("world")}
    ${manual.length?placesBlock(manual,"Добавленные вручную"):""}
    ${STANDALONE&&!(S.db instanceof CloudDB)?`<section class="blk"><h2>Ваши данные</h2><p class="hint" style="margin:0">${S.db instanceof CloudDB?`Всё сохраняется в аккаунте и видно на всех устройствах. Копия пригодится, чтобы перенести места из файла-версии атласа или сохранить архив.`:CLOUD?`Без входа заметки, статусы и фото хранятся только в этом браузере. Войди, чтобы они были на всех устройствах, или перенеси копию вручную.`:`Заметки, статусы и фото хранятся в этом браузере. Чтобы перенести их на другой компьютер или отдать девушке, скачай копию и загрузи её там.`}</p><div class="row2"><button class="btn small" id="bkOut">Скачать копию</button><button class="btn small ghost" id="bkIn">Загрузить копию</button><input type="file" id="bkFile" accept=".json" hidden></div></section>`:""}
    ${installEntry()}
    <div class="src">Правила въезда сверены на ${fmtDate(S.visa.updated)}. <button class="linkbtn" id="howBtn">Как пользоваться</button></div>`;
  if(STANDALONE&&$("#bkOut")){
    $("#bkOut").onclick=exportBackup;
    $("#bkIn").onclick=importBackup;
  }
  bindArea(); bindPlaceLinks(); if(typeof bindBanners==="function") bindBanners();
  const hb=$("#howBtn"); if(hb) hb.onclick=()=>openGuide(0);
}
    async function exportBackup(){const o={};
      if(S.db instanceof CloudDB){for(const [p,d] of S.db.cache)if(!p.startsWith("assets/"))o["atlas:"+p]=JSON.stringify(d);
        try{for(let from=0;;from+=200){const {data}=await sb.from("docs").select("path,data").eq("map_id",S.db.map).like("path","assets/%").range(from,from+199);(data||[]).forEach(r=>o["atlas-asset:"+r.path.slice(7)]=r.data.url);if(!data||data.length<200)break}}catch(e){}}
      else for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&(k.startsWith("atlas:")||k.startsWith("atlas-asset:")))o[k]=localStorage.getItem(k)}
      if(!o["atlas:meta/seed"]&&S.lists?.length) o["atlas:meta/seed"]=JSON.stringify({lists:S.lists});
      const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify({atlas:1,at:new Date().toISOString(),data:o})],{type:"application/json"}));a.download="nash-atlas-kopiya-"+new Date().toISOString().slice(0,10)+".json";document.body.appendChild(a);a.click();a.remove()}
    async function readBackupFile(e){try{const j=JSON.parse(await e.target.files[0].text());if(!j.data)throw 0;
      if(S.db instanceof CloudDB){const rows=[];for(const [k,v] of Object.entries(j.data)){if(k.startsWith("atlas:"))rows.push({path:k.slice(6),data:JSON.parse(v)});else if(k.startsWith("atlas-asset:"))rows.push({path:"assets/"+k.slice(12),data:{url:v}})}await uploadRows(rows,"копию");return}
      for(const [k,v] of Object.entries(j.data))if(k.startsWith("atlas:")||k.startsWith("atlas-asset:"))localStorage.setItem(k,v);status("Копия загружена");setTimeout(()=>location.reload(),600)}catch(x){status("Это не копия атласа или в браузере не хватает места",5000)}}
function importBackup(){const f=document.createElement("input");f.type="file";f.accept=".json,application/json";f.onchange=readBackupFile;f.click()}
function renderArea(id){$("#pbody").innerHTML=areaHTML(id);bindArea()}
function areaHTML(id){
  const world=id==="world";
  const a=world?{name:"Весь мир"}:AREAS.find(x=>x.id===id); const st=areaStats(id);
  const safe=S.layer==="safe"&&S.safety;
  const groups=safe?[["S1",SAFE[1].label],["S2",SAFE[2].label],["S3",SAFE[3].label],["S4",SAFE[4].label]]:[["F","Без визы"],["EA","Разрешение онлайн или виза по прилёте"],["V","Электронная виза"],["R","Нужна виза"],["X","Въезд закрыт"]];
  const byG={};st.ks.forEach(k=>{let g;if(safe){const l=safeOf(k)?.l;if(!l)return;g="S"+l}else{const c=legendCode(codeFor(k));g=(c==="E"||c==="A")?"EA":c}(byG[g]=byG[g]||[]).push(k)});
  const lists=S.lists.filter(L=>world||areaOf(L.k)===id).sort((x,y)=>x.name.localeCompare(y.name,"ru"));
  const who=whoText();
  return `
    ${world?"":crumbs([{t:"Весь мир",go:{type:"home"}},{t:a.name}])}
    <div class="p-head"><div class="grow"><h1>${world?(S.layer==="travel"?"Мои путешествия":"Куда поедем?"):esc(a.name)}</h1>${world?`<button class="pp-change" id="ppChange">${S.pass.map(p=>flagImg(p)).join("")}<span>${S.pass.length>1?"Паспорта":"Паспорт"}: ${esc(S.pass.map(pName).join(", "))} · сменить</span></button>`:""}<p>${world&&S.layer==="travel"?tripSummary()+". Выбери «Хочу», чтобы увидеть планы и в посещённых странах.":`${world&&safe?"Страны раскрашены по оценке МИДа, который лучше всех знает страну: США — для Америки, Франция — для франкоязычной Африки, Австралия — для Юго-Восточной Азии и Океании, Великобритания — для остальных, для России — официальные режимы в регионах. ":""}${world&&!safe?"Страны раскрашены по правилам въезда. Приблизь карту, чтобы увидеть ваши места, или открой страну из списка. ":""}${st.n} ${ruPlural(st.n,"страна","страны","стран")} и территорий · въезд ${who}`}</p></div></div>
    ${world&&document.querySelector(".beta-badge")?'<section id="important" aria-label="Важное сейчас"></section>':""}
    ${compareButton()}
    ${world?finderHTML():lists.length?`<section class="blk"><h2>Наши списки из Google</h2><div class="chips">${lists.map(L=>{const n=placesIn(p=>p.list===L.name).length;return `<button class="chip link" data-list="${esc(L.name)}">${esc(S.meta[L.k]?.flag||"")} ${esc(L.name)} · ${n}</button>`}).join("")}</div></section>`:""}
    ${world?"":groups.filter(([g])=>byG[g]?.length).map(([g,t])=>{const col=g[0]==="S"?SAFE[g[1]].c:g==="EA"?ST.A.c:ST[g].c;const ks=byG[g].sort((x,y)=>S.cByK.get(x).properties.ru.localeCompare(S.cByK.get(y).properties.ru,"ru"));return `<section class="blk cgroup"><h3><span class="sw" style="background:${col}"></span>${t} <span class="saved">${ks.length}</span></h3><div class="chips">${ks.map(k=>`<button class="chip link" data-k="${k}">${esc(S.meta[k]?.flag||"")} ${esc(S.cByK.get(k).properties.ru)}</button>`).join("")}</div></section>`}).join("")}`;
}
function bindArea(){
  importantFeed.bind();
  bindFinder();
  bindCrumbs(); const pc=$("#ppChange"); if(pc) pc.onclick=()=>openPassports(true);
  document.querySelectorAll("[data-k]").forEach(b=>b.onclick=()=>select({type:"country",k:b.dataset.k},true));
  document.querySelectorAll("[data-list]").forEach(b=>b.onclick=()=>select({type:"list",name:b.dataset.list},true));
}
