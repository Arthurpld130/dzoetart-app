\set ON_ERROR_STOP on
\i supabase/migrations/017_planning_arthur.sql
set role authenticated;
select set_config('request.jwt.claims', '{"email":"arthur@test.fr"}', false);
do $$ begin
  insert into public.planning_jour (qui, jour, horaires) values ('zoe', '2027-01-05', '10h - 18h');
  update public.planning_type set horaires = '9h - 16h' where qui = 'zoe' and dow = 1;
  assert (select horaires from public.planning_type where qui = 'zoe' and dow = 1) = '9h - 16h', 'arthur modifie zoe';
end $$;
select set_config('request.jwt.claims', '{"email":"zoe@test.fr"}', false);
do $$ begin
  update public.planning_type set matin = 'x' where qui = 'arthur';
  assert (select matin from public.planning_type where qui = 'arthur' and dow = 1) = 'Sprint', 'zoe modifie arthur';
end $$;
reset role;
select 'TESTS PLANNING ARTHUR OK' as resultat;
