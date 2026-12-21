\set ON_ERROR_STOP on
\i supabase/migrations/023_evenement_heure_fin.sql
insert into public.evenements (titre, jour, heure, heure_fin, pour) values ('Dîner', '2027-05-03', '20:00', '22:30', 'deux');
insert into public.evenements (titre, jour, pour) values ('Noël chez Mich', '2027-05-03', 'deux');
insert into public.evenements (titre, jour, jour_fin, heure, heure_fin, pour) values ('Stage', '2027-05-02', '2027-05-04', '10:00', '16:00', 'arthur');
do $$ declare a jsonb := public.programme_du_jour('2027-05-03', 'deux') -> 'agenda'; begin
  assert a ? '20h-22h30 Dîner', a::text;
  assert a ? 'Noël chez Mich', a::text;
  assert a ? 'Stage', a::text;
  assert (public.programme_du_jour('2027-05-02', 'deux') -> 'agenda') ? 'dès 10h Stage';
  assert (public.programme_du_jour('2027-05-04', 'deux') -> 'agenda') ? 'jusqu''à 16h Stage';
  begin insert into public.evenements (titre, jour, heure, heure_fin) values ('x', '2027-05-03', '20:00', '19:00'); raise exception 'fin avant debut acceptee';
  exception when check_violation then null; end;
  begin insert into public.evenements (titre, jour, heure_fin) values ('x', '2027-05-03', '19:00'); raise exception 'fin sans debut acceptee';
  exception when check_violation then null; end;
end $$;
select 'TESTS HEURE FIN OK' as resultat;
