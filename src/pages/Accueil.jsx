import { useEffect, useRef, useState } from 'react'
import { sb, ok, useDonnees, message } from '../lib/api.js'
import { aujourdhui, plusJours, lundiDe, semaine, parse, JOURS_COURTS, fmtJourMaj, tombeLe, isoDow, couvre, heureEvt } from '../lib/dates.js'
import { Icone, Case, Pastille, useToast } from '../ui.jsx'
import { CarteSolde } from './Budget.jsx'
import { texteLieux } from './Repas.jsx'
import { blocsArt, blocsZoe, hhmm, texteArt, texteZoe, insecable } from './AgendaSemaine.jsx'

export function tachesDuJour(taches, faites, jour) {
  return taches.filter((t) => t.recurrence === 'aucune'
    ? (!t.fait && t.jour && t.jour <= jour)
    : tombeLe(t.recurrence, t.jours, t.jour_mois, t.jour, jour) && !faites.some((f) => f.tache_id === t.id && f.jour === jour))
}

const COULEUR = { arthur: 'var(--arthur)', zoe: 'var(--zoe)', deux: 'var(--deux)', repas: 'var(--or)' }
const QUI = { arthur: 'Art', zoe: 'Zoé', deux: 'Vous deux' }
const heure = (min) => hhmm(min).replace(':', 'h').replace(/h00$/, 'h')
const ST = { repos: 'Repos', vacances: 'Vacances' }

