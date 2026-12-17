create extension if not exists pg_cron;
create schema if not exists atlas_alerts;
revoke all on schema atlas_alerts from public,anon,authenticated;
create extension if not exists http with schema atlas_alerts;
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
 if src not in ('gdacs','usgs') then raise exception 'unknown source';end if;
 if not pg_try_advisory_xact_lock(hashtext('atlas_alerts.'||src)) then return;end if;
 begin
 -- Set the option on pgsql-http itself. The cron connection is per run.
 perform atlas_alerts.http_set_curlopt('CURLOPT_TIMEOUT_MS','18000');
 uri:=case src when 'gdacs' then 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?fromdate='||(current_date-30)||'&todate='||current_date||'&alertlevel=Red%3BOrange'
 else 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_month.geojson' end;
 select status,content::jsonb into code,payload from atlas_alerts.http_get(uri);
 if code is distinct from 200 then raise exception 'unavailable';end if;
   if jsonb_typeof(payload->'features') is distinct from 'array' or payload->>'type' is distinct from 'FeatureCollection' then raise exception 'bad data';end if;
   if src='usgs' then
     gen:=to_timestamp((payload#>>'{metadata,generated}')::bigint/1000.);
     if gen is null or gen>t+interval '1 hour' then raise exception 'bad date';end if;
   end if;
   with raw as (select x->'properties' p,x->>'id' uid,x#>'{geometry,coordinates}' coords from jsonb_array_elements(payload->'features') x where x#>>'{geometry,type}'='Point'),
   candidates as (select coords,src='usgs' or (p->>'iscurrent'='true' and (p->>'todate')::timestamptz>t-interval '72 hours') active,
    case when src='usgs' then uid else p->>'eventid' end id,
    case when src='usgs' then 'EQ' else p->>'eventtype' end kind,
    lower(case when src='usgs' then p->>'alert' else coalesce(p->>'episodealertlevel',p->>'alertlevel') end) lvl,
    case when src='usgs' then to_timestamp((p->>'time')::bigint/1000.) else (p->>'datemodified')::timestamptz end dt
    from raw where (src='usgs' and uid~'^[a-zA-Z0-9_-]+$' and p->>'type'='earthquake')
    or (src='gdacs' and p->>'eventid'~'^[0-9]+$' and p->>'eventtype' in ('EQ','TC','WF','FL','VO','TS') and coalesce((p->>'todate')::timestamptz,(p->>'fromdate')::timestamptz)>t-interval '30 days' and (p->>'fromdate')::timestamptz<=t))
    select jsonb_agg(jsonb_build_object('id',id,'active',coalesce(active,false),'kind',kind,'level',lvl,'at',dt,'lng',coords->0,'lat',coords->1)) into result
    from candidates where lvl in ('red','orange') and dt between t-interval '30 days' and t and (coords->>0)::float between -180 and 180 and (coords->>1)::float between -90 and 90;
 insert into public.beta_alerts values(src,t,t,gen,coalesce(result,'[]'::jsonb),false) on conflict(source) do update set checked=t,refreshed=t,generated=gen,items=excluded.items,failed=false;
 exception when others then
   raise warning 'alert source % failed (%, HTTP %, % ms)',src,sqlstate,code,round(extract(epoch from clock_timestamp()-t)*1000);
   insert into public.beta_alerts(source,checked,failed) values(src,t,true) on conflict(source) do update set checked=t,failed=true;
 end;
end $$;
revoke all on function atlas_alerts.refresh_feed(text) from public,anon,authenticated;
select cron.schedule('atlas-beta-important','0 0,12 * * *',$job$select atlas_alerts.refresh_feed(src) from unnest(array['gdacs','usgs']) src$job$);
-- Catch failed sources and missed runs without refetching healthy sources.
select cron.schedule('atlas-beta-important-retry','10,30,55 0,12 * * *',$job$
 select atlas_alerts.refresh_feed(src)
 from unnest(array['gdacs','usgs']) src
 where not exists (
   select 1 from public.beta_alerts b where b.source=src and not b.failed
   and b.refreshed>=date_bin(interval '12 hours',now(),timestamptz '2026-01-01 00:00+00')
 )
$job$);
