-- =====================================================================
-- Dzoetart — 001 : base de l'app du foyer (Arthur & Zoé).
-- Tâches, agenda, repas, courses, budget (détail réservé à Arthur, résumé pour Zoé),
-- rappels personnalisés envoyés par notification (Worker « dzoetart-push ») et par e-mail (Resend).
-- Sécurité : seuls les e-mails de la table « membres » voient quelque chose (Row Level Security).
-- =====================================================================

do $$ begin
  create extension if not exists pg_net;
  create extension if not exists pg_cron;
exception when others then
  raise notice 'Extension indisponible : %', sqlerrm;
end $$;

-- ---------- Membres du foyer ----------
create table public.membres (
  email   text primary key check (email = lower(btrim(email))),
  prenom  text not null,
  role    text not null check (role in ('arthur', 'zoe'))
);
alter table public.membres enable row level security;

-- Rôle du compte connecté : 'arthur', 'zoe' ou null (inconnu).
create or replace function public.mon_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.membres where email = lower(coalesce(auth.jwt() ->> 'email', '')) limit 1
$$;
create or replace function public.est_membre() returns boolean
language sql stable security definer set search_path = public as $$
  select public.mon_role() is not null
$$;

-- Avant d'envoyer un code : l'adresse fait-elle partie du foyer ? (appelable sans être connecté)
create or replace function public.email_autorise(p_email text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membres where email = lower(btrim(p_email)))
$$;

create policy membres_lecture on public.membres for select to authenticated using (public.est_membre());

-- ---------- Réglages (une ligne) ----------
create table public.reglages (
  id        int primary key default 1 check (id = 1),
  app_url   text not null default 'https://dzoetart.arthurpilard.com',
  sender    text not null default 'Dzoetart <rappels@arthurpilard.com>',
  push_url  text
);
insert into public.reglages (id) values (1);
alter table public.reglages enable row level security;
create policy reglages_lecture on public.reglages for select to authenticated using (public.est_membre());

-- ---------- Tâches ----------
-- recurrence : aucune (jour facultatif), quotidien, jours (jours ISO 1 = lundi … 7 = dimanche), mensuel (jour_mois).
create table public.taches (
  id          uuid primary key default gen_random_uuid(),
  titre       text not null check (length(btrim(titre)) between 1 and 200),
  pour        text not null default 'deux' check (pour in ('arthur', 'zoe', 'deux')),
  recurrence  text not null default 'aucune' check (recurrence in ('aucune', 'quotidien', 'jours', 'mensuel')),
  jour        date,
  jours       smallint[] not null default '{}',
  jour_mois   smallint check (jour_mois between 1 and 31),
  fait        boolean not null default false,   -- tâches sans récurrence
  cree_par    text default lower(auth.jwt() ->> 'email'),
  created_at  timestamptz not null default now()
);
-- Tâches récurrentes : une ligne par jour coché.
create table public.taches_faites (
  tache_id  uuid not null references public.taches(id) on delete cascade,
  jour      date not null,
  primary key (tache_id, jour)
);

-- ---------- Agenda ----------
create table public.evenements (
  id          uuid primary key default gen_random_uuid(),
  titre       text not null check (length(btrim(titre)) between 1 and 200),
  jour        date not null,
  heure       time,
  pour        text not null default 'deux' check (pour in ('arthur', 'zoe', 'deux')),
  created_at  timestamptz not null default now()
);

-- ---------- Repas et courses ----------
create table public.repas (
  jour    date not null,
  moment  text not null check (moment in ('midi', 'soir')),
  plat    text not null check (length(btrim(plat)) between 1 and 120),
  primary key (jour, moment)
);
-- Ingrédients d'un plat : [{article, quantite, rayon}] — servent à remplir la liste de courses.
create table public.plats (
  nom          text primary key check (length(btrim(nom)) between 1 and 120),
  ingredients  jsonb not null default '[]'::jsonb check (jsonb_typeof(ingredients) = 'array')
);
create table public.courses (
  id          uuid primary key default gen_random_uuid(),
  article     text not null check (length(btrim(article)) between 1 and 120),
  quantite    text not null default '',
  rayon       text not null default 'Autre',
  fait        boolean not null default false,
  ajoute_par  text default lower(auth.jwt() ->> 'email'),
  created_at  timestamptz not null default now()
);

