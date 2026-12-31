import { useEffect, useState } from 'react'
import { sb, ok, useDonnees, message } from '../lib/api.js'
import { aujourdhui, libelleFrequence } from '../lib/dates.js'
import { pushEnv, enablePush, currentSubscription } from '../lib/push.js'
import { Icone, Pastille, EnTete, Feuille, Segments, Puces, ChoixJours, Interrupteur, useToast } from '../ui.jsx'

const POUR = [['arthur', 'Arthur'], ['zoe', 'Zoé'], ['deux', 'Les deux']]
const FREQ = [['une_fois', 'Une fois'], ['quotidien', 'Chaque jour'], ['jours', 'Certains jours'], ['mensuel', 'Chaque mois']]
const canal = (r) => [r.par_push && 'Notification', r.par_email && 'e-mail'].filter(Boolean).join(' + ') || 'Aucun envoi'

export default function Rappels() {
  const toast = useToast()
  const [edition, setEdition] = useState(null)
  const { data, recharger, setData } = useDonnees(async () => {
    const [rappels, taches] = await Promise.all([
      sb.from('rappels').select('*').order('systeme', { nullsFirst: false }).order('heure').then(ok),
      sb.from('taches').select('id,titre').order('titre').then(ok),
    ])
    return { rappels, taches }
  }, [])

  async function basculer(r, actif) {
    setData({ ...data, rappels: data.rappels.map((x) => (x.id === r.id ? { ...x, actif } : x)) })
    try { ok(await sb.from('rappels').update({ actif }).eq('id', r.id)) } catch (e) { toast(message(e)); recharger() }
  }

  return (
    <>
      <EnTete surtitre="Notifications personnalisées" titre="Rappels">
        <button className="btn-rond" aria-label="Nouveau rappel" onClick={() => setEdition({})}><Icone nom="plus" /></button>
      </EnTete>
      <Appareil />
      {!data && <p className="vide">Chargement…</p>}
      {data?.rappels.map((r) => (
        <section className="carte pad" key={r.id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '12px 14px' }}>
          <button type="button" onClick={() => setEdition(r)} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4, background: 'none', border: 0, padding: 0, textAlign: 'left' }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>{r.titre}</span>
            <span style={{ fontSize: 13, color: 'var(--gris)' }}>{libelleFrequence(r)}</span>
            <span style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}><Pastille pour={r.pour} deux="Les deux" /><span style={{ fontSize: 12, color: 'var(--gris)' }}>{canal(r)}</span></span>
          </button>
          <Interrupteur actif={r.actif} onChange={(v) => basculer(r, v)} label={`Activer ${r.titre}`} />
        </section>
      ))}
      {edition && data && <FormRappel rappel={edition} taches={data.taches} onFermer={() => setEdition(null)} onFini={() => { setEdition(null); recharger() }} />}
    </>
  )
}

// État des notifications sur ce téléphone / cet ordinateur.
function Appareil() {
  const toast = useToast()
  const env = pushEnv()
  const [abonne, setAbonne] = useState(null)
  const [occupe, setOccupe] = useState(false)
  useEffect(() => { currentSubscription().then((s) => setAbonne(!!s)).catch(() => setAbonne(false)) }, [])

  async function activer() {
    setOccupe(true)
    try {
      await enablePush()
      setAbonne(true)
      await sb.rpc('push_test')
      toast('Notification d\'essai envoyée')
    } catch (e) { toast(message(e)) } finally { setOccupe(false) }
  }

  if (env.ios && !env.standalone) {
    return <div className="info"><Icone nom="rappels" taille={16} />Sur iPhone, ajoute d'abord l'app à l'écran d'accueil (Partager › Sur l'écran d'accueil) et ouvre-la depuis l'icône pour recevoir les notifications.</div>
  }
  if (!env.supported) return <div className="info">Ce navigateur ne reçoit pas les notifications. Les rappels par e-mail fonctionnent.</div>
  if (abonne) {
    return (
      <div className="info" style={{ justifyContent: 'space-between' }}>
        <span>Notifications activées sur cet appareil.</span>
        <button className="lien-btn" disabled={occupe} onClick={activer}>Tester</button>
      </div>
    )
  }
  return <button className="btn secondaire" onClick={activer} disabled={occupe || abonne === null}><Icone nom="rappels" taille={18} />Activer les notifications sur cet appareil</button>
}

