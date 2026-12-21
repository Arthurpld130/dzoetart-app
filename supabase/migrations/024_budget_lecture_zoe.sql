-- =====================================================================
-- Dzoetart — 024 : Zoé voit tout le budget en lecture seule (21/12/2026, demandé par Arthur).
-- Lecture : tout membre du foyer. Écriture : inchangée (admin = Arthur).
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['budget_depart', 'budget_operations', 'budget_enveloppes', 'budget_epargne', 'budget_dettes', 'budget_charges'] loop
    execute format('drop policy if exists %I on public.%I', t || '_lecture', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.mon_role() in (''arthur'', ''zoe''))', t || '_lecture', t);
  end loop;
end $$;
