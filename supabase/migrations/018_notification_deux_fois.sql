-- =====================================================================
-- Dzoetart — 018 : notification en deux fois (demande d'Arthur, 20/12/2026).
--   8 h  « AUJOURD'HUI (…) »   : entraînement, planning, tâches   (rappel système « journee »)
--   9 h  « COMPTE DE ART (…) » : solde du compte d'Arthur          (rappel système « compte », créé COUPÉ)
-- =====================================================================

alter table public.rappels drop constraint if exists rappels_systeme_check;
alter table public.rappels add constraint rappels_systeme_check check (systeme in ('journee', 'compte'));
create unique index if not exists rappels_systeme_unique on public.rappels (systeme) where systeme is not null;

update public.rappels set message = 'Entraînement, planning et tâches de la journée' where systeme = 'journee';
insert into public.rappels (titre, message, pour, frequence, heure, par_push, par_email, actif, systeme)
select 'Compte de Art', 'Solde du compte d''Arthur', 'arthur', 'quotidien', '09:00', true, false, false, 'compte'
where not exists (select 1 from public.rappels where systeme = 'compte');

create or replace function public.titre_rappel(p_systeme text, p_titre text, d date) returns text
language sql immutable set search_path = public as $$
  select case p_systeme
    when 'journee' then public.titre_journee(d)
    when 'compte'  then 'COMPTE DE ART (' || upper(left(public.fr_jour(d), 1)) || substr(public.fr_jour(d), 2) || ')'
    else p_titre end
$$;

-- 8 h : plus de ligne « Compte Arthur » (elle part à 9 h).
create or replace function public.programme_texte(p jsonb) returns text
language sql immutable set search_path = public as $$
  select concat_ws(E'\n',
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

    if r.systeme = 'compte' then
      v_body := 'Compte Arthur : ' || public.fr_euros(public._budget_solde());
      v_html := '<p style="margin:0">' || public.html_esc(v_body) || '</p>';
      v_txt  := v_body;
    elsif r.systeme = 'journee' then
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
               'title', public.titre_rappel(r.systeme, r.titre, v_jour),
               'body', v_body, 'url', (select app_url from public.reglages where id = 1), 'tag', 'rappel-' || r.id))
        into v_push
      from public.push_abonnements a join public.membres m on m.email = a.email
      where r.pour = 'deux' or m.role = r.pour;
      v_np := v_np + public.push_send(v_push);
    end if;

    if r.par_email and coalesce(v_key, '') <> '' then
      select jsonb_agg(public.rappel_email(m.email,
               public.titre_rappel(r.systeme, r.titre, v_jour), v_html, v_txt))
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

revoke execute on function public.rappels_tick(timestamptz), public.titre_rappel(text, text, date) from public, anon, authenticated;
