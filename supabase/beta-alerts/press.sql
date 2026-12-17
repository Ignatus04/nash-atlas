-- Run covers.sql first to set up the private publisher metadata cache.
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
 -- Publisher feeds can provide preview images linked to an individual article.
 insert into press_feeds(id,url,domains,edition)
 select 'r_'||h,u,array[h],h from (values
   ('theguardian.com','https://www.theguardian.com/world/rss'),
   ('france24.com','https://www.france24.com/en/rss'),
   ('irrawaddy.com','https://www.irrawaddy.com/feed'),
   ('dawn.com','https://www.dawn.com/feeds/home'),
   ('news.sky.com','https://feeds.skynews.com/feeds/rss/world.xml'),
   ('abc.net.au','https://www.abc.net.au/news/feed/51120/rss.xml'),
   ('scmp.com','https://www.scmp.com/rss/91/feed'),
   ('indianexpress.com','https://indianexpress.com/section/world/feed/'),
   ('rappler.com','https://www.rappler.com/feed/')
 ) direct(h,u) on conflict(id) do update set url=excluded.url,domains=excluded.domains,edition=excluded.edition;
 insert into press_feeds(id,url,domains)
 select 'c'||iso,'https://news.google.com/rss/search?q='||
   atlas_alerts.urlencode('("'||replace(terms,'|','" OR "')||'") (flood OR earthquake OR cyclone OR wildfire OR evacuation OR outbreak OR airstrike OR shelling OR clashes OR attack OR landslide) when:30d')||
   '&hl=en-US&gl=US&ceid=US:en',d.domains
 from world_targets cross join (select array_agg(distinct domain) domains from press_feeds,unnest(domains) domain where id ~ '^[fr]') d
 on conflict(id) do update set url=excluded.url,domains=excluded.domains;
 insert into press_feeds(id,url,domains)
 select 'm'||substr(id,2),replace(url,'when%3A3d','when%3A30d'),domains from press_feeds where id ~ '^[fr]' and edition is null
 on conflict(id) do update set url=excluded.url,domains=excluded.domains;
 insert into locations(label,iso)
 select distinct trim(regexp_replace(lower(phrase),'[^[:alnum:]]+',' ','g')),iso
 from world_targets,unnest(string_to_array(terms,'|')) phrase
 where phrase not in ('Georgia','Jordan','Chad','Turkey','Dominica','Guinea','Niger')
 on conflict(label) do nothing;
