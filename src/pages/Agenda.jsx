import { useState, useEffect } from 'react'
import { sb, ok, useDonnees, message } from '../lib/api.js'
import { aujourdhui, plusJours, lundiDe, semaine, parse, isoDow, JOURS, JOURS_COURTS, fmtJourMaj, fmtMois, fmtHeure, fmtCourt, tombeLe, couvre, heureEvt } from '../lib/dates.js'
import { Icone, EnTete, Feuille, Segments, Interrupteur, useToast, nomPour } from '../ui.jsx'
import AgendaMois from './AgendaMois.jsx'
import { texteLieux } from './Repas.jsx'
import AgendaSemaine, { plages, enMin, hhmm, texteArt, texteZoe, blocsArt, blocsZoe } from './AgendaSemaine.jsx'

const COULEURS = { tache: 'var(--deux)', repas: 'var(--or)', evenement: 'var(--arthur)', rappel: '#C9B4FF' }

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
      sb.from('evenements').select('*').lte('jour', fin).or(`jour.gte.${lundi},jour_fin.gte.${lundi}`).order('heure', { nullsFirst: true }).then(ok),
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
  const texteEntrainement = (p) => texteArt(p)

  function elements(j) {
    if (!data) return []
    const out = []
    for (const r of data.rappels) if (tombeLe(r.frequence, r.jours, r.jour_mois, r.date_unique, j))
      out.push({ k: 'r' + r.id, heure: r.heure, type: 'rappel', titre: r.titre, sous: `Rappel · ${nomPour(r.pour, 'les deux')}` })
    for (const e of data.evts.filter((e) => couvre(e, j)))
      out.push({ k: 'e' + e.id, heure: e.jour === j ? e.heure : null, type: 'evenement', titre: e.titre, sous: `Agenda · ${nomPour(e.pour, 'les deux')}${heureEvt(e, j) ? ' · ' + heureEvt(e, j) : ''}`, evt: e })
    for (const t of data.taches) {
      const tombe = t.recurrence === 'aucune' ? t.jour === j : tombeLe(t.recurrence, t.jours, t.jour_mois, t.jour, j)
      if (!tombe) continue
      const fait = t.recurrence === 'aucune' ? t.fait : data.faites.some((f) => f.tache_id === t.id && f.jour === j)
      out.push({ k: 't' + t.id, heure: null, type: 'tache', titre: t.titre, sous: `Tâche · ${nomPour(t.pour)}`, fait })
    }
    for (const m of ['midi', 'soir']) {
      const r = data.repas.find((x) => x.jour === j && x.moment === m)
      if (r) out.push({ k: 'm' + m, heure: m === 'midi' ? '12:30' : '19:30', type: 'repas', titre: r.plat || texteLieux(r), sous: [`Repas du ${m}`, r.plat && texteLieux(r)].filter(Boolean).join(' · ') })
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
          { qui: 'zoe', nom: 'Planning Dzo', texte: texteZoe(pz), p: pz },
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
            <span style={{ fontFamily: 'var(--titre)', fontWeight: 400, fontSize: 22 }}>{journee.actif ? fmtHeure(journee.heure) : 'Coupé'}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--gris)' }}>Le programme de la journée, envoyé à {nomPour(journee.pour, 'vous deux')}.</p>
            <a href="#/rappels" style={{ fontSize: 13, fontWeight: 600, color: 'var(--encre)', whiteSpace: 'nowrap' }}>Gérer les rappels</a>
          </div>
        </section>
      )}
      </>}
      {planif && <FormPlanning {...planif} onFermer={() => setPlanif(null)} onFini={() => { setPlanif(null); recharger() }} />}
      {edition && <FormEvenement key={edition.id || (edition.copie ? 'copie-' + edition.copie : 'nouveau')} evt={edition} onFermer={() => setEdition(null)} onFini={() => { setEdition(null); recharger() }} onDupliquer={(copie) => setEdition(copie)} />}
    </>
  )
}

