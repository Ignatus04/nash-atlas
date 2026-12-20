"use strict";
// Keep the two kinds of evidence separate. A connection is never inferred from two legs.
function flightOptions({origin,week,feeds,month,maxStops,budget,now=Date.now()}){
  const today=new Date(now).toISOString().slice(0,10), routes=new Map();
  function add(item){
    const old=routes.get(item.to);
    const n=item.stops,p=item.rub||Infinity,d=item.day;
    // Prefer a priced itinerary to an undated price gap. Among actual offers,
    // the selected stop limit is a ceiling, so compare like-for-like by price.
    const better=!old||p<(old.rub||Infinity)||(p===(old.rub||Infinity)&&
      (n<old.stops||(n===old.stops&&d<old.day)));
    const best=better?item:old;
    best.low=Math.min(old?.low||Infinity,item.rub||Infinity);
    best.high=Math.max(old?.high||0,item.rub||0);
    best.days=old?.days||new Set();
    if(item.board)best.days.add(item.from+item.day);
    routes.set(item.to,best);
  }
  for(const from of origin){
    const schedule=week?.service?.[from]||"";
    if(!budget)for(let i=0;i<schedule.length;i+=5){
      const to=schedule.slice(i,i+3), mask=parseInt(schedule.slice(i+3,i+5),16);
      if(origin.includes(to))continue;
      week.dates.forEach((day,j)=>{
        if((mask&(1<<j))&&day>=today&&day.startsWith(month)&&Date.parse(day)<=now+9*86400000)
          add({from,to,day,stops:0,board:true});
      });
    }
    for(const feed of feeds.get(from)||[]){
      if(!(now>=feed.checkedAt-300000&&now-feed.checkedAt<3600000))continue;
      for(const [to,stops,rub,departure,minutes,path,airline,flight] of feed.offers){
        if(origin.includes(to)||!Number.isInteger(stops)||stops<0||stops>maxStops||
          !Number.isFinite(rub)||rub<=0||(budget&&rub>budget)||!departure.startsWith(month)||
          !(Date.parse(departure)>now)||!/^\/(?:search\/)?[A-Z0-9]+\?/.test(path))continue;
        const url=new URL(path,"https://www.aviasales.ru");
        if(url.origin!=="https://www.aviasales.ru"||!url.searchParams.get("t"))continue;
        add({from,to,stops,rub,day:departure.slice(0,10),departure,minutes,url,airline,flight,checked:feed.checkedAt});
      }
    }
  }
  for(const r of routes.values()){
    r.scheduled=!r.stops&&r.days.has(r.from+r.day);
    r.path=[r.from,r.to]; // endpoints only, including for viewport fitting
  }
  return routes;
}
function flightMatches(meta,filters){
  return (!filters.has("free")||meta.free)&&(!filters.has("calm")||(meta.safety===1&&!meta.warning))&&
    (!filters.has("warm")||meta.temp>=20)&&(!filters.has("new")||(meta.city&&!meta.been))&&
    (!filters.has("want")||meta.want>0);
}