$$;
revoke all on function atlas_alerts.install_world() from public,anon,authenticated;
-- Never expose translator credentials or pending input to the browser.
create table if not exists atlas_alerts.press_ru(
 fingerprint text primary key, headline text check(length(headline) between 6 and 430),
 checked timestamptz not null default now(), attempts int not null default 0
);
revoke all on atlas_alerts.press_ru from public,anon,authenticated;
alter table atlas_alerts.press_ru enable row level security;
drop policy if exists internal_ru on atlas_alerts.press_ru;
create policy internal_ru on atlas_alerts.press_ru for all to postgres using(true) with check(true);
create or replace function atlas_alerts.scan_press(feed text) returns void language plpgsql security invoker set search_path=pg_catalog,atlas_alerts as $$
declare f press_feeds; body text; code int; entry text; original text; title text; link text; photo text; host text; published timestamptz; kind text; countries text[]; norm text; hits jsonb:='[]'; seen text[]:='{}'; t timestamptz:=clock_timestamp();
begin
 select * into strict f from press_feeds where id=feed;
 perform set_config('http.curlopt_timeout_ms','9000',true);
 select status,content into code,body from atlas_alerts.http_get(f.url);
 if code<>200 or body is null or body not like '%<channel%' or length(body)>3000000 then raise exception 'bad response';end if;
 foreach entry in array regexp_split_to_array(body,'<item(?:[[:space:]][^>]*)?>') loop
   if strpos(entry,'</item>')=0 then continue;end if;
   host:=coalesce(f.edition,substring(entry from '<source url="https?://(?:www\.)?([a-zA-Z0-9.-]+)'));
   if host is null or not(host=any(f.domains)) then continue;end if;
   link:=replace(substring(entry from '<link>([^<]+)</link>'),'&amp;','&');
   if link is null or link!~'^https://[a-z0-9.-]+/' or (f.edition is null and link not like 'https://news.google.com/rss/articles/%') then continue;end if;
   photo:=null;
   if f.edition is not null then
     if replace(substring(link from '^https://(?:www\.)?([^/]+)/'),'www.','')<>f.edition
        and not(f.edition='bbc.com' and link like 'https://www.bbc.co.uk/%') then continue;end if;
     photo:=replace(substring(split_part(entry,'</item>',1) from '<media:(?:thumbnail|content)[^>]*[[:space:]]url="(https://[^"<>[:space:]]+)"'),'&amp;','&');
     if photo is null then
       photo:=replace(substring(entry from '<enclosure[^>]*url="(https://[^"<>[:space:]]+)"[^>]*type="image/'),'&amp;','&');
     end if;
     if length(photo)>1600 or photo!~'^https://(ichef\.bbci\.co\.uk|i\.guim\.co\.uk|s\.france24\.com|www\.irrawaddy\.com|i\.dawn\.com|news\.sky\.com|e3\.365dm\.com|www\.abc\.net\.au|live-production\.wc\.abc-cdn\.net\.au|cdn\.i-scmp\.com|images\.indianexpress\.com|www\.rappler\.com|nypost\.com|www\.aljazeera\.com)/' then photo:=null;end if;
   end if;
   begin published:=substring(entry from '<pubDate>([^<]+)')::timestamptz; exception when others then continue;end;
   if published is null or published not between t-interval '30 days' and t then continue; end if;
   if not(host=any(seen)) then seen:=array_append(seen,host);end if;
   original:=replace(replace(substring(entry from '<title>(.*?)</title>'),'<![CDATA[',''),']]>','');
   if f.edition is null then original:=regexp_replace(original,' - [^-]+$','');end if;
   original:=trim(regexp_replace(replace(replace(replace(replace(replace(original,'&amp;','&'),'&quot;','"'),'&#39;',chr(39)),'&apos;',chr(39)),'&#x27;',chr(39)),'[[:space:]]+',' ','g'));
   if length(original) not between 6 and 360 or original ~ '[<>]' then continue;end if;
   title:=lower(original);
   if title is null or title ~ '(anniversary|years ago|last year|memorial|recalls|history of|simulation|exercise|drill|denies|false alarm|death anniversary|death toll since|last month|decades ago|historic quake|mock attack|video game|ceasefire talks|threatens|could |may |might |warning lifted|cancelled|court|trial|sentenced|arrested|movie|film|football|soccer|годовщин|учения|опроверг|отменил|фильм|años atrás|aniversario|\?)' then continue;end if;
   kind:=case
   when title ~ '(major flooding|flash floods? (sweep|hit|strand)|devastating floods|catastrophic flood|затопило.{1,24}(домов|сёл)|inundaciones graves|inondations dévastatrices)' then 'FLOOD'
   when title ~ '(declares? (a |an )?(cholera|ebola|marburg) outbreak|вспышк.{1,12}(эбол|холер)|épidémie de choléra)' then 'HEALTH'
   when title ~ '(mandatory evacuation|evacuation order|ordered to evacuate|mass evacuation|обязательн.{1,6}эвакуац|массов.{1,6}эвакуац|эвакуацию объявили|évacuation obligatoire|evacuación obligatoria|evacuação obrigatória|evakuierungsbefehl|evacuazione obbligatoria)' then 'EVAC'
   when title ~ '(killed|kills|dead|die in|missing after|injur|wound|fatal|casualt|deaths|hospitaliz|evacuat|displaced|погиб|ранен|пострадал|жертв|эваку|muert|fallecid|herid|tuer|tués|morts?|blessé|évacu|evacu|tote|verletzte|feriti)' then case
     when title ~ '(air ?strike|air raid|missile|drone attack|drone strike|shelling|воздушн.{1,5}удар|bombardeo|bombardement|artillery|bombard|ракетн|обстрел|авиаудар|атак.{1,10}дрон|ataque aéreo|frappe|luftangriff|raid aereo)' then 'STRIKE'
     when title ~ '(flood|landslide|mudslide|inundaci|inondation|наводнен|оползень|enchente|hochwasser|alluvione)' then 'FLOOD'
     when title ~ '(severe storm|tropical storm|cyclone|typhoon|hurricane|tornado|ураган|тайфун|huracán|furacão|ouragan)' then 'STORM'
     when title ~ '(wildfire|forest fire|bushfire|лесн.{1,5}пожар|incendio forestal|feu de forêt|waldbrand)' then 'FIRE'
     when title ~ '(earthquake|землетрясен|terremoto|séisme|erdbeben)' then 'QUAKE'
     when title ~ '(cholera|ebola|anthrax|disease outbreak|вспышк.{1,15}(холер|инфекц)|épidémie|brote de|epidemia)' then 'HEALTH'
     when title ~ '(suicide bomb|terror attack|mass shooting|car bomb|suicide attack|bomb blast|armed group|insurgents|militants|rebel fighters|attaque armée|ataque armado|enfrentamientos|affrontements|столкновен.{1,8}боевик|gunmen|armed attack|armed clashes|militant attack|massacre|clashes between|rebel attack|fighting in|боевые действия|нападение боевиков|теракт|attentat|atentado)' then 'ATTACK'
     end end;
   if kind is null then continue;end if;
   norm:=' '||regexp_replace(title,'[^[:alnum:]]+',' ','g')||' ';
   -- Keep compound names intact (South Sudan, Papua New Guinea, etc).
   with matches as materialized (select label,iso from locations where strpos(norm,' '||label||' ')>0)
   select array_agg(distinct m.iso) into countries from matches m where not exists(
     select from matches b where b.iso<>m.iso and strpos(' '||b.label||' ',' '||m.label||' ')>0);
   if cardinality(countries)>1 then
     -- When several countries occur, accept a single explicit place of impact.
     select array_agg(distinct iso) into countries from locations where iso=any(countries)
       and (strpos(norm,' in '||label||' ')>0 or strpos(norm,' в '||label||' ')>0
         or strpos(norm,' en '||label||' ')>0 or strpos(norm,' au '||label||' ')>0)
       and norm !~ '( in (response|retaliation) | based in | based en )';
   end if;
   if feed like 'c%' and countries is distinct from array[substr(feed,2)] then continue;end if;
   if coalesce(cardinality(countries),0)<>1 then continue;end if;
   hits:=hits||jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('original',original,'photo',photo,'id',countries[1],'kind',kind,'at',published,'host',host,'url',link,'fingerprint',md5(regexp_replace(title,'[^[:alnum:]]','','g')))));
 end loop;
 -- Preserve earlier reports when RSS rolls over. Keep the latest version per URL.
 select coalesce(jsonb_agg(a),'[]'::jsonb) into hits from (
  select distinct on (a->>'url') a from jsonb_array_elements(hits||coalesce((select items from press_state where id=feed),'[]')) a
  where (a->>'at')::timestamptz between t-interval '30 days' and t
  order by a->>'url',(a ? 'original') desc,(a ? 'photo') desc,(a->>'at')::timestamptz desc
 ) retained;
 insert into press_state values(feed,t,t,seen,hits) on conflict(id) do update set checked=t,success=t,seen=excluded.seen,items=hits;
