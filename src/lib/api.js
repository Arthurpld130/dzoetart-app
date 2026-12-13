// Accès aux données : projet Supabase « dzoetart ».
// La clé « publishable » est faite pour être dans le navigateur : la sécurité vient des règles
// d'accès de la base (Row Level Security), qui ne montrent rien à une adresse hors du foyer.
import { createClient } from '@supabase/supabase-js'
import { useEffect, useState, useCallback } from 'react'

const URL = import.meta.env.VITE_SUPABASE_URL || 'https://oxqzsvgjqjbbjxfrlzte.supabase.co'
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_N8tMgVeQ66UfN06mOmxjZA_SXN9RYoQ'

export const sb = createClient(URL, KEY, {
  auth: { flowType: 'implicit', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})

export const ok = ({ data, error }) => {
  if (error) throw error
  return data
}
const lower = (s) => String(s || '').trim().toLowerCase()

export async function envoyerCode(email) {
  const autorise = ok(await sb.rpc('email_autorise', { p_email: lower(email) }))
  if (!autorise) throw new Error('ADRESSE_INCONNUE')
  ok(await sb.auth.signInWithOtp({ email: lower(email), options: { emailRedirectTo: location.origin, shouldCreateUser: true } }))
}
export async function verifierCode(email, token) {
  ok(await sb.auth.verifyOtp({ email: lower(email), token: String(token).trim(), type: 'email' }))
}

export function message(err) {
  const m = String(err?.message || err || '')
  if (m.includes('ADRESSE_INCONNUE')) return "Cette adresse ne fait pas partie du foyer."
  if (/token has expired|invalid/i.test(m)) return 'Code incorrect ou expiré. Demande un nouveau code.'
  if (/rate limit|security purposes/i.test(m)) return 'Trop de demandes. Attends une minute avant de redemander un code.'
  if (/fetch|network/i.test(m)) return 'Pas de connexion internet.'
  if (m.includes('NOTIF_BLOQUEES')) return 'Les notifications sont bloquées pour ce site dans les réglages du téléphone.'
  if (m.includes('NOTIF_REFUSEE')) return 'Notifications refusées.'
  return 'Une erreur est survenue. Réessaie.'
}

// Lit une requête et la relance quand les tables indiquées changent (l'autre téléphone, par exemple).
export function useDonnees(charger, deps = [], tablesEnDirect = []) {
  const [data, setData] = useState(null)
  const [erreur, setErreur] = useState(null)
  const recharger = useCallback(() => {
    charger().then(setData, (e) => setErreur(e))
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { recharger() }, [recharger])
  useEffect(() => {
    if (!tablesEnDirect.length) return
    const canal = sb.channel('direct-' + tablesEnDirect.join('-') + '-' + Math.random().toString(36).slice(2))
    for (const t of tablesEnDirect) canal.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => recharger())
    canal.subscribe()
    const auRetour = () => { if (document.visibilityState === 'visible') recharger() }
    document.addEventListener('visibilitychange', auRetour)
    return () => { sb.removeChannel(canal); document.removeEventListener('visibilitychange', auRetour) }
  }, [recharger]) // eslint-disable-line react-hooks/exhaustive-deps
  return { data, erreur, recharger, setData }
}
