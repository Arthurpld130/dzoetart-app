-- =====================================================================
-- Dzoetart — 026 : repas — qui mange et où (01/01/2027).
-- qui : 'deux' (ensemble), 'arthur' ou 'zoe' (le plat est celui de cette personne).
-- Ensemble : un lieu. Séparés : un lieu pour Arthur, un pour Zoé. Le plat devient facultatif.
-- =====================================================================
alter table public.repas alter column plat drop not null;
alter table public.repas add column if not exists qui text not null default 'deux';
alter table public.repas add column if not exists lieu text;
alter table public.repas add column if not exists lieu_arthur text;
alter table public.repas add column if not exists lieu_zoe text;
alter table public.repas drop constraint if exists repas_qui_check;
alter table public.repas add constraint repas_qui_check check (qui in ('deux', 'arthur', 'zoe'));
alter table public.repas drop constraint if exists repas_lieux_check;
alter table public.repas add constraint repas_lieux_check check (
  (lieu is null or lieu in ('Cabinet', 'Cube', 'Extérieur', 'Maison'))
  and (lieu_arthur is null or lieu_arthur in ('Cabinet', 'Cube', 'Extérieur', 'Maison'))
  and (lieu_zoe is null or lieu_zoe in ('Cabinet', 'Cube', 'Extérieur', 'Maison')));
alter table public.repas drop constraint if exists repas_rempli_check;
alter table public.repas add constraint repas_rempli_check check (
  plat is not null or lieu is not null or lieu_arthur is not null or lieu_zoe is not null);
