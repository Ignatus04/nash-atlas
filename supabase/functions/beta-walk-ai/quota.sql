-- Only the beta function's service role can consume the shared daily allowance.
create table public.beta_walk_budget (
  day date primary key,
  used integer not null,
  last_call timestamptz not null
);
alter table public.beta_walk_budget enable row level security;
revoke all on public.beta_walk_budget from public, anon, authenticated;
grant select,insert,update on public.beta_walk_budget to service_role;
create function public.take_beta_walk_slot() returns boolean language plpgsql
security invoker set search_path = '' as $$
begin
  insert into public.beta_walk_budget as budget values ((now() at time zone 'UTC')::date,1,now())
  on conflict (day) do update set used=budget.used+1,last_call=now()
  where budget.used<100 and budget.last_call<now()-interval '2 seconds';
  return found;
end;
$$;
revoke all on function public.take_beta_walk_slot() from public, anon, authenticated;
grant execute on function public.take_beta_walk_slot() to service_role;
