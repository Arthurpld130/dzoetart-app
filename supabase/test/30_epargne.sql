\set ON_ERROR_STOP on
\i supabase/migrations/004_epargne_a_venir.sql
delete from public.budget_operations;
update public.budget_depart set solde_depart = 100, epargne = 0, dettes = 0, date_depart = current_date;
\i supabase/migrations/005_donnees_arthur.sql
set role authenticated;
select set_config('request.jwt.claims', '{"email":"zoe@test.fr"}', false);
do $$ declare r jsonb := public.budget_resume(); begin
  assert (r->>'epargne')::numeric = 270.04, 'epargne ' || r;
  assert (r->>'a_recevoir')::numeric = 18109, 'a recevoir ' || r;
  assert (r->>'solde')::numeric = 100 and (r->>'solde_a_venir')::numeric = 18209, 'soldes ' || r;
  assert (select count(*) from public.budget_epargne) = 0, 'zoe voit les comptes';
end $$;
reset role;
select 'TESTS EPARGNE OK' as resultat;
