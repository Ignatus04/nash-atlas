import postgres from "npm:postgres@3.4.5";
import {catalogs,entries,preview,trustedPage} from "./metadata.mjs";
const db=postgres(Deno.env.get("SUPABASE_DB_URL")!,{max:1,prepare:false,idle_timeout:5});
type Article={host:string,url:string,original:string};
async function read(host:string,url:string,limit:number){
  const signal=AbortSignal.timeout(4200);
  for(let n=0;n<3&&trustedPage(host,url);n++){
    const response=await fetch(url,{signal,redirect:"manual",headers:{Accept:"text/html, application/xml, text/xml"}});
    if(response.status>=300&&response.status<400){
      await response.body?.cancel();
      const location=response.headers.get("location");
      if(!location)return;
      url=new URL(location,url).href;
      continue;
    }
    if(!response.ok||!response.body||!/html|xml/i.test(response.headers.get("content-type")||"")){
      await response.body?.cancel();return;
    }
    const reader=response.body.getReader(),decoder=new TextDecoder();
    let result="",left=limit;
    try{
      while(left>0){
        const {value,done}=await reader.read();
        if(done)break;
        const chunk=decoder.decode(value.subarray(0,left),{stream:true});
        result+=chunk;left-=value.length;
        if(limit<500000&&/<\/head\s*>/i.test(result))break;
      }
    }finally{await reader.cancel().catch(()=>{});}
    return {result,url};
  }
}
async function batches<T>(items:T[],work:(item:T)=>Promise<void>){
  for(let i=0;i<items.length;i+=5)await Promise.all(items.slice(i,i+5).map(work));
}
async function run(){
  const pending=await db<Article[]>`
    select distinct a->>'host' host,a->>'url' url,a->>'url' original
    from atlas_alerts.press_state s join atlas_alerts.press_feeds f using(id)
    cross join lateral jsonb_array_elements(s.items) a
    left join atlas_alerts.press_covers c on c.url=a->>'url'
    where not a?'photo' and (a->>'at')::timestamptz between now()-interval '30 days' and now()
      and (c.url is null or (c.photo is null and c.checked<now()-interval '10 hours'))`;
  const hosts=Object.keys(catalogs).filter(h=>pending.some(p=>p.host===h&&p.url.startsWith("https://news.google.com/")));
  const originals=pending.filter(p=>trustedPage(p.host,p.url));
  let catalogsRead=0;
  await batches(hosts,async host=>{
    const data=await read(host,catalogs[host],1800000).catch(()=>null);
    if(!data)return;
    const index=entries(host,data.result);
    if(!index.length)return;
    catalogsRead++;
    // A publisher, matching headline fingerprint and close publication date are all required.
    const found=await db<Article[]>`
      with pages as (
        select url, to_timestamp(at/1000.) dt,
          md5(regexp_replace(lower(split_part(title,' - ',1)),'[^[:alnum:]]','','g')) fp
        from jsonb_to_recordset(${db.json(index)}::jsonb) as page(url text,title text,at bigint)
      )
      select distinct ${host}::text host,p.url,a->>'url' original
      from atlas_alerts.press_state s cross join lateral jsonb_array_elements(s.items) a
      join pages p on a->>'fingerprint'=p.fp
      where a->>'host'=${host} and a->>'url' like 'https://news.google.com/rss/articles/%'
        and abs(extract(epoch from ((a->>'at')::timestamptz-p.dt)))<86400`;
    for(const row of found)if(pending.some(p=>p.url===row.original))originals.push(row);
  });
  const targets=[...new Set(originals.map(x=>x.url))].slice(0,12);
  let count=0;
  await batches(targets,async url=>{
    const host=originals.find(x=>x.url===url)!.host;
    const page=await read(host,url,256000).catch(()=>null);
    const photo=page&&preview(host,page.url,page.result);
    for(const row of originals.filter(x=>x.url===url)){
      await db`insert into atlas_alerts.press_covers(url,article,photo) values(${row.original},${photo?page!.url:null},${photo||null})
        on conflict(url) do update set checked=now(),article=excluded.article,photo=excluded.photo`;
      if(photo)count++;
    }
  });
  await db`delete from atlas_alerts.press_covers where checked<now()-interval '32 days'`;
  if(count)await db`select atlas_alerts.publish_press()`;
  return {catalogsRead,pages:targets.length,added:count};
}
Deno.serve(async req=>{
  if(req.method!=="POST"||Number(req.headers.get("content-length")||1e6)>150)return new Response(null,{status:403});
  const body=await req.json().catch(()=>null);
  if(typeof body?.token!=="string"||!/^[-a-f0-9]{36}$/.test(body.token))return new Response(null,{status:403});
  const [ok]=await db`select 1 from atlas_alerts.cover_config where singleton and token::text=${body.token}`;
  if(!ok)return new Response(null,{status:403});
  try{return Response.json(await run());}
  catch(e){console.error("Publisher metadata:",e instanceof Error?e.name:"failed");return new Response(null,{status:502});}
});
