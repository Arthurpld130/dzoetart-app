// Notifications sur le téléphone (Web Push). Envoi par le Worker « dzoetart-push ».
import { sb, ok } from './api.js'
export const PUSH_URL = 'https://dzoetart-push.pilardarthur.workers.dev'

const b64uToBytes = (s) => {
  const t = s.replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(t + '='.repeat((4 - (t.length % 4)) % 4)), (c) => c.charCodeAt(0))
}
const bytesToB64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export function pushEnv() {
  const ua = navigator.userAgent || ''
  const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  return { ios, android: /android/i.test(ua), standalone, supported, permission: supported ? Notification.permission : 'unsupported' }
}

async function registration() {
  const reg = (await navigator.serviceWorker.getRegistration()) || (await navigator.serviceWorker.register('/sw.js'))
  return reg.active ? reg : navigator.serviceWorker.ready
}

export async function currentSubscription() {
  if (!pushEnv().supported) return null
  const reg = await navigator.serviceWorker.getRegistration()
  return reg ? reg.pushManager.getSubscription() : null
}

// À appeler directement depuis un geste (toucher un bouton) : exigé par iPhone pour demander l'autorisation.
export async function enablePush() {
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error(perm === 'denied' ? 'NOTIF_BLOQUEES' : 'NOTIF_REFUSEE')
  const reg = await registration()
  const { publicKey } = await fetch(`${PUSH_URL}/vapid`).then((r) => { if (!r.ok) throw new Error('NOTIF_SERVICE'); return r.json() })
  let sub = await reg.pushManager.getSubscription()
  const key = sub && sub.options && sub.options.applicationServerKey
  if (sub && key && bytesToB64u(key) !== publicKey) { await sub.unsubscribe(); sub = null }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(publicKey) })
  const j = sub.toJSON()
  ok(await sb.rpc('push_subscribe', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth }))
  return sub
}

export async function disablePush() {
  const sub = await currentSubscription()
  if (!sub) return
  try { ok(await sb.rpc('push_unsubscribe', { p_endpoint: sub.endpoint })) } finally { await sub.unsubscribe() }
}
