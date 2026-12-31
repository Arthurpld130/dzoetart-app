import { useEffect, useState } from 'react'
import { sb } from './lib/api.js'
import { Icone, ToastProvider } from './ui.jsx'
import Connexion from './pages/Connexion.jsx'
import Accueil from './pages/Accueil.jsx'
import Agenda from './pages/Agenda.jsx'
import Taches from './pages/Taches.jsx'
import Repas from './pages/Repas.jsx'
import Courses from './pages/Courses.jsx'
import Budget from './pages/Budget.jsx'
import Rappels from './pages/Rappels.jsx'
import Admin from './pages/Admin.jsx'

const PAGES = { '': Accueil, agenda: Agenda, taches: Taches, repas: Repas, courses: Courses, budget: Budget, rappels: Rappels, admin: Admin }
const NAV = [['', 'accueil', 'Accueil'], ['agenda', 'agenda', 'Agenda'], ['repas', 'repas', 'Repas'], ['taches', 'taches', 'Tâches'], ['budget', 'budget', 'Budget']]

// Sur Mac, le menu de gauche montre aussi les pages ouvertes depuis l'accueil sur téléphone.
const EN_PLUS = [['rappels', 'rappels', 'Rappels'], ['admin', 'cadenas', 'Admin']]

const routeActuelle = () => location.hash.replace(/^#\/?/, '').split('?')[0]

export default function App() {
  const [session, setSession] = useState(undefined)
  const [membre, setMembre] = useState(undefined)
  const [route, setRoute] = useState(routeActuelle())

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s))
    const surHash = () => { setRoute(routeActuelle()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', surHash)
    return () => { data.subscription.unsubscribe(); window.removeEventListener('hashchange', surHash) }
  }, [])

  useEffect(() => { document.body.dataset.page = route || 'accueil' }, [route]) // le fond est plus sombre hors de l'accueil

  useEffect(() => {
    if (!session) { setMembre(session === null ? null : undefined); return }
    const email = session.user.email.toLowerCase()
    sb.from('membres').select('email,prenom,role,admin').eq('email', email).maybeSingle()
      .then(({ data }) => setMembre(data || false))
  }, [session])

  if (session === undefined || (session && membre === undefined)) return <div className="chargement">Chargement…</div>
  if (!session) return <Connexion />
  if (membre === false) {
    return (
      <div className="connexion">
        <h1 className="titre">Accès réservé</h1>
        <p>L'adresse {session.user.email} ne fait pas partie du foyer.</p>
        <button className="btn" onClick={() => sb.auth.signOut()}>Me déconnecter</button>
      </div>
    )
  }

  const Page = PAGES[route] || Accueil
  return (
    <ToastProvider>
      <main className="app" data-page={PAGES[route] ? route || 'accueil' : 'accueil'}><Page membre={membre} /></main>
      <nav className="nav" aria-label="Navigation">
        <p className="nav-marque">Dzoetart</p>
        <div className="nav-in">
          {NAV.map(([r, ic, l]) => (
            <a key={r} href={`#/${r}`} aria-current={route === r || (r === 'repas' && route === 'courses') ? 'page' : undefined}><Icone nom={ic} epaisseur={1.7} /><span>{l}</span></a>
          ))}
          {EN_PLUS.filter(([r]) => r !== 'admin' || membre.admin).map(([r, ic, l]) => (
            <a key={r} className="nav-mac" href={`#/${r}`} aria-current={route === r || (r === 'repas' && route === 'courses') ? 'page' : undefined}><Icone nom={ic} epaisseur={1.7} /><span>{l}</span></a>
          ))}
        </div>
      </nav>
    </ToastProvider>
  )
}
