-- =====================================================================
-- Dzoetart — 003 : page admin du budget (pilardarthur@gmail.com) et budgets mensuels.
-- Saisie et modification : l'admin seul. Lecture du détail : rôle Arthur. Zoé : résumé seulement.
-- =====================================================================

alter table public.membres add column if not exists admin boolean not null default false;
update public.membres set admin = true where email = 'pilardarthur@gmail.com';

create or replace function public.est_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select admin from public.membres where email = lower(coalesce(auth.jwt() ->> 'email', '')) limit 1), false)
$$;

-- Budget mensuel prévu par catégorie (enveloppes).
create table if not exists public.budget_enveloppes (
  categorie  text primary key check (length(btrim(categorie)) between 1 and 60),
  montant    numeric(12,2) not null check (montant >= 0)
);
alter table public.budget_enveloppes enable row level security;

-- Droits : lecture pour le rôle Arthur, écriture pour l'admin.
drop policy if exists budget_depart_arthur on public.budget_depart;
drop policy if exists budget_operations_arthur on public.budget_operations;
do $$
declare t text;
begin
  foreach t in array array['budget_depart', 'budget_operations', 'budget_enveloppes'] loop
    execute format('drop policy if exists %I on public.%I', t || '_lecture', t);
    execute format('drop policy if exists %I on public.%I', t || '_ajout', t);
    execute format('drop policy if exists %I on public.%I', t || '_modif', t);
    execute format('drop policy if exists %I on public.%I', t || '_suppr', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.mon_role() = ''arthur'')', t || '_lecture', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.est_admin())', t || '_ajout', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.est_admin()) with check (public.est_admin())', t || '_modif', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.est_admin())', t || '_suppr', t);
  end loop;
end $$;

grant select, insert, update, delete on public.budget_enveloppes to authenticated;
grant select, insert, update, delete on public.budget_operations to authenticated;
grant select, update on public.budget_depart to authenticated;
revoke all on public.budget_enveloppes from anon;
revoke truncate on public.budget_enveloppes from authenticated;
revoke execute on function public.est_admin() from public, anon;
grant execute on function public.est_admin() to authenticated;

insert into public.budget_enveloppes (categorie, montant) values
  ('Courses', 0), ('Logement', 0), ('Transport', 0), ('Abonnements', 0), ('Loisirs', 0), ('Santé', 0), ('Sport', 0), ('Autre', 0)
on conflict (categorie) do nothing;
