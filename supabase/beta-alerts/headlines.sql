-- Run after press.sql and deploy beta-news-ru. Only the authenticated job may request translations.
create or replace function atlas_alerts.translate_press() returns jsonb
language plpgsql security invoker set search_path=pg_catalog,atlas_alerts as $$
declare response atlas_alerts.http_response;
begin
 if not pg_try_advisory_xact_lock(hashtext('atlas_alerts.translate_press')) then return '{"busy":true}';end if;
 perform atlas_alerts.http_set_curlopt('CURLOPT_TIMEOUT_MS','29000');
 select * into response from atlas_alerts.http_post(
   'https://hvqdjcpbevwuaymdrpye.supabase.co/functions/v1/beta-news-ru',
   (select jsonb_build_object('token',token)::text from cover_config where singleton),'application/json');
 if response.status<>200 then raise exception 'Headline HTTP %',response.status;end if;
 if response.content::jsonb?'error' then raise warning 'Translation failure %',response.content::jsonb->>'error';end if;
 return response.content::jsonb;
end $$;
revoke all on function atlas_alerts.translate_press() from public,anon,authenticated;
-- Process small batches towards the end of each twelve-hour collection window.
select cron.schedule('atlas-beta-headlines','32,36,40,44,48,52,54,56,58 11,23 * * *',$job$select atlas_alerts.translate_press()$job$);
