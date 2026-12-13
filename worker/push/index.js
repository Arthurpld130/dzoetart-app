// Worker Cloudflare « dzoetart-push » : envoie les notifications Web Push de l'app Dzoetart.
//
// - GET  /vapid     → clé publique VAPID (créée au premier appel et gardée dans KV ; la clé privée ne sort jamais).
// - POST /register  → {token} : enregistre le jeton de la base Supabase. Accepté une seule fois.
// - POST /send      → Authorization: Bearer <jeton>, {messages:[{endpoint, p256dh, auth, title, body, url, tag}]}
//                     ← {sent, failed, gone:[endpoint]} (gone = téléphone désabonné, à oublier).
//
// Chiffrement des messages : RFC 8291 (aes128gcm) ; authentification : RFC 8292 (VAPID, ES256).
// Binding KV attendu : PUSH (clés VAPID et empreinte du jeton).

const SUBJECT = 'https://dzoetart.arthurpilard.com'
const MAX_MESSAGES = 45 // limite de sous-requêtes d'un Worker gratuit : 50
const te = new TextEncoder()

export const b64u = {
  enc(buf) {
    const b = new Uint8Array(buf)
    let s = ''
    for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i])
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  },
  dec(str) {
    const s = String(str).replace(/-/g, '+').replace(/_/g, '/')
    const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4))
    return Uint8Array.from(bin, (c) => c.charCodeAt(0))
  },
}

const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) { out.set(p, o); o += p.length }
  return out
}

async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8))
}

async function sha256hex(text) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(text)))
  return [...h].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// RFC 8291 : chiffre le message pour un abonnement (clé publique p256dh + secret auth du navigateur).
export async function encryptPayload(payload, p256dh, authSecret, rs = 4096) {
  const uaPublic = b64u.dec(p256dh)
  const auth = b64u.dec(authSecret)
  const as = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey))
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256))

  const ikm = await hkdf(auth, ecdh, concat(te.encode('WebPush: info\0'), uaPublic, asPublic), 32)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12)

  const plain = concat(te.encode(payload), new Uint8Array([2])) // un seul enregistrement, délimiteur 0x02
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, plain))

  const header = new Uint8Array(21 + asPublic.length)
  header.set(salt, 0)
  new DataView(header.buffer).setUint32(16, rs)
  header[20] = asPublic.length
  header.set(asPublic, 21)
  return concat(header, cipher)
}

// RFC 8292 : jeton VAPID signé pour le service de notification de l'abonnement.
export async function vapidAuth(endpoint, keys) {
  const aud = new URL(endpoint).origin
  const head = b64u.enc(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const body = b64u.enc(te.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT })))
  const key = await crypto.subtle.importKey('jwk', keys.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(`${head}.${body}`))
  return `vapid t=${head}.${body}.${b64u.enc(sig)}, k=${keys.publicKey}`
}

async function vapidKeys(env) {
  const saved = await env.PUSH.get('vapid', 'json')
  if (saved) return saved
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const keys = {
    publicKey: b64u.enc(await crypto.subtle.exportKey('raw', pair.publicKey)),
    privateJwk: await crypto.subtle.exportKey('jwk', pair.privateKey),
  }
  await env.PUSH.put('vapid', JSON.stringify(keys))
  return (await env.PUSH.get('vapid', 'json')) || keys
}

export async function sendOne(m, keys) {
  const payload = JSON.stringify({ title: String(m.title || '').slice(0, 120), body: String(m.body || '').slice(0, 400), url: m.url || SUBJECT, tag: m.tag || undefined })
  const body = await encryptPayload(payload, m.p256dh, m.auth)
  return fetch(m.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidAuth(m.endpoint, keys),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '36000',
      Urgency: 'high',
    },
    body,
  })
}

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Max-Age': '86400' }
const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...extra } })

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })

    if (request.method === 'GET' && pathname === '/vapid') {
      const keys = await vapidKeys(env)
      return json({ publicKey: keys.publicKey }, 200, { ...CORS, 'Cache-Control': 'public, max-age=3600' })
    }

    if (request.method === 'POST' && pathname === '/register') {
      if (await env.PUSH.get('token_hash')) return json({ error: 'déjà enregistré' }, 409)
      const { token } = await request.json().catch(() => ({}))
      if (typeof token !== 'string' || token.length < 32) return json({ error: 'jeton invalide' }, 400)
      await env.PUSH.put('token_hash', await sha256hex(token))
      return json({ ok: true }, 201)
    }

    if (request.method === 'POST' && pathname === '/send') {
      const expected = await env.PUSH.get('token_hash')
      const given = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '')
      if (!expected || !given || (await sha256hex(given)) !== expected) return json({ error: 'non autorisé' }, 401)
      const { messages } = await request.json().catch(() => ({}))
      if (!Array.isArray(messages)) return json({ error: 'messages attendus' }, 400)
      const keys = await vapidKeys(env)
      const list = messages.filter((m) => m && /^https:\/\//.test(m.endpoint || '') && m.p256dh && m.auth).slice(0, MAX_MESSAGES)
      const res = await Promise.allSettled(list.map((m) => sendOne(m, keys)))
      const out = { sent: 0, failed: 0, gone: [], errors: [] }
      res.forEach((r, i) => {
        if (r.status === 'fulfilled' && r.value.ok) out.sent++
        else {
          out.failed++
          const st = r.status === 'fulfilled' ? r.value.status : 0
          if (st === 404 || st === 410) out.gone.push(list[i].endpoint)
          else out.errors.push(st || String(r.reason).slice(0, 120))
        }
      })
      return json(out)
    }

    return json({ error: 'introuvable' }, 404)
  },
}
