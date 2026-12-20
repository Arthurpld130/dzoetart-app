-- Dzoetart — 017 : Arthur peut aussi modifier le planning de Zoé (20/12/2026). Zoé ne modifie que le sien.
drop policy if exists planning_type_ecriture on public.planning_type;
drop policy if exists planning_jour_ecriture on public.planning_jour;
create policy planning_type_ecriture on public.planning_type for all to authenticated
  using (qui = public.mon_role() or public.mon_role() = 'arthur') with check (qui = public.mon_role() or public.mon_role() = 'arthur');
create policy planning_jour_ecriture on public.planning_jour for all to authenticated
  using (qui = public.mon_role() or public.mon_role() = 'arthur') with check (qui = public.mon_role() or public.mon_role() = 'arthur');
