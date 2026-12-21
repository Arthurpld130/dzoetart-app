import { useState } from 'react'
import { sb, ok, useDonnees } from '../lib/api.js'
import { plusJours, lundiDe, parse, isoDow, LETTRES, fmtMois, fmtHeure } from '../lib/dates.js'
import { Icone } from '../ui.jsx'

// Vue mois façon Google Agenda : chaque jour coupé en deux, Art à gauche (bleu), Zoé à droite (orange).
// Ce qui concerne les deux s'étale sur toute la largeur, en vert. Toucher un jour ouvre sa semaine.
const MAX = 3 // lignes visibles par côté avant « +n »

function moisSuivant(m, n) {
  const d = parse(m + '-01'); d.setMonth(d.getMonth() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export default function AgendaMois({ auj, depart, onChoisir }) {
  const [mois, setMois] = useState(depart.slice(0, 7))
  const premier = mois + '-01'
  const dernier = plusJours(moisSuivant(mois, 1) + '-01', -1)
  const debut = lundiDe(premier)
  const fin = plusJours(lundiDe(dernier), 6)
  const nbJours = Math.round((parse(fin) - parse(debut)) / 86400000) + 1
  const grille = Array.from({ length: nbJours }, (_, i) => plusJours(debut, i))

  const { data } = useDonnees(async () => {
    const [evts, taches, ptype, pjour] = await Promise.all([
      sb.from('evenements').select('*').gte('jour', debut).lte('jour', fin).order('heure', { nullsFirst: true }).then(ok),
      sb.from('taches').select('id,titre,pour,jour,fait,recurrence').eq('recurrence', 'aucune').gte('jour', debut).lte('jour', fin).then(ok),
      sb.from('planning_type').select('*').then(ok),
      sb.from('planning_jour').select('*').gte('jour', debut).lte('jour', fin).then(ok),
    ])
    return { evts, taches, ptype, pjour }
  }, [debut, fin], ['evenements', 'taches', 'planning_type', 'planning_jour'])

  function planning(qui, j) {
    const p = data.pjour.find((x) => x.qui === qui && x.jour === j) || data.ptype.find((x) => x.qui === qui && x.dow === isoDow(j))
    if (!p) return null
    const t = qui === 'arthur' ? [p.matin, p.aprem].map((s) => s?.trim()).filter(Boolean).join(' · ') : p.horaires?.trim()
    return t || null
  }

  // Éléments d'un jour, rangés par côté : arthur | zoe | deux.
  function cotes(j) {
    const c = { arthur: [], zoe: [], deux: [] }
    if (!data) return c
    for (const qui of ['arthur', 'zoe']) {
      const t = planning(qui, j)
      if (t) c[qui].push({ k: 'p' + qui, texte: t, genre: 'planning' })
    }
    for (const e of data.evts.filter((e) => e.jour === j))
      c[e.pour].push({ k: 'e' + e.id, texte: (e.heure ? fmtHeure(e.heure) + ' ' : '') + e.titre, genre: 'evenement' })
    for (const t of data.taches.filter((t) => t.jour === j))
      c[t.pour].push({ k: 't' + t.id, texte: t.titre, genre: 'tache', fait: t.fait })
    return c
  }

  const style = (qui, genre, fait) => {
    const couleur = qui === 'arthur' ? 'var(--arthur)' : qui === 'zoe' ? 'var(--zoe)' : 'var(--vert)'
    const fond = qui === 'arthur' ? 'var(--arthur-bg)' : qui === 'zoe' ? 'var(--zoe-bg)' : '#DDEFE6'
    return genre === 'evenement'
      ? { background: couleur, color: '#fff' }
      : { background: fond, color: couleur, textDecoration: fait ? 'line-through' : undefined, opacity: fait ? 0.6 : 1 }
  }
  const puce = (qui) => (x) => (
    <span key={x.k} title={x.texte} style={{ display: 'block', fontSize: 9.5, lineHeight: '13px', fontWeight: 600, padding: '0 3px', borderRadius: 3, whiteSpace: 'nowrap', overflow: 'hidden', ...style(qui, x.genre, x.fait) }}>{x.texte}</span>
  )
  const plus = (n) => n > 0 && <span style={{ display: 'block', fontSize: 9.5, lineHeight: '12px', color: 'var(--gris)', paddingLeft: 2 }}>+{n}</span>

  return (
    <section className="carte" style={{ padding: '12px 8px 10px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px 8px' }}>
        <button className="icone-btn" aria-label="Mois précédent" onClick={() => setMois(moisSuivant(mois, -1))}><Icone nom="gauche" /></button>
        <strong style={{ fontFamily: 'var(--titre)', fontSize: 18 }}>{fmtMois(premier)}</strong>
        <button className="icone-btn" aria-label="Mois suivant" onClick={() => setMois(moisSuivant(mois, 1))}><Icone nom="droite" /></button>
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 14, fontSize: 12, fontWeight: 600, paddingBottom: 8 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--arthur)' }}><span style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--arthur)' }} />Art</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--zoe)' }}><span style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--zoe)' }} />Zoé</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--vert)' }}><span style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--vert)' }} />Les deux</span>
      </div>
      <div role="grid" aria-label={`Agenda de ${fmtMois(premier)}`} style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', borderTop: '1px solid var(--gris-clair)', borderLeft: '1px solid var(--gris-clair)' }}>
        {LETTRES.map((l, i) => (
          <div key={i} role="columnheader" style={{ textAlign: 'center', fontSize: 11, fontWeight: 700, color: 'var(--gris)', padding: '4px 0', borderRight: '1px solid var(--gris-clair)', borderBottom: '1px solid var(--gris-clair)' }}>{l}</div>
        ))}
        {grille.map((j) => {
          const c = cotes(j)
          const horsMois = j.slice(0, 7) !== mois
          const estAuj = j === auj
          const n = c.arthur.length + c.zoe.length + c.deux.length
          return (
            <button key={j} type="button" role="gridcell" onClick={() => onChoisir(j)}
              aria-label={`${parse(j).getDate()} : ${n ? n + ' élément' + (n > 1 ? 's' : '') : 'rien'}`}
              style={{ minHeight: 92, padding: '3px 2px 4px', background: horsMois ? 'var(--fond)' : 'transparent', border: 0, borderRight: '1px solid var(--gris-clair)', borderBottom: '1px solid var(--gris-clair)', display: 'flex', flexDirection: 'column', gap: 2, textAlign: 'left', minWidth: 0, opacity: horsMois ? 0.55 : 1 }}>
              <span style={{ alignSelf: 'center', width: 22, height: 22, borderRadius: 11, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, background: estAuj ? 'var(--vert)' : 'transparent', color: estAuj ? '#fff' : 'var(--encre)' }}>{parse(j).getDate()}</span>
              {c.deux.slice(0, 2).map(puce('deux'))}
              {plus(c.deux.length - 2)}
              <span style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, minWidth: 0 }}>
                {['arthur', 'zoe'].map((qui) => (
                  <span key={qui} style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, borderTop: `2px solid ${qui === 'arthur' ? 'var(--arthur)' : 'var(--zoe)'}`, paddingTop: 2, opacity: c[qui].length ? 1 : 0.35 }}>
                    {c[qui].slice(0, MAX).map(puce(qui))}
                    {plus(c[qui].length - MAX)}
                  </span>
                ))}
              </span>
            </button>
          )
        })}
      </div>
      <p style={{ margin: '8px 4px 0', fontSize: 12, color: 'var(--gris)' }}>Clair : entraînement, horaires et tâches · Plein : rendez-vous de l'agenda. Touche un jour pour le détail.</p>
    </section>
  )
}
