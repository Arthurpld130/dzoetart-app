-- Dzoetart — 015 : « Tâche : Aucune » avec une majuscule (20/12/2026).
create or replace function public.programme_texte(p jsonb) returns text
language sql immutable set search_path = public as $$
  select concat_ws(E'\n',
    case when p ->> 'solde' is not null then 'Compte Arthur : ' || public.fr_euros((p ->> 'solde')::numeric) end,
    case jsonb_array_length(p -> 'taches')
      when 0 then 'Tâche : Aucune'
      when 1 then 'Tâche : ' || (p -> 'taches' ->> 0)
      else 'Tâches : ' || (select string_agg(x, ', ') from jsonb_array_elements_text(p -> 'taches') x) end)
$$;
