-- Dzoetart — 005 : épargne et entrées attendues d'Arthur (reprises de son Google Sheet, 13/12/2026).
insert into public.budget_epargne (compte, montant) values ('LDD', 10.04), ('LEP', 10.00), ('Assurance vie', 250.00)
on conflict (compte) do update set montant = excluded.montant;

insert into public.budget_operations (type, montant, categorie, jour, statut, libelle) values
  ('entree', 1000.00, 'Primes de course', '2026-11-01', 'a_venir', 'Général CDF'),
  ('entree', 6000.00, 'Primes de course', '2026-11-01', 'a_venir', 'Général CDM'),
  ('entree', 2800.00, 'Sponsoring', '2026-11-01', 'a_venir', 'Prime 2026 - SHOT'),
  ('entree', 1800.00, 'Sponsoring', '2026-11-01', 'a_venir', 'Prime 2026 - 100%'),
  ('entree', 1399.00, 'Rémunération / salaire', '2026-11-01', 'a_venir', 'Salaire'),
  ('entree', 620.00, 'Primes de course', '2026-11-12', 'a_venir', 'CDM Chongli'),
  ('entree', 490.00, 'Primes de course', '2026-11-16', 'a_venir', 'CDM Sarasota'),
  ('entree', 4000.00, 'Aides et bourses', '2026-12-04', 'a_venir', 'Aide Région Bretagne');
