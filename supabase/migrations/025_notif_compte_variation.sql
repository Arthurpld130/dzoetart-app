-- =====================================================================
-- Dzoetart — 025 : notification « Compte de Art », style C avec la variation depuis la veille (28/12/2026).
--   💳 391,72 €  ▼ 32,39 € vs hier
--   🐷 Épargne 270,04 €
-- La variation compare au solde envoyé la veille (photo prise à chaque envoi). Sans photo de la veille :
-- somme des opérations débitées datées d'hier ou d'aujourd'hui.
-- =====================================================================
create table if not exists public.budget_soldes_jour (
  jour       date primary key,
  solde      numeric(12,2) not null,
  created_at timestamptz not null default now()
);
alter table public.budget_soldes_jour enable row level security;  -- aucune policy : interne au serveur

create or replace function public.texte_compte(p_jour date) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  v_solde numeric := public._budget_solde();
  v_hier  numeric;
  v_diff  numeric;
  v_var   text;
begin
  select solde into v_hier from public.budget_soldes_jour where jour = p_jour - 1;
  if v_hier is not null then
    v_diff := v_solde - v_hier;
  else
    select coalesce(sum(case o.type when 'entree' then o.montant when 'depense' then -o.montant when 'remboursement' then -o.montant else 0 end), 0)
      into v_diff
    from public.budget_operations o, public.budget_depart d
    where d.id = 1 and o.statut = 'debite' and o.jour >= d.date_depart and o.jour >= p_jour - 1 and o.jour <= p_jour;
  end if;
  v_var := case when v_diff > 0 then '▲ ' || public.fr_euros(v_diff) || ' vs hier'
                when v_diff < 0 then '▼ ' || public.fr_euros(abs(v_diff)) || ' vs hier'
                else '= stable vs hier' end;
  return '💳 ' || public.fr_euros(v_solde) || '  ' || v_var
      || E'\n' || '🐷 Épargne ' || public.fr_euros(public._budget_epargne());
end $$;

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
      v_body := public.texte_compte(v_jour);
      insert into public.budget_soldes_jour (jour, solde) values (v_jour, public._budget_solde())
        on conflict (jour) do update set solde = excluded.solde;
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

revoke execute on function public.texte_compte(date), public.rappels_tick(timestamptz) from public, anon, authenticated;
