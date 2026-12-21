import { useState, useEffect } from 'react'
import { sb, ok, useDonnees } from '../lib/api.js'
import { plusJours, lundiDe, semaine, parse, isoDow, JOURS_COURTS, fmtMois, fmtHeure } from '../lib/dates.js'
import { Icone } from '../ui.jsx'

// Semaine façon Google Agenda : heures à gauche, 7 colonnes, chaque jour coupé en deux (Art | Zoé).
// Blocs : horaires de travail de Zoé, entraînement d'Art, rendez-vous de l'agenda (1 h par défaut).
const H0 = 7, H1 = 22, PX = 40 // de 7 h à 22 h, 40 px par heure
const MATIN = [9 * 60, 12 * 60], APREM = [14 * 60, 17 * 60] // créneaux par défaut de l'entraînement

const enMin = (h, m) => Number(h) * 60 + Number(m || 0)
const hhmm = (min) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`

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

export default function AgendaSemaine({ auj, depart, onChoisir }) {
  const [lundi, setLundi] = useState(lundiDe(depart))
  const jours = semaine(lundi)
  const fin = plusJours(lundi, 6)
  const [maintenant, setMaintenant] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setMaintenant(new Date()), 60000); return () => clearInterval(t) }, [])

  const { data } = useDonnees(async () => {
    const [evts, ptype, pjour] = await Promise.all([
      sb.from('evenements').select('*').gte('jour', lundi).lte('jour', fin).order('heure', { nullsFirst: true }).then(ok),
      sb.from('planning_type').select('*').then(ok),
      sb.from('planning_jour').select('*').gte('jour', lundi).lte('jour', fin).then(ok),
    ])
    return { evts, ptype, pjour }
  }, [lundi], ['evenements', 'planning_type', 'planning_jour'])

  function planning(qui, j) {
    return data.pjour.find((x) => x.qui === qui && x.jour === j) || data.ptype.find((x) => x.qui === qui && x.dow === isoDow(j)) || null
  }

  // Blocs d'un jour, par couloir : arthur | zoe | deux ; plus les événements sans heure (bandeau du haut).
  function blocs(j) {
    const b = { arthur: [], zoe: [], deux: [], journee: [] }
    if (!data) return b
    const pa = planning('arthur', j)
    if (pa) {
      for (const [txt, def] of [[pa.matin, MATIN], [pa.aprem, APREM]]) {
        const t = txt?.trim(); if (!t) continue
        const p = plages(t, t)
        if (p.length) b.arthur.push(...p.map((x) => ({ ...x, genre: 'travail' })))
        else b.arthur.push({ debut: def[0], fin: def[1], titre: t, genre: 'travail' })
      }
    }
    const pz = planning('zoe', j)
    if (pz?.horaires?.trim()) b.zoe.push(...plages(pz.horaires, 'Travail').map((x) => ({ ...x, genre: 'travail' })))
    for (const e of data.evts.filter((e) => e.jour === j)) {
      if (!e.heure) { b.journee.push(e); continue }
      const d = enMin(...e.heure.split(':'))
      b[e.pour].push({ debut: d, fin: d + 60, titre: e.titre, genre: 'evenement', heure: e.heure })
    }
    return b
  }

  const couleur = { arthur: 'var(--arthur)', zoe: 'var(--zoe)', deux: 'var(--vert)' }
  const fond = { arthur: 'var(--arthur-bg)', zoe: 'var(--zoe-bg)', deux: '#DDEFE6' }
  const top = (min) => ((Math.max(min, H0 * 60) - H0 * 60) / 60) * PX
  const haut = (x) => Math.max(((Math.min(x.fin, H1 * 60) - Math.max(x.debut, H0 * 60)) / 60) * PX - 2, 14)

  const bloc = (qui) => (x, i) => (
    <span key={qui + i} title={`${x.titre} · ${hhmm(x.debut)} - ${hhmm(x.fin)}`}
      style={{ position: 'absolute', left: 1, right: 1, top: top(x.debut) + 1, height: haut(x), borderRadius: 4, padding: '2px 0', overflow: 'hidden', fontWeight: 600, display: 'flex', justifyContent: 'center', zIndex: x.genre === 'evenement' ? 2 : 1,
        ...(x.genre === 'evenement' ? { background: couleur[qui], color: '#fff' } : { background: fond[qui], color: couleur[qui], borderLeft: `3px solid ${couleur[qui]}` }) }}>
      <span style={{ display: 'block', writingMode: 'vertical-rl', transform: 'rotate(180deg)', whiteSpace: 'nowrap', overflow: 'hidden', maxHeight: '100%', fontSize: 10, lineHeight: '12px' }}>
        {x.titre} <span style={{ fontWeight: 500, opacity: 0.85 }}>{hhmm(x.debut)}</span>
      </span>
    </span>
  )

  const nowMin = maintenant.getHours() * 60 + maintenant.getMinutes()
  const heures = Array.from({ length: H1 - H0 }, (_, i) => H0 + i)

  return (
    <section className="carte" style={{ padding: '12px 6px 10px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px 8px' }}>
        <button className="icone-btn" aria-label="Semaine précédente" onClick={() => setLundi(plusJours(lundi, -7))}><Icone nom="gauche" /></button>
        <button type="button" onClick={() => setLundi(lundiDe(auj))} style={{ background: 'none', border: 0, fontFamily: 'var(--titre)', fontSize: 18, fontWeight: 700, color: 'var(--encre)' }}>{fmtMois(lundi)}</button>
        <button className="icone-btn" aria-label="Semaine suivante" onClick={() => setLundi(plusJours(lundi, 7))}><Icone nom="droite" /></button>
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 14, fontSize: 12, fontWeight: 600, paddingBottom: 8 }}>
        {[['arthur', 'Art'], ['zoe', 'Zoé'], ['deux', 'Les deux']].map(([k, n]) => (
          <span key={k} style={{ display: 'flex', alignItems: 'center', gap: 5, color: couleur[k] }}><span style={{ width: 10, height: 10, borderRadius: 3, background: couleur[k] }} />{n}</span>
        ))}
      </div>

      {/* En-têtes des jours + bandeau « toute la journée » */}
      <div style={{ display: 'grid', gridTemplateColumns: '28px repeat(7, minmax(0, 1fr))' }}>
        <span />
        {jours.map((j, i) => {
          const b = blocs(j)
          return (
            <button key={j} type="button" onClick={() => onChoisir(j)} aria-label={`Voir le ${parse(j).getDate()}`}
              style={{ background: 'none', border: 0, padding: '2px 0 4px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, minWidth: 0 }}>
              <small style={{ fontSize: 10, fontWeight: 700, color: j === auj ? 'var(--vert)' : 'var(--gris)' }}>{JOURS_COURTS[i]}</small>
              <span style={{ width: 26, height: 26, borderRadius: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700, background: j === auj ? 'var(--vert)' : 'transparent', color: j === auj ? '#fff' : 'var(--encre)' }}>{parse(j).getDate()}</span>
              {b.journee.map((e) => (
                <span key={e.id} style={{ width: '100%', fontSize: 9.5, lineHeight: '13px', fontWeight: 600, padding: '0 2px', borderRadius: 3, whiteSpace: 'nowrap', overflow: 'hidden', background: couleur[e.pour], color: '#fff', textAlign: 'left' }}>{e.titre}</span>
              ))}
            </button>
          )
        })}
      </div>

      {/* Grille horaire */}
      <div style={{ display: 'grid', gridTemplateColumns: '28px repeat(7, minmax(0, 1fr))', borderTop: '1px solid var(--gris-clair)' }}>
        <div style={{ position: 'relative', height: (H1 - H0) * PX }}>
          {heures.map((h) => <span key={h} style={{ position: 'absolute', top: (h - H0) * PX - 6, right: 4, fontSize: 9.5, color: 'var(--gris)' }}>{h > H0 ? `${h}h` : ''}</span>)}
        </div>
        {jours.map((j) => {
          const b = blocs(j)
          return (
            <div key={j} role="button" tabIndex={0} aria-label={`Voir le ${parse(j).getDate()}`} onClick={() => onChoisir(j)} onKeyDown={(e) => e.key === 'Enter' && onChoisir(j)}
              style={{ position: 'relative', height: (H1 - H0) * PX, borderLeft: '1px solid var(--gris-clair)', background: j === auj ? 'rgba(31,111,92,0.04)' : undefined,
                backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${PX - 1}px, var(--gris-clair) ${PX - 1}px, var(--gris-clair) ${PX}px)` }}>
              <div style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                {['arthur', 'zoe'].map((qui) => (
                  <div key={qui} style={{ position: 'relative', minWidth: 0 }}>{b[qui].map(bloc(qui))}</div>
                ))}
              </div>
              <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>{b.deux.map(bloc('deux'))}</div>
              {j === auj && nowMin >= H0 * 60 && nowMin <= H1 * 60 && (
                <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: top(nowMin), height: 2, background: '#D93025', zIndex: 3 }}>
                  <span style={{ position: 'absolute', left: -4, top: -3, width: 8, height: 8, borderRadius: 4, background: '#D93025' }} />
                </span>
              )}
            </div>
          )
        })}
      </div>
      <p style={{ margin: '8px 4px 0', fontSize: 12, color: 'var(--gris)' }}>Clair : horaires de travail et entraînement (Matin 9h-12h, A.M 14h-17h si aucune heure n'est saisie) · Plein : rendez-vous. Touche un jour pour le détail.</p>
    </section>
  )
}
