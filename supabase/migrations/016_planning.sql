-- =====================================================================
-- Dzoetart — 016 : entraînement d'Arthur et planning de Zoé (demande du 20/12/2026).
-- Semaine type (un jour de la semaine) + changement pour un jour précis, prioritaire.
-- Arthur : matin / après-midi. Zoé : horaires (texte libre).
-- Notification :  Compte Arthur / Entraînement de Art / Planning Dzo / Tâche.
-- =====================================================================

create table if not exists public.planning_type (
  qui     text not null check (qui in ('arthur', 'zoe')),
  dow     smallint not null check (dow between 1 and 7),
  matin   text not null default '' check (length(matin) <= 120),
  aprem   text not null default '' check (length(aprem) <= 120),
  horaires text not null default '' check (length(horaires) <= 160),
  primary key (qui, dow)
);
create table if not exists public.planning_jour (
  qui     text not null check (qui in ('arthur', 'zoe')),
  jour    date not null,
  matin   text not null default '' check (length(matin) <= 120),
  aprem   text not null default '' check (length(aprem) <= 120),
  horaires text not null default '' check (length(horaires) <= 160),
  primary key (qui, jour)
);
alter table public.planning_type enable row level security;
alter table public.planning_jour enable row level security;
drop policy if exists planning_type_lecture on public.planning_type;
drop policy if exists planning_type_ecriture on public.planning_type;
drop policy if exists planning_jour_lecture on public.planning_jour;
drop policy if exists planning_jour_ecriture on public.planning_jour;
-- Tout le foyer lit ; chacun modifie le sien.
create policy planning_type_lecture on public.planning_type for select to authenticated using (public.est_membre());
create policy planning_type_ecriture on public.planning_type for all to authenticated using (qui = public.mon_role()) with check (qui = public.mon_role());
create policy planning_jour_lecture on public.planning_jour for select to authenticated using (public.est_membre());
create policy planning_jour_ecriture on public.planning_jour for all to authenticated using (qui = public.mon_role()) with check (qui = public.mon_role());
grant select, insert, update, delete on public.planning_type, public.planning_jour to authenticated;
do $$ begin
  alter publication supabase_realtime add table public.planning_type, public.planning_jour;
exception when others then null; end $$;

-- Ce qui vaut pour un jour : le changement du jour s'il existe, sinon la semaine type.
create or replace function public._planning(p_qui text, p_jour date) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('matin', matin, 'aprem', aprem, 'horaires', horaires) from public.planning_jour where qui = p_qui and jour = p_jour),
    (select jsonb_build_object('matin', matin, 'aprem', aprem, 'horaires', horaires) from public.planning_type where qui = p_qui and dow = extract(isodow from p_jour)))
$$;

-- Le programme du jour porte aussi les deux plannings.
create or replace function public.programme_du_jour(p_jour date, p_pour text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'taches', coalesce((
      select jsonb_agg(t.titre || case when p_pour = 'deux' and t.pour <> 'deux' then ' (' || case t.pour when 'arthur' then 'Arthur' else 'Zoé' end || ')' else '' end order by t.created_at)
      from public.taches t
      where (p_pour = 'deux' or t.pour in (p_pour, 'deux'))
        and ((t.recurrence = 'aucune' and not t.fait and t.jour is not null and t.jour <= p_jour)
          or (t.recurrence <> 'aucune' and public.tombe_le(t.recurrence, t.jours, t.jour_mois, t.jour, p_jour)
              and not exists (select 1 from public.taches_faites f where f.tache_id = t.id and f.jour = p_jour)))
    ), '[]'::jsonb),
    'midi', (select plat from public.repas where jour = p_jour and moment = 'midi'),
    'soir', (select plat from public.repas where jour = p_jour and moment = 'soir'),
    'agenda', coalesce((
      select jsonb_agg(coalesce(to_char(e.heure, 'HH24"h"MI') || ' ', '') || e.titre order by e.heure nulls first)
      from public.evenements e where e.jour = p_jour and (p_pour = 'deux' or e.pour in (p_pour, 'deux'))
    ), '[]'::jsonb),
    'solde', public._budget_solde(),
    'entrainement', public._planning('arthur', p_jour),
    'planning_zoe', public._planning('zoe', p_jour))
$$;

create or replace function public.programme_texte(p jsonb) returns text
language sql immutable set search_path = public as $$
  select concat_ws(E'\n',
    case when p ->> 'solde' is not null then 'Compte Arthur : ' || public.fr_euros((p ->> 'solde')::numeric) end,
    case when nullif(btrim(concat_ws(' / ',
                nullif('Matin : ' || btrim(p -> 'entrainement' ->> 'matin'), 'Matin : '),
                nullif('A.M : ' || btrim(p -> 'entrainement' ->> 'aprem'), 'A.M : '))), '') is not null
         then 'Entraînement de Art : ' || concat_ws(' / ',
                nullif('Matin : ' || btrim(p -> 'entrainement' ->> 'matin'), 'Matin : '),
                nullif('A.M : ' || btrim(p -> 'entrainement' ->> 'aprem'), 'A.M : ')) end,
    case when nullif(btrim(p -> 'planning_zoe' ->> 'horaires'), '') is not null
         then 'Planning Dzo : ' || btrim(p -> 'planning_zoe' ->> 'horaires') end,
    case jsonb_array_length(p -> 'taches')
      when 0 then 'Tâche : Aucune'
      when 1 then 'Tâche : ' || (p -> 'taches' ->> 0)
      else 'Tâches : ' || (select string_agg(x, ', ') from jsonb_array_elements_text(p -> 'taches') x) end)
$$;

revoke execute on function public._planning(text, date), public.programme_du_jour(date, text) from public, anon, authenticated;
