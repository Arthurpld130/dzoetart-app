-- Dzoetart — 008 : « après à venir » = solde actuel + opérations à venir − dettes restantes (demande d'Arthur, 14/12/2026).
create or replace function public.budget_resume() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  d     public.budget_depart;
  v_deb numeric; v_av numeric; v_ep numeric; v_dt numeric; v_mois numeric; v_cour numeric; v_recv numeric; v_payer numeric;
  v_comptes numeric; v_dettes numeric;
  v_m0  date := date_trunc('month', (now() at time zone 'Europe/Paris'))::date;
begin
  if not public.est_membre() then raise exception 'NON_AUTORISE'; end if;
  select * into d from public.budget_depart where id = 1;
  select coalesce(sum(montant), 0) into v_comptes from public.budget_epargne;
  select coalesce(sum(greatest(x.total - x.rembourse - coalesce((select sum(o.montant) from public.budget_operations o
           where o.dette_id = x.id and o.type = 'remboursement' and o.statut = 'debite'), 0), 0)), 0)
    into v_dettes from public.budget_dettes x;
  select
    coalesce(sum(case when statut = 'debite' and jour >= d.date_depart then case type when 'entree' then montant when 'depense' then -montant when 'remboursement' then -montant else 0 end end), 0),
    coalesce(sum(case when statut = 'a_venir' then case type when 'entree' then montant when 'depense' then -montant when 'remboursement' then -montant else 0 end end), 0),
    coalesce(sum(case when type = 'depense' and categorie = 'Épargne' and statut = 'debite' and jour >= d.date_depart then montant end), 0),
    coalesce(sum(case when dette_id is null and (jour >= d.date_depart or statut = 'a_venir') then case type when 'dette' then montant when 'remboursement' then -montant else 0 end end), 0),
    coalesce(sum(case when type = 'depense' and categorie <> 'Épargne' and jour >= v_m0 then montant end), 0),
    coalesce(sum(case when type = 'depense' and categorie = 'Courses' and jour >= v_m0 then montant end), 0),
    coalesce(sum(case when statut = 'a_venir' and type = 'entree' then montant end), 0),
    coalesce(sum(case when statut = 'a_venir' and type in ('depense', 'remboursement') then montant end), 0)
  into v_deb, v_av, v_ep, v_dt, v_mois, v_cour, v_recv, v_payer
  from public.budget_operations;
  return jsonb_build_object(
    'solde', d.solde_depart + v_deb,
    'solde_a_venir', d.solde_depart + v_deb + v_av - (v_dettes + greatest(d.dettes + v_dt, 0)),
    'a_recevoir', v_recv,
    'a_payer', v_payer,
    'epargne', d.epargne + v_comptes + v_ep,
    'dettes', v_dettes + greatest(d.dettes + v_dt, 0),
    'depense_mois', v_mois,
    'courses_mois', v_cour,
    'date_depart', d.date_depart);
end $$;
