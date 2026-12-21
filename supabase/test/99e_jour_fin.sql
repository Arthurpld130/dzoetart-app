\set ON_ERROR_STOP on
\i supabase/migrations/022_evenement_jour_fin.sql
insert into public.evenements (titre, jour, jour_fin, pour) values ('Stage Sarrians', '2027-04-05', '2027-04-08', 'arthur');
do $$ begin
  assert public.programme_du_jour('2027-04-07', 'deux') -> 'agenda' ? 'Stage Sarrians', 'milieu';
  assert not (public.programme_du_jour('2027-04-09', 'deux') -> 'agenda' ? 'Stage Sarrians'), 'apres';
  begin insert into public.evenements (titre, jour, jour_fin) values ('x', '2027-04-05', '2027-04-01'); raise exception 'fin avant debut acceptee';
  exception when check_violation then null; end;
end $$;
select 'TESTS JOUR FIN OK' as resultat;