insert into public.plats (nom, ingredients) values
  ('Pâtes bolognaise', '[{"article":"Pâtes","quantite":"500 g","rayon":"Épicerie"},{"article":"Viande hachée","quantite":"500 g","rayon":"Viande"},{"article":"Sauce tomate","quantite":"1 pot","rayon":"Épicerie"}]'),
  ('Poulet, riz, petits pois', '[{"article":"Blancs de poulet","quantite":"500 g","rayon":"Viande"},{"article":"Riz","quantite":"500 g","rayon":"Épicerie"},{"article":"Petits pois","quantite":"1 boîte","rayon":"Légumes"}]'),
  ('Couscous poulet', '[{"article":"Semoule","quantite":"500 g","rayon":"Épicerie"},{"article":"Blancs de poulet","quantite":"500 g","rayon":"Viande"},{"article":"Carottes","quantite":"500 g","rayon":"Légumes"}]'),
  ('Steak haché, haricots verts', '[{"article":"Steaks hachés","quantite":"x 4","rayon":"Viande"},{"article":"Haricots verts","quantite":"1 sachet","rayon":"Légumes"}]');

-- ---------- Budget (détail : Arthur seul) ----------
create table public.budget_depart (
  id            int primary key default 1 check (id = 1),
  date_depart   date not null default current_date,
  solde_depart  numeric(12,2) not null default 0,
  epargne       numeric(12,2) not null default 0,
  dettes        numeric(12,2) not null default 0
);
insert into public.budget_depart (id) values (1);

-- type : depense, entree, dette (nouvelle dette, ne touche pas le solde), remboursement (sort du compte, réduit la dette).
-- statut : debite (déjà sur le compte) ou a_venir (compte seulement dans le solde « après débits à venir »).
create table public.budget_operations (
  id          uuid primary key default gen_random_uuid(),
  type        text not null check (type in ('depense', 'entree', 'dette', 'remboursement')),
  montant     numeric(12,2) not null check (montant > 0),
  categorie   text not null default 'Autre',
  jour        date not null default current_date,
  statut      text not null default 'debite' check (statut in ('debite', 'a_venir')),
  libelle     text not null default '',
  created_at  timestamptz not null default now()
);

-- Résumé : lisible par les deux (Zoé ne voit que ça). Montants calculés depuis la date de départ.
create or replace function public.budget_resume() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  d     public.budget_depart;
  v_deb numeric; v_av numeric; v_ep numeric; v_dt numeric; v_mois numeric; v_cour numeric;
  v_m0  date := date_trunc('month', (now() at time zone 'Europe/Paris'))::date;
begin
  if not public.est_membre() then raise exception 'NON_AUTORISE'; end if;
  select * into d from public.budget_depart where id = 1;
  select
    coalesce(sum(case when statut = 'debite' then case type when 'entree' then montant when 'depense' then -montant when 'remboursement' then -montant else 0 end end), 0),
    coalesce(sum(case when statut = 'a_venir' then case type when 'entree' then montant when 'depense' then -montant when 'remboursement' then -montant else 0 end end), 0),
    coalesce(sum(case when type = 'depense' and categorie = 'Épargne' and statut = 'debite' then montant end), 0),
    coalesce(sum(case type when 'dette' then montant when 'remboursement' then -montant else 0 end), 0),
    coalesce(sum(case when type = 'depense' and categorie <> 'Épargne' and jour >= v_m0 then montant end), 0),
    coalesce(sum(case when type = 'depense' and categorie = 'Courses' and jour >= v_m0 then montant end), 0)
  into v_deb, v_av, v_ep, v_dt, v_mois, v_cour
  from public.budget_operations where jour >= d.date_depart;
  return jsonb_build_object(
    'solde', d.solde_depart + v_deb,
    'solde_a_venir', d.solde_depart + v_deb + v_av,
    'epargne', d.epargne + v_ep,
    'dettes', greatest(d.dettes + v_dt, 0),
    'depense_mois', v_mois,
    'courses_mois', v_cour,
    'date_depart', d.date_depart);
