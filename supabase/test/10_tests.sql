\set ON_ERROR_STOP on
insert into public.membres values ('arthur@test.fr', 'Arthur', 'arthur'), ('zoe@test.fr', 'Zoé', 'zoe');
create or replace function pg_temp.as_user(e text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', json_build_object('email', e)::text, false); end $$;

-- Arthur écrit dans le budget
set role authenticated;
select pg_temp.as_user('arthur@test.fr');
update public.budget_depart set solde_depart = 1000, epargne = 200, dettes = 500, date_depart = '2026-12-01';
insert into public.budget_operations (type, montant, categorie, jour, statut) values
  ('depense', 50, 'Courses', current_date, 'debite'),
  ('entree', 300, 'Salaire', current_date, 'debite'),
  ('depense', 100, 'Logement', current_date, 'a_venir'),
  ('remboursement', 100, 'Dettes', current_date, 'debite'),
  ('depense', 150, 'Épargne', current_date, 'debite');
do $$ declare r jsonb := public.budget_resume(); begin
  assert (r->>'solde')::numeric = 1000, 'solde ' || (r->>'solde');
  assert (r->>'solde_a_venir')::numeric = 900, 'a venir';
  assert (r->>'epargne')::numeric = 350, 'epargne';
  assert (r->>'dettes')::numeric = 400, 'dettes';
  assert (r->>'courses_mois')::numeric = 50, 'courses';
end $$;

-- Zoé : résumé oui, détail non
select pg_temp.as_user('zoe@test.fr');
do $$ begin
  assert (public.budget_resume()->>'solde')::numeric = 1000, 'zoe resume';
  assert (select count(*) from public.budget_operations) = 0, 'zoe voit les operations';
  assert (select count(*) from public.budget_depart) = 0, 'zoe voit le depart';
end $$;
do $$ begin
  insert into public.budget_operations (type, montant) values ('depense', 1);
  raise exception 'zoe a pu ecrire';
exception when insufficient_privilege then null; end $$;

-- Zoé : tâches et courses partagées
insert into public.taches (titre, pour) values ('Lessive', 'zoe');
insert into public.courses (article) values ('Lait');
select pg_temp.as_user('arthur@test.fr');
do $$ begin
  assert (select count(*) from public.taches) = 1, 'arthur voit la tache de zoe';
  assert (select ajoute_par from public.courses limit 1) = 'zoe@test.fr', 'ajoute_par';
end $$;

-- Inconnu : rien
select pg_temp.as_user('pirate@test.fr');
do $$ begin
  assert (select count(*) from public.taches) = 0, 'inconnu voit les taches';
  assert (select count(*) from public.courses) = 0, 'inconnu voit les courses';
end $$;
do $$ begin perform public.budget_resume(); raise exception 'inconnu resume'; exception when others then
  if sqlerrm not like '%NON_AUTORISE%' then raise; end if; end $$;
reset role;
set role anon;
do $$ begin
  assert public.email_autorise(' Zoe@Test.fr ') and not public.email_autorise('x@y.fr'), 'email_autorise';
end $$;
do $$ begin perform 1 from public.taches; raise exception 'anon lit'; exception when insufficient_privilege then null; end $$;
reset role;

-- Rappels : rappel du jour à 8h (Paris), une seule fois par jour
insert into vault.decrypted_secrets values ('resend_api_key', 'k'), ('push_token', 't');
update public.reglages set push_url = 'https://push.example';
insert into public.push_abonnements values ('https://p/1', 'zoe@test.fr', repeat('a', 87), repeat('b', 22));
insert into public.repas values (current_date, 'soir', 'Couscous poulet');
insert into public.taches (titre, pour, recurrence, jours) values ('Poubelles', 'arthur', 'jours', array[extract(isodow from current_date)::smallint]);
insert into public.rappels (titre, message, pour, frequence, heure, par_push, par_email) values ('Une fois', 'Resto', 'zoe', 'une_fois', '08:05', true, false);
update public.rappels set date_unique = current_date where titre = 'Une fois';
do $$ declare r jsonb; t timestamptz := (current_date + time '08:06') at time zone 'Europe/Paris'; begin
  r := public.rappels_tick(t);
  assert (r->>'notifications')::int = 2, 'push ' || r;
  assert (r->>'emails')::int = 2, 'mails ' || r;
  r := public.rappels_tick(t + interval '5 min');
  assert (r->>'notifications')::int = 0 and (r->>'emails')::int = 0, 'double envoi ' || r;
  assert not (select actif from public.rappels where titre = 'Une fois'), 'une_fois desactive';
end $$;
select url, body #>> '{messages,0,body}' as corps from net.sent where url like '%push%';
select body #>> '{0,subject}' as sujet from net.sent where url like '%resend%';
-- trop tard : pas d'envoi 2 h après
update public.rappels set dernier_envoi = null where systeme = 'journee';
do $$ begin
  assert (public.rappels_tick((current_date + time '10:30') at time zone 'Europe/Paris')->>'emails')::int = 0, 'envoi en retard';
end $$;
select 'TOUS LES TESTS PASSENT' as resultat;
