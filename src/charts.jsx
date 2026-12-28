// Graphiques du budget en SVG (sans bibliothèque) : anneau, courbe, barres groupées, jauges.
// Couleurs : palette catégorielle validée (ordre fixe, une couleur par catégorie, jamais réattribuée).
import { useState } from 'react'
import { euros } from './lib/dates.js'

export const CATEGORIES_DEPENSES = ['Courses', 'Logement', 'Transport', 'Abonnements', 'Loisirs', 'Santé', 'Sport', 'Autre', 'Restaurants / sorties', 'Déplacements compétitions', 'Vêtements', 'Cadeaux', 'Maison']
// Une couleur fixe par catégorie (la couleur suit la catégorie, jamais son rang). Les 8 premières : palette validée ;
// les 5 ajoutées le 28/12/2026 : teintes foncées des mêmes familles, toujours accompagnées de leur nom (tuiles, étiquettes).
const COULEURS = {
  Courses: '#257de0', Logement: '#f47230', Transport: '#00b894', Abonnements: '#f2a600', Loisirs: '#ee7fac', Santé: '#008a17', Sport: '#6a4ce2', Autre: '#ec4647',
  'Restaurants / sorties': '#b8501c', 'Déplacements compétitions': '#1757ac', Vêtements: '#b0306a', Cadeaux: '#9a6b00', Maison: '#00806a',
}
export const COULEURS_SOMBRES = ['Sport', 'Courses', 'Santé', 'Autre', 'Restaurants / sorties', 'Déplacements compétitions', 'Vêtements', 'Cadeaux', 'Maison']
export const couleurCategorie = (c) => COULEURS[c] || '#8A857C'
export const SERIE_ENTREES = '#257de0'
export const SERIE_DEPENSES = '#f47230'

const ENCRE = 'var(--encre)'
const GRIS = 'var(--gris)'
const GRILLE = 'var(--gris-clair)'
const arrondi = (v) => euros(Math.round(v)).replace(/,00\s/, ' ')
const court = (v) => {
  const a = Math.abs(v)
  if (a >= 1000) return `${(v / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} k€`
  return `${Math.round(v)} €`
}

