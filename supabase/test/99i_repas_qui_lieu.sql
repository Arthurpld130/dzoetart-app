\set ON_ERROR_STOP on
\i supabase/migrations/026_repas_qui_lieu.sql
do $$ begin
  insert into public.repas (jour, moment, qui, lieu_arthur, lieu_zoe) values ('2031-02-03', 'midi', 'arthur', 'Cube', 'Cabinet');
  insert into public.repas (jour, moment, plat, lieu) values ('2031-02-03', 'soir', 'Pâtes', 'Maison');
  assert (select qui from public.repas where jour = '2031-02-03' and moment = 'soir') = 'deux';
  begin insert into public.repas (jour, moment, lieu) values ('2031-02-04', 'midi', 'Bureau'); raise exception 'lieu inconnu accepte';
  exception when check_violation then null; end;
  begin insert into public.repas (jour, moment) values ('2031-02-04', 'soir'); raise exception 'repas vide accepte';
  exception when check_violation then null; end;
  delete from public.repas where jour = '2031-02-03';
end $$;
select 'TESTS REPAS QUI LIEU OK' as resultat;
