import { useState } from 'react'
import { sb, ok, useDonnees } from '../lib/api.js'
import { plusJours, lundiDe, semaine, parse, isoDow, JOURS_COURTS, fmtMois, fmtHeure } from '../lib/dates.js'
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

// Semaine en liste (piste C) : un jour par ligne, la case d'Art et celle de Zoé côte à côte, puis les rendez-vous.
export default function AgendaSemaine({ auj, depart, onChoisir }) {
  const [lundi, setLundi] = useState(lundiDe(depart))
  const jours = semaine(lundi)
  const fin = plusJours(lundi, 6)

  const { data } = useDonnees(async () => {
    const [evts, ptype, pjour] = await Promise.all([
      sb.from('evenements').select('*').gte('jour', lundi).lte('jour', fin).order('heure', { nullsFirst: true }).then(ok),
      sb.from('planning_type').select('*').then(ok),
      sb.from('planning_jour').select('*').gte('jour', lundi).lte('jour', fin).then(ok),
    ])
    return { evts, ptype, pjour }
  }, [lundi], ['evenements', 'planning_type', 'planning_jour'])

  const planning = (qui, j) => data.pjour.find((x) => x.qui === qui && x.jour === j) || data.ptype.find((x) => x.qui === qui && x.dow === isoDow(j)) || null
  const couleur = { arthur: 'var(--arthur)', zoe: 'var(--zoe)', deux: 'var(--vert)' }
  const d1 = parse(lundi), d7 = parse(fin)
  const titreSemaine = d1.getMonth() === d7.getMonth() ? `${d1.getDate()} – ${d7.getDate()} ${fmtMois(fin).split(' ')[0].toLowerCase()}` : `${d1.getDate()} ${fmtMois(lundi).split(' ')[0].toLowerCase().slice(0, 4)}. – ${d7.getDate()} ${fmtMois(fin).split(' ')[0].toLowerCase().slice(0, 4)}.`

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button className="icone-btn" aria-label="Semaine précédente" onClick={() => setLundi(plusJours(lundi, -7))}><Icone nom="gauche" /></button>
        <button type="button" onClick={() => setLundi(lundiDe(auj))} style={{ background: 'none', border: 0, fontSize: 16, fontWeight: 700, color: 'var(--encre)' }}>{titreSemaine}</button>
        <button className="icone-btn" aria-label="Semaine suivante" onClick={() => setLundi(plusJours(lundi, 7))}><Icone nom="droite" /></button>
      </div>
      <section className="carte" style={{ padding: '2px 12px' }}>
        {!data && <p className="vide">Chargement…</p>}
        {data && jours.map((j, i) => {
          const pa = planning('arthur', j), pz = planning('zoe', j)
          const art = [pa?.matin, pa?.aprem].map((x) => x?.trim()).filter(Boolean).join(' · ')
          const zoe = pz?.horaires?.trim()
          const evts = data.evts.filter((e) => e.jour === j)
          const estAuj = j === auj
          return (
            <button key={j} type="button" onClick={() => onChoisir(j)} aria-label={`Voir le ${parse(j).getDate()}`}
              style={{ width: '100%', display: 'grid', gridTemplateColumns: '44px 1fr', gap: 10, padding: '10px 0', background: 'none', border: 0, borderBottom: i < 6 ? '1px solid var(--gris-clair)' : 0, textAlign: 'left', color: 'var(--encre)' }}>
              <span style={{ textAlign: 'center', borderRadius: 12, padding: '4px 0', alignSelf: 'start', background: estAuj ? 'var(--vert)' : 'var(--fond)', color: estAuj ? '#fff' : 'var(--encre)' }}>
                <span style={{ display: 'block', fontSize: 10 }}>{JOURS_COURTS[i]}</span><strong style={{ fontSize: 17 }}>{parse(j).getDate()}</strong>
              </span>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
                <span style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  <span style={{ background: 'var(--arthur-bg)', color: '#14306F', borderRadius: 8, padding: '5px 8px', fontSize: 12, minWidth: 0 }}><b>Art</b> {art || '—'}</span>
                  <span style={{ background: 'var(--zoe-bg)', color: '#6E2307', borderRadius: 8, padding: '5px 8px', fontSize: 12, minWidth: 0 }}><b>Zoé</b> {zoe || 'Repos'}</span>
                </span>
                {evts.length > 0 && (
                  <span style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {evts.map((e) => (
                      <span key={e.id} style={{ fontSize: 12, padding: '3px 8px', borderRadius: 8, background: couleur[e.pour], color: '#fff', fontWeight: 600 }}>{e.heure ? fmtHeure(e.heure) + ' ' : ''}{e.titre}</span>
                    ))}
                  </span>
                )}
              </span>
            </button>
          )
        })}
      </section>
    </>
  )
}
