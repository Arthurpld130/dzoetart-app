-- =====================================================================
-- Dzoetart — 013 : le solde du compte d'Arthur dans la notification quotidienne (demande du 20/12/2026).
-- =====================================================================

-- Montant au format français : 1 234,56 € (−12,00 € si négatif).
create or replace function public.fr_euros(v numeric) returns text
language sql immutable set search_path = public as $$
  select case when v < 0 then '−' else '' end
      || regexp_replace(split_part(x, '.', 1), '(\d)(?=(\d{3})+$)', '\1 ', 'g')
      || ',' || split_part(x, '.', 2) || ' €'
  from (select to_char(abs(coalesce(v, 0)), 'FM9999999990.00') as x) s
$$;

-- Solde actuel, même calcul que budget_resume() : départ + opérations débitées depuis la date de départ.
-- Interne (appelé par le rappel quotidien, sans utilisateur connecté).
create or replace function public._budget_solde() returns numeric
language sql stable security definer set search_path = public as $$
  select d.solde_depart + coalesce((
    select sum(case o.type when 'entree' then o.montant when 'depense' then -o.montant when 'remboursement' then -o.montant else 0 end)
    from public.budget_operations o where o.statut = 'debite' and o.jour >= d.date_depart), 0)
  from public.budget_depart d where d.id = 1
$$;

-- Le programme du jour porte aussi le solde.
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
    'solde', public._budget_solde())
$$;

create or replace function public.programme_texte(p jsonb) returns text
language sql immutable set search_path = public as $$
  select coalesce(nullif(concat_ws(' · ',
    case when jsonb_array_length(p -> 'taches') = 0 then null
         when jsonb_array_length(p -> 'taches') = 1 then '1 tâche : ' || (p -> 'taches' ->> 0)
         else jsonb_array_length(p -> 'taches') || ' tâches : ' || (select string_agg(x, ', ') from jsonb_array_elements_text(p -> 'taches') x) end,
    case when p ->> 'midi' is not null then 'midi ' || (p ->> 'midi') end,
    case when p ->> 'soir' is not null then 'soir ' || (p ->> 'soir') end,
    case when jsonb_array_length(p -> 'agenda') > 0 then (select string_agg(x, ', ') from jsonb_array_elements_text(p -> 'agenda') x) end
  ), ''), 'Rien de prévu aujourd''hui.')
  || case when p ->> 'solde' is not null then E'\n' || 'Solde du compte d''Arthur : ' || public.fr_euros((p ->> 'solde')::numeric) else '' end
$$;

create or replace function public.programme_html(p jsonb) returns text
language sql immutable set search_path = public as $$
  select
    '<p style="margin:0 0 6px"><strong>À faire</strong></p>'
    || case when jsonb_array_length(p -> 'taches') = 0 then '<p style="margin:0 0 12px">Rien.</p>'
       else '<ul style="margin:0 0 12px;padding-left:18px">' || (select string_agg('<li>' || public.html_esc(x) || '</li>', '') from jsonb_array_elements_text(p -> 'taches') x) || '</ul>' end
    || '<p style="margin:0 0 6px"><strong>Repas</strong></p><p style="margin:0 0 12px">Midi : ' || public.html_esc(coalesce(p ->> 'midi', '—'))
    || '<br>Soir : ' || public.html_esc(coalesce(p ->> 'soir', '—')) || '</p>'
    || case when jsonb_array_length(p -> 'agenda') = 0 then ''
       else '<p style="margin:0 0 6px"><strong>Agenda</strong></p><ul style="margin:0 0 12px;padding-left:18px">' || (select string_agg('<li>' || public.html_esc(x) || '</li>', '') from jsonb_array_elements_text(p -> 'agenda') x) || '</ul>' end
    || case when p ->> 'solde' is null then ''
       else '<p style="margin:0 0 6px"><strong>Budget</strong></p><p style="margin:0">Solde du compte d''Arthur : ' || public.html_esc(public.fr_euros((p ->> 'solde')::numeric)) || '</p>' end
$$;

revoke execute on function public._budget_solde(), public.programme_du_jour(date, text), public.fr_euros(numeric) from public, anon, authenticated;
