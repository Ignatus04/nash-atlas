-- Private enrichment cache. Run before press.sql. No API / user privileges.
create table if not exists atlas_alerts.cover_config (
 singleton boolean primary key default true check(singleton),
 token uuid not null default gen_random_uuid()
);
insert into atlas_alerts.cover_config(singleton) values(true) on conflict do nothing;
create table if not exists atlas_alerts.press_covers (
 url text primary key, checked timestamptz not null default now(), article text, photo text,
 check ((photo is null)=(article is null))
);
revoke all on atlas_alerts.cover_config, atlas_alerts.press_covers from public,anon,authenticated;
alter table atlas_alerts.cover_config enable row level security;
alter table atlas_alerts.press_covers enable row level security;
drop policy if exists internal_config on atlas_alerts.cover_config;
create policy internal_config on atlas_alerts.cover_config for select to postgres using (true);
drop policy if exists internal_covers on atlas_alerts.press_covers;
create policy internal_covers on atlas_alerts.press_covers for all to postgres using (true) with check (true);
create or replace function atlas_alerts.load_covers() returns jsonb
language plpgsql security invoker set search_path=pg_catalog,atlas_alerts as $$
declare response atlas_alerts.http_response;
begin
 if not pg_try_advisory_xact_lock(hashtext('atlas_alerts.covers')) then return '{"busy":true}';end if;
 perform set_config('http.curlopt_timeout_ms','25000',true);
 select * into response from atlas_alerts.http_post(
   'https://hvqdjcpbevwuaymdrpye.supabase.co/functions/v1/beta-news-covers',
   (select jsonb_build_object('token',token)::text from cover_config where singleton),'application/json');
 if response.status<>200 then raise exception 'Cover refresh HTTP %',response.status;end if;
 return response.content::jsonb;
end $$;
revoke all on function atlas_alerts.load_covers() from public,anon,authenticated;
-- Independent from the text feed so a slow publisher cannot delay publication.
select cron.schedule('atlas-beta-covers','45,55 11,23 * * *',$job$select atlas_alerts.load_covers()$job$);
