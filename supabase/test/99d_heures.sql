\set ON_ERROR_STOP on
\i supabase/migrations/021_heures_planning.sql
do $$ declare t text; begin
  assert public.fr_heure('09:00') = '9h' and public.fr_heure('09:45') = '9h45' and public.fr_heure('17:30') = '17h30', 'heure';
  -- ancien format conservé (lundi type : Sprint / Muscu sans heures ; Zoé ancien texte)
  t := public.programme_texte(public.programme_du_jour('2026-12-21', 'deux'));
  assert t like 'Entraînement de Art : Matin : Sprint / A.M : Muscu%', t;
  insert into public.planning_jour (qui, jour, matin, d1, f1, aprem, d2, f2) values ('arthur', '2027-03-01', 'Sprint', '09:00', '11:30', 'Muscu', '14:00', null);
  insert into public.planning_jour (qui, jour, d1, f1, horaires) values ('zoe', '2027-03-01', '09:45', '17:00', 'Visite 17h-17h30');
  t := public.programme_texte(public.programme_du_jour('2027-03-01', 'deux'));
  assert t like E'Entraînement de Art : Matin : Sprint (9h-11h30) / A.M : Muscu (dès 14h)\nPlanning Dzo : 9h45-17h + Visite 17h-17h30\nTâche%', t;
  -- heures sans activité
  insert into public.planning_jour (qui, jour, d1, f1) values ('arthur', '2027-03-02', '10:00', '12:00');
  t := public.programme_texte(public.programme_du_jour('2027-03-02', 'deux'));
  assert t like 'Entraînement de Art : Matin : 10h-12h%', t;
end $$;
select 'TESTS HEURES OK' as resultat;