function FormRappel({ rappel, taches, onFermer, onFini }) {
  const toast = useToast()
  const journee = Boolean(rappel.systeme) // rappels automatiques : journée (8 h), compte d'Arthur (9 h)
  const [titre, setTitre] = useState(rappel.titre || '')
  const [msg, setMsg] = useState(rappel.message || '')
  const [pour, setPour] = useState(rappel.pour || 'deux')
  const [frequence, setFrequence] = useState(rappel.frequence || 'jours')
  const [jours, setJours] = useState(rappel.jours || [])
  const [jourMois, setJourMois] = useState(rappel.jour_mois || 1)
  const [dateUnique, setDateUnique] = useState(rappel.date_unique || aujourdhui())
  const [heure, setHeure] = useState(rappel.heure ? rappel.heure.slice(0, 5) : '20:00')
  const [push, setPush] = useState(rappel.par_push ?? true)
  const [email, setEmail] = useState(rappel.par_email ?? false)
  const [tacheId, setTacheId] = useState(rappel.tache_id || '')

  async function enregistrer(e) {
    e.preventDefault()
    const ligne = {
      titre: titre.trim(), message: msg.trim(), pour, frequence, heure,
      jours: frequence === 'jours' ? jours : [],
      jour_mois: frequence === 'mensuel' ? Number(jourMois) : null,
      date_unique: frequence === 'une_fois' ? dateUnique : null,
      par_push: push, par_email: email, tache_id: tacheId || null,
      ...(rappel.id ? {} : { actif: true }),
      ...(rappel.id && (heure !== rappel.heure?.slice(0, 5) || frequence !== rappel.frequence) ? { dernier_envoi: null, actif: true } : {}),
    }
    if (journee) { delete ligne.titre; delete ligne.message; delete ligne.tache_id }
    try {
      if (rappel.id) ok(await sb.from('rappels').update(ligne).eq('id', rappel.id))
      else ok(await sb.from('rappels').insert(ligne))
      onFini()
    } catch (err) { toast(message(err)) }
  }
  async function supprimer() {
    if (!confirm(`Supprimer le rappel « ${rappel.titre} » ?`)) return
    try { ok(await sb.from('rappels').delete().eq('id', rappel.id)); onFini() } catch (err) { toast(message(err)) }
  }
  const valide = (journee || titre.trim()) && heure && (frequence !== 'jours' || jours.length) && (push || email)

  return (
    <Feuille titre={journee ? rappel.titre : rappel.id ? 'Modifier le rappel' : 'Nouveau rappel'} onFermer={onFermer}>
      <form onSubmit={enregistrer} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {journee ? (
          <p style={{ margin: 0, fontSize: 14 }}>{rappel.systeme === 'compte' ? 'Contient automatiquement le solde du compte d\'Arthur.' : 'Contient automatiquement l\'entraînement, le planning et les tâches de la journée.'}</p>
        ) : (
          <div className="carte">
            <label className="champ" style={{ padding: '10px 0', borderBottom: '1px solid var(--gris-clair)' }}><span>Titre</span>
              <input value={titre} onChange={(e) => setTitre(e.target.value)} maxLength={120} placeholder="Ex. Sortir les poubelles" style={{ border: 0, outline: 'none', fontSize: 16, fontWeight: 600, background: 'transparent', padding: 0 }} autoFocus={!rappel.id} />
            </label>
            <label className="champ" style={{ padding: '10px 0' }}><span>Message</span>
              <input value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={300} placeholder="Ex. Le camion passe demain matin." style={{ border: 0, outline: 'none', fontSize: 15, background: 'transparent', padding: 0 }} />
            </label>
          </div>
        )}
        <div className="champ"><span>Pour qui</span><Segments label="Pour qui" options={POUR} valeur={pour} onChange={setPour} /></div>
        <div className="champ"><span>Quand</span>
          <Puces label="Fréquence" options={journee ? FREQ.slice(1, 3) : FREQ} valeur={frequence} onChange={setFrequence} />
        </div>
        {frequence === 'jours' && <ChoixJours jours={jours} onChange={setJours} />}
        {frequence === 'une_fois' && <label className="champ"><span>Date</span><input className="saisie" type="date" value={dateUnique} onChange={(e) => setDateUnique(e.target.value)} /></label>}
        {frequence === 'mensuel' && <label className="champ"><span>Jour du mois</span><input className="saisie" type="number" min="1" max="31" value={jourMois} onChange={(e) => setJourMois(e.target.value)} /></label>}
        <div className="carte">
          <div className="ligne"><label htmlFor="heure" style={{ flex: 1, fontSize: 15 }}>Heure</label>
            <input id="heure" type="time" value={heure} onChange={(e) => setHeure(e.target.value)} style={{ border: 0, background: 'transparent', fontWeight: 600, fontSize: 15 }} /></div>
          <div className="ligne"><span style={{ flex: 1, fontSize: 15 }}>Notification</span><Interrupteur actif={push} onChange={setPush} label="Notification" /></div>
          <div className="ligne"><span style={{ flex: 1, fontSize: 15 }}>E-mail</span><Interrupteur actif={email} onChange={setEmail} label="E-mail" /></div>
          {!journee && (
            <div className="ligne"><label htmlFor="tache" style={{ flex: 1, fontSize: 15 }}>Lier à une tâche</label>
              <select id="tache" value={tacheId} onChange={(e) => setTacheId(e.target.value)} style={{ border: 0, background: 'transparent', color: 'var(--gris)', maxWidth: 170, fontSize: 15 }}>
                <option value="">Aucune</option>
                {taches.map((t) => <option key={t.id} value={t.id}>{t.titre}</option>)}
              </select>
            </div>
          )}
        </div>
        <button className="btn" disabled={!valide}>Enregistrer</button>
        {rappel.id && !journee && <button type="button" className="btn danger" onClick={supprimer}>Supprimer le rappel</button>}
      </form>
    </Feuille>
  )
}
