create table if not exists atlas_alerts.press_feeds (id text primary key,url text,domains text[],edition text);
create table if not exists atlas_alerts.locations (label text primary key,iso text);
create table if not exists atlas_alerts.press_state(id text primary key, checked timestamptz, success timestamptz, seen text[],items jsonb);
-- Run world.py's output after this DDL and after the base catalog has loaded.
create table if not exists atlas_alerts.world_targets(
 iso text primary key check(iso ~ '^[A-Z]{2}$'), terms text not null
);
revoke all on atlas_alerts.world_targets from public,anon,authenticated;
alter table atlas_alerts.world_targets enable row level security;
drop policy if exists internal_targets on atlas_alerts.world_targets;
create policy internal_targets on atlas_alerts.world_targets for select to postgres using (true);
create or replace function atlas_alerts.install_world() returns void language sql security invoker set search_path=pg_catalog,atlas_alerts as $$
 insert into press_feeds(id,url,domains)
 select 'c'||iso,'https://news.google.com/rss/search?q='||
   atlas_alerts.urlencode('("'||replace(terms,'|','" OR "')||'") (killed OR dead OR injured OR wounded OR evacuation OR displaced OR outbreak) when:30d')||
   '&hl=en-US&gl=US&ceid=US:en',d.domains
 from world_targets cross join (select array_agg(distinct domain) domains from press_feeds,unnest(domains) domain where id like 'f%') d
 on conflict(id) do update set url=excluded.url,domains=excluded.domains;
 insert into press_feeds(id,url,domains)
 select 'm'||substr(id,2),replace(url,'when%3A3d','when%3A30d'),domains from press_feeds where id like 'f%' and edition is null
 on conflict(id) do update set url=excluded.url,domains=excluded.domains;
 insert into locations(label,iso)
 select distinct trim(regexp_replace(lower(phrase),'[^[:alnum:]]+',' ','g')),iso
 from world_targets,unnest(string_to_array(terms,'|')) phrase
 where phrase not in ('Georgia','Jordan','Chad','Turkey','Dominica','Guinea','Niger')
 on conflict(label) do nothing;
$$;
revoke all on function atlas_alerts.install_world() from public,anon,authenticated;
create or replace function atlas_alerts.scan_press(feed text) returns void language plpgsql security invoker set search_path=pg_catalog,atlas_alerts as $$
declare f press_feeds; body text; code int; entry text; title text; link text; host text; published timestamptz; kind text; countries text[]; norm text; hits jsonb:='[]'; seen text[]:='{}'; t timestamptz:=clock_timestamp();
begin
 select * into strict f from press_feeds where id=feed;
 perform set_config('http.curlopt_timeout_ms','9000',true);
 select status,content into code,body from atlas_alerts.http_get(f.url);
 if code<>200 or body is null or body not like '%<channel%' or length(body)>3000000 then raise exception 'bad response';end if;
 foreach entry in array string_to_array(body,'<item>') loop
   if strpos(entry,'</item>')=0 then continue;end if;
   host:=coalesce(f.edition,substring(entry from '<source url="https?://(?:www\.)?([a-zA-Z0-9.-]+)'));
   if host is null or not(host=any(f.domains)) then continue;end if;
   link:=replace(substring(entry from '<link>([^<]+)</link>'),'&amp;','&');
   if link is null or link!~'^https://[a-z0-9.-]+/' or (f.edition is null and link not like 'https://news.google.com/rss/articles/%') then continue;end if;
   begin published:=substring(entry from '<pubDate>([^<]+)')::timestamptz; exception when others then continue;end;
   if published is null or published not between t-interval '30 days' and t then continue; end if;
   if not(host=any(seen)) then seen:=array_append(seen,host);end if;
   title:=lower(split_part(replace(replace(substring(entry from '<title>(.*?)</title>'),'<![CDATA[',''),']]>',''),' - ',1));
   if title is null or title ~ '(anniversary|years ago|last year|memorial|recalls|history of|simulation|exercise|drill|denies|false alarm|death anniversary|death toll since|last month|decades ago|historic quake|mock attack|video game|ceasefire talks|threatens|could |may |might |warning lifted|cancelled|court|trial|sentenced|arrested|movie|film|football|soccer|годовщин|учения|опроверг|отменил|фильм|años atrás|aniversario|\?)' then continue;end if;
   kind:=case
   when title ~ '(mandatory evacuation|evacuation order|ordered to evacuate|mass evacuation|обязательн.{1,6}эвакуац|массов.{1,6}эвакуац|эвакуацию объявили|évacuation obligatoire|evacuación obligatoria|evacuação obrigatória|evakuierungsbefehl|evacuazione obbligatoria)' then 'EVAC'
   when title ~ '(killed|kills|dead|injur|wound|fatal|casualt|deaths|hospitaliz|evacuat|displaced|погиб|ранен|пострадал|жертв|эваку|muert|fallecid|herid|mort|blessé|évacu|evacu|tote|verletzte|feriti)' then case
     when title ~ '(air ?strike|missile|drone attack|drone strike|shelling|artillery|bombard|ракетн|обстрел|авиаудар|атак.{1,10}дрон|ataque aéreo|frappe|luftangriff|raid aereo)' then 'STRIKE'
     when title ~ '(flood|landslide|mudslide|inundaci|inondation|наводнен|оползень|enchente|hochwasser|alluvione)' then 'FLOOD'
     when title ~ '(cyclone|typhoon|hurricane|tornado|ураган|тайфун|huracán|furacão|ouragan)' then 'STORM'
     when title ~ '(wildfire|forest fire|bushfire|лесн.{1,5}пожар|incendio forestal|feu de forêt|waldbrand)' then 'FIRE'
     when title ~ '(earthquake|землетрясен|terremoto|séisme|erdbeben)' then 'QUAKE'
     when title ~ '(cholera|ebola|anthrax|disease outbreak|вспышк.{1,15}(холер|инфекц)|épidémie|brote de|epidemia)' then 'HEALTH'
     when title ~ '(suicide bomb|terror attack|mass shooting|car bomb|gunmen|armed attack|armed clashes|militant attack|massacre|clashes between|rebel attack|fighting in|боевые действия|нападение боевиков|теракт|attentat|atentado)' then 'ATTACK'
     end end;
   if kind is null then continue;end if;
   norm:=' '||regexp_replace(title,'[^[:alnum:]]+',' ','g')||' ';
   -- Keep compound names intact (South Sudan, Papua New Guinea, etc).
   with matches as materialized (select label,iso from locations where strpos(norm,' '||label||' ')>0)
   select array_agg(distinct m.iso) into countries from matches m where not exists(
     select from matches b where b.iso<>m.iso and strpos(' '||b.label||' ',' '||m.label||' ')>0);
   if feed like 'c%' and countries is distinct from array[substr(feed,2)] then continue;end if;
   if coalesce(cardinality(countries),0)<>1 then continue;end if;
   hits:=hits||jsonb_build_array(jsonb_build_object('id',countries[1],'kind',kind,'at',published,'host',host,'url',link,'fingerprint',md5(regexp_replace(title,'[^[:alnum:]]','','g'))));
 end loop;
 -- Preserve earlier reports when RSS rolls over. Keep the latest version per URL.
 select coalesce(jsonb_agg(a),'[]'::jsonb) into hits from (
  select distinct on (a->>'url') a from jsonb_array_elements(hits||coalesce((select items from press_state where id=feed),'[]')) a
  where (a->>'at')::timestamptz between t-interval '30 days' and t
  order by a->>'url',(a->>'at')::timestamptz desc
 ) retained;
 insert into press_state values(feed,t,t,seen,hits) on conflict(id) do update set checked=t,success=t,seen=excluded.seen,items=hits;
