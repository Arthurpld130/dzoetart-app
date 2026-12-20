\set ON_ERROR_STOP on
\i supabase/migrations/014_format_notification.sql
\i supabase/migrations/015_tache_aucune.sql
do $$ begin
  assert public.titre_journee('2026-12-21') = 'AUJOURD''HUI (Lundi 21 décembre)', public.titre_journee('2026-12-21');
  assert public.programme_texte('{"taches":[],"agenda":[],"solde":416.56}') = E'Compte Arthur : 416,56 €\nTâche : Aucune', public.programme_texte('{"taches":[],"agenda":[],"solde":416.56}');
  assert public.programme_texte('{"taches":["Sortir les poubelles"],"agenda":[],"solde":-5}') = E'Compte Arthur : −5,00 €\nTâche : Sortir les poubelles', 'une';
  assert public.programme_texte('{"taches":["A","B"],"agenda":[],"solde":1234.5}') = E'Compte Arthur : 1 234,50 €\nTâches : A, B', 'deux';
end $$;
select 'TESTS FORMAT NOTIFICATION OK' as resultat;
