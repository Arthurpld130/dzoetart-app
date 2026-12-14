\set ON_ERROR_STOP on
\i supabase/migrations/011_charges_fixes.sql
do $$ begin
  assert (select count(*) from public.budget_charges) = 8, 'seed';
  assert (select sum(montant) from public.budget_charges) = 1303.57, 'total';
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"email":"pilardarthur@gmail.com"}', false);
do $$ declare avant numeric := (public.budget_resume()->>'solde_a_venir')::numeric; n int; begin
  update public.budget_charges set jour_mois = 31 where libelle = 'Loyer';
  n := public.budget_generer_charges('2027-02-10');
  assert n = 8, 'genere ' || n;
  assert public.budget_generer_charges('2027-02-01') = 0, 'doublon';
  assert (select jour from public.budget_operations where libelle = 'Loyer' and charge_mois = '2027-02-01') = '2027-02-28', 'fin de mois';
  assert (public.budget_resume()->>'solde_a_venir')::numeric = avant - 1303.57, 'net';
  n := public.budget_generer_charges(current_date);
  assert (public.budget_resume()->>'depense_mois')::numeric = (select coalesce(sum(montant),0) from public.budget_operations where type='depense' and statut='debite' and categorie <> 'Épargne' and jour >= date_trunc('month', current_date)), 'mois debite seulement';
  -- payé : la date change mais pas le mois de rattachement
  update public.budget_operations set statut = 'debite', jour = '2027-03-02' where libelle = 'Café' and charge_mois = '2027-02-01';
  assert public.budget_generer_charges('2027-02-01') = 0, 'doublon apres paiement';
  update public.budget_charges set actif = false where libelle = 'Nolio';
  assert public.budget_generer_charges('2027-03-01') = 7, 'inactif';
end $$;
select set_config('request.jwt.claims', '{"email":"arthur2@test.fr"}', false);
do $$ begin
  assert (select count(*) from public.budget_charges) = 8, 'arthur2 lit';
  perform public.budget_generer_charges('2027-04-01'); raise exception 'arthur2 genere';
exception when raise_exception then if sqlerrm <> 'NON_AUTORISE' then raise; end if; end $$;
select set_config('request.jwt.claims', '{"email":"zoe@test.fr"}', false);
do $$ begin assert (select count(*) from public.budget_charges) = 0, 'zoe voit'; end $$;
do $$ begin perform public._charges_du_mois('2027-04-01'); raise exception 'interne accessible';
exception when insufficient_privilege then null; end $$;
reset role;
select 'TESTS CHARGES OK' as resultat;