// ---------- Anneau (dépenses par catégorie) ----------
export function Anneau({ parts, total }) {
  const [actif, setActif] = useState(null)
  const R = 70, r = 46, C = 90
  let angle = -Math.PI / 2
  const arcs = parts.map((p) => {
    const a = (p.valeur / total) * Math.PI * 2
    const a0 = angle, a1 = angle + a
    angle = a1
    const gap = parts.length > 1 ? 0.012 : 0
    const pt = (rad, t) => [C + rad * Math.cos(t), C + rad * Math.sin(t)]
    const [x0, y0] = pt(R, a0 + gap), [x1, y1] = pt(R, a1 - gap)
    const [x2, y2] = pt(r, a1 - gap), [x3, y3] = pt(r, a0 + gap)
    const grand = a1 - a0 > Math.PI ? 1 : 0
    const d = parts.length === 1
      ? `M ${C} ${C - R} A ${R} ${R} 0 1 1 ${C - 0.01} ${C - R} L ${C - 0.01} ${C - r} A ${r} ${r} 0 1 0 ${C} ${C - r} Z`
      : `M ${x0} ${y0} A ${R} ${R} 0 ${grand} 1 ${x1} ${y1} L ${x2} ${y2} A ${r} ${r} 0 ${grand} 0 ${x3} ${y3} Z`
    return { ...p, d }
  })
  const sel = actif != null ? parts[actif] : null
  return (
    <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
      <svg viewBox="0 0 180 180" width="160" height="160" role="img" aria-label="Répartition des dépenses par catégorie" style={{ flex: 'none' }}>
        {arcs.map((a, i) => (
          <path key={a.nom} d={a.d} fill={couleurCategorie(a.nom)} opacity={actif == null || actif === i ? 1 : 0.35}
            onMouseEnter={() => setActif(i)} onMouseLeave={() => setActif(null)} onClick={() => setActif(actif === i ? null : i)} style={{ cursor: 'pointer' }} />
        ))}
        <text x={C} y={C - 4} textAnchor="middle" fontSize="16" fontWeight="700" style={{ fill: ENCRE }}>{sel ? arrondi(sel.valeur) : arrondi(total)}</text>
        <text x={C} y={C + 14} textAnchor="middle" fontSize="11" style={{ fill: GRIS }}>{sel ? sel.nom : 'au total'}</text>
      </svg>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, flex: 1, minWidth: 150, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {parts.map((p, i) => (
          <li key={p.nom} onMouseEnter={() => setActif(i)} onMouseLeave={() => setActif(null)}
            style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: actif === i ? 600 : 400 }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: couleurCategorie(p.nom), flex: 'none' }} />
            <span style={{ flex: 1 }}>{p.nom}</span>
            <span style={{ color: GRIS, fontSize: 12 }}>{Math.round((p.valeur / total) * 100)} %</span>
            <span style={{ minWidth: 72, textAlign: 'right' }}>{arrondi(p.valeur)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ---------- Courbe (évolution du solde) ----------
export function Courbe({ points, libelle }) {
  // points : [{ x: 'AAAA-MM-JJ', y: nombre, etiquette }]
  const [i, setI] = useState(null)
  const W = 340, H = 170, G = 44, D = 10, Hh = 12, B = 24
  const ys = points.map((p) => p.y)
  let min = Math.min(...ys), max = Math.max(...ys)
  if (min === max) { min -= 100; max += 100 }
  const pad = (max - min) * 0.1
  min -= pad; max += pad
  const X = (k) => G + (k / Math.max(points.length - 1, 1)) * (W - G - D)
  const Y = (v) => Hh + (1 - (v - min) / (max - min)) * (H - Hh - B)
  const graduations = [0, 0.5, 1].map((t) => min + t * (max - min))
  const d = points.map((p, k) => `${k ? 'L' : 'M'} ${X(k).toFixed(1)} ${Y(p.y).toFixed(1)}`).join(' ')
  const etiquettesX = [0, Math.floor((points.length - 1) / 2), points.length - 1].filter((v, k, a) => a.indexOf(v) === k)
  function survol(e) {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * W
    const k = Math.round(((x - G) / (W - G - D)) * (points.length - 1))
    setI(Math.max(0, Math.min(points.length - 1, k)))
  }
  const p = i != null ? points[i] : null
  return (
    <div style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={libelle} onPointerMove={survol} onPointerDown={survol} onPointerLeave={() => setI(null)} style={{ touchAction: 'pan-y', display: 'block' }}>
        {graduations.map((v) => (
          <g key={v}>
            <line x1={G} x2={W - D} y1={Y(v)} y2={Y(v)} style={{ stroke: GRILLE }} strokeWidth="1" />
            <text x={G - 6} y={Y(v) + 4} textAnchor="end" fontSize="10" style={{ fill: GRIS }}>{court(v)}</text>
          </g>
        ))}
        {min < 0 && max > 0 && <line x1={G} x2={W - D} y1={Y(0)} y2={Y(0)} style={{ stroke: 'var(--bord)' }} strokeWidth="1" strokeDasharray="3 3" />}
        {etiquettesX.map((k) => (
          <text key={k} x={X(k)} y={H - 6} textAnchor={k === 0 ? 'start' : k === points.length - 1 ? 'end' : 'middle'} fontSize="10" style={{ fill: GRIS }}>{points[k].etiquette}</text>
        ))}
        <path d={d} fill="none" stroke={SERIE_ENTREES} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={X(points.length - 1)} cy={Y(points[points.length - 1].y)} r="4" fill={SERIE_ENTREES} style={{ stroke: 'var(--carte)' }} strokeWidth="2" />
        {p && (
          <g>
            <line x1={X(i)} x2={X(i)} y1={Hh} y2={H - B} style={{ stroke: 'var(--bord)' }} strokeWidth="1" />
            <circle cx={X(i)} cy={Y(p.y)} r="5" fill={SERIE_ENTREES} style={{ stroke: 'var(--carte)' }} strokeWidth="2" />
          </g>
        )}
      </svg>
      {p && (
        <div style={{ position: 'absolute', top: 0, left: `${Math.min(Math.max((X(i) / W) * 100, 18), 72)}%`, transform: 'translateX(-50%)', background: ENCRE, color: 'var(--carte)', borderRadius: 8, padding: '4px 8px', fontSize: 12, pointerEvents: 'none', whiteSpace: 'nowrap' }}>
          {p.etiquetteLongue || p.etiquette} · <strong>{euros(p.y)}</strong>
        </div>
      )}
    </div>
  )
}

// ---------- Barres groupées (entrées / dépenses par mois) ----------
export function BarresMois({ mois }) {
  // mois : [{ nom, entrees, depenses }]
  const [i, setI] = useState(null)
  const W = 340, H = 180, G = 44, D = 6, Hh = 10, B = 22
  const max = Math.max(1, ...mois.flatMap((m) => [m.entrees, m.depenses])) * 1.1
  const Y = (v) => Hh + (1 - v / max) * (H - Hh - B)
  const largeurGroupe = (W - G - D) / mois.length
  const lb = Math.min(18, (largeurGroupe - 10) / 2)
  const graduations = [0, 0.5, 1].map((t) => t * max)
  const barre = (x, v, c, cle) => {
    const h = Math.max(H - B - Y(v), v > 0 ? 2 : 0)
    const y = H - B - h
    const rr = Math.min(4, h)
    return <path key={cle} d={`M ${x} ${H - B} V ${y + rr} Q ${x} ${y} ${x + rr} ${y} H ${x + lb - rr} Q ${x + lb} ${y} ${x + lb} ${y + rr} V ${H - B} Z`} fill={c} />
  }
  const m = i != null ? mois[i] : null
  return (
    <div>
      <div style={{ display: 'flex', gap: 14, fontSize: 12, color: GRIS, marginBottom: 6 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: SERIE_ENTREES }} />Entrées</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: SERIE_DEPENSES }} />Dépenses</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Entrées et dépenses par mois" style={{ display: 'block' }}>
        {graduations.map((v) => (
          <g key={v}>
            <line x1={G} x2={W - D} y1={Y(v)} y2={Y(v)} style={{ stroke: GRILLE }} strokeWidth="1" />
            <text x={G - 6} y={Y(v) + 4} textAnchor="end" fontSize="10" style={{ fill: GRIS }}>{court(v)}</text>
          </g>
        ))}
        {mois.map((mo, k) => {
          const x0 = G + k * largeurGroupe + (largeurGroupe - (lb * 2 + 2)) / 2
          return (
            <g key={mo.nom} onPointerEnter={() => setI(k)} onPointerLeave={() => setI(null)} onPointerDown={() => setI(i === k ? null : k)} style={{ cursor: 'pointer' }}>
              <rect x={G + k * largeurGroupe} y={Hh} width={largeurGroupe} height={H - Hh} style={{ fill: i === k ? 'var(--fond)' : 'transparent' }} />
              {barre(x0, mo.entrees, SERIE_ENTREES, 'e')}
              {barre(x0 + lb + 2, mo.depenses, SERIE_DEPENSES, 'd')}
              <text x={G + (k + 0.5) * largeurGroupe} y={H - 6} textAnchor="middle" fontSize="10" style={{ fill: i === k ? ENCRE : GRIS }} fontWeight={i === k ? 700 : 400}>{mo.nom}</text>
            </g>
          )
        })}
      </svg>
      <p style={{ margin: '4px 0 0', fontSize: 13, minHeight: 18, color: ENCRE }}>
        {m ? <>{m.nomLong} : entrées <strong>{euros(m.entrees)}</strong> · dépenses <strong>{euros(m.depenses)}</strong> · {m.entrees - m.depenses >= 0 ? 'reste' : 'manque'} <strong>{euros(Math.abs(m.entrees - m.depenses))}</strong></>
          : <span style={{ color: GRIS }}>Touche un mois pour voir le détail.</span>}
      </p>
    </div>
  )
}

// ---------- Jauges budget prévu / réel ----------
export function Jauges({ lignes }) {
  // lignes : [{ nom, prevu, reel }]
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {lignes.map((l) => {
        const depasse = l.reel > l.prevu
        const ratio = l.prevu > 0 ? Math.min(l.reel / l.prevu, 1) : 1
        return (
          <div key={l.nom} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
              <span>{l.nom}</span>
              <span style={{ color: GRIS }}>{arrondi(l.reel)} / {arrondi(l.prevu)}</span>
            </div>
            <div style={{ height: 10, borderRadius: 5, background: GRILLE, overflow: 'hidden' }}>
              <div style={{ width: `${ratio * 100}%`, height: '100%', borderRadius: 5, background: couleurCategorie(l.nom) }} />
            </div>
            <span style={{ fontSize: 12, color: depasse ? 'var(--rouge)' : GRIS, fontWeight: depasse ? 600 : 400 }}>
              {depasse ? `⚠ Dépassé de ${arrondi(l.reel - l.prevu)}` : `Reste ${arrondi(l.prevu - l.reel)}`}
            </span>
          </div>
        )
      })}
    </div>
  )
}