exception when others then
 insert into press_state(id,checked) values(feed,t) on conflict(id) do update set checked=t;
end $$;
create or replace function atlas_alerts.publish_press() returns void language sql security invoker set search_path=pg_catalog,atlas_alerts as $$
 with live as (select s.* from press_state s join press_feeds using(id) where success>now()-interval '16 hours'),
 raw_reports as (select distinct on(a->>'url') a from press_state join press_feeds using(id) cross join lateral jsonb_array_elements(items) a where (a->>'at')::timestamptz between now()-interval '30 days' and now() order by a->>'url',(a ? 'original') desc,(a ? 'photo') desc,(a->>'at')::timestamptz desc),
 enriched as (
   select case when c.photo is not null then a||jsonb_build_object('photo',c.photo,'url',c.article) else a end a
   from raw_reports left join press_covers c on c.url=a->>'url' and not a?'photo'
 ),
 reports as (select distinct on(a->>'url') a from enriched order by a->>'url',(a ? 'original') desc,(a ? 'photo') desc,(a->>'at')::timestamptz desc),
 merged as (select a->>'id' iso,a->>'kind' topic,max((a->>'at')::timestamptz) dt,jsonb_agg(
    case when tr.headline is not null then a||jsonb_build_object('ru',tr.headline) else a end
    order by (a->>'at')::timestamptz desc,a->>'url') links
  from reports left join press_ru tr on tr.fingerprint=a->>'fingerprint' group by 1,2)
 insert into public.beta_alerts(source,checked,refreshed,failed,items)
 select 'media',clock_timestamp(),(select max(success) from live),not exists(select from live),
 jsonb_build_array(jsonb_build_object('kind','COVERAGE','feeds',(select count(*) from live where id ~ '^[fr]'),'total',(select count(*) from press_feeds where id ~ '^[fr]'),'outlets',(select count(distinct domain) from live,unnest(seen) domain),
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
   where f.id ~ '^[cmr]' and (s.checked is null or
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