exception when others then
 insert into press_state(id,checked) values(feed,t) on conflict(id) do update set checked=t;
end $$;
create or replace function atlas_alerts.publish_press() returns void language sql security invoker set search_path=pg_catalog,atlas_alerts as $$
 with live as (select s.* from press_state s join press_feeds using(id) where success>now()-interval '16 hours'),
 reports as (select distinct on(a->>'url') a from press_state join press_feeds using(id) cross join lateral jsonb_array_elements(items) a where (a->>'at')::timestamptz between now()-interval '30 days' and now() order by a->>'url',(a->>'at')::timestamptz desc),
 merged as (select a->>'id' iso,a->>'kind' topic,max((a->>'at')::timestamptz) dt,jsonb_agg(a order by (a->>'at')::timestamptz desc) links from reports group by 1,2 having count(distinct a->>'host')>=2)
 insert into public.beta_alerts(source,checked,refreshed,failed,items)
 select 'media',clock_timestamp(),(select max(success) from live),not exists(select from live),
 jsonb_build_array(jsonb_build_object('kind','COVERAGE','feeds',(select count(*) from live where id like 'f%'),'total',(select count(*) from press_feeds where id like 'f%'),'outlets',(select count(distinct domain) from live,unnest(seen) domain),
 'searched',(select count(*) from live where id like 'c%'),'targets',(select count(*) from world_targets)))||
 coalesce(jsonb_agg(jsonb_build_object('kind',topic,'id',iso,'at',dt,'links',links) order by dt desc),'[]') from merged
 on conflict(source) do update set checked=excluded.checked,refreshed=excluded.refreshed,failed=excluded.failed,items=excluded.items
$$;
revoke all on function atlas_alerts.scan_press(text),atlas_alerts.publish_press() from public,anon,authenticated;
-- Start ten minutes before the 00:00 and 12:00 UTC client windows.
select cron.schedule('atlas-beta-press','50 11,23 * * *',$job$
  select atlas_alerts.scan_press(id) from atlas_alerts.press_feeds where id like 'f%' order by id;
  select atlas_alerts.publish_press();
$job$);

-- Stagger searches over two hours before each edition. New installs also start immediately.
create or replace function atlas_alerts.world_batch() returns void language plpgsql security invoker set search_path=pg_catalog,atlas_alerts as $$
declare feed text; did_work boolean:=false;
begin
 if not pg_try_advisory_xact_lock(hashtext('atlas_alerts.world_batch')) then return;end if;
 for feed in select f.id from press_feeds f left join press_state s using(id)
   where f.id ~ '^[cm]' and (s.checked is null or
     s.checked<date_bin(interval '12 hours',now(),timestamptz '2026-01-01 10:00+00') or
     ((s.success is null or s.success<s.checked) and s.checked<now()-interval '30 minutes'
      and now()-date_bin(interval '12 hours',now(),timestamptz '2026-01-01 10:00+00')<interval '100 minutes'))
   order by s.checked nulls first,md5(f.id) limit 6 loop
   perform scan_press(feed);
   did_work:=true;
 end loop;
 if did_work then perform publish_press();end if;
end $$;
revoke all on function atlas_alerts.world_batch() from public,anon,authenticated;
select cron.schedule('atlas-beta-world','* * * * *',$job$select atlas_alerts.world_batch()$job$);
