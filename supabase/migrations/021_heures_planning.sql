-- =====================================================================
-- Dzoetart — 021 : heures de début et de fin (21/12/2026).
--   Art : créneau 1 = matin (d1-f1), créneau 2 = après-midi (d2-f2).
--   Zoé : d1-f1 = travail ; « horaires » devient le complément libre (ex. « Visite 17h-17h30 »).
-- =====================================================================
alter table public.planning_type add column if not exists d1 time, add column if not exists f1 time, add column if not exists d2 time, add column if not exists f2 time;
alter table public.planning_jour add column if not exists d1 time, add column if not exists f1 time, add column if not exists d2 time, add column if not exists f2 time;

-- 9:00 → « 9h », 9:45 → « 9h45 »
create or replace function public.fr_heure(t time) returns text
language sql immutable set search_path = public as $$
  select case when t is null then null else replace(to_char(t, 'FMHH24"h"MI'), 'h00', 'h') end
$$;
create or replace function public.fr_plage(d time, f time) returns text
language sql immutable set search_path = public as $$
  select case when d is null and f is null then null
              when f is null then 'dès ' || public.fr_heure(d)
              when d is null then 'jusqu''à ' || public.fr_heure(f)
              else public.fr_heure(d) || '-' || public.fr_heure(f) end
$$;

create or replace function public._planning(p_qui text, p_jour date) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('matin', matin, 'aprem', aprem, 'horaires', horaires, 'statut', statut, 'd1', d1, 'f1', f1, 'd2', d2, 'f2', f2) from public.planning_jour where qui = p_qui and jour = p_jour),
    (select jsonb_build_object('matin', matin, 'aprem', aprem, 'horaires', horaires, 'statut', statut, 'd1', d1, 'f1', f1, 'd2', d2, 'f2', f2) from public.planning_type where qui = p_qui and dow = extract(isodow from p_jour)))
$$;
revoke execute on function public._planning(text, date) from public, anon, authenticated;

-- Un créneau d'Art : « Sprint (9h-12h) » ; heures seules si pas d'activité.
create or replace function public.creneau(activite text, d text, f text) returns text
language sql immutable set search_path = public as $$
  select nullif(btrim(concat_ws(' ', nullif(btrim(activite), ''),
           case when public.fr_plage(d::time, f::time) is null then null
                when nullif(btrim(activite), '') is null then public.fr_plage(d::time, f::time)
                else '(' || public.fr_plage(d::time, f::time) || ')' end)), '')
$$;

create or replace function public.programme_texte(p jsonb) returns text
language sql immutable set search_path = public as $$
  with e as (select p -> 'entrainement' as a, p -> 'planning_zoe' as z),
  c as (select
    public.creneau(a ->> 'matin', a ->> 'd1', a ->> 'f1') as m,
    public.creneau(a ->> 'aprem', a ->> 'd2', a ->> 'f2') as am,
    nullif(concat_ws(' + ', public.fr_plage((z ->> 'd1')::time, (z ->> 'f1')::time), nullif(btrim(z ->> 'horaires'), '')), '') as zo,
    coalesce(a ->> 'statut', 'normal') as sa, coalesce(z ->> 'statut', 'normal') as sz
    from e)
  select concat_ws(E'\n',
    case sa when 'repos' then 'Entraînement de Art : Repos'
            when 'vacances' then 'Entraînement de Art : Vacances'
            else case when coalesce(m, am) is not null
                      then 'Entraînement de Art : ' || concat_ws(' / ', 'Matin : ' || m, 'A.M : ' || am) end end,
    case sz when 'repos' then 'Planning Dzo : Repos'
            when 'vacances' then 'Planning Dzo : Vacances'
            else case when zo is not null then 'Planning Dzo : ' || zo end end,
    case jsonb_array_length(p -> 'taches')
      when 0 then 'Tâche : Aucune'
      when 1 then 'Tâche : ' || (p -> 'taches' ->> 0)
      else 'Tâches : ' || (select string_agg(x, ', ') from jsonb_array_elements_text(p -> 'taches') x) end)
  from c
$$;
