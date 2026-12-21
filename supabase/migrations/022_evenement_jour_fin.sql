-- =====================================================================
-- Dzoetart — 022 : jour de fin pour les événements sur plusieurs jours (21/12/2026).
-- =====================================================================
alter table public.evenements add column if not exists jour_fin date;
alter table public.evenements drop constraint if exists evenements_jour_fin_check;
alter table public.evenements add constraint evenements_jour_fin_check check (jour_fin is null or jour_fin >= jour);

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
      from public.evenements e where p_jour between e.jour and coalesce(e.jour_fin, e.jour) and (p_pour = 'deux' or e.pour in (p_pour, 'deux'))
    ), '[]'::jsonb),
    'solde', public._budget_solde(),
    'entrainement', public._planning('arthur', p_jour),
    'planning_zoe', public._planning('zoe', p_jour))
$$;
revoke execute on function public.programme_du_jour(date, text) from public, anon, authenticated;
