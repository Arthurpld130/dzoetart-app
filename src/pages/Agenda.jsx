import { useState } from 'react'
import { sb, ok, useDonnees, message } from '../lib/api.js'
import { aujourdhui, plusJours, lundiDe, semaine, parse, JOURS_COURTS, fmtJourMaj, fmtMois, fmtHeure, tombeLe } from '../lib/dates.js'
import { Icone, EnTete, Feuille, Segments, useToast, nomPour } from '../ui.jsx'

const COULEURS = { tache: '#1F6F5C', repas: '#A16207', evenement: '#1D4ED8', rappel: '#5B4B8A' }

export default function Agenda() {
  const auj = aujourdhui()
  const [choisi, setChoisi] = useState(auj)
  const [lundi, setLundi] = useState(lundiDe(auj))
  const [edition, setEdition] = useState(null)
  const jours = semaine(lundi)

  const { data, recharger } = useDonnees(async () => {
    const fin = plusJours(lundi, 6)
    const [taches, faites, repas, evts, rappels] = await Promise.all([
      sb.from('taches').select('*').then(ok),
      sb.from('taches_faites').select('*').gte('jour', lundi).lte('jour', fin).then(ok),
      sb.from('repas').select('*').gte('jour', lundi).lte('jour', fin).then(ok),
      sb.from('evenements').select('*').gte('jour', lundi).lte('jour', fin).order('heure', { nullsFirst: true }).then(ok),
      sb.from('rappels').select('*').eq('actif', true).order('heure').then(ok),
    ])
    return { taches, faites, repas, evts, rappels }
  }, [lundi], ['taches', 'taches_faites', 'repas'])

  function elements(j) {
    if (!data) return []
    const out = []
    for (const r of data.rappels) if (tombeLe(r.frequence, r.jours, r.jour_mois, r.date_unique, j))
      out.push({ k: 'r' + r.id, heure: r.heure, type: 'rappel', titre: r.titre, sous: `Rappel · ${nomPour(r.pour, 'les deux')}` })
    for (const e of data.evts.filter((e) => e.jour === j))
      out.push({ k: 'e' + e.id, heure: e.heure, type: 'evenement', titre: e.titre, sous: `Agenda · ${nomPour(e.pour, 'les deux')}`, evt: e })
    for (const t of data.taches) {
      const tombe = t.recurrence === 'aucune' ? t.jour === j : tombeLe(t.recurrence, t.jours, t.jour_mois, t.jour, j)
      if (!tombe) continue
      const fait = t.recurrence === 'aucune' ? t.fait : data.faites.some((f) => f.tache_id === t.id && f.jour === j)
      out.push({ k: 't' + t.id, heure: null, type: 'tache', titre: t.titre, sous: `Tâche · ${nomPour(t.pour)}`, fait })
    }
    for (const m of ['midi', 'soir']) {
      const r = data.repas.find((x) => x.jour === j && x.moment === m)
      if (r) out.push({ k: 'm' + m, heure: m === 'midi' ? '12:30' : '19:30', type: 'repas', titre: r.plat, sous: `Repas du ${m}` })
    }
    return out.sort((a, b) => (a.heure || '00:00').localeCompare(b.heure || '00:00'))
  }

  const items = elements(choisi)
  const journee = data?.rappels.find((r) => r.systeme === 'journee')

  return (
    <>
      <EnTete surtitre={fmtMois(choisi)} titre="Agenda">
        <button className="btn-rond" aria-label="Ajouter à l'agenda" onClick={() => setEdition({ jour: choisi })}><Icone nom="plus" /></button>
      </EnTete>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <button className="icone-btn" aria-label="Semaine précédente" onClick={() => { setLundi(plusJours(lundi, -7)); setChoisi(plusJours(lundi, -7)) }}><Icone nom="gauche" /></button>
        <div className="semaine" role="group" aria-label="Semaine" style={{ flex: 1 }}>
          {jours.map((j, i) => (
            <button key={j} aria-pressed={j === choisi} className={elements(j).length ? 'avec' : ''} onClick={() => setChoisi(j)}
              style={j === auj && j !== choisi ? { outline: '2px solid var(--vert)', outlineOffset: -2 } : undefined}>
              <small>{JOURS_COURTS[i]}</small><strong>{parse(j).getDate()}</strong><span className="point" />
            </button>
          ))}
        </div>
        <button className="icone-btn" aria-label="Semaine suivante" onClick={() => { setLundi(plusJours(lundi, 7)); setChoisi(plusJours(lundi, 7)) }}><Icone nom="droite" /></button>
      </div>
      <section className="carte">
        <h2 className="label">{fmtJourMaj(choisi)}</h2>
        {!data && <p className="vide">Chargement…</p>}
        {data && items.length === 0 && <p className="vide">Rien de prévu.</p>}
        {items.map((it) => (
          <div className="ligne" key={it.k}>
            <span style={{ width: 44, fontSize: 13, color: 'var(--gris)' }}>{it.type === 'tache' ? 'Jour' : fmtHeure(it.heure) || 'Jour'}</span>
            <span className="trait" style={{ background: COULEURS[it.type] }} />
            {it.evt ? (
              <button type="button" className="corps" onClick={() => setEdition(it.evt)} style={{ textAlign: 'left', background: 'none', border: 0, padding: '6px 0' }}>
                <span style={{ fontSize: 15 }}>{it.titre}</span><span className="sous">{it.sous}</span>
              </button>
            ) : (
              <div className="corps"><span className={it.fait ? 'barre' : ''} style={{ fontSize: 15 }}>{it.titre}</span><span className="sous">{it.sous}</span></div>
            )}
          </div>
        ))}
      </section>
      {journee && (
        <section className="sombre">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Rappel quotidien</h2>
            <span style={{ fontFamily: 'var(--titre)', fontWeight: 800, fontSize: 22 }}>{journee.actif ? fmtHeure(journee.heure) : 'Coupé'}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <p style={{ margin: 0, fontSize: 12, color: '#CFC9BE' }}>Le programme de la journée, envoyé à {nomPour(journee.pour, 'vous deux')}.</p>
            <a href="#/rappels" style={{ fontSize: 13, fontWeight: 600, color: '#fff', whiteSpace: 'nowrap' }}>Gérer les rappels</a>
          </div>
        </section>
      )}
      {edition && <FormEvenement evt={edition} onFermer={() => setEdition(null)} onFini={() => { setEdition(null); recharger() }} />}
    </>
  )
}

