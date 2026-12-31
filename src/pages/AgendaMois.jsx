import { useState } from 'react'
import { sb, ok, useDonnees } from '../lib/api.js'
import { plusJours, lundiDe, parse, LETTRES, fmtMois, fmtHeure, couvre, heureEvt } from '../lib/dates.js'
import { Icone } from '../ui.jsx'

// Vue mois façon Google Agenda, événements seulement : chaque jour coupé en deux, Art à gauche (bleu), Zoé à droite (orange).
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

  // Mois : seulement les événements de l'agenda.
  const { data } = useDonnees(async () => ({
    evts: await sb.from('evenements').select('*').lte('jour', fin).or(`jour.gte.${debut},jour_fin.gte.${debut}`).order('heure', { nullsFirst: true }).then(ok),
  }), [debut, fin], ['evenements'])

  // Événements d'un jour, rangés par côté : arthur | zoe | deux.
  function cotes(j) {
    const c = { arthur: [], zoe: [], deux: [] }
    if (!data) return c
    for (const e of data.evts.filter((e) => couvre(e, j)))
      c[e.pour].push({ k: 'e' + e.id, texte: (heureEvt(e, j) ? heureEvt(e, j) + ' ' : '') + e.titre, genre: 'evenement' })
    return c
  }

  const style = (qui, genre, fait) => {
    const couleur = qui === 'arthur' ? 'var(--arthur)' : qui === 'zoe' ? 'var(--zoe)' : 'var(--deux)'
    const fond = qui === 'arthur' ? 'var(--arthur-bg)' : qui === 'zoe' ? 'var(--zoe-bg)' : 'var(--deux-bg)'
    return genre === 'evenement'
      ? { background: couleur, color: 'var(--sur)' }
      : { background: fond, color: couleur, textDecoration: fait ? 'line-through' : undefined, opacity: fait ? 0.6 : 1 }
  }
  const puce = (qui) => (x) => (
    <span key={x.k} title={x.texte} style={{ display: 'block', fontSize: 9.5, lineHeight: '13px', fontWeight: 600, padding: '0 3px', borderRadius: 3, whiteSpace: 'nowrap', overflow: 'hidden', ...style(qui, x.genre, x.fait) }}>{x.texte}</span>
  )
  const plus = (n) => n > 0 && <span style={{ display: 'block', fontSize: 9.5, lineHeight: '12px', color: 'var(--gris)', paddingLeft: 2 }}>+{n}</span>

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button className="icone-btn" aria-label="Mois précédent" onClick={() => setMois(moisSuivant(mois, -1))}><Icone nom="gauche" /></button>
        <strong style={{ fontFamily: 'var(--titre)', fontSize: 18 }}>{fmtMois(premier)}</strong>
        <button className="icone-btn" aria-label="Mois suivant" onClick={() => setMois(moisSuivant(mois, 1))}><Icone nom="droite" /></button>
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 14, fontSize: 12, fontWeight: 600 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--arthur)' }}><span style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--arthur)' }} />Art</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--zoe)' }}><span style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--zoe)' }} />Zoé</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--deux)' }}><span style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--deux)' }} />Les deux</span>
      </div>
      <div role="grid" aria-label={`Agenda de ${fmtMois(premier)}`} style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 3 }}>
        {LETTRES.map((l, i) => <div key={i} role="columnheader" style={{ textAlign: 'center', fontSize: 11, fontWeight: 700, color: 'var(--gris)', padding: '2px 0' }}>{l}</div>)}
        {grille.map((j) => {
          const c = cotes(j)
          const horsMois = j.slice(0, 7) !== mois
          const estAuj = j === auj
          const n = c.arthur.length + c.zoe.length + c.deux.length
          return (
            <button key={j} type="button" role="gridcell" onClick={() => onChoisir(j)}
              aria-label={`${parse(j).getDate()} : ${n ? n + ' événement' + (n > 1 ? 's' : '') : 'rien'}`}
              style={{ minHeight: 92, padding: 3, background: 'var(--carte)', border: 0, borderRadius: 8, boxShadow: estAuj ? 'inset 0 0 0 1.5px var(--or)' : 'none', display: 'flex', flexDirection: 'column', gap: 2, textAlign: 'left', minWidth: 0, opacity: horsMois ? 0.4 : 1, overflow: 'hidden' }}>
              <span style={{ alignSelf: 'center', fontSize: 12, fontWeight: 700, color: estAuj ? 'var(--or)' : 'var(--encre)' }}>{parse(j).getDate()}</span>
              {c.deux.slice(0, 2).map(puce('deux'))}
              {plus(c.deux.length - 2)}
              <span style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, minWidth: 0 }}>
                {['arthur', 'zoe'].map((qui) => (
                  <span key={qui} style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, borderTop: `2px solid ${qui === 'arthur' ? 'var(--arthur)' : 'var(--zoe)'}`, paddingTop: 2 }}>
                    {c[qui].slice(0, MAX).map(puce(qui))}
                    {plus(c[qui].length - MAX)}
                  </span>
                ))}
              </span>
            </button>
          )
        })}
      </div>
      <p style={{ margin: 0, fontSize: 12, color: 'var(--gris)' }}>Les événements de l'agenda. Touche un jour pour le détail.</p>
    </>
  )
}
