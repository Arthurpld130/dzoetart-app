# dzoetart-push

Worker Cloudflare qui envoie les notifications Web Push de l'app Dzoetart (rappels).

- URL : https://dzoetart-push.pilardarthur.workers.dev
- KV : `dzoetart-push` (binding `PUSH`) — clés VAPID (créées au premier appel de `/vapid`) et empreinte du jeton.
- La base Supabase appelle `/send` avec le jeton `push_token` rangé dans Vault (créé par `select public.push_register()`).

Déploiement : téléverser `index.js` (module) avec le binding KV `PUSH`.