// Accueil : photo et salutation, puis solde, tâches du jour, fil de la journée, semaine et raccourcis.
// Sur Mac, les mêmes blocs se rangent en colonnes (voir .ac-grille dans styles.css).
export default function Accueil({ membre }) {
  const jour = aujourdhui()
  const lundi = lundiDe(jour), dimanche = plusJours(lundi, 6)
  const toast = useToast()
  const [mnt, setMnt] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setMnt(new Date()), 30000); return () => clearInterval(t) }, [])
  const { data, recharger } = useDonnees(async () => {
    const [taches, faites, repas, budget, ptype, pjour, evts, courses] = await Promise.all([
      sb.from('taches').select('*').order('created_at').then(ok),
      sb.from('taches_faites').select('*').eq('jour', jour).then(ok),
      sb.from('repas').select('*').eq('jour', jour).then(ok),
      sb.rpc('budget_resume').then(ok).catch(() => null),
      sb.from('planning_type').select('*').then(ok),
      sb.from('planning_jour').select('*').gte('jour', lundi).lte('jour', dimanche).then(ok),
      sb.from('evenements').select('*').lte('jour', dimanche).or(`jour.gte.${lundi},jour_fin.gte.${lundi}`).order('heure', { nullsFirst: true }).then(ok),
      sb.from('courses').select('id').eq('fait', false).then(ok),
    ])
    return { taches, faites, repas, budget, ptype, pjour, evts, courses: courses.length }
  }, [jour], ['taches', 'taches_faites', 'repas', 'budget_operations', 'planning_type', 'planning_jour', 'evenements', 'courses'])

  // Téléphone : la semaine s'ouvre sur aujourd'hui.
  const sem = useRef(null)
  useEffect(() => { const b = sem.current, a = b?.querySelector('.auj'); if (data && a) b.scrollLeft = a.offsetLeft - b.offsetLeft - 16 }, [Boolean(data)]) // eslint-disable-line react-hooks/exhaustive-deps

  const planning = (qui, j) => data.pjour.find((p) => p.qui === qui && p.jour === j) || data.ptype.find((p) => p.qui === qui && p.dow === isoDow(j)) || null

  // Tâches du jour : à faire d'abord, puis celles déjà cochées.
  const faite = (t) => (t.recurrence === 'aucune' ? t.fait : data.faites.some((f) => f.tache_id === t.id))
  const taches = data ? data.taches.filter((t) => t.recurrence === 'aucune'
    ? t.jour && t.jour <= jour && (!t.fait || t.jour === jour)
    : tombeLe(t.recurrence, t.jours, t.jour_mois, t.jour, jour)) : []
  const nbFaites = data ? taches.filter(faite).length : 0
  async function basculer(t) {
    try {
      if (t.recurrence === 'aucune') ok(await sb.from('taches').update({ fait: !t.fait }).eq('id', t.id))
      else if (faite(t)) ok(await sb.from('taches_faites').delete().eq('tache_id', t.id).eq('jour', jour))
      else ok(await sb.from('taches_faites').insert({ tache_id: t.id, jour }))
      recharger()
    } catch (e) { toast(message(e)) }
  }

  // Fil du jour : éléments avec heure (triés), éléments de la journée sans heure en tête.
  const journee = [], fil = []
  if (data) {
    for (const [qui, blocs] of [['arthur', blocsArt], ['zoe', blocsZoe]]) {
      const p = planning(qui, jour)
      if (p && ST[p.statut]) { journee.push({ k: 'st' + qui, titre: ST[p.statut], sous: QUI[qui], couleur: COULEUR[qui] }); continue }
      for (const b of blocs(p)) fil.push({ k: qui + b.debut, min: b.debut, fin: b.fin, titre: b.titre, sous: `${QUI[qui]} · jusqu'à ${heure(b.fin)}`, couleur: COULEUR[qui] })
    }
    for (const e of data.evts.filter((x) => couvre(x, jour))) {
      const h = heureEvt(e, jour)
      const debut = e.jour === jour && e.heure ? e.heure : null
      const sous = [QUI[e.pour], e.heure_fin && e.jour === (e.jour_fin || e.jour) ? `jusqu'à ${e.heure_fin.slice(0, 5).replace(':', 'h').replace(/h00$/, 'h')}` : (!debut && h) || ''].filter(Boolean).join(' · ')
      if (debut) { const [hh, mm] = debut.split(':'); fil.push({ k: 'e' + e.id, min: Number(hh) * 60 + Number(mm), titre: e.titre, sous, couleur: COULEUR[e.pour], lien: '#/agenda' }) }
      else journee.push({ k: 'e' + e.id, titre: e.titre, sous, couleur: COULEUR[e.pour], lien: '#/agenda' })
    }
    for (const [moment, min] of [['midi', 750], ['soir', 1170]]) {
      const r = data.repas.find((x) => x.moment === moment)
      if (r) fil.push({ k: 'r' + moment, min, titre: r.plat || texteLieux(r), sous: [moment === 'midi' ? 'Midi' : 'Soir', r.plat && texteLieux(r)].filter(Boolean).join(' · '), couleur: COULEUR.repas, lien: '#/repas' })
    }
    fil.sort((a, b) => a.min - b.min)
  }
  const nowMin = mnt.getHours() * 60 + mnt.getMinutes()
  const suite = fil.findIndex((it) => it.min > nowMin)
  const position = suite < 0 ? fil.length : suite

  const ligne = (it) => {
    const contenu = (
      <>
        <span className="fil-h" style={{ color: it.couleur }}>{it.min != null ? heure(it.min) : 'Journée'}</span>
        <span className="fil-t"><span>{it.titre}</span>{it.sous && <small>{it.sous}</small>}</span>
      </>
    )
    const passe = it.min != null && (it.fin || it.min) < nowMin ? ' passe' : ''
    return it.lien ? <a key={it.k} href={it.lien} className={'fil-l' + passe}>{contenu}</a> : <div key={it.k} className={'fil-l' + passe}>{contenu}</div>
  }
  const maintenant = <div key="mnt" className="mnt"><span>Maintenant</span><i /><span>{hhmm(nowMin).replace(':', 'h')}</span></div>
  const h = mnt.getHours()

  return (
    <div className="ac">
      <header className="ac-tete">
        <img src="/photo-couple-4.jpg" alt="Arthur et Zoé" />
        <div className="ac-salut">
          <p>{fmtJourMaj(jour)}</p>
          <h1>{h >= 18 || h < 4 ? 'Bonsoir' : 'Bonjour'}, {membre.prenom}</h1>
        </div>
        <button className="icone-btn" aria-label="Me déconnecter" onClick={() => { if (confirm('Te déconnecter de cet appareil ?')) sb.auth.signOut() }}><Icone nom="sortie" taille={20} /></button>
      </header>

      <div className="ac-grille">
        {data?.budget
          ? <a href="#/budget" aria-label="Ouvrir le budget" className="ac-solde"><CarteSolde r={data.budget} /></a>
          : <div className="carte ac-solde" style={{ minHeight: 168 }} />}

        <section className="carte pad ac-taches">
          <div className="ac-h"><h2>Tâches du jour</h2><a href="#/taches">{data ? (taches.length ? `${nbFaites} sur ${taches.length}` : 'Ajouter') : '…'}</a></div>
          {!data ? <p className="vide">Chargement…</p>
            : taches.length === 0 ? <p className="vide">Rien à faire aujourd'hui.</p>
            : [...taches].sort((a, b) => faite(a) - faite(b)).map((t) => (
              <div className="ligne" key={t.id}>
                <Case cochee={faite(t)} onClick={() => basculer(t)} label={`Cocher ${t.titre}`} />
                <span className={faite(t) ? 'corps barre' : 'corps'}>{t.titre}{t.jour && t.jour < jour && <span className="sous">En retard</span>}</span>
                <Pastille pour={t.pour} />
              </div>
            ))}
        </section>

        <section className="carte pad ac-fil">
          <div className="ac-h"><h2>Fil de la journée</h2><a href="#/agenda">Agenda</a></div>
          {!data ? <p className="vide">Chargement…</p>
            : <>{journee.map(ligne)}{fil.slice(0, position).map(ligne)}{maintenant}{fil.slice(position).map(ligne)}
              {journee.length + fil.length === 0 && <p className="vide">Rien de prévu aujourd'hui.</p>}</>}
        </section>

        <section className="carte pad ac-semaine">
          <div className="ac-h"><h2>Cette semaine</h2><a href="#/agenda">Ouvrir l'agenda</a></div>
          <div className="sem" ref={sem}>
            {semaine(lundi).map((j, i) => {
              const a = data && texteArt(planning('arthur', j), true), z = data && texteZoe(planning('zoe', j))
              return (
                <a key={j} href="#/agenda" className={j === jour ? 'sem-j auj' : 'sem-j'}>
                  <span className="sem-d"><b>{JOURS_COURTS[i]}</b> {parse(j).getDate()}</span>
                  {data && data.evts.filter((e) => couvre(e, j)).map((e) => <span key={e.id} className={`puce-evt e-${e.pour}`}>{heureEvt(e, j) && <small>{heureEvt(e, j)}</small>}{e.titre}</span>)}
                  {a && <span className="puce-p p1"><small>Art</small>{a.split(' · ').map((x, k) => <span key={k}>{insecable(x)}</span>)}</span>}
                  {z && <span className="puce-p p2"><small>Zoé</small><span>{insecable(z)}</span></span>}
                </a>
              )
            })}
          </div>
        </section>

        <nav className="ac-rac" aria-label="Raccourcis">
          <a href="#/courses"><Icone nom="courses" taille={20} epaisseur={1.7} />Courses<b>{data ? data.courses : '…'}</b></a>
          <a href="#/taches"><Icone nom="taches" taille={20} epaisseur={1.7} />Tâches<b>{data ? taches.length - nbFaites : '…'}</b></a>
          <a href="#/rappels"><Icone nom="rappels" taille={20} epaisseur={1.7} />Rappels</a>
          {membre.admin && <a href="#/admin"><Icone nom="cadenas" taille={20} epaisseur={1.7} />Admin</a>}
        </nav>
      </div>
    </div>
  )
}
