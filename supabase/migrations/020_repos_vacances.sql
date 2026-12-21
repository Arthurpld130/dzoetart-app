-- =====================================================================
-- Dzoetart — 020 : cases « Repos » et « Vacances » dans le planning d'Art et de Zoé (21/12/2026).
-- statut : normal (horaires / entraînement saisis), repos, vacances.
-- =====================================================================
alter table public.planning_type add column if not exists statut text not null default 'normal' check (statut in ('normal', 'repos', 'vacances'));
alter table public.planning_jour add column if not exists statut text not null default 'normal' check (statut in ('normal', 'repos', 'vacances'));

create or replace function public._planning(p_qui text, p_jour date) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('matin', matin, 'aprem', aprem, 'horaires', horaires, 'statut', statut) from public.planning_jour where qui = p_qui and jour = p_jour),
    (select jsonb_build_object('matin', matin, 'aprem', aprem, 'horaires', horaires, 'statut', statut) from public.planning_type where qui = p_qui and dow = extract(isodow from p_jour)))
$$;
revoke execute on function public._planning(text, date) from public, anon, authenticated;

create or replace function public.programme_texte(p jsonb) returns text
language sql immutable set search_path = public as $$
  select concat_ws(E'\n',
    case coalesce(p -> 'entrainement' ->> 'statut', 'normal')
      when 'repos' then 'Entraînement de Art : Repos'
      when 'vacances' then 'Entraînement de Art : Vacances'
      else case when nullif(btrim(concat_ws(' / ',
                nullif('Matin : ' || btrim(p -> 'entrainement' ->> 'matin'), 'Matin : '),
                nullif('A.M : ' || btrim(p -> 'entrainement' ->> 'aprem'), 'A.M : '))), '') is not null
         then 'Entraînement de Art : ' || concat_ws(' / ',
                nullif('Matin : ' || btrim(p -> 'entrainement' ->> 'matin'), 'Matin : '),
                nullif('A.M : ' || btrim(p -> 'entrainement' ->> 'aprem'), 'A.M : ')) end end,
    case coalesce(p -> 'planning_zoe' ->> 'statut', 'normal')
      when 'repos' then 'Planning Dzo : Repos'
      when 'vacances' then 'Planning Dzo : Vacances'
      else case when nullif(btrim(p -> 'planning_zoe' ->> 'horaires'), '') is not null
         then 'Planning Dzo : ' || btrim(p -> 'planning_zoe' ->> 'horaires') end end,
    case jsonb_array_length(p -> 'taches')
      when 0 then 'Tâche : Aucune'
      when 1 then 'Tâche : ' || (p -> 'taches' ->> 0)
      else 'Tâches : ' || (select string_agg(x, ', ') from jsonb_array_elements_text(p -> 'taches') x) end)
$$;