end $$;

-- ---------- Rappels ----------
-- frequence : une_fois (date_unique), quotidien, jours (ISO 1 = lundi … 7), mensuel (jour_mois).
-- systeme = 'journee' : le rappel du jour, dont le contenu est le programme de la journée.
create table public.rappels (
  id             uuid primary key default gen_random_uuid(),
  titre          text not null check (length(btrim(titre)) between 1 and 120),
  message        text not null default '',
  pour           text not null default 'deux' check (pour in ('arthur', 'zoe', 'deux')),
  frequence      text not null default 'quotidien' check (frequence in ('une_fois', 'quotidien', 'jours', 'mensuel')),
  jours          smallint[] not null default '{}',
  jour_mois      smallint check (jour_mois between 1 and 31),
  date_unique    date,
  heure          time not null default '08:00',
  par_push       boolean not null default true,
  par_email      boolean not null default false,
  actif          boolean not null default true,
  systeme        text check (systeme in ('journee')),
  tache_id       uuid references public.taches(id) on delete set null,
  dernier_envoi  date,
  created_at     timestamptz not null default now()
);
insert into public.rappels (titre, message, pour, frequence, heure, par_push, par_email, systeme)
values ('Rappel du jour', 'Tâches, repas et agenda de la journée', 'deux', 'quotidien', '08:00', true, true, 'journee');

-- ---------- Notifications : un abonnement par téléphone ou navigateur ----------
create table public.push_abonnements (
  endpoint    text primary key check (endpoint ~ '^https://' and length(endpoint) < 1024),
  email       text not null,
  p256dh      text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth        text not null check (auth ~ '^[A-Za-z0-9_-]{16,32}$'),
  created_at  timestamptz not null default now()
);
alter table public.push_abonnements enable row level security;
create policy push_abonnements_moi on public.push_abonnements for select to authenticated
  using (email = lower(auth.jwt() ->> 'email'));

create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.est_membre() then raise exception 'NON_AUTORISE'; end if;
  insert into public.push_abonnements (endpoint, email, p256dh, auth)
  values (p_endpoint, lower(auth.jwt() ->> 'email'), p_p256dh, p_auth)
  on conflict (endpoint) do update set email = excluded.email, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
end $$;
create or replace function public.push_unsubscribe(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from public.push_abonnements where endpoint = p_endpoint and email = lower(auth.jwt() ->> 'email')
$$;

-- ---------- Règles d'accès ----------
do $$
declare t text;
begin
  foreach t in array array['taches', 'taches_faites', 'evenements', 'repas', 'plats', 'courses', 'rappels'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.est_membre()) with check (public.est_membre())', t || '_foyer', t);
  end loop;
  foreach t in array array['budget_depart', 'budget_operations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.mon_role() = ''arthur'') with check (public.mon_role() = ''arthur'')', t || '_arthur', t);
  end loop;
end $$;

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.taches, public.taches_faites, public.evenements, public.repas,
  public.plats, public.courses, public.rappels, public.budget_operations to authenticated;
grant select, update on public.budget_depart to authenticated;
grant select on public.membres, public.reglages, public.push_abonnements to authenticated;
revoke all on all tables in schema public from anon;
revoke truncate on all tables in schema public from authenticated;

-- Liste de courses, tâches et repas partagés en direct entre les deux téléphones.
do $$ begin
  alter publication supabase_realtime add table public.courses, public.taches, public.taches_faites, public.repas;
exception when others then
  raise notice 'Realtime : %', sqlerrm;
end $$;

-- =====================================================================
-- Envoi des rappels
-- =====================================================================
create or replace function public.html_esc(t text) returns text
language sql immutable set search_path = public as $$
  select replace(replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;')
$$;

-- « dimanche 13 décembre »
create or replace function public.fr_jour(d date) returns text
language sql immutable set search_path = public as $$
  select (array['lundi','mardi','mercredi','jeudi','vendredi','samedi','dimanche'])[extract(isodow from d)::int]
      || ' ' || extract(day from d)::int
      || ' ' || (array['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'])[extract(month from d)::int]
$$;

-- Le rappel ou la tâche tombe-t-il ce jour-là ?
create or replace function public.tombe_le(p_freq text, p_jours smallint[], p_jour_mois smallint, p_date date, p_jour date) returns boolean
language sql immutable set search_path = public as $$
  select case p_freq
    when 'quotidien' then true
    when 'jours' then extract(isodow from p_jour)::smallint = any(p_jours)
    when 'mensuel' then extract(day from p_jour)::int = least(p_jour_mois,
                        extract(day from (date_trunc('month', p_jour) + interval '1 month - 1 day'))::int)
    when 'une_fois' then p_date = p_jour
    when 'aucune' then p_date = p_jour
    else false end
$$;

-- Programme de la journée pour 'arthur', 'zoe' ou 'deux' : tâches à faire, repas, agenda.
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
    ), '[]'::jsonb))
