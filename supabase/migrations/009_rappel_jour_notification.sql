-- Dzoetart — 009 : rappel du jour en notification seulement, plus d'e-mail (demande d'Arthur, 14/12/2026).
update public.rappels set par_email = false, par_push = true where systeme = 'journee';
