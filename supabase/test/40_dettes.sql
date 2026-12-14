\set ON_ERROR_STOP on
\i supabase/migrations/006_dettes.sql
\i supabase/migrations/007_dettes_arthur.sql
\i supabase/migrations/008_solde_net.sql
insert into public.budget_operations (type, montant, categorie, statut, dette_id)
  select 'remboursement', 100, 'Dettes', 'debite', id from public.budget_dettes where nom = 'Zoé Cash';
set role authenticated;
select set_config('request.jwt.claims', '{"email":"zoe@test.fr"}', false);
do $$ declare r jsonb := public.budget_resume(); begin
  assert (r->>'dettes')::numeric = 15994.21, 'dettes ' || r;
  assert (select count(*) from public.budget_dettes_suivi) = 0, 'zoe voit les dettes';
  assert (r->>'solde_a_venir')::numeric = (r->>'solde')::numeric + 18109 - 15994.21, 'net ' || r::text;
end $$;
select set_config('request.jwt.claims', '{"email":"arthur2@test.fr"}', false);
do $$ begin
  assert (select restant from public.budget_dettes_suivi where nom = 'Zoé Cash') = 2200, 'restant';
  assert (select count(*) from public.budget_dettes_suivi where restant = 0) = 2, 'soldees';
end $$;
reset role;
select 'TESTS DETTES OK' as resultat;
