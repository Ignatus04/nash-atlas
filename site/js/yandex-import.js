"use strict";
function mapPinIcon(provider){
  const google=provider==="google";
  return `<svg class="map-pin-logo" viewBox="0 0 24 28" aria-hidden="true">${google?
    '<path fill="#34a853" d="M4 17Q12 27 11 27H13Q14 23 19 17A10 10 0 0 0 20 5Z"/><path fill="#fbbc04" d="M4 17Q1 14 2 9L10 6 14 7Z"/><path fill="#4285f4" d="M2 9Q3 4 7 2L12 7 7 12Z"/><path fill="#ea4335" d="M7 2Q13-1 18 3L12 10Z"/><path fill="#1a73e8" d="M18 3L20 5 15 11 12 8Z"/>':
    '<path fill="#fa3535" d="M12 1A10 10 0 0 0 7 20Q11 22 12 27Q13 22 17 20A10 10 0 0 0 12 1"/>'}
    <circle cx="12" cy="11" r="4" fill="white"/></svg>`;
}
function mapListButtons(cls="btn small"){
  return ["google","yandex"].map(provider=>`<button type="button" class="${cls}" data-${provider}-import>${mapPinIcon(provider)}<span>Список из ${provider==="google"?"Google":"Яндекс"} Карт</span></button>`).join("");
}
document.querySelectorAll(".map-imports").forEach(box=>box.innerHTML=mapListButtons());

async function mapListRequest(params,google=false){
  if(google)params.forceFunctionRegion="us-east-1";
  const response=await fetch(CFG.supabaseUrl+"/functions/v1/import-"+(google?"google":"yandex")+"?"+new URLSearchParams(params),{headers:{apikey:CFG.supabaseKey}});
  const data=await response.json();
  if(!response.ok)throw new Error(data.error||"Не удалось загрузить места");
  return data;
}
function openMapImport(google,initialMark){
  $("#impModal").classList.remove("on");
  closeAdd();
  if(S.db&&!S.canWrite){status("Откройте свою карту с правом редактирования");return}
  const {el}=modal("mapListImport",`<h2 id="yiTitle">${mapPinIcon(google?"google":"yandex")}Список из ${google?"Google":"Яндекс"} Карт</h2>
    <label class="f" for="yiUrl">Ссылка на публичный список</label>
    <input class="txt" id="yiUrl" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" type="url" placeholder="${google?"https://maps.app.goo.gl/…":"https://yandex.ru/maps/-/…"}">
    ${google?'<p class="hint">В Google Картах откройте список и нажмите «Поделиться». Ссылка обрабатывается в США. Для закрытых списков используйте файл Takeout.</p>':""}
    <button class="btn" id="yiLoad">Показать места</button>
    <p class="hint" id="yiStatus" role="status"></p>
    <div id="yiChoices" style="max-height:40vh;overflow:auto"></div>
    <fieldset id="yiMark" class="place-mark" hidden></fieldset>
    <button class="btn primary" id="yiSave" disabled>Добавить выбранные</button>`,{labelledby:"yiTitle"});
  const mark=el.querySelector("#yiMark");
  setupMark(mark,"Отметка для выбранных мест",initialMark);
  const info=el.querySelector("#yiStatus"), choices=el.querySelector("#yiChoices");
  const load=el.querySelector("#yiLoad"), save=el.querySelector("#yiSave"), input=el.querySelector("#yiUrl");
  let items=[], title="", busy=false;
  const exists=item=>[...S.places.values()].some(p=>p.url===item.url||
    (Number.isFinite(item.lat)&&Number.isFinite(p.lat)&&nz(p.name)===nz(item.name)&&distKm(p.lat,p.lng,item.lat,item.lng)<.03));
  function render(){
    choices.innerHTML=items.map((item,i)=>`<label style="display:flex;gap:10px;padding:8px 0"><input type="checkbox" data-i="${i}" ${item.done||!item.uri?"disabled":'checked'}><span>${esc(item.name)}${item.done?" · уже на карте":""}<small style="display:block">${esc(item.note)}</small></span></label>`).join("");
    save.disabled=!items.some(item=>!item.done&&item.uri);
    mark.hidden=save.disabled;
  }
  choices.onchange=()=>{save.disabled=busy||!choices.querySelector("input:checked")};
  input.oninput=()=>{items=[];choices.replaceChildren();mark.hidden=true;save.disabled=true;info.textContent=""};
  load.onclick=async()=>{
    if(busy)return;
    busy=true;load.disabled=true;save.disabled=true;mark.hidden=true;choices.replaceChildren();items=[];
    input.disabled=true;info.textContent="Загружаю список…";
    try{
      const data=await mapListRequest({u:input.value.trim()},google);
      if(!el.isConnected)return;
      title=data.title;
      const seen=new Set();
      items=data.items.filter(item=>{if(seen.has(item.uri))return false;seen.add(item.uri);return true}).map(item=>{
        if(!google)item.url="https://yandex.ru/maps/?uri="+encodeURIComponent(item.uri);
        item.done=exists(item);return item;
      });
      render();
      info.textContent=title+" · "+items.length+" мест. Выберите нужные."+(data.skipped?" Без координат: "+data.skipped+".":"")+(data.limit?" Загружены первые 500 записей.":"");
    }catch(error){info.textContent=error.message}
    finally{busy=false;load.disabled=false;input.disabled=false}
  };
  save.onclick=async()=>{
    if(busy||save.disabled)return;
    const chosen=selectedMark(mark);
    busy=true;save.disabled=true;load.disabled=true;input.disabled=true;mark.disabled=true;
    const selected=[...choices.querySelectorAll("input:checked")].map(box=>items[+box.dataset.i]);
    choices.querySelectorAll("input").forEach(box=>box.disabled=true);
    const targetDb=S.db;
    let added=0,failed=0,skipped=0;
    for(const [i,item] of selected.entries()){
      if(!el.isConnected||!el.classList.contains("on"))break;
      info.textContent="Обрабатываю "+(i+1)+" из "+selected.length+" · добавлено "+added;
      try{
        if(!google&&!Number.isFinite(item.lat))Object.assign(item,await mapListRequest({uri:item.uri}));
        if(!el.isConnected||!el.classList.contains("on"))break;
        if(S.db!==targetDb||S.db&&!S.canWrite)break;
        if(exists(item)){item.done=true;skipped++;continue}
        await addPlace({name:item.name,note:item.note,url:item.url,lat:item.lat,lng:item.lng,list:title,status:chosen,tags:[]});
        item.done=true;added++;
      }catch(error){failed++}
    }
    busy=false;load.disabled=false;input.disabled=false;mark.disabled=false;
    if(el.isConnected){
      render();
      info.textContent="Добавлено "+added+". Уже на карте "+skipped+". Не удалось загрузить "+failed+". "+(failed?"Можно повторить для оставшихся мест.":"");
    }
  };
}

document.addEventListener("click",event=>{
  const button=event.target.closest?.("[data-yandex-import],[data-google-import]");
  if(button)openMapImport(button.hasAttribute("data-google-import"),button.closest("#addForm")?selectedMark($("#addStatus")):undefined);
});
