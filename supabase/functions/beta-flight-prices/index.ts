// Public beta fare lookup. Only allow fixed Aviasales endpoints and airport pairs.
const cache=new Map<string,{until:number,body:string}>();
let start=0, used=0;
const cors={"Access-Control-Allow-Origin":"https://nash-atlas.ru",
  "Access-Control-Allow-Headers":"apikey","Access-Control-Allow-Methods":"GET, OPTIONS",
  "Content-Type":"application/json","Vary":"Origin"};
const env=(key:string)=>Deno.env.get("TRAVELPAYOUTS_"+key)?.trim()||"";
const send=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:cors});
Deno.serve(async req=>{
  if(req.method==="OPTIONS")return new Response(null,{headers:cors});
  if(req.method!=="GET"||req.headers.get("origin")!==cors["Access-Control-Allow-Origin"])return send({},403);
  // Fingerprint of the public website key, not the Travelpayouts token.
  const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(req.headers.get("apikey")||""));
  if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("")!=="7cc37ee8c2a0109a7f403d981e85f70d6566e9f1598d3c1bdadba6eaf5116df3")return send({},401);
  const p=new URL(req.url).searchParams;
  const a=p.get("from")||"",b=p.get("to")||"",s=p.get("stops")||"";
  const discover=p.get("mode")==="discover", network=discover||p.get("mode")==="direct";
  const month=p.get("month")||"",date=p.get("day")||"";
  if((month&&!/^20\d{2}-(0[1-9]|1[012])$/.test(month))||
     (date&&!/^20\d{2}-(0[1-9]|1[012])-([012]\d|3[01])$/.test(date))||
     (discover&&b&&(!/^[A-Z]{3}$/.test(b)||a===b)))return send({},400);
  if(!/^[A-Z]{3}$/.test(a)||(!network&&(!/^[A-Z]{3}$/.test(b)||a===b||! /^[012]$/.test(s))))return send({},400);
  const token=env("TOKEN"),marker=env("MARKER"),trs=env("TRS")||"620741";
  if(!token)return send({error:"token_missing"},503);
  const key=discover?"offers:"+a+b+month:network?"net:"+a:a+b+s+date, now=Date.now(), hit=cache.get(key);
  if(hit&&hit.until>now)return new Response(hit.body,{headers:cors});
  if(now-start>=60000){used=0;start=now}
  if(++used>60)return send({},429);
  const headers={"X-Access-Token":token,"Content-Type":"application/json"};
  const query=new URLSearchParams({origin:a,destination:b,one_way:"true",currency:"rub",market:"ru",
    direct:String(s==="0"),sorting:"price",limit:"100",unique:"false"});
  const base="https://api.travelpayouts.com/";
  if(date)query.set("departure_at",date);
  if(network){
    const params=new URLSearchParams({origin:a,one_way:"true",direct:"true",unique:"true",limit:"1000",market:"ru"});
    if(discover&&month)params.set("departure_at",month);
    if(discover&&b)params.set("destination",b);
    try{
      async function sample(direct:boolean){
        const q=new URLSearchParams(params);
        q.set("currency","rub");
        q.set("direct",String(direct));
        q.set("unique",String(discover?!b:direct));
        if(discover)q.set("sorting","price");
        const response=await fetch(base+"aviasales/v3/prices_for_dates?"+q,{headers,redirect:"error",signal:AbortSignal.timeout(7500)});
        if(!response.ok)throw Error("network");
        const data=await response.json();
        if(!data.success||!Array.isArray(data.data))throw Error("prices");
        return data.data;
      }
      const [primary,extra]=await Promise.all([discover&&b?Promise.resolve([]):sample(true),sample(false).catch(e=>{if(discover&&b)throw e;return []})]);
      const offers=new Map<string,(string|number)[]>();
      const direct=new Set<string>(), ranges=new Map<string,[string,number,number,number]>();
      for(const row of [...primary,...extra]){
        const {destination_airport:to,transfers:n,price:p}=row;
        if(row.origin_airport!==a||row.return_at||!(Date.parse(row.departure_at)>now)||
           to===a||!(/^[A-Z]{3}$/.test(to))||![0,1,2].includes(n))continue;
        if(n===0)direct.add(to);
        if(!Number.isFinite(p)||p<=0)continue;
        if(discover){
          if((b&&to!==b)||(month&&!row.departure_at.startsWith(month))||
            !/^\/(?:search\/)?[A-Z0-9]+\?/.test(row.link))continue;
          const link=new URL(row.link,"https://www.aviasales.ru");
          if(link.origin!=="https://www.aviasales.ru"||!link.searchParams.get("t"))continue;
          const id=to+n+row.departure_at.slice(0,10);
          const old=offers.get(id);
          if(!old||Number(old[2])>p)offers.set(id,[to,n,p,row.departure_at,Number(row.duration_to)||0,
             link.pathname+link.search,/^[A-Z0-9]{2}$/.test(row.airline)?row.airline:"",
             /^[A-Z0-9]{1,6}$/.test(String(row.flight_number))?String(row.flight_number):""]);
          continue;
        }
        const old=ranges.get(to+n);
        ranges.set(to+n,[to,n,Math.min(p,old?.[2]??p),Math.max(p,old?.[3]??p)]);
      }
      const result=discover?{checkedAt:now,offers:[...offers.values()]}:{direct:[...direct],prices:[...ranges.values()]};
      if(cache.size>=80)cache.delete(cache.keys().next().value!);
      cache.set(key,{until:now+3600000,body:JSON.stringify(result)});
      return send(result);
    }catch{return send({},502)}
  }
  const day=date||new Date(now+7*86400000).toISOString().slice(0,10);
  let url="https://www.aviasales.ru/search/"+a+day.slice(8)+day.slice(5,7)+b+"1";
  let fare=null, error="";
  try{
    const r=await fetch(base+"aviasales/v3/prices_for_dates?"+query,{headers,redirect:"error",signal:AbortSignal.timeout(6000)});
    if(!r.ok)error="prices_"+r.status;
    else{
      const data=await r.json();
      if(!data.success||!Array.isArray(data.data))error="prices_invalid";
      else for(const row of data.data){
        if((date&&row.departure_at?.slice(0,10)!==date)||row.origin_airport!==a||row.destination_airport!==b||row.return_at||row.transfers!==Number(s)||
           !Number.isFinite(row.price)||row.price<=0||!(Date.parse(row.departure_at)>now)||
           !/^\/(?:search\/)?[A-Z0-9]+\?/.test(row.link))continue;
        const dest=new URL(row.link,"https://www.aviasales.ru/");
        if(dest.origin!=="https://www.aviasales.ru")continue;
        url=dest.href;
        fare={ticket:!!dest.searchParams.get("t"),flight:/^[A-Z0-9]{1,6}$/.test(String(row.flight_number))?String(row.flight_number):"",time:row.departure_at.slice(11,16),rub:row.price,date:row.departure_at.slice(0,10),airline:/^[A-Z0-9]{2}$/.test(row.airline)?row.airline:""};
        break;
      }
    }
  }catch{error="prices_unavailable"}
  const directUrl=url;
  let partner=!/^\d+$/.test(marker)?"marker_missing":!/^\d+$/.test(trs)?"project_missing":"failed";
  if(partner==="failed")try{
    const r=await fetch(base+"links/v1/create",{method:"POST",headers,redirect:"error",signal:AbortSignal.timeout(4000),
      body:JSON.stringify({marker:Number(marker),trs:Number(trs),shorten:false,links:[{url}]})});
    const link=(await r.json()).result?.links?.[0];
    if(link?.code==="success"&&/^https:\/\/(tp\.media|[a-z0-9-]+\.tp\.st|www\.aviasales\.ru)\//i.test(link.partner_url)){
      const out=new URL(link.partner_url);
      const target=out.hostname==="tp.media"?out.searchParams.get("u"):out.href;
      if(!fare?.ticket||(target&&new URL(target).searchParams.get("t")===new URL(url).searchParams.get("t"))){
        url=link.partner_url;partner="ok";
      }
    }
  }catch{/* Direct search remains available. */}
  const result={fare,url,directUrl,partner,error,day};
  if(cache.size>=80)cache.delete(cache.keys().next().value!);
  if(!error)cache.set(key,{until:now+900000,body:JSON.stringify(result)});
  return send(result);
});
