-- =====================================================================
-- Dzoetart — 011 : charges fixes mensuelles (demande d'Arthur, 14/12/2026).
-- Chaque charge active crée, le 1er du mois, une dépense « à venir » (une seule fois par mois),
-- donc déduite du Solde net prévu. Arthur la passe en « Payé » quand elle est prélevée.
-- =====================================================================

create table if not exists public.budget_charges (
  id          uuid primary key default gen_random_uuid(),
  libelle     text not null check (length(btrim(libelle)) between 1 and 80),
  montant     numeric(12,2) not null check (montant > 0),
  categorie   text not null default 'Autre',
  jour_mois   smallint check (jour_mois between 1 and 31),
  actif       boolean not null default true,
  created_at  timestamptz not null default now()
);
alter table public.budget_charges enable row level security;
drop policy if exists budget_charges_lecture on public.budget_charges;
drop policy if exists budget_charges_ecriture on public.budget_charges;
create policy budget_charges_lecture on public.budget_charges for select to authenticated using (public.mon_role() = 'arthur');
create policy budget_charges_ecriture on public.budget_charges for all to authenticated using (public.est_admin()) with check (public.est_admin());
grant select, insert, update, delete on public.budget_charges to authenticated;

-- Lien opération ↔ charge, et mois concerné (évite les doublons même si la date de paiement change).
alter table public.budget_operations add column if not exists charge_id uuid references public.budget_charges(id) on delete set null;
alter table public.budget_operations add column if not exists charge_mois date;
create unique index if not exists budget_operations_charge_mois on public.budget_operations (charge_id, charge_mois) where charge_id is not null;

-- Interne (cron) : crée les prélèvements du mois qui manquent. Renvoie le nombre créé.
create or replace function public._charges_du_mois(p_mois date) returns integer
language plpgsql security definer set search_path = public as $$
declare v_m date := date_trunc('month', p_mois)::date; n integer;
begin
  insert into public.budget_operations (type, montant, categorie, jour, statut, libelle, charge_id, charge_mois)
  select 'depense', c.montant, c.categorie,
         v_m + (least(coalesce(c.jour_mois, 1), extract(day from (v_m + interval '1 month - 1 day'))::int) - 1),
         'a_venir', c.libelle, c.id, v_m
  from public.budget_charges c
  where c.actif
  on conflict (charge_id, charge_mois) where charge_id is not null do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Bouton de la page Admin.
create or replace function public.budget_generer_charges(p_mois date) returns integer
language plpgsql security definer set search_path = public as $$
begin
  if not public.est_admin() then raise exception 'NON_AUTORISE'; end if;
  return public._charges_du_mois(p_mois);
end $$;

revoke execute on function public._charges_du_mois(date) from public, anon, authenticated;
revoke execute on function public.budget_generer_charges(date) from public, anon;
grant execute on function public.budget_generer_charges(date) to authenticated;

-- Les 8 charges d'Arthur (pas de génération pour décembre 2026 : loyer et coaching déjà traités).
insert into public.budget_charges (libelle, montant, categorie)
select * from (values
  ('Box internet',      23.99::numeric, 'Abonnements'),
  ('Claude',            21.60, 'Abonnements'),
  ('Café',              58.00, 'Courses'),
  ('Coach (Mike)',     500.00, 'Sport'),
  ('Loyer',            450.00, 'Logement'),
  ('Forfait téléphone', 19.99, 'Abonnements'),
  ('Assurance vie',    200.00, 'Épargne'),
  ('Nolio',             29.99, 'Abonnements')
) v(libelle, montant, categorie)
where not exists (select 1 from public.budget_charges);

-- « Dépensé ce mois » ne compte que les opérations débitées (les prélèvements à venir n'y entrent pas).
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
    coalesce(sum(case when type = 'depense' and categorie <> 'Épargne' and statut = 'debite' and jour >= v_m0 then montant end), 0),
    coalesce(sum(case when type = 'depense' and categorie = 'Courses' and statut = 'debite' and jour >= v_m0 then montant end), 0),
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

-- Le 1er de chaque mois vers 6 h (heure de Paris).
do $$ begin
  perform cron.schedule('dzoetart-charges', '5 5 1 * *', $c$select public._charges_du_mois((now() at time zone 'Europe/Paris')::date)$c$);
exception when others then
  raise notice 'pg_cron indisponible : %', sqlerrm;
end $$;
