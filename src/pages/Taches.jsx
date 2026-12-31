import { useState } from 'react'
import { sb, ok, useDonnees, message } from '../lib/api.js'
import { aujourdhui, plusJours, fmtCourt, tombeLe, libelleFrequence } from '../lib/dates.js'
import { Icone, Pastille, Case, EnTete, Feuille, Segments, Puces, ChoixJours, useToast } from '../ui.jsx'

const POUR = [['arthur', 'Arthur'], ['zoe', 'Zoé'], ['deux', 'Ensemble']]
const FREQ = [['aucune', 'Une fois'], ['quotidien', 'Chaque jour'], ['jours', 'Certains jours'], ['mensuel', 'Chaque mois']]

export default function Taches() {
  const jour = aujourdhui()
  const toast = useToast()
  const [filtre, setFiltre] = useState('tous')
  const [edition, setEdition] = useState(null)
  const { data, recharger } = useDonnees(async () => {
    const [taches, faites] = await Promise.all([
      sb.from('taches').select('*').order('created_at').then(ok),
      sb.from('taches_faites').select('*').gte('jour', plusJours(jour, -1)).then(ok),
    ])
    return { taches, faites }
  }, [jour], ['taches', 'taches_faites'])

  if (!data) return <><EnTete titre="Tâches" /><p className="vide">Chargement…</p></>
  const taches = data.taches.filter((t) => filtre === 'tous' || t.pour === filtre)
  const fait = (t, j) => (t.recurrence === 'aucune' ? t.fait : data.faites.some((f) => f.tache_id === t.id && f.jour === j))

  const auj = taches.filter((t) => t.recurrence === 'aucune'
    ? t.jour && t.jour <= jour && (!t.fait || t.jour === jour)
    : tombeLe(t.recurrence, t.jours, t.jour_mois, t.jour, jour))
  const semaine = []
  for (let i = 1; i <= 7; i++) {
    const j = plusJours(jour, i)
    for (const t of taches) {
      if (t.recurrence === 'aucune' ? t.jour === j : tombeLe(t.recurrence, t.jours, t.jour_mois, t.jour, j)) semaine.push({ t, j })
    }
  }
  const sansDate = taches.filter((t) => t.recurrence === 'aucune' && !t.jour)
  const resteAFaire = auj.filter((t) => !fait(t, jour)).length + semaine.filter(({ t, j }) => !fait(t, j)).length

  async function basculer(t, j) {
    try {
      if (t.recurrence === 'aucune') ok(await sb.from('taches').update({ fait: !t.fait }).eq('id', t.id))
      else if (fait(t, j)) ok(await sb.from('taches_faites').delete().eq('tache_id', t.id).eq('jour', j))
      else ok(await sb.from('taches_faites').insert({ tache_id: t.id, jour: j }))
      recharger()
    } catch (e) { toast(message(e)) }
  }

  const Ligne = ({ t, j, sous }) => (
    <div className="ligne">
      <Case cochee={fait(t, j)} onClick={() => basculer(t, j)} label={`Cocher ${t.titre}`} />
      <button type="button" onClick={() => setEdition(t)} style={{ flex: 1, minWidth: 0, textAlign: 'left', background: 'none', border: 0, padding: '6px 0', display: 'flex', flexDirection: 'column', gap: 1 }}>
        <span className={fait(t, j) ? 'barre' : ''} style={{ fontSize: 15 }}>{t.titre}</span>
        {t.description && <span style={{ fontSize: 13, color: 'var(--gris)', whiteSpace: 'pre-line', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{t.description}</span>}
        <span className="sous">{sous}</span>
      </button>
      <Pastille pour={t.pour} />
    </div>
  )

  return (
    <>
      <EnTete surtitre={`${resteAFaire} à faire cette semaine`} titre="Tâches">
        <button className="btn-rond" aria-label="Nouvelle tâche" onClick={() => setEdition({})}><Icone nom="plus" /></button>
      </EnTete>
      <Puces label="Filtrer" valeur={filtre} onChange={setFiltre} options={[['tous', 'Toutes'], ...POUR]} />
      <section className="carte">
        <h2 className="label">Aujourd'hui</h2>
        {auj.length === 0 && <p className="vide">Rien pour aujourd'hui.</p>}
        {auj.map((t) => <Ligne key={t.id} t={t} j={t.recurrence === 'aucune' ? t.jour : jour}
          sous={t.recurrence === 'aucune' ? (t.jour < jour ? `En retard · ${fmtCourt(t.jour)}` : 'Aujourd\'hui') : libelleFrequence(t)} />)}
      </section>
      <section className="carte">
        <h2 className="label">7 prochains jours</h2>
        {semaine.length === 0 && <p className="vide">Rien de prévu.</p>}
        {semaine.map(({ t, j }) => <Ligne key={t.id + j} t={t} j={j} sous={fmtCourt(j)} />)}
      </section>
      {sansDate.length > 0 && (
        <section className="carte">
          <h2 className="label">Sans date</h2>
          {sansDate.map((t) => <Ligne key={t.id} t={t} j={null} sous="Quand tu peux" />)}
        </section>
      )}
      {edition && <FormTache tache={edition} onFermer={() => setEdition(null)} onFini={() => { setEdition(null); recharger() }} />}
    </>
  )
}

export function FormTache({ tache, onFermer, onFini }) {
  const toast = useToast()
  const [titre, setTitre] = useState(tache.titre || '')
  const [description, setDescription] = useState(tache.description || '')
  const [pour, setPour] = useState(tache.pour || 'deux')
  const [recurrence, setRecurrence] = useState(tache.recurrence || 'aucune')
  const [jour, setJour] = useState(tache.jour || (tache.id ? '' : aujourdhui()))
  const [jours, setJours] = useState(tache.jours || [])
  const [jourMois, setJourMois] = useState(tache.jour_mois || 1)
  const [occupe, setOccupe] = useState(false)

  async function enregistrer(e) {
    e.preventDefault()
    if (!titre.trim()) return
    setOccupe(true)
    const ligne = {
      titre: titre.trim(), description: description.trim(), pour, recurrence,
      jour: recurrence === 'aucune' ? (jour || null) : null,
      jours: recurrence === 'jours' ? jours : [],
      jour_mois: recurrence === 'mensuel' ? Number(jourMois) : null,
    }
    try {
      if (tache.id) ok(await sb.from('taches').update(ligne).eq('id', tache.id))
      else ok(await sb.from('taches').insert(ligne))
      onFini()
    } catch (err) { toast(message(err)); setOccupe(false) }
  }
  async function supprimer() {
    if (!confirm(`Supprimer « ${tache.titre} » ?`)) return
    try { ok(await sb.from('taches').delete().eq('id', tache.id)); onFini() } catch (err) { toast(message(err)) }
  }

  return (
    <Feuille titre={tache.id ? 'Modifier la tâche' : 'Nouvelle tâche'} onFermer={onFermer}>
      <form onSubmit={enregistrer} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label className="champ"><span>Tâche</span>
          <input className="saisie" value={titre} onChange={(e) => setTitre(e.target.value)} maxLength={200} autoFocus={!tache.id} placeholder="Ex. Sortir les poubelles" />
        </label>
        <label className="champ"><span>Description (facultatif)</span>
          <textarea className="saisie" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} placeholder="Détails, adresse, ce qu'il faut prévoir…" rows={3} />
        </label>
        <div className="champ"><span>Pour qui</span><Segments label="Pour qui" options={POUR} valeur={pour} onChange={setPour} /></div>
        <div className="champ"><span>Quand</span><Puces label="Fréquence" options={FREQ} valeur={recurrence} onChange={setRecurrence} /></div>
        {recurrence === 'aucune' && (
          <label className="champ"><span>Date (laisser vide : sans date)</span>
            <input className="saisie" type="date" value={jour} onChange={(e) => setJour(e.target.value)} />
          </label>
        )}
        {recurrence === 'jours' && <ChoixJours jours={jours} onChange={setJours} />}
        {recurrence === 'mensuel' && (
          <label className="champ"><span>Jour du mois</span>
            <input className="saisie" type="number" min="1" max="31" value={jourMois} onChange={(e) => setJourMois(e.target.value)} />
          </label>
        )}
        <button className="btn" disabled={occupe || !titre.trim() || (recurrence === 'jours' && jours.length === 0)}>Enregistrer</button>
        {tache.id && <button type="button" className="btn danger" onClick={supprimer}>Supprimer la tâche</button>}
      </form>
    </Feuille>
  )
}
