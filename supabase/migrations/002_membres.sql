-- Dzoetart — 002 : membres du foyer et mise en service des notifications.
insert into public.membres (email, prenom, role) values
  ('pilardarthur@gmail.com', 'Arthur', 'arthur'),
  ('arthurpilard@gmail.com', 'Arthur', 'arthur'),
  ('zoehapka@gmail.com', 'Zoé', 'zoe')
on conflict (email) do nothing;

update public.reglages set push_url = 'https://dzoetart-push.pilardarthur.workers.dev' where id = 1;
select public.push_register();
