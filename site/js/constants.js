"use strict";
/* ---------- constants ---------- */
const ST = {
  H:{label:"Своя страна",c:"var(--st-home)",r:0},
  M:{label:"Свободный въезд",c:"var(--st-free)",r:1},
  F:{label:"Без визы",c:"var(--st-free)",r:1},
  E:{label:"Электронное разрешение",c:"var(--st-eta)",r:2},
  A:{label:"Виза по прилёте",c:"var(--st-arrival)",r:3},
  V:{label:"Электронная виза",c:"var(--st-evisa)",r:4},
  R:{label:"Нужна виза",c:"var(--st-visa)",r:5},
  X:{label:"Въезд закрыт",c:"var(--st-banned)",r:6},
  U:{label:"Нет данных",c:"var(--st-unknown)",r:7}
};
const LEGEND_ORDER = ["F","E","A","V","R","X"];
// safety: one 4-step scale; the main source is the government that knows the country best
const SAFE={1:{c:"#5fb97f",label:"Обычные меры"},2:{c:"#e2c14b",label:"Повышенная осторожность"},3:{c:"#e8893a",label:"Только если очень нужно"},4:{c:"#d2463c",label:"Не ехать"}};
const SAFE_NONE="#5b6579";
const SRC={us:"Госдеп США",uk:"МИД Великобритании",au:"МИД Австралии",fr:"МИД Франции",ca:"МИД Канады",ru:"режимы, введённые в регионах РФ"};
const SRC_WHY={us:"США — ближайший партнёр стран Америки и разбирает их по штатам",uk:"у британского МИД самая подробная разбивка по районам для Европы, Ближнего Востока, Южной Азии и Африки",au:"Австралия теснее всех связана с Юго-Восточной Азией и Океанией",fr:"Франция лучше всех знает франкоязычную Африку и Магриб",ru:"для России — официальные режимы по регионам: КТО, ЧС и уровни реагирования"};
function safeOf(k){return S.safety?.c?.[k]||null}
const PIN = {want:{label:"Хотим",c:"var(--pin-want)"},been:{label:"Были",c:"var(--pin-been)"}};
// a place without a mark (the old «Любимое» and «Дом» read as no mark; stored data is left as it was)
const NOPIN = {label:"Без отметки",c:"var(--pin-none)"};
const pinOf = st => PIN[st]||NOPIN;
const stOf = st => PIN[st]?st:"";
const ADM_T = {Province:"провинция",State:"штат",Region:"регион",County:"уезд",Prefecture:"префектура",Department:"департамент",Municipality:"муниципалитет",District:"район",Governorate:"мухафаза",Canton:"кантон","Autonomous Community":"автономное сообщество",Voivodeship:"воеводство",Oblast:"область","Federal District":"федеральный округ",Republic:"республика"};
const WIKI = {ru:"https://en.wikipedia.org/wiki/Visa_requirements_for_Russian_citizens",by:"https://en.wikipedia.org/wiki/Visa_requirements_for_Belarusian_citizens"};
const AREAS=[
  {id:"europe",name:"Европа"},
  {id:"rusca",name:"Россия и Центральная Азия"},
  {id:"mideast",name:"Ближний Восток и Кавказ"},
  {id:"africa",name:"Африка"},
  {id:"southasia",name:"Южная Азия"},
  {id:"eastasia",name:"Восточная Азия"},
  {id:"sea",name:"Юго-Восточная Азия"},
  {id:"oceania",name:"Австралия и Океания"},
  {id:"namerica",name:"Северная Америка"},
  {id:"camerica",name:"Центральная Америка и Карибы"},
  {id:"samerica",name:"Южная Америка"}
];
const AREA_FIX={RU:"rusca",KZ:"rusca",UZ:"rusca",KG:"rusca",TJ:"rusca",TM:"rusca",XN:"mideast",XS:"africa",XK:"europe",EH:"africa",MX:"namerica",GL:"namerica",BM:"namerica",PM:"namerica",AF:"southasia",IR:"southasia",TW:"eastasia",HK:"eastasia",MO:"eastasia",AQ:null,TF:null,HM:null,ZKAS:"southasia",IO:"southasia",GS:"samerica",FK:"samerica"};
// the whole world is one area now; the continent split stays only for grouping lists
function inA(k){return S.area==="world"||areaOf(k)===S.area}
function areaOf(k){
  if(k in AREA_FIX) return AREA_FIX[k];
  const m=S.meta[k]; if(!m) return null;
  if(m.reg==="Europe") return "europe";
  if(m.reg==="Africa") return "africa";
  if(m.reg==="Oceania") return "oceania";
  if(m.sub==="Western Asia") return "mideast";
  if(m.sub==="Central Asia") return "rusca";
  if(m.sub==="Southern Asia") return "southasia";
  if(m.sub==="Eastern Asia") return "eastasia";
  if(m.sub==="South-Eastern Asia") return "sea";
  if(m.sub==="South America") return "samerica";
  if(m.sub==="Central America"||m.sub==="Caribbean") return "camerica";
  if(m.sub==="North America") return "namerica";
  if(m.reg==="Americas") return "namerica";
  return null;
}
const AREA_FIT={oceania:["AU","NZ","PG","FJ","NC","SB","VU"],namerica:["US","CA","MX"],rusca:null};
const dnCur = safeDN("currency"), dnLang = safeDN("language");
function safeDN(type){try{return new Intl.DisplayNames(["ru"],{type})}catch(e){return null}}