function FormEvenement({ evt, onFermer, onFini, onDupliquer }) {
  const toast = useToast()
  const [titre, setTitre] = useState(evt.titre || '')
  const [jour, setJour] = useState(evt.jour || aujourdhui())
  const [heure, setHeure] = useState(evt.heure ? evt.heure.slice(0, 5) : '')
  const [heureFin, setHeureFin] = useState(evt.heure_fin ? evt.heure_fin.slice(0, 5) : '')
  const [plusieurs, setPlusieurs] = useState(Boolean(evt.jour_fin && evt.jour_fin > evt.jour))
  const [jourFin, setJourFin] = useState(evt.jour_fin || evt.jour || aujourdhui())
  const [pour, setPour] = useState(evt.pour || 'deux')
  const finValide = !plusieurs || jourFin >= jour
  const sur1jour = !plusieurs || jourFin <= jour
  const heureValide = !heureFin || (heure && (!sur1jour || heureFin > heure))
  // Copie : en changeant le jour, un événement sur plusieurs jours garde sa durée.
  const duree = evt.jour_fin && evt.jour ? Math.round((parse(evt.jour_fin) - parse(evt.jour)) / 864e5) : 0
  function changerJour(v) {
    setJour(v)
    if (evt.copie && plusieurs && duree > 0 && v) setJourFin(plusJours(v, duree))
    else if (jourFin < v) setJourFin(v)
  }
  function dupliquer() {
    onDupliquer({ titre: titre.trim() || evt.titre, jour, jour_fin: plusieurs && jourFin > jour ? jourFin : null, heure: heure ? heure + ':00' : null, heure_fin: heure && heureFin ? heureFin + ':00' : null, pour, copie: Date.now() })
  }
  async function enregistrer(e) {
    e.preventDefault()
    const ligne = { titre: titre.trim(), jour, jour_fin: plusieurs && jourFin > jour ? jourFin : null, heure: heure || null, heure_fin: heure && heureFin ? heureFin : null, pour }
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
    <Feuille titre={evt.id ? 'Modifier' : evt.copie ? 'Dupliquer' : 'Ajouter à l\'agenda'} onFermer={onFermer}>
      <form onSubmit={enregistrer} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {evt.copie && <p style={{ margin: 0, padding: '10px 12px', borderRadius: 12, background: 'var(--creux)', fontSize: 14 }}>Copie de « {evt.titre} ». Choisis le nouveau jour, modifie si besoin, puis enregistre.</p>}
        <label className="champ"><span>Quoi</span><input className="saisie" value={titre} onChange={(e) => setTitre(e.target.value)} maxLength={200} placeholder="Ex. Dîner chez les parents" /></label>
        <div className="grille2">
          <label className="champ"><span>{plusieurs ? 'Du' : 'Jour'}</span><input className="saisie" type="date" value={jour} onChange={(e) => changerJour(e.target.value)} required /></label>
          {plusieurs && <label className="champ"><span>Au (inclus)</span><input className="saisie" type="date" value={jourFin} min={jour} onChange={(e) => setJourFin(e.target.value)} required /></label>}
        </div>
        <div className="ligne" style={{ borderBottom: 0, minHeight: 44 }}>
          <span style={{ flex: 1, fontSize: 15 }}>Sur plusieurs jours</span>
          <Interrupteur label="Sur plusieurs jours" actif={plusieurs} onChange={(v) => { setPlusieurs(v); if (v && jourFin <= jour) setJourFin(plusJours(jour, 1)) }} />
        </div>
        <div className="grille2">
          <label className="champ" style={{ minWidth: 0 }}><span>Début{plusieurs ? ' (1er jour)' : ''}</span><input className="saisie" type="time" step="300" value={heure} onChange={(e) => { setHeure(e.target.value); if (!e.target.value) setHeureFin('') }} /></label>
          <label className="champ" style={{ minWidth: 0, opacity: heure ? 1 : 0.5 }}><span>Fin{plusieurs ? ' (dernier jour)' : ''}</span><input className="saisie" type="time" step="300" value={heureFin} disabled={!heure} onChange={(e) => setHeureFin(e.target.value)} /></label>
        </div>
        <p style={{ margin: '-6px 0 0', fontSize: 12, color: 'var(--gris)' }}>Heures facultatives. Sans heure, l'événement s'affiche en haut de la journée.</p>
        {!heureValide && <p style={{ margin: 0, fontSize: 13, color: 'var(--rouge)' }}>L'heure de fin doit être après l'heure de début.</p>}
        {!finValide && <p style={{ margin: 0, fontSize: 13, color: 'var(--rouge)' }}>Le jour de fin doit être après le jour de début.</p>}
        <div className="champ"><span>Pour qui</span><Segments label="Pour qui" options={[['arthur', 'Arthur'], ['zoe', 'Zoé'], ['deux', 'Les deux']]} valeur={pour} onChange={setPour} /></div>
        <p className="sous" style={{ margin: 0, fontSize: 12, color: 'var(--gris)' }}>Il apparaîtra aussi dans le rappel du jour.</p>
        <button className="btn" disabled={!titre.trim() || !jour || !finValide || !heureValide}>Enregistrer</button>
        {evt.id && <button type="button" className="btn secondaire" onClick={dupliquer}><Icone nom="copier" /> Dupliquer</button>}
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
  const h = (t) => (t ? t.slice(0, 5) : '')
  // Ancien format de Zoé (« 9:45 - 17:00 + … » sans heures) : on pré-remplit début / fin depuis le texte.
  const ancien = !arthur && !p?.d1 && !p?.f1 && p?.horaires ? plages(p.horaires.split('+')[0], '')[0] : null
  const [portee, setPortee] = useState(p?.special ? 'jour' : 'semaine')
  const [statut, setStatut] = useState(p?.statut || 'normal')
  const [matin, setMatin] = useState(p?.matin || '')
  const [aprem, setAprem] = useState(p?.aprem || '')
  const [d1, setD1] = useState(h(p?.d1) || (ancien ? hhmm(ancien.debut).padStart(5, '0') : ''))
  const [f1, setF1] = useState(h(p?.f1) || (ancien ? hhmm(ancien.fin).padStart(5, '0') : ''))
  const [d2, setD2] = useState(h(p?.d2))
  const [f2, setF2] = useState(h(p?.f2))
  const [autre, setAutre] = useState(ancien ? p.horaires.split('+').slice(1).join('+').replace(/[()]/g, '').trim() : p?.horaires || '')
  const [jusqua, setJusqua] = useState(jour)
  const periode = portee === 'jour' && statut !== 'normal'
  const erreur = [[d1, f1], [d2, f2]].some(([d, f]) => d && f && f <= d)
  const [copieVers, setCopieVers] = useState(plusJours(jour, 1))
  const valeursFormulaire = () => {
    const vide = { matin: '', aprem: '', horaires: '', d1: null, f1: null, d2: null, f2: null }
    return { ...vide, statut, ...(statut !== 'normal' ? {} : arthur
      ? { matin: matin.trim(), aprem: aprem.trim(), d1: d1 || null, f1: f1 || null, d2: d2 || null, f2: f2 || null }
      : { d1: d1 || null, f1: f1 || null, horaires: autre.trim() }) }
  }
  // Dupliquer : copie la journée telle qu'elle est dans le formulaire vers un autre jour (ce jour-là seulement).
  async function dupliquer() {
    if (erreur || !copieVers) return
    try {
      ok(await sb.from('planning_jour').upsert({ qui, jour: copieVers, ...valeursFormulaire() }))
      toast(`Copié sur ${fmtCourt(copieVers)}`)
      onFini()
    } catch (err) { toast(message(err)) }
  }
  async function enregistrer(e) {
    e.preventDefault()
    if (erreur) return
    const valeurs = valeursFormulaire()
    try {
      if (portee === 'jour') {
        const fin = periode && jusqua > jour ? jusqua : jour
        const lignes = []
        for (let j = jour; j <= fin && lignes.length < 120; j = plusJours(j, 1)) lignes.push({ qui, jour: j, ...valeurs })
        ok(await sb.from('planning_jour').upsert(lignes))
      } else {
        ok(await sb.from('planning_type').upsert({ qui, dow: isoDow(jour), ...valeurs }))
        ok(await sb.from('planning_jour').delete().eq('qui', qui).eq('jour', jour))
      }
      onFini()
    } catch (err) { toast(message(err)) }
  }
  const heure = (label, v, set) => <label className="champ" style={{ minWidth: 0 }}><span>{label}</span><input className="saisie" type="time" step="300" value={v} onChange={(e) => set(e.target.value)} /></label>
  const ligneCreneau = (titre, act, setAct, ph, d, setD, f, setF) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12, borderRadius: 14, background: 'var(--arthur-bg)' }}>
      <label className="champ"><span>{titre}</span><input className="saisie" value={act} onChange={(e) => setAct(e.target.value)} maxLength={120} placeholder={ph} /></label>
      <div className="grille2">{heure('Début', d, setD)}{heure('Fin', f, setF)}</div>
    </div>
  )
  return (
    <Feuille titre={arthur ? 'Entraînement de Art' : 'Planning Dzo'} onFermer={onFermer}>
      <form onSubmit={enregistrer} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="champ"><span>Pour</span><Segments label="Pour" options={[['semaine', `Chaque ${jourSemaine}`], ['jour', `Le ${parse(jour).getDate()} seulement`]]} valeur={portee} onChange={setPortee} /></div>
        <div className="champ"><span>Ce jour-là</span><Segments label="Type de journée" options={[['normal', arthur ? 'Entraînement' : 'Travail'], ['repos', 'Repos'], ['vacances', 'Vacances']]} valeur={statut} onChange={setStatut} /></div>
        {statut === 'normal' && (arthur ? (
          <>
            {ligneCreneau('Matin', matin, setMatin, 'Ex. Sprint', d1, setD1, f1, setF1)}
            {ligneCreneau('Après-midi', aprem, setAprem, 'Ex. Muscu', d2, setD2, f2, setF2)}
          </>
        ) : (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12, borderRadius: 14, background: 'var(--zoe-bg)' }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>Travail</span>
              <div className="grille2">{heure('Début', d1, setD1)}{heure('Fin', f1, setF1)}</div>
            </div>
            <label className="champ"><span>En plus (facultatif)</span><input className="saisie" value={autre} onChange={(e) => setAutre(e.target.value)} maxLength={160} placeholder="Ex. Visite 17h-17h30" /></label>
          </>
        ))}
        {erreur && <p style={{ margin: 0, fontSize: 13, color: 'var(--rouge)' }}>L'heure de fin doit être après l'heure de début.</p>}
        {periode && (
          <label className="champ"><span>{statut === 'vacances' ? 'Vacances jusqu\'au (inclus)' : 'Jusqu\'au (inclus)'}</span><input className="saisie" type="date" value={jusqua} min={jour} onChange={(e) => setJusqua(e.target.value || jour)} /></label>
        )}
        <p style={{ margin: 0, fontSize: 12, color: 'var(--gris)' }}>{statut === 'normal' ? 'Apparaît chaque matin dans la notification du jour et dans l\'agenda à ces heures.' : `La notification et l'agenda afficheront « ${statut === 'repos' ? 'Repos' : 'Vacances'} » ${portee === 'semaine' ? `tous les ${jourSemaine}s` : periode && jusqua > jour ? 'sur toute la période' : 'ce jour-là'}.`}</p>
        <button className="btn" disabled={erreur}>Enregistrer</button>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 12, borderTop: '1px solid var(--trait)' }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{arthur ? 'Dupliquer la séance' : 'Dupliquer la journée'}</span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
            <input className="saisie" type="date" aria-label="Copier vers le" value={copieVers} onChange={(e) => setCopieVers(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
            <button type="button" className="btn secondaire" onClick={dupliquer} disabled={erreur || !copieVers} style={{ flex: 'none', width: 'auto', paddingInline: 16 }}><Icone nom="copier" /> Dupliquer</button>
          </div>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--gris)' }}>Copie ce qui est affiché ci-dessus sur ce jour-là seulement. Le planning du jour choisi est remplacé.</p>
        </div>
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
  const etat = { arthur: planning('arthur', j)?.statut, zoe: planning('zoe', j)?.statut }
  blocs.arthur.push(...blocsArt(planning('arthur', j)).map((x) => ({ ...x, genre: 'travail' })))
  blocs.zoe.push(...blocsZoe(planning('zoe', j)).map((x) => ({ ...x, genre: 'travail' })))
  for (const e of data.evts.filter((e) => couvre(e, j))) {
    if (!e.heure || (e.jour_fin && e.jour_fin > e.jour)) { journee.push(e); continue }
    const d = enMin(...e.heure.split(':'))
    const f = e.heure_fin ? enMin(...e.heure_fin.split(':')) : d + 60
    blocs[e.pour].push({ debut: d, fin: f, titre: e.titre, genre: 'evenement', evt: e })
  }
  const couleur = { arthur: 'var(--arthur)', zoe: 'var(--zoe)', deux: 'var(--deux)' }
  const fond = { arthur: 'var(--arthur-bg)', zoe: 'var(--zoe-bg)', deux: 'var(--deux-bg)' }
  const top = (m) => ((Math.max(m, H0 * 60) - H0 * 60) / 60) * PX
  const haut = (x) => Math.max(((Math.min(x.fin, H1 * 60) - Math.max(x.debut, H0 * 60)) / 60) * PX - 3, 18)
  const bloc = (qui) => (x, i) => {
    const plein = x.genre === 'evenement'
    const style = { position: 'absolute', left: 0, right: 0, top: top(x.debut) + 1, height: haut(x), borderRadius: 8, padding: '3px 7px', boxSizing: 'border-box', overflow: 'hidden', textAlign: 'left', border: 0, zIndex: plein ? 2 : 1, pointerEvents: 'auto',
      ...(plein ? { background: couleur[qui], color: 'var(--sur)' } : { background: fond[qui], color: couleur[qui], borderLeft: `3px solid ${couleur[qui]}` }) }
    const contenu = <><span style={{ display: 'block', fontSize: 12, fontWeight: 700, lineHeight: '15px' }}>{x.titre}</span><span style={{ display: 'block', fontSize: 11, opacity: 0.85 }}>{hhmm(x.debut).replace(':', 'h')}{!plein || x.evt?.heure_fin ? ` – ${hhmm(x.fin).replace(':', 'h')}` : ''}{qui === 'deux' ? ' · vous deux' : ''}</span></>
    return x.evt
      ? <button key={qui + i} type="button" onClick={() => onEvt(x.evt)} style={style}>{contenu}</button>
      : <span key={qui + i} style={style}>{contenu}</span>
  }
  const nowMin = maintenant.getHours() * 60 + maintenant.getMinutes()
  const vide = !blocs.arthur.length && !blocs.zoe.length && !blocs.deux.length && !journee.length && !etat.arthur?.match(/repos|vacances/) && !etat.zoe?.match(/repos|vacances/)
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
              style={{ gridColumn: e.pour === 'deux' ? '2 / 4' : e.pour === 'arthur' ? '2' : '3', fontSize: 12, fontWeight: 600, padding: '3px 8px', borderRadius: 8, border: 0, background: couleur[e.pour], color: 'var(--sur)', textAlign: 'left', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{heureEvt(e, j) ? heureEvt(e, j) + ' · ' : ''}{e.titre}{e.jour_fin && e.jour_fin > e.jour ? ` · jusqu'au ${fmtCourt(e.jour_fin).replace(/^\S+ /, '')}` : ''}</button>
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
            {['arthur', 'zoe'].map((qui) => (
              <div key={qui} style={{ position: 'relative' }}>
                {(etat[qui] === 'repos' || etat[qui] === 'vacances') && (
                  <span style={{ position: 'absolute', inset: '1px 0', borderRadius: 8, background: `repeating-linear-gradient(135deg, ${fond[qui]} 0 8px, transparent 8px 16px)`, color: couleur[qui], display: 'flex', justifyContent: 'center', paddingTop: 10, fontSize: 13, fontWeight: 700 }}>{etat[qui] === 'repos' ? 'Repos' : 'Vacances'}</span>
                )}
                {blocs[qui].map(bloc(qui))}
              </div>
            ))}
          </div>
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>{blocs.deux.map(bloc('deux'))}</div>
          {j === auj && nowMin >= H0 * 60 && nowMin <= H1 * 60 && (
            <span aria-hidden="true" style={{ position: 'absolute', left: -4, right: 0, top: top(nowMin), height: 2, background: 'var(--or)', zIndex: 3, pointerEvents: 'none' }}>
              <span style={{ position: 'absolute', left: 0, top: -4, width: 10, height: 10, borderRadius: 5, background: 'var(--or)' }} />
            </span>
          )}
          {vide && <p style={{ position: 'absolute', top: PX, left: 0, right: 0, textAlign: 'center', color: 'var(--gris)', fontSize: 14 }}>Rien de prévu ce jour-là.</p>}
        </div>
      </div>
    </section>
  )
}