$$;

-- Texte court du programme (notification).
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
$$;

-- E-mail du programme (rappel du jour) ou d'un rappel simple.
create or replace function public.rappel_email(p_to text, p_titre text, p_corps_html text, p_corps_texte text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'from', r.sender, 'to', jsonb_build_array(p_to), 'subject', p_titre,
    'html', '<div style="font-family:Arial,Helvetica,sans-serif;color:#1B1A18;font-size:15px;line-height:1.55;max-width:520px">'
         || '<p style="margin:0 0 4px;font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#6B665E">Dzoetart</p>'
         || '<p style="margin:0 0 14px;font-size:20px"><strong>' || public.html_esc(p_titre) || '</strong></p>'
         || p_corps_html
         || '<p style="margin:18px 0 0"><a href="' || public.html_esc(r.app_url) || '" style="color:#1F6F5C;font-weight:bold">Ouvrir l''app</a></p></div>',
    'text', p_titre || E'\n\n' || p_corps_texte || E'\n\n' || r.app_url)
  from public.reglages r where r.id = 1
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
       else '<p style="margin:0 0 6px"><strong>Agenda</strong></p><ul style="margin:0;padding-left:18px">' || (select string_agg('<li>' || public.html_esc(x) || '</li>', '') from jsonb_array_elements_text(p -> 'agenda') x) || '</ul>' end
$$;

-- Envoi aux téléphones par le Worker (jeton « push_token » dans Vault).
create or replace function public.push_send(p_messages jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_url   text;
  v_token text;
  v_n     int := coalesce(jsonb_array_length(p_messages), 0);
begin
  if v_n = 0 then return 0; end if;
  select push_url into v_url from public.reglages where id = 1;
  select decrypted_secret into v_token from vault.decrypted_secrets where name = 'push_token' limit 1;
  if coalesce(v_url, '') = '' or coalesce(v_token, '') = '' then return 0; end if;
  perform net.http_post(
    url     := rtrim(v_url, '/') || '/send',
    body    := jsonb_build_object('messages', p_messages),
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_token, 'Content-Type', 'application/json'),
    timeout_milliseconds := 20000);
  return v_n;
end $$;

