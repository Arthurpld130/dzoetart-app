\set ON_ERROR_STOP on
\i supabase/migrations/020_repos_vacances.sql
insert into public.planning_jour (qui, jour, statut) values ('arthur', '2027-02-01', 'vacances'), ('zoe', '2027-02-01', 'repos');
do $$ declare t text; begin
  t := public.programme_texte(public.programme_du_jour('2027-02-01', 'deux'));
  assert t like E'Entraînement de Art : Vacances\nPlanning Dzo : Repos\nTâche%', t;
  -- normal inchangé (lundi type : Sprint / Muscu)
  t := public.programme_texte(public.programme_du_jour('2026-12-21', 'deux'));
  assert t like 'Entraînement de Art : Matin : Sprint / A.M : Muscu%', t;
end $$;
select 'TESTS REPOS VACANCES OK' as resultat;
