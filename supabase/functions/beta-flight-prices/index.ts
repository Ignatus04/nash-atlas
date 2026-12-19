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
  if(!/^[A-Z]{3}$/.test(a)||!/^[A-Z]{3}$/.test(b)||a===b||! /^[012]$/.test(s))return send({},400);
  const token=env("TOKEN"),marker=env("MARKER"),trs=env("TRS")||"620741";
  if(!token)return send({error:"token_missing"},503);
  const key=a+b+s, now=Date.now(), hit=cache.get(key);
  if(hit&&hit.until>now)return new Response(hit.body,{headers:cors});
  if(now-start>=60000){used=0;start=now}
  if(++used>60)return send({},429);
  const headers={"X-Access-Token":token,"Content-Type":"application/json"};
  const query=new URLSearchParams({origin:a,destination:b,one_way:"true",currency:"rub",market:"ru",
    direct:String(s==="0"),sorting:"price",limit:"100",unique:"false"});
  const base="https://api.travelpayouts.com/";
  const day=new Date(now+7*86400000).toISOString().slice(0,10);
  let url="https://www.aviasales.ru/search/"+a+day.slice(8)+day.slice(5,7)+b+"1";
  let fare=null, error="";
  try{
    const r=await fetch(base+"aviasales/v3/prices_for_dates?"+query,{headers,redirect:"error",signal:AbortSignal.timeout(6000)});
    if(!r.ok)error="prices_"+r.status;
    else{
      const data=await r.json();
      if(!data.success||!Array.isArray(data.data))error="prices_invalid";
      else for(const row of data.data){
        if(row.origin_airport!==a||row.destination_airport!==b||row.return_at||row.transfers!==Number(s)||
           !Number.isFinite(row.price)||row.price<=0||!(Date.parse(row.departure_at)>now)||
           !/^\/(?:search\/)?[A-Z0-9]+\?/.test(row.link))continue;
        const dest=new URL(row.link,"https://www.aviasales.ru/");
        if(dest.origin!=="https://www.aviasales.ru")continue;
        url=dest.href;
        fare={rub:row.price,date:row.departure_at.slice(0,10),airline:/^[A-Z0-9]{2}$/.test(row.airline)?row.airline:""};
        break;
      }
    }
  }catch{error="prices_unavailable"}
  let partner=!/^\d+$/.test(marker)?"marker_missing":!/^\d+$/.test(trs)?"project_missing":"failed";
  if(partner==="failed")try{
    const r=await fetch(base+"links/v1/create",{method:"POST",headers,redirect:"error",signal:AbortSignal.timeout(4000),
      body:JSON.stringify({marker:Number(marker),trs:Number(trs),shorten:false,links:[{url}]})});
    const link=(await r.json()).result?.links?.[0];
    if(link?.code==="success"&&/^https:\/\/(tp\.media|[a-z0-9-]+\.tp\.st|www\.aviasales\.ru)\//i.test(link.partner_url)){
      url=link.partner_url;partner="ok";
    }
  }catch{/* Direct search remains available. */}
  const result={fare,url,partner,error,day};
  if(cache.size>=400)cache.delete(cache.keys().next().value!);
  if(!error)cache.set(key,{until:now+900000,body:JSON.stringify(result)});
  return send(result);
});
