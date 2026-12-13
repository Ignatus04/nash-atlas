"use strict";
/* ---------- place media & description ---------- */
let mediaUnsub=null, descCtl=null, lbList=[], lbI=0;
function photoList(p,dbItems){
  const out=[];
  const m=S.media?.[p.id]; if(m?.ph) m.ph.forEach((u,i)=>out.push({url:u,cap:m.cr?.[i]||"Фото: Wikimedia Commons"}));
  (dbItems||[]).forEach(x=>{const u=assetUrl(x.id);if(u)out.push({url:u,cap:"Ваше фото",own:x})});
  return out;
}
function galleryHTML(p,dbItems){
  const list=photoList(p,dbItems); lbList=list;
  const canUp=!!S.assets&&S.canWrite;
  const gq=gmapsSearch(p.name+(p.city?", "+p.city:"")+(S.cByK.get(p.k)?", "+S.cByK.get(p.k).properties.en:""));
  if(!list.length) return `<div class="nophoto" style="--c:${pinOf(p.status).c}"><span class="big">${S.meta[p.k]?.flag||"📍"}</span><div class="acts">${canUp?`<button class="btn small" id="phAdd">Добавить фото</button>`:""}<a class="btn small" href="${gq}" target="_blank" rel="noopener">Фото в Google Картах</a></div></div><input type="file" id="phFile" accept="image/*" multiple hidden>${canUp?`<div class="hint" style="margin-top:6px">Фото из интернета: скопируй картинку и нажми Ctrl+V (⌘V) здесь или перетащи её в карточку.</div>`:""}`;
  return `<div class="gallery">${list.map((x,i)=>`<button class="ph" data-ph="${i}" aria-label="Открыть фото ${i+1}"><img src="${esc(safeUrl(x.url,1))}" alt="${esc(p.name)}" loading="lazy"></button>`).join("")}${canUp?`<button class="add" id="phAdd"><span style="font-size:22px">+</span>Добавить фото</button>`:""}</div><input type="file" id="phFile" accept="image/*" multiple hidden>
  <div class="row2"><a class="btn small ghost" href="${gq}" target="_blank" rel="noopener">Больше фото в Google Картах</a></div>${canUp?`<div class="hint">Фото из интернета: скопируй картинку и нажми Ctrl+V (⌘V) здесь или перетащи её в карточку.</div>`:""}`;
}
function bindGallery(p,dbItems){
  document.querySelectorAll("[data-ph]").forEach(b=>b.onclick=()=>openLB(+b.dataset.ph));
  const add=$("#phAdd"), f=$("#phFile"); if(!add||!f) return;
  add.onclick=()=>f.click();
  f.onchange=async()=>{add.disabled=true;await uploadFiles(p,[...f.files]);add.disabled=false};
}
async function uploadFiles(p,files){
  if(!S.assets||!S.canWrite||!files.length) return;
  status("Загружаю фото…",0);
  try{
    const s0=S.db?await S.db.doc("photos/"+p.id).get():null;
    const cur=[...((s0&&s0.exists&&s0.data().items)||[])];
    for(const file of files.slice(0,10)){const blob=await shrink(file);const r=await S.assets.upload(blob);cur.push({id:r.id,by:S.me||null,at:Date.now()})}
    await S.db.doc("photos/"+p.id).set({items:cur,name:p.name});
    status("Фото добавлены");
  }catch(e){status(e?.code==="quota_exceeded"?"Не хватает места для фото":"Не получилось загрузить фото",5000)}
}
document.addEventListener("paste",e=>{
  if(S.sel.type!=="place") return;
  const files=[...(e.clipboardData?.files||[])].filter(f=>f.type.startsWith("image/"));
  if(!files.length) return; e.preventDefault();
  const p=S.places.get(S.sel.id); if(p) uploadFiles(p,files);
});
$("#panel").addEventListener("dragover",e=>{if(S.sel.type==="place"&&[...e.dataTransfer.items].some(i=>i.kind==="file")){e.preventDefault();$("#panel").classList.add("drop")}});
$("#panel").addEventListener("dragleave",e=>{if(e.target===$("#panel"))$("#panel").classList.remove("drop")});
$("#panel").addEventListener("drop",e=>{$("#panel").classList.remove("drop");if(S.sel.type!=="place")return;const files=[...e.dataTransfer.files].filter(f=>f.type.startsWith("image/"));if(!files.length)return;e.preventDefault();const p=S.places.get(S.sel.id);if(p)uploadFiles(p,files)});
function shrink(file){return new Promise(res=>{const img=new Image();img.onload=()=>{const k=Math.min(1,1600/Math.max(img.width,img.height));const c=document.createElement("canvas");c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext("2d").drawImage(img,0,0,c.width,c.height);c.toBlob(b=>res(b||file),"image/jpeg",0.86);URL.revokeObjectURL(img.src)};img.onerror=()=>res(file);img.src=URL.createObjectURL(file)})}
function loadMedia(p){
  if(mediaUnsub){mediaUnsub();mediaUnsub=null}
  bindGallery(p,[]);
  if(!S.db) return;
  mediaUnsub=S.db.doc("photos/"+p.id).onSnapshot(s=>{
    if(!(S.sel.type==="place"&&S.sel.id===p.id)) return;
    const items=s.exists?(s.data().items||[]):[];
    if(!items.length&&!$("#pMedia .gallery")&&!S.media?.[p.id]) return;
    $("#pMedia").innerHTML=galleryHTML(p,items); bindGallery(p,items);
  },()=>{});
}
function openLB(i){if(!lbList.length)return;lbI=(i+lbList.length)%lbList.length;$("#lbImg").src=safeUrl(lbList[lbI].url,1);$("#lbCap").textContent=lbList[lbI].cap+(lbList.length>1?` · ${lbI+1} из ${lbList.length}`:"");$("#lb").classList.add("on");$("#lbP").hidden=$("#lbN").hidden=lbList.length<2}
function closeLB(){$("#lb").classList.remove("on")}
async function loadDesc(p){
  if(descCtl){descCtl.abort();descCtl=null}
  const box=$("#pDesc"), src=$("#dSrc");
  const show=(t,label)=>{if(!(S.sel.type==="place"&&S.sel.id===p.id))return;box.innerHTML=`<p class="desc">${esc(t)}</p>`;src.textContent=label||""};
  const cd=S.descs?.[p.id];
  if(cd){show(cd,"от Claude");return}
  const m=S.media?.[p.id];
  if(m?.d){show(m.d,"по Википедии");if(m.src)box.insertAdjacentHTML("beforeend",`<a class="credit" href="${esc(m.src)}" target="_blank" rel="noopener">Статья в Википедии</a>`);return}
  if(p.why&&!S.db){show(p.why,"от Claude");return}
  let cached=null;
  if(S.db){try{const s=await S.db.doc("desc/"+p.id).get();if(s.exists)cached=s.data()}catch(e){}}
  if(cached?.text){show(cached.text,"от Claude");addRegen(p);return}
  if(!S.sample){box.innerHTML=p.why?`<p class="desc">${esc(p.why)}</p>`:`<p class="empty">${STANDALONE?(navigator.onLine&&!S.media?.[p.id]?.offline?"В Википедии статьи об этом месте не нашлось.":"Описание подгрузится из Википедии, когда будет интернет."):"Описание появится, когда страница открыта в Claude."}</p><a class="btn small ghost" href="https://www.google.com/search?q=${encodeURIComponent(p.name+(p.city?" "+p.city:""))}" target="_blank" rel="noopener">Поискать в Google</a>`;return}
  descCtl=new AbortController(); const ctl=descCtl;
  const cn=S.cByK.get(p.k)?.properties.ru||"";
  const prompt=`Напиши краткое описание места для путешественников: «${p.name}»${p.city?", "+p.city:""}${cn?", "+cn:""} (координаты ${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}).
Один абзац, 3–4 предложения, по-русски: что это за место, чем оно интересно и один практический совет (когда лучше прийти, сколько времени заложить, что не пропустить).
Пиши живо и конкретно, без вступлений и без markdown. Если не уверен, что это за место, напиши коротко и честно, что знаешь, и не выдумывай факты.`;
  try{
    let shown=false;
    const r=await S.sample(prompt,{signal:ctl.signal,cache:{gcTime:86400000},onText:({text})=>{if(!(S.sel.type==="place"&&S.sel.id===p.id))return;box.innerHTML=`<p class="desc">${esc(text)}</p>`;src.textContent="Claude пишет…";shown=true}});
    show(r.text.trim(),"от Claude"); addRegen(p);
    if(S.db&&S.canWrite) S.db.doc("desc/"+p.id).set({text:r.text.trim(),name:p.name,at:Date.now()}).catch(()=>{});
  }catch(e){
    if(e?.code==="cancelled") return;
    box.innerHTML=`<p class="empty">${esc(sampleErr(e))}</p><button class="btn small" id="dRetry">Попробовать ещё раз</button>`;
    const b=$("#dRetry"); if(b) b.onclick=()=>loadDesc(p);
  }
}
function addRegen(p){
  if(!(S.sample&&S.db&&S.canWrite)) return;
  $("#pDesc").insertAdjacentHTML("beforeend",`<div class="row2" style="margin-top:6px"><span class="hint">Claude писал по своим знаниям, важное проверяйте.</span><button class="btn small ghost" id="dRegen">Переписать</button></div>`);
  $("#dRegen").onclick=async()=>{await S.db.doc("desc/"+p.id).delete().catch(()=>{});loadDesc(p)};
}
function splitTags(s){return String(s||"").split(/[,;]/).map(x=>x.trim()).filter(Boolean).slice(0,12)}

function sampleErr(e){
  return ({not_granted:"Доступ к Claude для этой страницы не разрешён",rate_limited:"Слишком много запросов, попробуй через пару минут",invalid_json:"Claude ответил в неожиданном виде, попробуй ещё раз",session_expired:"Нужно заново войти в Claude",cancelled:"Остановлено",refused:"Claude не стал отвечать на этот запрос"})[e?.code]||"Не получилось связаться с Claude, попробуй ещё раз";
}

