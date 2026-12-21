\set ON_ERROR_STOP on
\i supabase/migrations/019_epargne_notification.sql
create temp table attendu as select 0::numeric v;
grant all on attendu to authenticated;
set role authenticated;
select set_config('request.jwt.claims', '{"email":"pilardarthur@gmail.com"}', false);
update attendu set v = (public.budget_resume()->>'epargne')::numeric;
reset role;
do $$ begin
  assert public._budget_epargne() = (select v from attendu), public._budget_epargne() || ' vs ' || (select v from attendu);
  update public.rappels set actif = true, dernier_envoi = null where systeme = 'compte';
  perform public.rappels_tick('2026-12-22 09:02:00+01');
  assert (select dernier_envoi from public.rappels where systeme = 'compte') = '2026-12-22', 'envoi';
  update public.rappels set actif = false, dernier_envoi = null where systeme = 'compte';
end $$;
select 'TESTS EPARGNE NOTIFICATION OK' as resultat;
