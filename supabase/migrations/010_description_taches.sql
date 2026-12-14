-- Dzoetart — 010 : description facultative des tâches (14/12/2026).
alter table public.taches add column if not exists description text not null default '' check (length(description) <= 1000);
