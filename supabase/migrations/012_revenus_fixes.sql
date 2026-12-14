-- =====================================================================
-- Dzoetart — 012 : les « fixes » couvrent aussi les revenus (salaire 1 400 € le 1er, demande d'Arthur 14/12/2026).
-- =====================================================================
alter table public.budget_charges add column if not exists type text not null default 'depense' check (type in ('depense', 'entree'));

create or replace function public._charges_du_mois(p_mois date) returns integer
language plpgsql security definer set search_path = public as $$
declare v_m date := date_trunc('month', p_mois)::date; n integer;
begin
  insert into public.budget_operations (type, montant, categorie, jour, statut, libelle, charge_id, charge_mois)
  select c.type, c.montant, c.categorie,
         v_m + (least(coalesce(c.jour_mois, 1), extract(day from (v_m + interval '1 month - 1 day'))::int) - 1),
         'a_venir', c.libelle, c.id, v_m
  from public.budget_charges c
  where c.actif
  on conflict (charge_id, charge_mois) where charge_id is not null do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public._charges_du_mois(date) from public, anon, authenticated;

insert into public.budget_charges (libelle, montant, categorie, jour_mois, type)
select 'Salaire', 1400, 'Rémunération / salaire', 1, 'entree'
where not exists (select 1 from public.budget_charges where type = 'entree' and libelle = 'Salaire');
