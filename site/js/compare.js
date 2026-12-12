"use strict";
const householdPrices2024 = {"AE":70,"AG":82,"AL":49,"AM":40,"AO":36,"AT":78,"AU":94,"AZ":31,"BA":41,"BD":29,"BE":81,"BF":33,"BG":22,"BH":50,"BI":36,"BJ":33,"BN":41,"BO":34,"BR":47,"BS":111,"BT":25,"BW":39,"BY":25,"BZ":55,"CA":91,"CF":43,"CG":38,"CH":126,"CI":39,"CL":49,"CM":34,"CN":49,"CO":38,"CR":64,"CV":52,"CY":64,"CZ":62,"DE":76,"DJ":51,"DK":98,"DM":58,"DO":40,"DZ":32,"EC":45,"EE":70,"EG":15,"ES":64,"ET":30,"FI":85,"FJ":41,"FR":78,"GA":47,"GB":87,"GD":63,"GE":40,"GH":33,"GM":29,"GQ":45,"GR":60,"GT":45,"GW":38,"GY":47,"HK":75,"HN":50,"HR":53,"HT":81,"HU":52,"ID":32,"IE":95,"IL":98,"IN":24,"IQ":43,"IS":113,"IT":68,"JM":62,"JO":45,"JP":66,"KE":33,"KG":32,"KH":36,"KI":62,"KM":56,"KR":64,"KW":60,"KZ":38,"LA":28,"LB":59,"LC":59,"LK":29,"LR":0,"LS":33,"LT":57,"LU":91,"LV":58,"LY":37,"MA":41,"MD":47,"ME":45,"MG":28,"MK":38,"ML":32,"MN":33,"MO":63,"MT":63,"MU":43,"MV":61,"MX":59,"MY":32,"MZ":39,"NA":40,"NE":35,"NG":18,"NI":37,"NL":80,"NO":89,"NP":26,"NZ":91,"OM":48,"PA":51,"PE":52,"PG":71,"PH":36,"PK":23,"PL":50,"PT":60,"PW":99,"PY":38,"QA":76,"RO":45,"RS":47,"RU":31,"RW":27,"SA":50,"SB":90,"SC":60,"SE":81,"SG":78,"SI":62,"SK":59,"SM":80,"SN":38,"SR":44,"ST":60,"SV":48,"TD":39,"TG":37,"TH":31,"TJ":29,"TL":46,"TN":31,"TO":77,"TR":38,"TT":58,"TZ":25,"UA":27,"UG":35,"US":100,"UY":73,"UZ":27,"VC":63,"VN":30,"VU":105,"WS":69,"ZA":42,"ZM":29};
const comparePair = ["ES","PT"];
function compareButton(k=""){
  return `<button class="btn small" data-compare="${esc(k)}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16l-4-4M20 17H4l4 4"/></svg>Сравнить страны<span aria-hidden="true">›</span></button>`;
}
function renderComparison(){
  const dialog=document.getElementById("tripCompare");
  if(!dialog.open)return;
  const rows=[
    ["Въезд · "+S.pass.map(pName).join(", "), k=>ST[codeFor(k)]?.label],
    ["Безопасность", k=>SAFE[safeOf(k)?.l]?.label],
    ["Стоимость жизни · индекс цен", k=>householdPrices2024[k]],
    ["Валюта", k=>S.meta[k]?.cur?.join(", ")],
    ["Столица", k=>capitalRu(k)]
  ];
  document.getElementById("cmpFacts").innerHTML=rows.map(([title,value])=>
    `<h3>${esc(title)}</h3><div class="cmpPair">${comparePair.map(k=>`<span>${esc(String(value(k)||"Нет данных"))}</span>`).join("")}</div>`
  ).join("");
}
function openComparison(k){
  const dialog=document.getElementById("tripCompare");
  const countries=Array.from(S.cByK,([code,f])=>[code,f.properties.ru||code]).sort((a,b)=>a[1].localeCompare(b[1],"ru"));
  if(countries.length<2)return;
  if(k)comparePair[0]=k;
  if(!S.cByK.has(comparePair[0]))comparePair[0]=countries[0][0];
  if(comparePair[0]===comparePair[1]||!S.cByK.has(comparePair[1]))comparePair[1]=countries.find(([code])=>code!==comparePair[0])[0];
  const inputs=Array.from(dialog.querySelectorAll("input"));
  function sync(){
    inputs.forEach((input,i)=>{
      input.value=countries.find(([code])=>code===comparePair[i])[1];
      input.parentElement.querySelector(".cc-flag").innerHTML=flagImg(comparePair[i]);
      dialog.querySelector("#cmpCountries"+i).hidden=true;
      input.setAttribute("aria-expanded","false");
      input.removeAttribute("aria-activedescendant");
    });
    renderComparison();
  }
  inputs.forEach((input,i)=>{
    const list=dialog.querySelector("#cmpCountries"+i);
    let shown=[], active=0;
    function move(delta){
      active=Math.max(0,Math.min(shown.length-1,active+delta));
      list.querySelectorAll("[role=option]").forEach((el,j)=>el.setAttribute("aria-selected",j===active));
      const option=list.children[active];
      input.removeAttribute("aria-activedescendant");
      if(shown.length&&option){
        input.setAttribute("aria-activedescendant",option.id);
        option.scrollIntoView({block:"nearest"});
      }
    }
    function render(query=""){
      const term=nz(query.trim());
      shown=countries.filter(([code,name])=>code!==comparePair[1-i]&&nz(name).includes(term));
      shown.sort((a,b)=>Number(!nz(a[1]).startsWith(term))-Number(!nz(b[1]).startsWith(term)));
      active=0;
      list.innerHTML=shown.length?shown.map(([code,name],j)=>`<li role="option" id="cmp-${i}-${code}" data-k="${code}" aria-selected="${j===0}">${flagImg(code)}<span>${esc(name)}</span></li>`).join(""):'<li class="cc-none">Ничего не нашлось</li>';
      list.hidden=false;
      input.setAttribute("aria-expanded","true");
      move(0);
    }
    function choose(code){comparePair[i]=code;sync()}
    input.onfocus=()=>{sync();input.select();render()};
    input.oninput=()=>{
      input.parentElement.querySelector(".cc-flag").replaceChildren();
      document.getElementById("cmpFacts").replaceChildren();
      render(input.value);
    };
    input.onkeydown=event=>{
      if(event.key==="ArrowDown"||event.key==="ArrowUp"){
        event.preventDefault();
        if(list.hidden)render(input.value);else move(event.key==="ArrowDown"?1:-1);
      }else if(event.key==="Enter"){
        event.preventDefault();
        if(!list.hidden&&shown[active])choose(shown[active][0]);
      }else if(event.key==="Escape"&&!list.hidden){event.preventDefault();sync()}
    };
    list.onmousedown=event=>event.preventDefault();
    list.onclick=event=>{
      const option=event.target.closest("[data-k]");
      if(option)choose(option.dataset.k);
    };

  });
  dialog.showModal();
  sync();
}
document.addEventListener("click",event=>{
  const button=event.target.closest?.("[data-compare]");
  if(button)openComparison(button.dataset.compare);
});
