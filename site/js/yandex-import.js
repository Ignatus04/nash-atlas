"use strict";
async function yandexImportRequest(params){
  const response=await fetch(CFG.supabaseUrl+"/functions/v1/import-yandex?"+new URLSearchParams(params),{headers:{apikey:CFG.supabaseKey}});
  const data=await response.json();
  if(!response.ok)throw new Error(data.error||"Не удалось загрузить места");
  return data;
}
function openYandexImport(){
  closeAdd();
  if(S.db&&!S.canWrite){status("Откройте свою карту с правом редактирования");return}
  const {el}=modal("yandexImport",`<h2 id="yiTitle">Список из Яндекс Карт</h2>
    <label class="f" for="yiUrl">Ссылка на публичный список</label>
    <input class="txt" id="yiUrl" type="url" placeholder="https://yandex.ru/maps/-/…">
    <button class="btn" id="yiLoad">Показать места</button>
    <p class="hint" id="yiStatus" role="status"></p>
    <div id="yiChoices" style="max-height:40vh;overflow:auto"></div>
    <button class="btn primary" id="yiSave" disabled>Добавить выбранные</button>`,{labelledby:"yiTitle"});
  const info=el.querySelector("#yiStatus"), choices=el.querySelector("#yiChoices");
  const load=el.querySelector("#yiLoad"), save=el.querySelector("#yiSave"), input=el.querySelector("#yiUrl");
  let items=[], title="", busy=false;
  const exists=item=>[...S.places.values()].some(p=>p.url===item.url||
    (Number.isFinite(item.lat)&&Number.isFinite(p.lat)&&nz(p.name)===nz(item.name)&&distKm(p.lat,p.lng,item.lat,item.lng)<.03));
  function render(){
    choices.innerHTML=items.map((item,i)=>`<label style="display:flex;gap:10px;padding:8px 0"><input type="checkbox" data-i="${i}" ${item.done||!item.uri?"disabled":'checked'}><span>${esc(item.name)}${item.done?" · уже на карте":""}<small style="display:block">${esc(item.note)}</small></span></label>`).join("");
    save.disabled=!items.some(item=>!item.done&&item.uri);
  }
  choices.onchange=()=>{save.disabled=busy||!choices.querySelector("input:checked")};
  load.onclick=async()=>{
    if(busy)return;
    busy=true;load.disabled=true;save.disabled=true;choices.replaceChildren();items=[];
    info.textContent="Загружаю список…";
    try{
      const data=await yandexImportRequest({u:input.value.trim()});
      if(!el.isConnected)return;
      title=data.title;
      const seen=new Set();
      items=data.items.filter(item=>{if(seen.has(item.uri))return false;seen.add(item.uri);return true}).map(item=>{
        item.url="https://yandex.ru/maps/?uri="+encodeURIComponent(item.uri);
        item.done=exists(item);return item;
      });
      render();
      info.textContent=title+" · "+items.length+" мест. Выберите нужные. Большой список может загружаться несколько минут.";
    }catch(error){info.textContent=error.message}
    finally{busy=false;load.disabled=false}
  };
  save.onclick=async()=>{
    if(busy)return;
    busy=true;save.disabled=true;load.disabled=true;input.disabled=true;
    const selected=[...choices.querySelectorAll("input:checked")].map(box=>items[+box.dataset.i]);
    choices.querySelectorAll("input").forEach(box=>box.disabled=true);
    const targetDb=S.db;
    let added=0,failed=0,skipped=0;
    for(const [i,item] of selected.entries()){
      if(!el.isConnected||!el.classList.contains("on"))break;
      info.textContent="Обрабатываю "+(i+1)+" из "+selected.length+" · добавлено "+added;
      try{
        if(!Number.isFinite(item.lat))Object.assign(item,await yandexImportRequest({uri:item.uri}));
        if(!el.isConnected||!el.classList.contains("on"))break;
        if(S.db!==targetDb||S.db&&!S.canWrite)break;
        if(exists(item)){item.done=true;skipped++;continue}
        await addPlace({name:item.name,note:item.note,url:item.url,lat:item.lat,lng:item.lng,list:title,status:"want",tags:[]});
        item.done=true;added++;
      }catch(error){failed++}
    }
    busy=false;load.disabled=false;input.disabled=false;
    if(el.isConnected){
      render();
      info.textContent="Добавлено "+added+". Уже на карте "+skipped+". Не удалось загрузить "+failed+". "+(failed?"Можно повторить для оставшихся мест.":"");
    }
  };
}

document.addEventListener("click",event=>{if(event.target.closest?.("[data-yandex-import]"))openYandexImport()});
