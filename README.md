# Dzoetart — app du foyer

App d'Arthur et Zoé sur **dzoetart.arthurpilard.com** : accueil, agenda, tâches, repas, courses partagées, budget (détail réservé à Arthur, résumé pour Zoé), rappels personnalisés.

- Site : React (Vite), hébergé sur Cloudflare Pages.
- Données, comptes, droits : Supabase (projet `dzoetart`, Paris). Connexion par code reçu par e-mail ; seules les adresses de la table `membres` voient quelque chose.
- Rappels : tâche pg_cron toutes les 5 minutes (`rappels_tick`) ; notifications par le Worker `dzoetart-push` (dossier `worker/push`), e-mails par Resend (clé `resend_api_key` dans Vault).

## Base de données

1. Supabase › SQL Editor : exécuter `supabase/migrations/001_foyer.sql`.
2. Ajouter les membres : `insert into membres values ('adresse', 'Prénom', 'arthur' | 'zoe');`
3. Notifications : `update reglages set push_url = 'https://dzoetart-push.pilardarthur.workers.dev'; select push_register();`
4. E-mails des rappels : Vault › nouveau secret `resend_api_key` (clé Resend).

Tests en local (Postgres) : `./supabase/test/run.sh "psql -U postgres"`.

## Développement

```
npm install
VITE_SUPABASE_URL=… VITE_SUPABASE_ANON_KEY=… npm run dev
```
