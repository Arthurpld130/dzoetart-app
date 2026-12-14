\set ON_ERROR_STOP on
\i supabase/migrations/012_revenus_fixes.sql
set role authenticated;
select set_config('request.jwt.claims', '{"email":"pilardarthur@gmail.com"}', false);
do $$ declare avant numeric := (public.budget_resume()->>'solde_a_venir')::numeric; n int; begin
  n := public.budget_generer_charges('2027-06-01');
  assert n = 8, 'genere ' || n;   -- 7 charges actives (Nolio en pause dans 50) + salaire
  assert (select type from public.budget_operations where libelle = 'Salaire' and charge_mois = '2027-06-01') = 'entree', 'type';
  assert (public.budget_resume()->>'solde_a_venir')::numeric = avant + 1400 - (1303.57 - 29.99), 'net';
end $$;
reset role;
select 'TESTS REVENUS OK' as resultat;
