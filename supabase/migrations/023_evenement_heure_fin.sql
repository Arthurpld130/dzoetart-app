-- =====================================================================
-- Dzoetart — 023 : heure de fin facultative pour les événements (21/12/2026).
-- Sans heure : événement de la journée (bandeau du haut). Avec début et fin : bloc à ces heures.
-- =====================================================================
alter table public.evenements add column if not exists heure_fin time;
alter table public.evenements drop constraint if exists evenements_heure_fin_check;
alter table public.evenements add constraint evenements_heure_fin_check check (
  heure_fin is null or (heure is not null and (coalesce(jour_fin, jour) > jour or heure_fin > heure)));

-- Texte d'heure d'un événement pour un jour donné : « 20h », « 20h-22h » ; sur plusieurs jours « dès 10h » le premier, « jusqu'à 18h » le dernier.
create or replace function public.heure_evenement(p_debut date, p_fin date, d time, f time, p_jour date) returns text
language sql immutable set search_path = public as $$
  select case
    when coalesce(p_fin, p_debut) = p_debut then case when f is null then public.fr_heure(d) else public.fr_plage(d, f) end
    else public.fr_plage(case when p_jour = p_debut then d end, case when p_jour = p_fin then f end) end
$$;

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
      select jsonb_agg(coalesce(public.heure_evenement(e.jour, e.jour_fin, e.heure, e.heure_fin, p_jour) || ' ', '') || e.titre order by e.heure nulls first)
      from public.evenements e where p_jour between e.jour and coalesce(e.jour_fin, e.jour) and (p_pour = 'deux' or e.pour in (p_pour, 'deux'))
    ), '[]'::jsonb),
    'solde', public._budget_solde(),
    'entrainement', public._planning('arthur', p_jour),
    'planning_zoe', public._planning('zoe', p_jour))
$$;
revoke execute on function public.programme_du_jour(date, text) from public, anon, authenticated;
