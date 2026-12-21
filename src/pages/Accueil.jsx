import { sb, ok, useDonnees } from '../lib/api.js'
import { aujourdhui, fmtJourMaj, tombeLe } from '../lib/dates.js'
import { Icone } from '../ui.jsx'
import { CarteSolde } from './Budget.jsx'

const APPS = [
  ['agenda', 'Agenda', '#1D4ED8'], ['taches', 'Tâches', '#1F6F5C'], ['repas', 'Repas', '#C2410C'],
  ['courses', 'Courses', '#A16207'], ['budget', 'Budget', '#1B1A18'], ['rappels', 'Rappels', '#5B4B8A'],
]

export function tachesDuJour(taches, faites, jour) {
  return taches.filter((t) => t.recurrence === 'aucune'
    ? (!t.fait && t.jour && t.jour <= jour)
    : tombeLe(t.recurrence, t.jours, t.jour_mois, t.jour, jour) && !faites.some((f) => f.tache_id === t.id && f.jour === jour))
}

export default function Accueil({ membre }) {
  const jour = aujourdhui()
  const { data } = useDonnees(async () => {
    const [taches, faites, repas, budget] = await Promise.all([
      sb.from('taches').select('*').then(ok),
      sb.from('taches_faites').select('*').eq('jour', jour).then(ok),
      sb.from('repas').select('*').eq('jour', jour).then(ok),
      sb.rpc('budget_resume').then(ok).catch(() => null),
    ])
    return { taches: tachesDuJour(taches, faites, jour), repas, budget }
  }, [jour], ['taches', 'taches_faites', 'repas', 'budget_operations'])

  const midi = data?.repas.find((r) => r.moment === 'midi')?.plat
  const soir = data?.repas.find((r) => r.moment === 'soir')?.plat
  return (
    <>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <p className="surtitre">{fmtJourMaj(jour)}</p>
          <h1 className="titre">Salut {membre.prenom} !</h1>
        </div>
        <button className="icone-btn" aria-label="Me déconnecter" onClick={() => { if (confirm('Te déconnecter de cet appareil ?')) sb.auth.signOut() }}><Icone nom="sortie" /></button>
      </header>
      {data?.budget && <a href="#/budget" aria-label="Ouvrir le budget" style={{ textDecoration: 'none', display: 'block' }}><CarteSolde r={data.budget} /></a>}
      <div className="photo"><img src="/photo.jpg" alt="Arthur et Zoé" /><span>Arthur &amp; Zoé</span></div>
      <section className="apps" aria-label="Applications">
        {[...APPS, ...(membre.admin ? [['admin', 'Admin budget', '#3F3B35']] : [])].map(([r, l, c]) => (
          <a key={r} href={`#/${r}`}><span style={{ background: c }}><Icone nom={r === 'admin' ? 'crayon' : r} taille={30} /></span>{l}</a>
        ))}
      </section>
      <a href="#/agenda" className="carte pad" style={{ textDecoration: 'none', color: 'inherit', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <h2 className="label" style={{ margin: 0 }}>Le programme du jour</h2>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--vert)' }}>Agenda</span>
        </div>
        {!data ? <p className="vide">Chargement…</p> : (
          <>
            <p style={{ margin: 0, fontSize: 15 }}>
              {data.taches.length === 0 ? 'Aucune tâche aujourd\'hui' : `${data.taches.length} tâche${data.taches.length > 1 ? 's' : ''} : ${data.taches.map((t) => t.titre.toLowerCase()).join(', ')}`}
            </p>
            <p style={{ margin: 0, fontSize: 15 }}>{midi || soir ? `Midi ${midi || '—'} · soir ${soir || '—'}` : 'Repas pas encore prévus'}</p>
          </>
        )}
      </a>
    </>
  )
}
