-- Dzoetart — 007 : dettes d'Arthur reprises de son Google Sheet (13/12/2026).
insert into public.budget_dettes (nom, creancier, type, total, rembourse) values
  ('Crédit', 'Banque', 'Crédit conso', 11000.00, 0),
  ('Loyer Dec 26', 'Ge', 'Autre', 450.00, 450.00),
  ('Coaching Nov 2026', 'Mike', 'Autre', 500.00, 500.00),
  ('Coaching Dec 2026', 'Mike', 'Autre', 500.00, 0),
  ('Zoé Cash', 'Zoé', 'Autre', 2300.00, 0),
  ('Zoé Virement', 'Zoé', 'Autre', 500.00, 0),
  ('Zoé Avion Australie', 'Zoé', 'Autre', 2294.21, 0);
