\set ON_ERROR_STOP on
\i supabase/migrations/024_budget_lecture_zoe.sql
do $$ declare n int; begin
  select count(*) into n from pg_policies where policyname like 'budget_%_lecture' and qual like '%zoe%';
  assert n = 6, 'policies lecture: ' || n;
  -- l'écriture reste réservée à l'admin
  select count(*) into n from pg_policies where tablename = 'budget_operations' and cmd = 'INSERT' and with_check like '%est_admin%';
  assert n = 1, 'insert admin';
end $$;
select 'TESTS BUDGET ZOE OK' as resultat;
