\set ON_ERROR_STOP on
\i supabase/migrations/013_solde_notification.sql
do $$ begin
  assert public.fr_euros(424.11) = '424,11 €', public.fr_euros(424.11);
  assert public.fr_euros(1234567.5) = '1 234 567,50 €', public.fr_euros(1234567.5);
  assert public.fr_euros(-12) = '−12,00 €', public.fr_euros(-12);
  assert public.fr_euros(0) = '0,00 €', public.fr_euros(0);
  assert public._budget_solde() = (select solde_depart from public.budget_depart) + coalesce((select sum(case type when 'entree' then montant when 'dette' then 0 else -montant end) from public.budget_operations o, public.budget_depart d where o.statut = 'debite' and o.jour >= d.date_depart), 0), 'solde';
  assert public.programme_texte(public.programme_du_jour(current_date, 'deux')) like E'%\nSolde du compte d''Arthur : %€', public.programme_texte(public.programme_du_jour(current_date, 'deux'));
  assert public.programme_html(public.programme_du_jour(current_date, 'deux')) like '%Solde du compte d''Arthur%', 'html';
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"email":"zoe@test.fr"}', false);
do $$ begin perform public._budget_solde(); raise exception 'interne accessible';
exception when insufficient_privilege then null; end $$;
reset role;
select 'TESTS SOLDE NOTIFICATION OK' as resultat;
