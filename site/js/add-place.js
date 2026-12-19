"use strict";
function selectedMark(field){
  return field.querySelector("input:checked").value;
}
function setupMark(field,label,initial=S.pinMode==="been"?"been":"want"){
  field.disabled=false;
  const options=[["want","Хочу посетить",ic("heart",19)],["been","Уже был",ic("check",20)],["","Без отметки",""]];
  field.innerHTML=`<legend>${label}</legend><div class="mark-options">${options.map(([value,title,icon])=>
    `<label><input type="radio" name="${field.id}" value="${value}" ${value===initial?"checked":""}>
     <span>${icon}${title}</span></label>`).join("")}</div><small role="status"></small>`;
  field.onchange=()=>{
    field.querySelector("small").textContent=S.pinMode!=="all"&&selectedMark(field)!==S.pinMode
      ?"Чтобы увидеть эту отметку на карте, выбери «Все места».":"";
  };
  field.onchange();
}
function openAdd(){
  const wm=writableMaps();
  if(S.db&&!S.canWrite&&!wm.length){status("У тебя доступ только на просмотр");return}
  addLL=null; $("#addForm").reset(); $("#addCoords").textContent=""; $("#addErr").textContent="";
  setupMark($("#addStatus"),"Отметка");
  // more than one map to write to: choose where the place goes (the open map first, when it can be written to)
  const sel=$("#addMap"), cur=S.acct?.map?.id;
  if(wm.length>1||(wm.length&&!S.canWrite)){sel.innerHTML=wm.map(m=>`<option value="${esc(m.id)}" ${m.id===cur?"selected":""}>${esc(m.name)}${m.role==="owner"?"":" (общая)"}</option>`).join("");if(!S.canWrite)sel.value=(wm.find(m=>m.role==="owner")||wm[0]).id;$("#addMapL").hidden=false}
  else $("#addMapL").hidden=true;
  $("#addParse").className="hint";
  $("#addModal").classList.add("on"); $("#addUrl").focus();
}
function closeAdd(){$("#addModal").classList.remove("on")}
function setAddLL(lat,lng){addLL={lat,lng};const k=countryOf(lat,lng);$("#addCoords").textContent=`${lat.toFixed(5)}, ${lng.toFixed(5)}${k&&S.cByK.get(k)?" · "+S.cByK.get(k).properties.ru:""}`}
function startPick(cb){S.pickCb=cb;$("#map").classList.add("pick");$("#pickbar").classList.add("on")}
function endPick(){S.pickCb=null;$("#map").classList.remove("pick");$("#pickbar").classList.remove("on")}

