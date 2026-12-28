\set ON_ERROR_STOP on
\i supabase/migrations/025_notif_compte_variation.sql
do $$ declare t text; s numeric := public._budget_solde(); begin
  -- sans photo de la veille : opérations d'hier et d'aujourd'hui
  t := public.texte_compte('2030-01-10');
  assert t like '💳 %' and t like '%vs hier%' and t like E'%\n🐷 Épargne %', t;
  -- avec photo : écart avec la veille
  insert into public.budget_soldes_jour values ('2030-01-09', s + 32.39);
  t := public.texte_compte('2030-01-10');
  assert t like '%▼ 32,39 € vs hier%', t;
  update public.budget_soldes_jour set solde = s - 10 where jour = '2030-01-09';
  assert public.texte_compte('2030-01-10') like '%▲ 10,00 € vs hier%';
  update public.budget_soldes_jour set solde = s where jour = '2030-01-09';
  assert public.texte_compte('2030-01-10') like '%= stable vs hier%';
  delete from public.budget_soldes_jour;
end $$;
select 'TESTS COMPTE VARIATION OK' as resultat;
