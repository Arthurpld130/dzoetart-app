import { useState, useEffect } from 'react'
import { sb, ok, useDonnees, message } from '../lib/api.js'
import { aujourdhui, plusJours, lundiDe, semaine, parse, isoDow, JOURS, JOURS_COURTS, fmtJourMaj, fmtMois, fmtHeure, tombeLe } from '../lib/dates.js'
import { Icone, EnTete, Feuille, Segments, useToast, nomPour } from '../ui.jsx'
import AgendaMois from './AgendaMois.jsx'
import AgendaSemaine, { plages, enMin, hhmm, MATIN, APREM } from './AgendaSemaine.jsx'

const COULEURS = { tache: '#1F6F5C', repas: '#A16207', evenement: '#1D4ED8', rappel: '#5B4B8A' }

export default function Agenda({ membre }) {
  const auj = aujourdhui()
  const [choisi, setChoisi] = useState(auj)
  const [lundi, setLundi] = useState(lundiDe(auj))
  const [edition, setEdition] = useState(null)
  const [planif, setPlanif] = useState(null)
  const [vue, setVue] = useState(() => { try { return localStorage.getItem('dz-agenda-vue2') || 'semaine' } catch { return 'semaine' } })
  const changerVue = (v) => { setVue(v); try { localStorage.setItem('dz-agenda-vue2', v) } catch { /* rien */ } }
  const jours = semaine(lundi)

  const { data, recharger } = useDonnees(async () => {
    const fin = plusJours(lundi, 6)
    const [taches, faites, repas, evts, rappels, ptype, pjour] = await Promise.all([
      sb.from('taches').select('*').then(ok),
      sb.from('taches_faites').select('*').gte('jour', lundi).lte('jour', fin).then(ok),
      sb.from('repas').select('*').gte('jour', lundi).lte('jour', fin).then(ok),
      sb.from('evenements').select('*').gte('jour', lundi).lte('jour', fin).order('heure', { nullsFirst: true }).then(ok),
      sb.from('rappels').select('*').eq('actif', true).order('heure').then(ok),
      sb.from('planning_type').select('*').then(ok),
      sb.from('planning_jour').select('*').gte('jour', lundi).lte('jour', fin).then(ok),
    ])
    return { taches, faites, repas, evts, rappels, ptype, pjour }
  }, [lundi], ['taches', 'taches_faites', 'repas', 'planning_type', 'planning_jour'])

  // Planning d'un jour : le changement du jour s'il existe, sinon la semaine type.
  function planning(qui, j) {
    if (!data) return null
    const jour = data.pjour.find((p) => p.qui === qui && p.jour === j)
    if (jour) return { ...jour, special: true }
    const type = data.ptype.find((p) => p.qui === qui && p.dow === isoDow(j))
    return type ? { ...type, special: false } : null
  }
  const texteEntrainement = (p) => [p?.matin?.trim() && `Matin : ${p.matin.trim()}`, p?.aprem?.trim() && `A.M : ${p.aprem.trim()}`].filter(Boolean).join(' / ')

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
      <Segments label="Vue" options={[['jour', 'Jour'], ['semaine', 'Semaine'], ['mois', 'Mois']]} valeur={vue} onChange={changerVue} />
      {vue === 'mois' ? (
        <AgendaMois auj={auj} depart={choisi} onChoisir={(j) => { setChoisi(j); setLundi(lundiDe(j)); changerVue('jour') }} />
      ) : vue === 'semaine' ? (
        <AgendaSemaine auj={auj} depart={choisi} onChoisir={(j) => { setChoisi(j); setLundi(lundiDe(j)); changerVue('jour') }} />
      ) : <>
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
      {data && <LigneDuTemps j={choisi} auj={auj} data={data} planning={planning} onEvt={setEdition} />}
      <section className="carte">
        <h2 className="label">Aussi · {fmtJourMaj(choisi)}</h2>
        {!data && <p className="vide">Chargement…</p>}
        {data && items.filter((it) => !it.evt).length === 0 && <p className="vide">Rien d'autre.</p>}
        {items.filter((it) => !it.evt).map((it) => (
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
      {data && (() => {
        const pa = planning('arthur', choisi), pz = planning('zoe', choisi)
        const lignes = [
          { qui: 'arthur', nom: 'Entraînement de Art', texte: texteEntrainement(pa), p: pa },
          { qui: 'zoe', nom: 'Planning Dzo', texte: pz?.horaires?.trim() || '', p: pz },
        ]
        return (
          <section className="carte">
            <h2 className="label">Journée · {fmtJourMaj(choisi).split(' ')[0]}</h2>
            {lignes.map((l) => {
              const moi = membre?.role === l.qui || membre?.role === 'arthur'
              const contenu = (
                <>
                  <span className="trait" style={{ background: l.qui === 'arthur' ? 'var(--arthur)' : 'var(--zoe)' }} />
                  <span className="corps">
                    <span style={{ fontSize: 15 }}>{l.nom}</span>
                    <span className="sous">{l.texte || (moi ? 'Rien de saisi · touche pour remplir' : 'Rien de saisi')}{l.texte && l.p?.special ? ' · ce jour seulement' : ''}</span>
                  </span>
                  {moi && <Icone nom="crayon" taille={16} />}
                </>
              )
              return moi
                ? <button type="button" key={l.qui} className="ligne" onClick={() => setPlanif({ qui: l.qui, jour: choisi, p: l.p })} style={{ width: '100%', background: 'none', borderLeft: 0, borderRight: 0, borderTop: 0, padding: 0, textAlign: 'left' }}>{contenu}</button>
                : <div key={l.qui} className="ligne">{contenu}</div>
            })}
          </section>
        )
      })()}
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
      </>}
      {planif && <FormPlanning {...planif} onFermer={() => setPlanif(null)} onFini={() => { setPlanif(null); recharger() }} />}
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


// Entraînement (Arthur : matin / après-midi) ou planning (Zoé : horaires), pour ce jour seulement ou chaque semaine.
function FormPlanning({ qui, jour, p, onFermer, onFini }) {
  const toast = useToast()
  const arthur = qui === 'arthur'
  const jourSemaine = JOURS[isoDow(jour) - 1]
  const [portee, setPortee] = useState(p?.special ? 'jour' : 'semaine')
  const [matin, setMatin] = useState(p?.matin || '')
  const [aprem, setAprem] = useState(p?.aprem || '')
  const [horaires, setHoraires] = useState(p?.horaires || '')
  async function enregistrer(e) {
    e.preventDefault()
    const valeurs = arthur ? { matin: matin.trim(), aprem: aprem.trim() } : { horaires: horaires.trim() }
    try {
      if (portee === 'jour') ok(await sb.from('planning_jour').upsert({ qui, jour, matin: '', aprem: '', horaires: '', ...valeurs }))
      else {
        ok(await sb.from('planning_type').upsert({ qui, dow: isoDow(jour), matin: '', aprem: '', horaires: '', ...valeurs }))
        ok(await sb.from('planning_jour').delete().eq('qui', qui).eq('jour', jour))
      }
      onFini()
    } catch (err) { toast(message(err)) }
  }
  return (
    <Feuille titre={arthur ? 'Entraînement de Art' : 'Planning Dzo'} onFermer={onFermer}>
      <form onSubmit={enregistrer} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="champ"><span>Pour</span><Segments label="Pour" options={[['semaine', `Chaque ${jourSemaine}`], ['jour', `Le ${parse(jour).getDate()} seulement`]]} valeur={portee} onChange={setPortee} /></div>
        {arthur ? (
          <div className="grille2">
            <label className="champ"><span>Matin</span><input className="saisie" value={matin} onChange={(e) => setMatin(e.target.value)} maxLength={120} placeholder="Ex. Sprint" /></label>
            <label className="champ"><span>Après-midi</span><input className="saisie" value={aprem} onChange={(e) => setAprem(e.target.value)} maxLength={120} placeholder="Ex. Muscu" /></label>
          </div>
        ) : (
          <label className="champ"><span>Horaires</span><input className="saisie" value={horaires} onChange={(e) => setHoraires(e.target.value)} maxLength={160} placeholder="Ex. 9h - 17h + visite (17h/17h30)" /></label>
        )}
        <p style={{ margin: 0, fontSize: 12, color: 'var(--gris)' }}>Apparaît chaque matin dans la notification du jour. Laisse vide pour ne rien afficher.</p>
        <button className="btn">Enregistrer</button>
      </form>
    </Feuille>
  )
}

// Vue Jour (piste A) : la journée heure par heure, Art à gauche, Zoé à droite, rendez-vous communs sur toute la largeur.
const H0 = 7, H1 = 22, PX = 38
function LigneDuTemps({ j, auj, data, planning, onEvt }) {
  const [maintenant, setMaintenant] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setMaintenant(new Date()), 60000); return () => clearInterval(t) }, [])
  const blocs = { arthur: [], zoe: [], deux: [] }, journee = []
  const pa = planning('arthur', j)
  if (pa) for (const [txt, def] of [[pa.matin, MATIN], [pa.aprem, APREM]]) {
    const t = txt?.trim(); if (!t) continue
    const p = plages(t, t)
    blocs.arthur.push(...(p.length ? p : [{ debut: def[0], fin: def[1], titre: t }]).map((x) => ({ ...x, genre: 'travail' })))
  }
  const pz = planning('zoe', j)
  if (pz?.horaires?.trim()) blocs.zoe.push(...plages(pz.horaires, 'Travail').map((x) => ({ ...x, genre: 'travail' })))
  for (const e of data.evts.filter((e) => e.jour === j)) {
    if (!e.heure) { journee.push(e); continue }
    const d = enMin(...e.heure.split(':'))
    blocs[e.pour].push({ debut: d, fin: d + 60, titre: e.titre, genre: 'evenement', evt: e })
  }
  const couleur = { arthur: 'var(--arthur)', zoe: 'var(--zoe)', deux: 'var(--vert)' }
  const fond = { arthur: 'var(--arthur-bg)', zoe: 'var(--zoe-bg)', deux: '#DDEFE6' }
  const top = (m) => ((Math.max(m, H0 * 60) - H0 * 60) / 60) * PX
  const haut = (x) => Math.max(((Math.min(x.fin, H1 * 60) - Math.max(x.debut, H0 * 60)) / 60) * PX - 3, 18)
  const bloc = (qui) => (x, i) => {
    const plein = x.genre === 'evenement'
    const style = { position: 'absolute', left: 0, right: 0, top: top(x.debut) + 1, height: haut(x), borderRadius: 8, padding: '3px 7px', boxSizing: 'border-box', overflow: 'hidden', textAlign: 'left', border: 0, zIndex: plein ? 2 : 1, pointerEvents: 'auto',
      ...(plein ? { background: couleur[qui], color: '#fff' } : { background: fond[qui], color: couleur[qui], borderLeft: `3px solid ${couleur[qui]}` }) }
    const contenu = <><span style={{ display: 'block', fontSize: 12, fontWeight: 700, lineHeight: '15px' }}>{x.titre}</span><span style={{ display: 'block', fontSize: 11, opacity: 0.85 }}>{hhmm(x.debut).replace(':', 'h')}{plein ? '' : ` – ${hhmm(x.fin).replace(':', 'h')}`}{qui === 'deux' ? ' · vous deux' : ''}</span></>
    return x.evt
      ? <button key={qui + i} type="button" onClick={() => onEvt(x.evt)} style={style}>{contenu}</button>
      : <span key={qui + i} style={style}>{contenu}</span>
  }
  const nowMin = maintenant.getHours() * 60 + maintenant.getMinutes()
  const vide = !blocs.arthur.length && !blocs.zoe.length && !blocs.deux.length && !journee.length
  return (
    <section className="carte" style={{ padding: '12px 12px 10px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '30px 1fr 1fr', gap: 6, fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
        <span />
        <span style={{ color: 'var(--arthur)', borderBottom: '2px solid var(--arthur)', paddingBottom: 4 }}>Art</span>
        <span style={{ color: 'var(--zoe)', borderBottom: '2px solid var(--zoe)', paddingBottom: 4 }}>Zoé</span>
      </div>
      {journee.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: '30px 1fr 1fr', gap: '4px 6px', marginBottom: 6 }}>
          {journee.map((e) => (
            <button key={e.id} type="button" onClick={() => onEvt(e)}
              style={{ gridColumn: e.pour === 'deux' ? '2 / 4' : e.pour === 'arthur' ? '2' : '3', fontSize: 12, fontWeight: 600, padding: '3px 8px', borderRadius: 8, border: 0, background: couleur[e.pour], color: '#fff', textAlign: 'left', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{e.titre}</button>
          ))}
        </div>
      )}
      <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: '30px 1fr', height: (H1 - H0) * PX,
        backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${PX - 1}px, var(--gris-clair) ${PX - 1}px, var(--gris-clair) ${PX}px)` }}>
        <div style={{ position: 'relative' }}>
          {Array.from({ length: H1 - H0 - 1 }, (_, i) => H0 + 1 + i).map((h) => <span key={h} style={{ position: 'absolute', top: (h - H0) * PX - 6, left: 0, fontSize: 10, color: 'var(--gris)' }}>{h}h</span>)}
        </div>
        <div style={{ position: 'relative' }}>
          <div style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {['arthur', 'zoe'].map((qui) => <div key={qui} style={{ position: 'relative' }}>{blocs[qui].map(bloc(qui))}</div>)}
          </div>
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>{blocs.deux.map(bloc('deux'))}</div>
          {j === auj && nowMin >= H0 * 60 && nowMin <= H1 * 60 && (
            <span aria-hidden="true" style={{ position: 'absolute', left: -4, right: 0, top: top(nowMin), height: 2, background: '#D93025', zIndex: 3, pointerEvents: 'none' }}>
              <span style={{ position: 'absolute', left: 0, top: -4, width: 10, height: 10, borderRadius: 5, background: '#D93025' }} />
            </span>
          )}
          {vide && <p style={{ position: 'absolute', top: PX, left: 0, right: 0, textAlign: 'center', color: 'var(--gris)', fontSize: 14 }}>Rien de prévu ce jour-là.</p>}
        </div>
      </div>
    </section>
  )
}
