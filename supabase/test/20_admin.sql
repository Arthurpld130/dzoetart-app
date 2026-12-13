\set ON_ERROR_STOP on
insert into public.membres values ('pilardarthur@gmail.com', 'Arthur', 'arthur'), ('arthur2@test.fr', 'Arthur', 'arthur') on conflict do nothing;
\i supabase/migrations/003_admin_budget.sql
set role authenticated;
select set_config('request.jwt.claims', '{"email":"pilardarthur@gmail.com"}', false);
do $$ begin
  assert public.est_admin(), 'admin';
  insert into public.budget_operations (type, montant, categorie) values ('depense', 10, 'Loisirs');
  update public.budget_enveloppes set montant = 400 where categorie = 'Courses';
  assert (select montant from public.budget_enveloppes where categorie = 'Courses') = 400, 'enveloppe';
end $$;
select set_config('request.jwt.claims', '{"email":"arthur2@test.fr"}', false);
do $$ begin
  assert not public.est_admin(), 'pas admin';
  assert (select count(*) from public.budget_operations) > 0, 'arthur2 lit';
  assert (select count(*) from public.budget_enveloppes) = 8, 'arthur2 lit enveloppes';
end $$;
do $$ begin insert into public.budget_operations (type, montant) values ('depense', 1); raise exception 'arthur2 a ecrit';
exception when insufficient_privilege then null; end $$;
do $$ declare n int; begin update public.budget_enveloppes set montant = 1; get diagnostics n = row_count; assert n = 0, 'arthur2 modifie'; end $$;
select set_config('request.jwt.claims', '{"email":"zoe@test.fr"}', false);
do $$ begin
  assert (select count(*) from public.budget_enveloppes) = 0 and (select count(*) from public.budget_operations) = 0, 'zoe lit';
  assert (public.budget_resume() ->> 'solde') is not null, 'zoe resume';
end $$;
reset role;
select 'TESTS ADMIN OK' as resultat;
