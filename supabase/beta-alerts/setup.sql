create extension if not exists pg_cron;
create schema if not exists atlas_alerts;
revoke all on schema atlas_alerts from public,anon,authenticated;
create extension if not exists http with schema atlas_alerts;
create table if not exists atlas_alerts.ca_baseline(iso text primary key,level int);
create table if not exists public.beta_alerts(
 source text primary key, checked timestamptz not null, refreshed timestamptz,
 generated timestamptz, items jsonb not null default '[]', failed boolean not null
);
alter table public.beta_alerts enable row level security;
revoke all on public.beta_alerts from public,anon,authenticated;
grant select on public.beta_alerts to anon,authenticated;
drop policy if exists alert_read on public.beta_alerts;
create policy alert_read on public.beta_alerts for select to anon,authenticated using(true);
create or replace function atlas_alerts.refresh_feed(src text) returns void
language plpgsql security invoker set search_path=pg_catalog,atlas_alerts set timezone='UTC'
as $$
declare uri text; payload jsonb; result jsonb; gen timestamptz; t timestamptz:=now(); code int;
begin
 if src not in ('gdacs','usgs','ca') then raise exception 'unknown source';end if;
 if not pg_try_advisory_xact_lock(hashtext('atlas_alerts.'||src)) then return;end if;
 begin
 perform set_config('http.curlopt_timeout_ms','16000',true);
 uri:=case src when 'gdacs' then 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?fromdate='||(current_date-7)||'&todate='||current_date||'&alertlevel=Red%3BOrange'
 when 'usgs' then 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_week.geojson'
 else 'https://data.international.gc.ca/travel-voyage/index-alpha-eng.json' end;
 select status,content::jsonb into code,payload from atlas_alerts.http_get(uri);
 if code is distinct from 200 then raise exception 'unavailable';end if;
 if src='ca' then
   gen:=to_timestamp((payload#>>'{metadata,generated,timestamp}')::bigint);
   if gen is null or gen>t+interval '1 hour' or (select count(*) from jsonb_each(payload->'data') where value->>'advisory-state' in ('0','1','2','3'))<160 then raise exception 'bad data';end if;
   -- Keep the last published nationwide warning until the source changes it.
   insert into public.beta_alerts(source,checked,refreshed,generated,items,failed)
   select 'ongoing',t,t,gen,coalesce(jsonb_agg(jsonb_build_object('kind','CA','id',key,'slug',value#>>'{eng,url-slug}','at',to_timestamp((value#>>'{date-published,timestamp}')::bigint))),'[]'::jsonb),false
   from jsonb_each(payload->'data') where value->>'advisory-state'='3' and key~'^[A-Z]{2}$' and value#>>'{eng,url-slug}' ~ '^[a-z0-9-]+$'
   on conflict(source) do update set checked=t,refreshed=t,generated=gen,items=excluded.items,failed=false where beta_alerts.generated<=gen;
   with live as (select key iso,value v,to_timestamp((value#>>'{date-published,timestamp}')::bigint) published from jsonb_each(payload->'data') where value->>'advisory-state'='3' and key~'^[A-Z]{2}$' and value#>>'{eng,url-slug}' ~ '^[a-z0-9-]+$'),
   changes as (select jsonb_build_object('id',iso,'kind','CA','at',published,'slug',v#>>'{eng,url-slug}') a from live join ca_baseline using(iso) where level<3 and published between t-interval '72 hours' and t
   union select a from public.beta_alerts b cross join lateral jsonb_array_elements(b.items) a join live on live.iso=a->>'id' where b.source='ca' and (a->>'at')::timestamptz>t-interval '72 hours')
   select jsonb_agg(a) into result from changes;
   insert into ca_baseline select key,(value->>'advisory-state')::int from jsonb_each(payload->'data') where value->>'advisory-state' in ('0','1','2','3') on conflict(iso) do update set level=excluded.level;
 else
   if jsonb_typeof(payload->'features') is distinct from 'array' or payload->>'type' is distinct from 'FeatureCollection' then raise exception 'bad data';end if;
   if src='usgs' then
     gen:=to_timestamp((payload#>>'{metadata,generated}')::bigint/1000.);
     if gen is null or gen>t+interval '1 hour' then raise exception 'bad date';end if;
   end if;
   with raw as (select x->'properties' p,x->>'id' uid,x#>'{geometry,coordinates}' coords from jsonb_array_elements(payload->'features') x where x#>>'{geometry,type}'='Point'),
   candidates as (select coords,
    case when src='usgs' then uid else p->>'eventid' end id,
    case when src='usgs' then 'EQ' else p->>'eventtype' end kind,
    lower(case when src='usgs' then p->>'alert' else coalesce(p->>'episodealertlevel',p->>'alertlevel') end) lvl,
    case when src='usgs' then to_timestamp((p->>'time')::bigint/1000.) else (p->>'datemodified')::timestamptz end dt
    from raw where (src='usgs' and uid~'^[a-zA-Z0-9_-]+$' and p->>'type'='earthquake')
    or (src='gdacs' and p->>'iscurrent'='true' and p->>'eventid'~'^[0-9]+$' and p->>'eventtype' in ('EQ','TC','WF','FL','VO','TS') and (p->>'todate')::timestamptz>t-interval '72 hours' and (p->>'fromdate')::timestamptz<=t))
    select jsonb_agg(jsonb_build_object('id',id,'kind',kind,'level',lvl,'at',dt,'lng',coords->0,'lat',coords->1)) into result
    from candidates where lvl in ('red','orange') and dt between t-interval '72 hours' and t and (coords->>0)::float between -180 and 180 and (coords->>1)::float between -90 and 90;
 end if;
 insert into public.beta_alerts values(src,t,t,gen,coalesce(result,'[]'::jsonb),false) on conflict(source) do update set checked=t,refreshed=t,generated=gen,items=excluded.items,failed=false;
 exception when others then
   raise warning 'alert source % failed (%)',src,sqlstate;
   insert into public.beta_alerts(source,checked,failed) values(src,t,true) on conflict(source) do update set checked=t,failed=true;
 end;
end $$;
revoke all on function atlas_alerts.refresh_feed(text) from public,anon,authenticated;
select cron.schedule('atlas-beta-important','0 0,12 * * *',$job$select atlas_alerts.refresh_feed(src) from unnest(array['gdacs','usgs','ca']) src$job$);
