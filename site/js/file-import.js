"use strict";
/* ---------- import ---------- */
let impItems=[],impReadId=0;
function parseCSV(text){
  const rows=[];let row=[],cell="",q=false;
  for(let i=0;i<text.length;i++){const ch=text[i];
    if(q){if(ch==='"'){if(text[i+1]==='"'){cell+='"';i++}else q=false}else cell+=ch}
    else if(ch==='"')q=true; else if(ch===','){row.push(cell);cell=""} else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell=""} else cell+=ch;}
  if(cell||row.length){row.push(cell);rows.push(row)}
  return rows.filter(r=>r.some(c=>c.trim()));
}
function fromCSV(text,listName){
  const rows=parseCSV(text.replace(/^﻿/,"")); if(rows.length<2) return [];
  const h=rows[0].map(x=>x.trim().toLowerCase());
  const ix=names=>h.findIndex(x=>names.includes(x));
  const iT=ix(["title","название","name"]),iN=ix(["note","примечание","заметка"]),iU=ix(["url","ссылка"]),iC=ix(["comment","комментарий"]),iG=ix(["tags","теги","ярлыки"]);
  return rows.slice(1).map(r=>{const url=r[iU]||"";const g=parseGoogle(url);return {name:(r[iT]||g.name||"").trim(),note:[r[iN],r[iC]].filter(x=>x&&x.trim()).join("\n"),url,lat:g.lat,lng:g.lng,list:listName,tags:iG>=0?splitTags(r[iG]):[]}}).filter(x=>x.name||x.url);
}
function fromGeoJSON(obj,listName){
  const feats=obj?.features||[];
  return feats.map(f=>{const p=f.properties||{};const c=f.geometry?.coordinates||[];const loc=p.location||p.Location||{};
    let lat=+c[1],lng=+c[0]; if(!lat&&!lng){lat=null;lng=null}
    const url=p.google_maps_url||p["Google Maps URL"]||"";
    if(lat==null){const g=parseGoogle(url);lat=g.lat;lng=g.lng}
    return {name:loc.name||loc.Name||p.name||p.Title||loc.address||"Без названия",note:[p.Comment||p.comment||"",loc.address||p.address||""].filter(Boolean).join("\n"),url,lat,lng,list:listName,tags:[]}});
}
let zipLibraryP;
function ensureZip(){
  if(window.JSZip)return Promise.resolve(window.JSZip);
  if(!zipLibraryP)zipLibraryP=new Promise((resolve,reject)=>{const script=document.createElement("script");script.src=resourceUrl("vendor/jszip.min.js");script.onload=()=>resolve(window.JSZip);script.onerror=()=>{script.remove();zipLibraryP=null;reject(new Error("Не удалось загрузить обработчик ZIP. Попробуйте ещё раз."))};document.head.append(script)});
  return zipLibraryP;
}
async function readImport(files){
  const out=[];
  for(const f of files){
    const base=f.name.replace(/\.[^.]+$/,"");
    if(/\.zip$/i.test(f.name)){
      const Zip=await ensureZip();
      const zip=await Zip.loadAsync(f);
      const entries=Object.values(zip.files).filter(e=>!e.dir&&/(сохран|saved|отмеченные|ярлык|labeled)/i.test(e.name)&&/\.(csv|json|geojson)$/i.test(e.name));
      for(const e of entries){const t=await e.async("string");const ln=e.name.split("/").pop().replace(/\.[^.]+$/,"");
        if(/\.csv$/i.test(e.name)) out.push(...fromCSV(t,ln)); else {try{out.push(...fromGeoJSON(JSON.parse(t),ln))}catch(x){}}}
    } else if(/\.csv$/i.test(f.name)) out.push(...fromCSV(await f.text(),base));
    else {try{out.push(...fromGeoJSON(JSON.parse(await f.text()),base))}catch(x){}}
  }
  const seen=new Set([...S.places.values()].map(p=>(p.url||"")+"|"+p.name));
  return out.filter(x=>{const k=(x.url||"")+"|"+x.name;if(seen.has(k))return false;seen.add(k);return true});
}
function renderImp(){
  const withLL=impItems.filter(x=>x.lat!=null), noLL=impItems.filter(x=>x.lat==null);
  const lists=[...new Set(impItems.map(x=>x.list))];
  $("#impInfo").innerHTML=impItems.length?`<p style="margin:0">Нашлось <b>${impItems.length}</b> ${ruPlural(impItems.length,"место","места","мест")} в ${lists.length} ${ruPlural(lists.length,"списке","списках","списках")}: ${esc(lists.join(", "))}.</p>
    <p class="hint" style="margin:6px 0 0">С координатами: ${withLL.length}. Без координат: ${noLL.length}${noLL.length?" (Google не кладёт их в CSV)":""}.</p>
    `:`<p class="err">В файле не нашлось сохранённых мест. Проверь, что в Takeout был отмечен раздел «Сохранённые».</p>`;
  $("#impGo").disabled=!impItems.length;
  $("#impMark").hidden=!impItems.length;
}
async function runImport(){
  const go=$("#impGo"),file=$("#impFile"),mark=$("#impMark");
  if(go.disabled||!impItems.length)return;
  const chosen=selectedMark(mark);
  go.disabled=file.disabled=mark.disabled=true;
  try{await saveImportedPlaces(chosen)}
  finally{file.disabled=mark.disabled=false}
}
async function saveImportedPlaces(chosen){
  let items=impItems.slice();
  const noLL=items.filter(x=>x.lat==null);
  if(noLL.length&&$("#impGeo")?.checked&&S.sample){
    for(let i=0;i<noLL.length;i+=40){
      const chunk=noLL.slice(i,i+40);
      $("#impInfo").innerHTML=`<p>Claude ищет координаты: ${Math.min(i+40,noLL.length)} из ${noLL.length}…</p>`;
      try{
        const res=await S.sample.json(`Для каждого места из списка Google Карт определи координаты. Это реальные места, которые человек сохранял. Если место однозначно не определить, верни null для координат.
Ответь только JSON-массивом [{"i":номер,"lat":число или null,"lng":число или null,"city":"город, страна"}].
${chunk.map((x,j)=>`${j}. ${x.name}${x.note?" — "+x.note.slice(0,80).replace(/\n/g," "):""}${x.url?" ("+x.url+")":""}`).join("\n")}`,{modelTier:"default",cache:false});
        (Array.isArray(res)?res:[]).forEach(r=>{const x=chunk[+r.i];if(x&&isFinite(+r.lat)&&isFinite(+r.lng)&&r.lat!==null){x.lat=+r.lat;x.lng=+r.lng;x.approx=true;x.city=r.city||""}});
      }catch(e){status(sampleErr(e),5000);break}
    }
  }
  const ready=items.filter(x=>x.lat!=null); const skipped=items.length-ready.length; let n=0;
  for(const x of ready){ $("#impInfo").innerHTML=`<p>Сохраняю: ${n+1} из ${ready.length}…</p>`;
    try{await addPlace({...x,status:chosen,tags:x.tags?.length?x.tags:[]});n++}catch(e){if(e?.code==="quota_exceeded"){status("Место в базе закончилось",6000);break}}}
  $("#impInfo").innerHTML=`<p class="ok">Добавлено ${n} ${ruPlural(n,"место","места","мест")}.${skipped?` ${skipped} без координат пропущено: их можно добавить вручную по ссылке.`:""}</p>`;
  impItems=[]; $("#impMark").hidden=true;
  select({type:"home"},false);
}

