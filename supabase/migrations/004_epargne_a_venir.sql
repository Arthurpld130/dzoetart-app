-- =====================================================================
-- Dzoetart — 004 : comptes d'épargne détaillés, opérations à venir comptées quelle que soit leur date.
-- =====================================================================

create table if not exists public.budget_epargne (
  compte   text primary key check (length(btrim(compte)) between 1 and 60),
  montant  numeric(12,2) not null default 0
);
alter table public.budget_epargne enable row level security;
drop policy if exists budget_epargne_lecture on public.budget_epargne;
drop policy if exists budget_epargne_ecriture on public.budget_epargne;
create policy budget_epargne_lecture on public.budget_epargne for select to authenticated using (public.mon_role() = 'arthur');
create policy budget_epargne_ecriture on public.budget_epargne for all to authenticated using (public.est_admin()) with check (public.est_admin());
grant select, insert, update, delete on public.budget_epargne to authenticated;
revoke all on public.budget_epargne from anon;
revoke truncate on public.budget_epargne from authenticated;

-- Résumé : les opérations « à venir » comptent quelle que soit leur date (une prime attendue depuis novembre reste due).
create or replace function public.budget_resume() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  d     public.budget_depart;
  v_deb numeric; v_av numeric; v_ep numeric; v_dt numeric; v_mois numeric; v_cour numeric; v_recv numeric; v_payer numeric;
  v_comptes numeric;
  v_m0  date := date_trunc('month', (now() at time zone 'Europe/Paris'))::date;
begin
  if not public.est_membre() then raise exception 'NON_AUTORISE'; end if;
  select * into d from public.budget_depart where id = 1;
  select coalesce(sum(montant), 0) into v_comptes from public.budget_epargne;
  select
    coalesce(sum(case when statut = 'debite' and jour >= d.date_depart then case type when 'entree' then montant when 'depense' then -montant when 'remboursement' then -montant else 0 end end), 0),
    coalesce(sum(case when statut = 'a_venir' then case type when 'entree' then montant when 'depense' then -montant when 'remboursement' then -montant else 0 end end), 0),
    coalesce(sum(case when type = 'depense' and categorie = 'Épargne' and statut = 'debite' and jour >= d.date_depart then montant end), 0),
    coalesce(sum(case when jour >= d.date_depart or statut = 'a_venir' then case type when 'dette' then montant when 'remboursement' then -montant else 0 end end), 0),
    coalesce(sum(case when type = 'depense' and categorie <> 'Épargne' and jour >= v_m0 then montant end), 0),
    coalesce(sum(case when type = 'depense' and categorie = 'Courses' and jour >= v_m0 then montant end), 0),
    coalesce(sum(case when statut = 'a_venir' and type = 'entree' then montant end), 0),
    coalesce(sum(case when statut = 'a_venir' and type in ('depense', 'remboursement') then montant end), 0)
  into v_deb, v_av, v_ep, v_dt, v_mois, v_cour, v_recv, v_payer
  from public.budget_operations;
  return jsonb_build_object(
    'solde', d.solde_depart + v_deb,
    'solde_a_venir', d.solde_depart + v_deb + v_av,
    'a_recevoir', v_recv,
    'a_payer', v_payer,
    'epargne', d.epargne + v_comptes + v_ep,
    'dettes', greatest(d.dettes + v_dt, 0),
    'depense_mois', v_mois,
    'courses_mois', v_cour,
    'date_depart', d.date_depart);
end $$;
