"use strict";
function walkSettings(c,saved,build){
  const state={from:null,to:null,minutes:420,start:600,wish:"",back:false};
  const centre={name:"Центр города",lat:c[2],lng:c[3]};
  let location,hotel,lastSearch=0;
  function render(){
    const choices=[centre,...saved,...(hotel?[hotel]:[]),...(location?[location]:[])];
    const options=(selected)=>choices.map((p,i)=>`<option value="${i}" ${selected===p?"selected":""}>${esc(p.name)}</option>`).join("");
    return `<details class="walk-form">
      <summary>${walkClock(state.start)} – ${walkClock(state.start+state.minutes)} · ${esc(state.from?.name||"Авто")} → ${esc(state.back?"К старту":state.to?.name||"Авто")}</summary>
      <div class="walk-settings">
        <label>Начало<input type="time" data-time="from" value="${walkClock(state.start)}"></label>
        <label>Окончание<input type="time" data-time="to" value="${walkClock(state.start+state.minutes)}"></label>
      </div>
      <label>Откуда<select data-from><option value="">Выбрать автоматически</option>${options(state.from)}</select></label>
      <label>Куда<select data-to><option value="">Выбрать автоматически</option><option value="back" ${state.back?"selected":""}>Вернуться к старту</option>${options(state.back?null:state.to)}</select></label>
      <button class="btn small" data-locate>◎ Начать от меня</button>
      <label>Отель или адрес<input data-hotel maxlength="120" placeholder="Название или улица и дом"></label>
      <button class="btn small" data-find-hotel>Найти на OSM</button>
      <div data-hotels></div>
      <small>Поиск адреса через OpenStreetMap. Координаты маршрута передаются FOSSGIS.</small>
      <p role="alert"></p><button class="btn" data-save-walk>Применить</button></details>`;
  }
  function bind(panel,active){
    const form=panel.querySelector(".walk-form"),get=s=>form.querySelector(s),error=get('[role=alert]');
    const from=get("[data-from]"),to=get("[data-to]");
    const choices=[centre,...saved,...(hotel?[hotel]:[]),...(location?[location]:[])];
    function add(p){
      const id=String(choices.push(p)-1);
      for(const select of [from,to])select.add(new Option(p.name,id));
      from.value=id;error.textContent="";
    }
    get("[data-locate]").onclick=()=>{
      if(!navigator.geolocation){error.textContent="Геолокация недоступна";return}
      error.textContent="Определяем местоположение…";
      navigator.geolocation.getCurrentPosition(({coords})=>{
        if(!active())return;
        location={name:"Моя геопозиция",lat:coords.latitude,lng:coords.longitude};add(location);
      },()=>{error.textContent="Не удалось определить местоположение. Выберите точку вручную."},{timeout:9000});
    };
    get("[data-find-hotel]").onclick=async()=>{
      const q=get("[data-hotel]").value.trim(),box=get("[data-hotels]");
      if(!q||Date.now()-lastSearch<1200)return;
      lastSearch=Date.now();box.textContent="Ищем…";
      try{
        const url="https://nominatim.openstreetmap.org/search?"+new URLSearchParams({q:q+", "+c[0],format:"jsonv2",limit:5,"accept-language":"ru"});
        const res=await fetch(url,{credentials:"omit",referrerPolicy:"origin",signal:AbortSignal.timeout(9000)});
        if(!res.ok)throw Error();
        const hits=(await res.json()).filter(p=>distKm(c[2],c[3],+p.lat,+p.lon)<60);
        if(!active())return;
        box.textContent=hits.length?"Выберите старт. Для финиша можно выбрать тот же адрес.":"Адрес не найден";
        for(const hit of hits){
          const b=document.createElement("button");b.className="btn small";b.textContent=hit.display_name;
          b.onclick=()=>{hotel={name:hit.name||hit.display_name,lat:+hit.lat,lng:+hit.lon};add(hotel);box.textContent=""};
          box.append(b);
        }
      }catch{box.textContent="Сервис поиска недоступен. Выберите сохранённое место."}
    };
    get("[data-save-walk]").onclick=()=>{
      const times=Array.from(form.querySelectorAll("[data-time]"),el=>el.valueAsNumber/60000);
      const [start,end]=times,minutes=end-start;
      if(!Number.isFinite(minutes)||minutes<=0){error.textContent="Укажите время окончания позже начала в тот же день.";return}
      const a=choices[from.value],back=to.value==="back",b=back?a:choices[to.value];
      if(back&&!a){error.textContent="Для возврата выберите точку старта.";return}
      Object.assign(state,{start,minutes,from:a,to:b,back});build();
    };
  }
  return {state,render,bind};
}
