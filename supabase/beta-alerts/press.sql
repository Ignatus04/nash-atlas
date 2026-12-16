create table if not exists atlas_alerts.press_feeds (id text primary key,url text,domains text[],edition text);
create table if not exists atlas_alerts.locations (label text primary key,iso text);
create table if not exists atlas_alerts.press_state(id text primary key, checked timestamptz, success timestamptz, seen text[],items jsonb);
create or replace function atlas_alerts.scan_press(feed text) returns void language plpgsql security invoker set search_path=pg_catalog,atlas_alerts as $$
declare f press_feeds; body text; code int; entry text; title text; link text; host text; published timestamptz; kind text; countries text[]; hits jsonb:='[]'; seen text[]:='{}'; t timestamptz:=clock_timestamp();
begin
 select * into strict f from press_feeds where id=feed;
 perform set_config('http.curlopt_timeout_ms','9000',true);
 select status,content into code,body from atlas_alerts.http_get(f.url);
 if code<>200 or body not like '%<channel%' or length(body)>3000000 then raise exception 'bad response';end if;
 foreach entry in array string_to_array(body,'<item>') loop
   if strpos(entry,'</item>')=0 then continue;end if;
   host:=coalesce(f.edition,substring(entry from '<source url="https?://(?:www\.)?([a-zA-Z0-9.-]+)'));
   if host is null or not(host=any(f.domains)) then continue;end if;
   link:=replace(substring(entry from '<link>([^<]+)</link>'),'&amp;','&');
   if link is null or link!~'^https://[a-z0-9.-]+/' or (f.edition is null and link not like 'https://news.google.com/rss/articles/%') then continue;end if;
   begin published:=substring(entry from '<pubDate>([^<]+)')::timestamptz; exception when others then continue;end;
   if published is null or published not between t-interval '72 hours' and t then continue; end if;
   if not(host=any(seen)) then seen:=array_append(seen,host);end if;
   title:=lower(split_part(replace(replace(substring(entry from '<title>(.*?)</title>'),'<![CDATA[',''),']]>',''),' - ',1));
   if title is null or title ~ '(anniversary|years ago|last year|memorial|recalls|history of|simulation|exercise|drill|denies|false alarm|ceasefire talks|threatens|could |may |might |warning lifted|cancelled|court|trial|sentenced|arrested|movie|film|football|soccer|годовщин|учения|опроверг|отменил|фильм|años atrás|aniversario|\?)' then continue;end if;
   kind:=case
   when title ~ '(mandatory evacuation|evacuation order|ordered to evacuate|mass evacuation|обязательн.{1,6}эвакуац|массов.{1,6}эвакуац|эвакуацию объявили|évacuation obligatoire|evacuación obligatoria|evacuação obrigatória|evakuierungsbefehl|evacuazione obbligatoria)' then 'EVAC'
   when title ~ '(killed|kills|dead|injur|wound|fatal|casualt|deaths|hospitaliz|evacuat|погиб|ранен|пострадал|жертв|эваку|muert|fallecid|herid|mort|blessé|évacu|evacu|tote|verletzte|feriti)' then case
     when title ~ '(air ?strike|missile|drone attack|drone strike|shelling|artillery|bombard|ракетн|обстрел|авиаудар|атак.{1,10}дрон|ataque aéreo|frappe|luftangriff|raid aereo)' then 'STRIKE'
     when title ~ '(flood|landslide|mudslide|inundaci|inondation|наводнен|оползень|enchente|hochwasser|alluvione)' then 'FLOOD'
     when title ~ '(cyclone|typhoon|hurricane|tornado|ураган|тайфун|huracán|furacão|ouragan)' then 'STORM'
     when title ~ '(wildfire|forest fire|bushfire|лесн.{1,5}пожар|incendio forestal|feu de forêt|waldbrand)' then 'FIRE'
     when title ~ '(earthquake|землетрясен|terremoto|séisme|erdbeben)' then 'QUAKE'
     when title ~ '(cholera|ebola|anthrax|disease outbreak|вспышк.{1,15}(холер|инфекц)|épidémie|brote de|epidemia)' then 'HEALTH'
     when title ~ '(suicide bomb|terror attack|mass shooting|car bomb|теракт|attentat|atentado)' then 'ATTACK'
     end end;
   if kind is null then continue;end if;
   select array_agg(distinct iso) into countries from locations where strpos(' '||regexp_replace(title,'[^[:alnum:]]+',' ','g')||' ',' '||label||' ')>0;
   if coalesce(cardinality(countries),0)<>1 then continue;end if;
   hits:=hits||jsonb_build_array(jsonb_build_object('id',countries[1],'kind',kind,'at',published,'host',host,'url',link,'fingerprint',md5(regexp_replace(title,'[^[:alnum:]]','','g'))));
 end loop;
 insert into press_state values(feed,t,t,seen,hits) on conflict(id) do update set checked=t,success=t,seen=excluded.seen,items=hits;
exception when others then
 insert into press_state(id,checked) values(feed,t) on conflict(id) do update set checked=t;
end $$;
create or replace function atlas_alerts.publish_press() returns void language sql security invoker set search_path=pg_catalog,atlas_alerts as $$
 with live as (select s.* from press_state s join press_feeds using(id) where success>now()-interval '24 hours'),
 reports as (select distinct on(a->>'id',a->>'kind',a->>'host') a from live cross join lateral jsonb_array_elements(items) a where (a->>'at')::timestamptz>now()-interval '72 hours' order by a->>'id',a->>'kind',a->>'host',(a->>'at')::timestamptz desc),
 merged as (select a->>'id' iso,a->>'kind' topic,max((a->>'at')::timestamptz) dt,jsonb_agg(a order by (a->>'at')::timestamptz desc) links from reports group by 1,2)
 insert into public.beta_alerts(source,checked,refreshed,failed,items)
 select 'media',clock_timestamp(),(select max(success) from live),not exists(select from live),
 jsonb_build_array(jsonb_build_object('kind','COVERAGE','feeds',(select count(*) from live),'total',(select count(*) from press_feeds),'outlets',(select count(distinct domain) from live,unnest(seen) domain)))||
 coalesce(jsonb_agg(jsonb_build_object('kind',topic,'id',iso,'at',dt,'links',links) order by dt desc),'[]') from merged
 on conflict(source) do update set checked=excluded.checked,refreshed=excluded.refreshed,failed=excluded.failed,items=excluded.items
$$;
revoke all on function atlas_alerts.scan_press(text),atlas_alerts.publish_press() from public,anon,authenticated;
-- Start ten minutes before the 00:00 and 12:00 UTC client windows.
select cron.schedule('atlas-beta-press','50 11,23 * * *',$job$
  select atlas_alerts.scan_press(id) from atlas_alerts.press_feeds order by id;
  select atlas_alerts.publish_press();
$job$);
