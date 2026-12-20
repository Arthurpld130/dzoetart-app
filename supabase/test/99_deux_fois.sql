\set ON_ERROR_STOP on
\i supabase/migrations/018_notification_deux_fois.sql
do $$ declare t text; begin
  assert (select actif from public.rappels where systeme = 'compte') = false, 'compte coupé';
  assert (select heure from public.rappels where systeme = 'compte') = '09:00', 'heure';
  assert (select pour from public.rappels where systeme = 'compte') = 'arthur', 'pour';
  t := public.programme_texte(public.programme_du_jour('2026-12-21', 'deux'));
  assert t not like '%Compte%', t;
  assert t like E'Entraînement de Art : %\nPlanning Dzo : %\nTâche%', t;
  assert public.titre_rappel('compte', 'x', '2026-12-21') = 'COMPTE DE ART (Lundi 21 décembre)', 'titre compte';
  assert public.titre_rappel('journee', 'x', '2026-12-21') = 'AUJOURD''HUI (Lundi 21 décembre)', 'titre jour';
  assert public.titre_rappel(null, 'Poubelles', '2026-12-21') = 'Poubelles', 'titre libre';
  -- coupé : rien ne part à 9 h
  update public.rappels set dernier_envoi = null where systeme = 'compte';
  perform public.rappels_tick('2026-12-21 09:02:00+01');
  assert (select dernier_envoi from public.rappels where systeme = 'compte') is null, 'compte envoyé alors que coupé';
  -- activé : part une fois à 9 h
  update public.rappels set actif = true where systeme = 'compte';
  perform public.rappels_tick('2026-12-21 09:02:00+01');
  assert (select dernier_envoi from public.rappels where systeme = 'compte') = '2026-12-21', 'compte non envoyé';
  update public.rappels set actif = false, dernier_envoi = null where systeme = 'compte';
end $$;
select 'TESTS DEUX FOIS OK' as resultat;
