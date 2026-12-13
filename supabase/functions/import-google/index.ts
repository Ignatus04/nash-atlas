// Public Google Maps lists only. Do not forward browser credentials to Google.
const headers={"Access-Control-Allow-Origin":"https://nash-atlas.ru",
  "Access-Control-Allow-Headers":"apikey, authorization, content-type, x-client-info",
  "Access-Control-Allow-Methods":"GET, OPTIONS","Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers});
const invalid="Нужна ссылка на общедоступный список Google Карт. Откройте список и выберите «Поделиться».";
function allowed(u:URL){
  if(u.protocol!=="https:"||u.port||u.username||u.password)return false;
  return (u.hostname==="maps.app.goo.gl"&&/^\/[\w-]+\/?$/.test(u.pathname))||
    (u.hostname==="goo.gl"&&/^\/maps\/[\w-]+/.test(u.pathname))||
    (/^(?:www\.)?google\.(?:com|ru|co\.uk|de|fr|es|it|pl|pt|com\.tr)$/.test(u.hostname)&&/^\/maps\/(?:placelists\/list\/|@|shared\b)/.test(u.pathname))||
    (u.hostname==="maps.google.com"&&u.pathname==="/");
}
async function readGoogle(url:URL,signal:AbortSignal,preview=false){
  for(let i=0;i<6;i++){
    if(preview?url.origin!=="https://www.google.com"||url.pathname!=="/maps/preview/entitylist/getlist":!allowed(url))throw Error(invalid);
    if(!preview){
      const id=decodeURIComponent(url.pathname).match(/(?:placelists\/list\/|!11m\d+!2s)([a-zA-Z0-9_-]{10,100})/)?.[1];
      if(id)return "/maps/preview/entitylist/getlist?hl=ru&pb="+encodeURIComponent("!1m1!1s"+id+"!2e2!3e2!4i500");
    }
    const res=await fetch(url,{signal,redirect:"manual",headers:{"Accept-Language":"ru","User-Agent":"Mozilla/5.0"}});
    if(!preview&&res.status>=300&&res.status<400&&res.headers.has("location")){
      await res.body?.cancel();
      url=new URL(res.headers.get("location")!,url);
      continue;
    }
    if(!res.ok||!res.body)throw Error("Google Карты временно недоступны ("+res.status+").");
    const decoder=new TextDecoder();
    let text="",bytes=0;
    for await(const part of res.body){
      if((bytes+=part.length)>6000000)throw Error("Список слишком большой");
      text+=decoder.decode(part,{stream:true});
    }
    return text+decoder.decode();
  }
  throw Error(invalid);
}
async function googleList(input:string){
  const signal=AbortSignal.timeout(18000);
  const html=await readGoogle(new URL(input),signal);
  const path=html.startsWith("/maps/preview/entitylist/getlist?")?html:html.match(/href=["'](\/maps\/preview\/entitylist\/getlist\?[^"']+)["']/i)?.[1];
  if(!path)throw Error(invalid);
  const raw=await readGoogle(new URL(path.replaceAll("&amp;","&"),"https://www.google.com"),signal,true);
  const list=JSON.parse(raw.replace(/^\)\]\}'\s*/,""))[0];
  if(!Array.isArray(list?.[8]))throw Error("Google Карты не вернули места. Проверьте доступ к списку.");
  const items=[];
  for(const row of list[8]){
    const pos=row?.[1]?.[5],lat=pos?.[2],lng=pos?.[3];
    if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)continue;
    const name=String(row[2]||row[1][4]||lat+", "+lng).slice(0,200);
    const uri=lat+","+lng;
    items.push({name,lat,lng,uri,note:typeof row[3]==="string"?row[3].slice(0,1000):"",
      url:"https://www.google.com/maps/search/?api=1&query="+uri});
  }
  if(!items.length)throw Error("В списке нет доступных мест с координатами.");
  return {title:String(list[4]||"Google Карты").slice(0,120),items,skipped:list[8].length-items.length,limit:list[8].length>=500};
}
Deno.serve(async req=>{
  if(req.method==="OPTIONS")return new Response(null,{headers});
  // Match the project's public browser key, including projects with multiple named keys.
  const key=req.headers.get("apikey");
  const keys=Object.values(JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}"));
  if(!key||!keys.includes(key))return reply({error:"Недоступный ключ приложения"},401);
  const input=new URL(req.url).searchParams.get("u")||"";
  if(req.method!=="GET"||!URL.canParse(input)||input.length>4096||!allowed(new URL(input)))return reply({error:invalid},400);
  try{return reply(await googleList(input))}
  catch(e){return reply({error:e instanceof Error&&(e.message.startsWith("Google Карты ")||[invalid,"В списке нет доступных мест с координатами.","Список слишком большой"].includes(e.message))?e.message:"Google не вернул список. Попробуйте позже или загрузите файл Takeout."},422)}
});