function FormEvenement({ evt, onFermer, onFini }) {
  const toast = useToast()
  const [titre, setTitre] = useState(evt.titre || '')
  const [jour, setJour] = useState(evt.jour || aujourdhui())
  const [heure, setHeure] = useState(evt.heure ? evt.heure.slice(0, 5) : '')
  const [pour, setPour] = useState(evt.pour || 'deux')
  async function enregistrer(e) {
    e.preventDefault()
    const ligne = { titre: titre.trim(), jour, heure: heure || null, pour }
    try {
      if (evt.id) ok(await sb.from('evenements').update(ligne).eq('id', evt.id))
      else ok(await sb.from('evenements').insert(ligne))
      onFini()
    } catch (err) { toast(message(err)) }
  }
  async function supprimer() {
    if (!confirm(`Supprimer « ${evt.titre} » ?`)) return
    try { ok(await sb.from('evenements').delete().eq('id', evt.id)); onFini() } catch (err) { toast(message(err)) }
  }
  return (
    <Feuille titre={evt.id ? 'Modifier' : 'Ajouter à l\'agenda'} onFermer={onFermer}>
      <form onSubmit={enregistrer} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label className="champ"><span>Quoi</span><input className="saisie" value={titre} onChange={(e) => setTitre(e.target.value)} maxLength={200} placeholder="Ex. Dîner chez les parents" /></label>
        <div className="grille2">
          <label className="champ"><span>Jour</span><input className="saisie" type="date" value={jour} onChange={(e) => setJour(e.target.value)} required /></label>
          <label className="champ"><span>Heure (facultatif)</span><input className="saisie" type="time" value={heure} onChange={(e) => setHeure(e.target.value)} /></label>
        </div>
        <div className="champ"><span>Pour qui</span><Segments label="Pour qui" options={[['arthur', 'Arthur'], ['zoe', 'Zoé'], ['deux', 'Les deux']]} valeur={pour} onChange={setPour} /></div>
        <p className="sous" style={{ margin: 0, fontSize: 12, color: 'var(--gris)' }}>Il apparaîtra aussi dans le rappel du jour.</p>
        <button className="btn" disabled={!titre.trim() || !jour}>Enregistrer</button>
        {evt.id && <button type="button" className="btn danger" onClick={supprimer}>Supprimer</button>}
      </form>
    </Feuille>
  )
}

