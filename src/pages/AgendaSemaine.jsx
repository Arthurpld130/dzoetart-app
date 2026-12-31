import { useState } from 'react'
import { sb, ok, useDonnees } from '../lib/api.js'
import { plusJours, lundiDe, semaine, parse, isoDow, JOURS_COURTS, fmtCourt, couvre, heureEvt } from '../lib/dates.js'
import { Icone } from '../ui.jsx'

// Créneaux par défaut de l'entraînement quand aucune heure n'est saisie.
export const MATIN = [9 * 60, 12 * 60], APREM = [14 * 60, 17 * 60]

export const enMin = (h, m) => Number(h) * 60 + Number(m || 0)
export const hhmm = (min) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`

// « 9:45 - 17:00 + visite (17h/17h30) » → [{debut, fin, titre: 'Travail'}, {…, titre: 'Visite'}]
export function plages(texte, defaut) {
  const out = []
  for (const morceau of (texte || '').split('+')) {
    const m = morceau.match(/(\d{1,2})(?:[:hH](\d{2}))?\s*h?\s*(?:-|–|à|\/)\s*(\d{1,2})(?:[:hH](\d{2}))?/)
    if (!m) continue
    const debut = enMin(m[1], m[2]), fin = enMin(m[3], m[4])
    if (!(fin > debut)) continue
    const reste = morceau.replace(m[0], '').replace(/[()+]/g, '').trim()
    out.push({ debut, fin, titre: reste ? reste[0].toUpperCase() + reste.slice(1) : defaut })
  }
  return out
}

// ---- Planning : textes et blocs à partir d'une ligne (semaine type ou jour précis) ----
const ST = { repos: 'Repos', vacances: 'Vacances' }
// Heures insécables : « (9h30-12h) » ne se coupe jamais en deux.
export const insecable = (t) => (t || '').replace(/\d[\dh]*-\d[\dh]*/g, (m) => m.replace('-', '\u2011'))
export const fmtH = (t) => (t ? t.slice(0, 5).replace(/^0/, '').replace(':', 'h').replace(/h00$/, 'h') : '')
export const plageTxt = (d, f) => (d && f ? `${fmtH(d)}-${fmtH(f)}` : d ? `dès ${fmtH(d)}` : f ? `jusqu'à ${fmtH(f)}` : '')
const creneau = (act, d, f) => { const a = act?.trim(); const h = plageTxt(d, f); return a && h ? `${a} (${h})` : a || h }
export function texteArt(p, court = false) {
  if (!p) return ''
  if (ST[p.statut]) return ST[p.statut]
  const m = creneau(p.matin, p.d1, p.f1), am = creneau(p.aprem, p.d2, p.f2)
  return court ? [m, am].filter(Boolean).join(' · ') : [m && `Matin : ${m}`, am && `A.M : ${am}`].filter(Boolean).join(' / ')
}
export function texteZoe(p) {
  if (!p) return ''
  if (ST[p.statut]) return ST[p.statut]
  return [plageTxt(p.d1, p.f1), p.horaires?.trim()].filter(Boolean).join(' + ')
}
const enMinT = (t) => (t ? enMin(...t.split(':')) : null)
export function blocsArt(p) {
  if (!p || (p.statut || 'normal') !== 'normal') return []
  const out = []
  for (const [act, d, f, def] of [[p.matin, p.d1, p.f1, MATIN], [p.aprem, p.d2, p.f2, APREM]]) {
    const a = act?.trim(); const dm = enMinT(d), fm = enMinT(f)
    if (!a && dm == null && fm == null) continue
    if (dm != null || fm != null) { const debut = dm ?? (fm - 60), fin = fm ?? (dm + 60); out.push({ debut, fin: Math.max(fin, debut + 15), titre: a || 'Entraînement' }); continue }
    const pl = plages(a, a)
    out.push(...(pl.length ? pl : [{ debut: def[0], fin: def[1], titre: a }]))
  }
  return out
}
export function blocsZoe(p) {
  if (!p || (p.statut || 'normal') !== 'normal') return []
  const out = []
  const dm = enMinT(p.d1), fm = enMinT(p.f1)
  if (dm != null || fm != null) out.push({ debut: dm ?? (fm - 60), fin: fm ?? (dm + 60), titre: 'Travail' })
  if (p.horaires?.trim()) out.push(...plages(p.horaires, out.length ? 'Autre' : 'Travail'))
  return out
}

// Semaine en liste (piste C) : un jour par ligne, la case d'Art et celle de Zoé côte à côte, puis les rendez-vous.
export default function AgendaSemaine({ auj, depart, onChoisir }) {
  const [lundi, setLundi] = useState(lundiDe(depart))
  const jours = semaine(lundi)
  const fin = plusJours(lundi, 6)

  const { data } = useDonnees(async () => {
    const [evts, ptype, pjour] = await Promise.all([
      sb.from('evenements').select('*').lte('jour', fin).or(`jour.gte.${lundi},jour_fin.gte.${lundi}`).order('heure', { nullsFirst: true }).then(ok),
      sb.from('planning_type').select('*').then(ok),
      sb.from('planning_jour').select('*').gte('jour', lundi).lte('jour', fin).then(ok),
    ])
    return { evts, ptype, pjour }
  }, [lundi], ['evenements', 'planning_type', 'planning_jour'])

  const planning = (qui, j) => data.pjour.find((x) => x.qui === qui && x.jour === j) || data.ptype.find((x) => x.qui === qui && x.dow === isoDow(j)) || null
  const d1 = parse(lundi), d7 = parse(fin)
  const court = (j) => fmtCourt(j).replace(/^\S+ /, '')
  const titreSemaine = d1.getMonth() === d7.getMonth() ? `${d1.getDate()} – ${court(fin)}` : `${court(lundi)} – ${court(fin)}`

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button className="icone-btn" aria-label="Semaine précédente" onClick={() => setLundi(plusJours(lundi, -7))}><Icone nom="gauche" /></button>
        <button type="button" onClick={() => setLundi(lundiDe(auj))} style={{ background: 'none', border: 0, fontSize: 16, fontWeight: 700, color: 'var(--encre)' }}>{titreSemaine}</button>
        <button className="icone-btn" aria-label="Semaine suivante" onClick={() => setLundi(plusJours(lundi, 7))}><Icone nom="droite" /></button>
      </div>
      <section className="carte sj">
        {!data && <p className="vide">Chargement…</p>}
        {data && jours.map((j, i) => {
          const art = texteArt(planning('arthur', j), true), zoe = texteZoe(planning('zoe', j))
          const evts = data.evts.filter((e) => couvre(e, j))
          return (
            <button key={j} type="button" onClick={() => onChoisir(j)} aria-label={`Voir le ${parse(j).getDate()}`} className={j === auj ? 'sj-j auj' : 'sj-j'}>
              <span className="sj-d"><span>{JOURS_COURTS[i]}</span><strong>{parse(j).getDate()}</strong></span>
              <span className="sj-c">
                {evts.length > 0 && <span className="sj-e">{evts.map((e) => <span key={e.id} className={`puce-evt e-${e.pour}`}>{heureEvt(e, j) && <small>{heureEvt(e, j)}</small>}{e.titre}</span>)}</span>}
                <span className="sj-p">
                  <span className="puce-p p1"><small>Art</small>{(art || '—').split(' · ').map((x, k) => <span key={k}>{insecable(x)}</span>)}</span>
                  <span className="puce-p p2"><small>Zoé</small><span>{insecable(zoe || 'Repos')}</span></span>
                </span>
              </span>
            </button>
          )
        })}
      </section>
    </>
  )
}
