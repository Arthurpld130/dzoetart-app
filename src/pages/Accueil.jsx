import { sb, ok, useDonnees } from '../lib/api.js'
import { aujourdhui, fmtJourMaj, tombeLe, isoDow, couvre, heureEvt } from '../lib/dates.js'
import { Icone } from '../ui.jsx'
import { CarteSolde } from './Budget.jsx'
import { blocsArt, blocsZoe, hhmm } from './AgendaSemaine.jsx'

export function tachesDuJour(taches, faites, jour) {
  return taches.filter((t) => t.recurrence === 'aucune'
    ? (!t.fait && t.jour && t.jour <= jour)
    : tombeLe(t.recurrence, t.jours, t.jour_mois, t.jour, jour) && !faites.some((f) => f.tache_id === t.id && f.jour === jour))
}

const COULEUR = { arthur: 'var(--arthur)', zoe: 'var(--zoe)', deux: 'var(--vert)', repas: '#C2410C' }
const QUI = { arthur: 'Art', zoe: 'Zoé', deux: 'Vous deux' }
const heure = (min) => hhmm(min).replace(':', 'h').replace(/h00$/, 'h')
const ST = { repos: 'Repos', vacances: 'Vacances' }

// Accueil, piste C : photo en couverture, solde posé dessus, puis la journée en un seul fil chronologique.
export default function Accueil({ membre }) {
  const jour = aujourdhui()
  const { data } = useDonnees(async () => {
    const [taches, faites, repas, budget, ptype, pjour, evts, courses] = await Promise.all([
      sb.from('taches').select('*').then(ok),
      sb.from('taches_faites').select('*').eq('jour', jour).then(ok),
      sb.from('repas').select('*').eq('jour', jour).then(ok),
      sb.rpc('budget_resume').then(ok).catch(() => null),
      sb.from('planning_type').select('*').eq('dow', isoDow(jour)).then(ok),
      sb.from('planning_jour').select('*').eq('jour', jour).then(ok),
      sb.from('evenements').select('*').lte('jour', jour).or(`jour.gte.${jour},jour_fin.gte.${jour}`).then(ok),
      sb.from('courses').select('id').eq('fait', false).then(ok),
    ])
    return { taches: tachesDuJour(taches, faites, jour), repas, budget, ptype, pjour, evts: evts.filter((e) => couvre(e, jour)), courses: courses.length }
  }, [jour], ['taches', 'taches_faites', 'repas', 'budget_operations', 'planning_type', 'planning_jour', 'evenements', 'courses'])

  // Construit le fil : éléments avec heure (triés), éléments de la journée sans heure en tête.
  const journee = [], fil = []
  if (data) {
    const planning = (qui) => data.pjour.find((p) => p.qui === qui) || data.ptype.find((p) => p.qui === qui) || null
    for (const [qui, blocs] of [['arthur', blocsArt], ['zoe', blocsZoe]]) {
      const p = planning(qui)
      if (p && ST[p.statut]) { journee.push({ k: 'st' + qui, titre: ST[p.statut], sous: QUI[qui], couleur: COULEUR[qui] }); continue }
      for (const b of blocs(p)) fil.push({ k: qui + b.debut, min: b.debut, titre: b.titre, sous: `${QUI[qui]} · jusqu'à ${heure(b.fin)}`, couleur: COULEUR[qui] })
    }
    for (const e of data.evts) {
      const h = heureEvt(e, jour)
      const debut = e.jour === jour && e.heure ? e.heure : null
      const sous = [QUI[e.pour], e.heure_fin && e.jour === (e.jour_fin || e.jour) ? `jusqu'à ${e.heure_fin.slice(0, 5).replace(':', 'h').replace(/h00$/, 'h')}` : (!debut && h) || ''].filter(Boolean).join(' · ')
      if (debut) { const [hh, mm] = debut.split(':'); fil.push({ k: 'e' + e.id, min: Number(hh) * 60 + Number(mm), titre: e.titre, sous, couleur: COULEUR[e.pour], lien: '#/agenda' }) }
      else journee.push({ k: 'e' + e.id, titre: e.titre, sous, couleur: COULEUR[e.pour], lien: '#/agenda' })
    }
    for (const [moment, min] of [['midi', 750], ['soir', 1170]]) {
      const r = data.repas.find((x) => x.moment === moment)
      if (r?.plat) fil.push({ k: 'r' + moment, min, titre: r.plat, sous: moment === 'midi' ? 'Midi' : 'Soir', couleur: COULEUR.repas, lien: '#/repas' })
    }
    fil.sort((a, b) => a.min - b.min)
  }

  const ligne = (it, i) => {
    const contenu = (
      <>
        <span style={{ width: 52, flex: 'none', fontSize: 13, fontWeight: 700, color: it.couleur }}>{it.min != null ? heure(it.min) : 'Journée'}</span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 15, fontWeight: 600, color: 'var(--encre)' }}>{it.titre}</span>
          {it.sous && <span style={{ display: 'block', marginTop: 1, fontSize: 12, color: 'var(--gris)' }}>{it.sous}</span>}
        </span>
      </>
    )
    const style = { display: 'flex', gap: 12, padding: '10px 0', borderTop: i ? '1px solid #EEEAE3' : 0, textDecoration: 'none' }
    return it.lien ? <a key={it.k} href={it.lien} style={style}>{contenu}</a> : <div key={it.k} style={style}>{contenu}</div>
  }
  const items = [...journee, ...fil]
  const raccourci = (href, texte, fond, encre) => (
    <a key={href} href={href} style={{ flex: 1, textAlign: 'center', padding: '12px 0', borderRadius: 16, background: fond, color: encre, fontSize: 13, fontWeight: 700, textDecoration: 'none', whiteSpace: 'nowrap' }}>{texte}</a>
  )

  return (
    <>
      <div className="couverture">
        <img src="/photo.jpg" alt="Arthur et Zoé" />
        <button className="icone-btn" aria-label="Me déconnecter" onClick={() => { if (confirm('Te déconnecter de cet appareil ?')) sb.auth.signOut() }}><Icone nom="sortie" /></button>
        <div className="couverture-texte">
          <p>{fmtJourMaj(jour)}</p>
          <h1>Salut {membre.prenom} !</h1>
        </div>
      </div>

      <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', gap: 14 }}>
        {data?.budget
          ? <a href="#/budget" aria-label="Ouvrir le budget" style={{ textDecoration: 'none', display: 'block' }}><CarteSolde r={data.budget} /></a>
          : <div style={{ height: 150, borderRadius: 28, background: '#1F6F5C' }} />}

        <section className="carte" style={{ padding: '14px 16px 6px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
            <h2 className="label" style={{ margin: 0 }}>Fil de la journée</h2>
            <a href="#/agenda" style={{ fontSize: 13, fontWeight: 600, color: 'var(--vert)', textDecoration: 'none' }}>Agenda ›</a>
          </div>
          {!data ? <p className="vide">Chargement…</p>
            : items.length === 0 ? <p className="vide" style={{ padding: '10px 0' }}>Rien de prévu aujourd'hui.</p>
            : items.map(ligne)}
        </section>

        <div style={{ display: 'flex', gap: 6 }}>
          {raccourci('#/courses', `Courses · ${data ? data.courses : '…'}`, '#FBEFD0', '#A16207')}
          {raccourci('#/taches', `Tâches · ${data ? data.taches.length : '…'}`, '#DDEFE6', '#1F6F5C')}
          {raccourci('#/rappels', 'Rappels', '#E7E1F5', '#5B4B8A')}
          {membre.admin && raccourci('#/admin', 'Admin', '#E9E5DD', '#3F3B35')}
        </div>
      </div>
    </>
  )
}
