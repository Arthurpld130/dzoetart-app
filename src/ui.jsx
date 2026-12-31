import { useEffect, useState, createContext, useContext, useCallback } from 'react'

const TRACES = {
  accueil: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  agenda: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 10h18M8 3v4M16 3v4',
  taches: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM8 12l3 3 5-6',
  repas: 'M7 3v8M4 3v5a3 3 0 0 0 6 0V3M7 11v10M17 3c-2 1-3 4-3 7h3v11',
  courses: 'M2 3h3l2.5 12h11l2-8H6.2M9 19.5a.5.5 0 1 0 0 1 .5.5 0 1 0 0-1M18 19.5a.5.5 0 1 0 0 1 .5.5 0 1 0 0-1',
  budget: 'M5 6h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM3 10h18M16 15h2',
  rappels: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
  plus: 'M12 5v14M5 12h14',
  copier: 'M9 9h10v10H9zM5 15V5h10',
  coche: 'm5 12 5 5 9-10',
  croix: 'M6 6l12 12M18 6 6 18',
  gauche: 'M15 18l-6-6 6-6',
  droite: 'M9 18l6-6-6-6',
  cadenas: 'M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 11V7a4 4 0 0 1 8 0v4',
  crayon: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  sortie: 'M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3',
}

export function Icone({ nom, taille = 22, epaisseur = 2 }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={epaisseur}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={TRACES[nom]} /></svg>
  )
}

const NOMS = { arthur: 'Arthur', zoe: 'Zoé', deux: 'Ensemble' }
export const nomPour = (p, deux = 'Ensemble') => (p === 'deux' ? deux : NOMS[p])
export function Pastille({ pour, deux }) {
  return <span className={`pastille p-${pour}`}>{nomPour(pour, deux)}</span>
}

export function Case({ cochee, onClick, label }) {
  return (
    <button type="button" className={`case${cochee ? ' cochee' : ''}`} onClick={onClick} aria-pressed={cochee} aria-label={label}>
      {cochee && <span style={{ color: 'var(--sur)', display: 'flex' }}><Icone nom="coche" taille={14} epaisseur={3} /></span>}
    </button>
  )
}

export function Interrupteur({ actif, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={actif} aria-label={label} className="interrupteur" onClick={() => onChange(!actif)}>
      <span />
    </button>
  )
}

export function Segments({ options, valeur, onChange, label }) {
  return (
    <div className={options.length > 4 ? 'seg defile' : 'seg'} role="group" aria-label={label} style={options.length > 4 ? undefined : { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map(([v, l]) => <button type="button" key={v} aria-pressed={valeur === v} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  )
}

// Repas et Courses : un seul onglet de la barre du bas, deux vues.
export function OngletsCuisine({ valeur }) {
  return <Segments label="Repas ou courses" valeur={valeur} onChange={(v) => { location.hash = '#/' + v }} options={[['repas', 'Repas'], ['courses', 'Courses']]} />
}

export function Puces({ options, valeur, onChange, label }) {
  return (
    <div className="puces" role="group" aria-label={label}>
      {options.map(([v, l]) => <button type="button" key={v} className="puce" aria-pressed={valeur === v} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  )
}

export function ChoixJours({ jours, onChange }) {
  const LETTRES = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
  const NOMS_J = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
  return (
    <div className="jours" role="group" aria-label="Jours">
      {LETTRES.map((l, i) => {
        const n = i + 1
        const on = jours.includes(n)
        return <button type="button" key={n} aria-label={NOMS_J[i]} aria-pressed={on}
          onClick={() => onChange(on ? jours.filter((x) => x !== n) : [...jours, n].sort())}>{l}</button>
      })}
    </div>
  )
}

// Panneau qui monte du bas de l'écran (formulaires).
export function Feuille({ titre, onFermer, children, action }) {
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])
  return (
    <div className="voile" onClick={(e) => { if (e.target === e.currentTarget) onFermer() }}>
      <div className="feuille" role="dialog" aria-modal="true" aria-label={titre}>
        <div className="feuille-tete">
          <button type="button" className="retour" onClick={onFermer}>Annuler</button>
          <h2>{titre}</h2>
          <span style={{ minWidth: 56, display: 'flex', justifyContent: 'flex-end' }}>{action}</span>
        </div>
        {children}
      </div>
    </div>
  )
}

export function EnTete({ surtitre, titre, children, retour = true }) {
  return (
    <>
      {retour && <a href="#/" className="retour" style={{ alignSelf: 'flex-start' }}><Icone nom="gauche" taille={18} />Accueil</a>}
      <header className="entete">
        <div>
          {surtitre && <p className="surtitre">{surtitre}</p>}
          <h1 className="titre">{titre}</h1>
        </div>
        {children}
      </header>
    </>
  )
}

const ToastCtx = createContext(() => {})
export const useToast = () => useContext(ToastCtx)
export function ToastProvider({ children }) {
  const [texte, setTexte] = useState('')
  const montrer = useCallback((t) => { setTexte(t); setTimeout(() => setTexte(''), 3200) }, [])
  return (
    <ToastCtx.Provider value={montrer}>
      {children}
      {texte && <div className="toast" role="status">{texte}</div>}
    </ToastCtx.Provider>
  )
}

export const confirmer = (texte) => window.confirm(texte)
