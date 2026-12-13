"use strict";
// One daily public quote table. Country choices and amounts stay in the browser.
const compareFx=(()=>{
  const key="atlas-fx-usd-v1", preference="atlas-currency";
  const read=k=>{try{return localStorage.getItem(k)}catch{return null}};
  const write=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
  const validCode=c=>/^[A-Z]{3}$/.test(c);
  const updated={BG:["EUR"],CU:["CUP"],CW:["XCG"],SX:["XCG"],SL:["SLE"],ZW:["ZWG","USD","ZAR"],FM:["USD"],XN:["TRY"]};
  function currencies(k){return (updated[k]||S.meta[k]?.cur||[]).filter(validCode)}
  const name=c=>dnCur?.of(c)||c;
  let data,loading=false,error=false,timer,amount="1000",selected=read(preference);
  const localChoice=new Map();
  function valid(d){
    return d?.base_code==="USD"&&d.rates?.USD===1&&Number.isFinite(d.time_last_update_unix)&&
      Number.isFinite(d.time_next_update_unix)&&d.time_next_update_unix>d.time_last_update_unix&&
      d.time_next_update_unix-d.time_last_update_unix<172800&&d.time_last_update_unix*1000<=Date.now()+3600000&&
      Object.entries(d.rates).every(([c,r])=>validCode(c)&&Number.isFinite(r)&&r>0);
  }
  function fresh(){return data&&Date.now()<data.time_next_update_unix*1000}
  const rate=(from,to)=>from===to?1:data?.rates[from]&&data?.rates[to]?data.rates[to]/data.rates[from]:null;
  const format=n=>n.toLocaleString("ru-RU",{maximumFractionDigits:n>=1?2:Math.min(10,Math.max(4,3-Math.floor(Math.log10(n||1))))});
  function render(){
    const box=document.getElementById("cmpFx");
    if(!box)return;
    const codes=data?Object.keys(data.rates):Array.from(new Set(["RUB","BYN","EUR","USD",...Object.keys(S.meta).flatMap(currencies)]));
    const base=[selected,...currencies(S.pass[0]),"RUB","USD"].find(c=>codes.includes(c));
    const option=(c,current)=>`<option value="${c}" ${c===current?"selected":""}>${esc(c+" · "+name(c))}</option>`;
    const date=data?new Date(data.time_last_update_unix*1000).toLocaleString("ru-RU",{dateStyle:"medium",timeStyle:"short"}):"";
    box.innerHTML=`<h3>Валюты и курс</h3>
      <div class="cmpPair"><label>Ваша валюта<select id="fxBase">${codes.sort().map(c=>option(c,base)).join("")}</select></label>
      <label>Сумма в ${base}<input id="fxAmount" type="text" inputmode="decimal" autocomplete="off" maxlength="16"></label></div>
      <div class="cmpPair">${comparePair.map(k=>{
        const list=currencies(k);
        if(!list.length)return '<div class="fxQuote">Нет данных</div>';
        const c=localChoice.get(k)||list.find(v=>data?.rates[v])||list[0];
        const unit=rate(c,base);
        return `<div class="fxQuote">${list.length>1?`<select aria-label="Валюта страны ${esc(S.cByK.get(k)?.properties.ru||k)}" data-local="${esc(k)}">${list.map(v=>option(v,c)).join("")}</select>`:`<span>${esc(name(c))} · ${c}</span>`}
          <strong data-quote="${c}"></strong><small>${unit?c===base?"Валюта совпадает":`1 ${c} ≈ ${format(unit)} ${base}`:loading?"Загружаем курс…":"Курс недоступен"}</small></div>`;
      }).join("")}</div>
      <p role="status">${data?(fresh()?"Курс на ":"Последний сохранённый курс на ")+date+". ":""}${loading?"Обновляем курсы…":error?'Не удалось обновить. <button class="btn small" id="fxRetry">Повторить</button>':"Обновление раз в сутки. Курс банка может отличаться."}
      <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates By Exchange Rate API</a></p>`;
    const input=box.querySelector("#fxAmount");
    input.value=amount;
    function calculate(){
      amount=input.value;
      const clean=amount.replace(/\s/g,"").replace(",",".");
      const ok=/^(?:\d+\.?\d*|\.\d+)$/.test(clean);
      input.setAttribute("aria-invalid",String(!ok&&!!amount));
      box.querySelectorAll("[data-quote]").forEach(node=>{
        const c=node.dataset.quote, factor=rate(base,c);
        node.textContent=ok&&factor?format(+clean*factor)+" "+c:"—";
      });
    }
    input.oninput=calculate;
    calculate();
    box.querySelector("#fxBase").onchange=e=>{selected=e.target.value;write(preference,selected);render()};
    box.querySelectorAll("[data-local]").forEach(s=>s.onchange=()=>{localChoice.set(s.dataset.local,s.value);render()});
    const retry=box.querySelector("#fxRetry");
    if(retry)retry.onclick=load;
  }
  async function load(){
    if(loading||!document.getElementById("tripCompare").open)return;
    clearTimeout(timer);
    try{const saved=JSON.parse(read(key));if(valid(saved))data=saved}catch{}
    if(!fresh()){
      loading=true;error=false;render();
      const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000);
      try{
        const response=await fetch("https://open.er-api.com/v6/latest/USD",{signal:controller.signal,credentials:"omit",cache:"no-store"});
        if(!response.ok)throw Error();
        const d=await response.json();
        if(d.result!=="success"||!valid(d)||d.time_last_update_unix<(data?.time_last_update_unix||0))throw Error();
        data=d;write(key,JSON.stringify(d));error=!fresh();
      }catch{error=true}finally{clearTimeout(timeout);loading=false}
    }
    render();
    if(document.getElementById("tripCompare").open)
      timer=setTimeout(load,fresh()?Math.max(60000,data.time_next_update_unix*1000-Date.now()+5000):1200000);
  }
  return {load,render};
})();