-- Envoie les rappels dont l'heure est passée depuis moins d'une heure et qui ne sont pas encore partis aujourd'hui.
create or replace function public.rappels_tick(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_local  timestamp := p_now at time zone 'Europe/Paris';
  v_jour   date := v_local::date;
  v_heure  time := v_local::time;
  v_key    text;
  r        public.rappels;
  v_prog   jsonb;
  v_body   text;
  v_html   text;
  v_txt    text;
  v_push   jsonb;
  v_mails  jsonb;
  v_np     int := 0;
  v_ne     int := 0;
begin
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  for r in
    select * from public.rappels
    where actif and heure <= v_heure and heure > v_heure - interval '1 hour'
      and (dernier_envoi is null or dernier_envoi < v_jour)
      and public.tombe_le(frequence, jours, jour_mois, date_unique, v_jour)
  loop
    update public.rappels set dernier_envoi = v_jour, actif = (frequence <> 'une_fois') where id = r.id;

    if r.systeme = 'journee' then
      v_prog := public.programme_du_jour(v_jour, r.pour);
      v_body := public.programme_texte(v_prog);
      v_html := public.programme_html(v_prog);
      v_txt  := v_body;
    else
      v_body := coalesce(nullif(btrim(r.message), ''), r.titre);
      v_html := '<p style="margin:0">' || public.html_esc(v_body) || '</p>';
      v_txt  := v_body;
    end if;

    if r.par_push then
      select jsonb_agg(jsonb_build_object('endpoint', a.endpoint, 'p256dh', a.p256dh, 'auth', a.auth,
               'title', case when r.systeme = 'journee' then 'Ta journée · ' || public.fr_jour(v_jour) else r.titre end,
               'body', v_body, 'url', (select app_url from public.reglages where id = 1), 'tag', 'rappel-' || r.id))
        into v_push
      from public.push_abonnements a join public.membres m on m.email = a.email
      where r.pour = 'deux' or m.role = r.pour;
      v_np := v_np + public.push_send(v_push);
    end if;

    if r.par_email and coalesce(v_key, '') <> '' then
      select jsonb_agg(public.rappel_email(m.email,
               case when r.systeme = 'journee' then 'Ta journée · ' || public.fr_jour(v_jour) else r.titre end, v_html, v_txt))
        into v_mails
      from public.membres m where r.pour = 'deux' or m.role = r.pour;
      if v_mails is not null then
        perform net.http_post(url := 'https://api.resend.com/emails/batch', body := v_mails,
          headers := jsonb_build_object('Authorization', 'Bearer ' || v_key, 'Content-Type', 'application/json'));
        v_ne := v_ne + jsonb_array_length(v_mails);
      end if;
    end if;
  end loop;
  return jsonb_build_object('notifications', v_np, 'emails', v_ne);
exception when others then
  raise warning 'Rappels non envoyés : %', sqlerrm;
  return jsonb_build_object('erreur', sqlerrm);
end $$;

-- Notification d'essai sur les téléphones du compte connecté.
create or replace function public.push_test() returns int
language plpgsql security definer set search_path = public as $$
begin
  if not public.est_membre() then raise exception 'NON_AUTORISE'; end if;
  return public.push_send((
    select jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth,
      'title', 'Notifications activées', 'body', 'Tes rappels arriveront sur cet appareil.',
      'url', (select app_url from public.reglages where id = 1), 'tag', 'test'))
    from public.push_abonnements where email = lower(auth.jwt() ->> 'email')));
end $$;

-- Mise en service du Worker (une fois, depuis l'éditeur SQL) : jeton créé dans Vault, que personne ne voit.
create or replace function public.push_register() returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_url   text;
  v_token text;
begin
  select push_url into v_url from public.reglages where id = 1;
  if coalesce(v_url, '') = '' then raise exception 'Renseigne d''abord reglages.push_url'; end if;
  select decrypted_secret into v_token from vault.decrypted_secrets where name = 'push_token' limit 1;
  if v_token is null then
    v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
    perform vault.create_secret(v_token, 'push_token', 'Jeton du Worker dzoetart-push');
  end if;
  return net.http_post(url := rtrim(v_url, '/') || '/register',
    body := jsonb_build_object('token', v_token), headers := jsonb_build_object('Content-Type', 'application/json'));
end $$;

-- ---------- Droits sur les fonctions ----------
revoke execute on all functions in schema public from public, anon;
grant execute on function public.email_autorise(text) to anon, authenticated;
grant execute on function public.mon_role(), public.est_membre(), public.budget_resume(),
  public.push_subscribe(text, text, text), public.push_unsubscribe(text), public.push_test(),
  public.tombe_le(text, smallint[], smallint, date, date) to authenticated;
revoke execute on function public.push_send(jsonb), public.rappels_tick(timestamptz), public.push_register(),
  public.programme_du_jour(date, text), public.rappel_email(text, text, text, text) from authenticated;

-- ---------- Planification : toutes les 5 minutes ----------
do $$ begin
  perform cron.schedule('dzoetart-rappels', '*/5 * * * *', 'select public.rappels_tick()');
exception when others then
  raise notice 'pg_cron indisponible : %', sqlerrm;
end $$;
