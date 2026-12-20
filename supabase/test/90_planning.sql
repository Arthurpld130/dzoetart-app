\set ON_ERROR_STOP on
\i supabase/migrations/015_tache_aucune.sql
\i supabase/migrations/016_planning.sql
-- 2026-12-21 est un lundi
insert into public.planning_type (qui, dow, matin, aprem) values ('arthur', 1, 'Sprint', 'Muscu');
insert into public.planning_type (qui, dow, horaires) values ('zoe', 1, '9h - 17h + visite (17h/17h30)');
do $$ declare t text; begin
  t := public.programme_texte(public.programme_du_jour('2026-12-21', 'deux'));
  assert t like E'Compte Arthur : %€\nEntraînement de Art : Matin : Sprint / A.M : Muscu\nPlanning Dzo : 9h - 17h + visite (17h/17h30)\nTâche%', t;
  -- mardi : rien de saisi -> lignes absentes
  t := public.programme_texte(public.programme_du_jour('2026-12-22', 'deux'));
  assert t not like '%Entraînement%' and t not like '%Planning Dzo%', t;
end $$;
-- changement pour un jour précis, prioritaire ; seulement l'après-midi
insert into public.planning_jour (qui, jour, matin, aprem) values ('arthur', '2026-12-28', '', 'Récup');
do $$ declare t text; begin
  t := public.programme_texte(public.programme_du_jour('2026-12-28', 'deux'));
  assert t like E'%\nEntraînement de Art : A.M : Récup\n%', t;
end $$;
-- droits : Zoé lit tout, ne modifie que le sien
set role authenticated;
select set_config('request.jwt.claims', '{"email":"zoe@test.fr"}', false);
do $$ begin
  assert (select count(*) from public.planning_type) = 2, 'zoe lit';
  update public.planning_type set matin = 'x' where qui = 'arthur';
  assert (select matin from public.planning_type where qui = 'arthur' and dow = 1) = 'Sprint', 'zoe modifie arthur';
  insert into public.planning_type (qui, dow, horaires) values ('zoe', 2, '8h - 12h');
  begin insert into public.planning_jour (qui, jour, matin) values ('arthur', '2027-01-04', 'x'); raise exception 'zoe ecrit arthur';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', '{"email":"inconnu@test.fr"}', false);
do $$ begin assert (select count(*) from public.planning_type) = 0, 'inconnu'; end $$;
reset role;
select 'TESTS PLANNING OK' as resultat;
