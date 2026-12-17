import { useState, useMemo } from 'react'
import { sb, ok, useDonnees, message } from '../lib/api.js'
import { aujourdhui, plusJours, fmtMois, fmtCourt, euros } from '../lib/dates.js'
import { Anneau, Courbe, BarresMois, Jauges, CATEGORIES_DEPENSES, couleurCategorie } from '../charts.jsx'

const plusMois = (m, n) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
const nomMoisCourt = (m) => ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][Number(m.slice(5, 7)) - 1]
import { Icone, EnTete, Feuille, Segments, Puces, useToast } from '../ui.jsx'

export const CATEGORIES = ['Courses', 'Logement', 'Transport', 'Abonnements', 'Loisirs', 'Santé', 'Sport', 'Épargne', 'Autre']
export const CATEGORIES_ENTREES = ['Rémunération / salaire', 'Primes de course', 'Sponsoring', 'Académie', 'Aides et bourses', 'Remboursements reçus', 'Autres entrées']
export const TYPES = [['depense', 'Dépense'], ['entree', 'Entrée'], ['remboursement', 'Rembourser']]
export const SIGNE = { depense: -1, remboursement: -1, entree: 1, dette: 0 }

function Resume({ r, avecNet = true }) {
  return (
    <section className="sombre">
      <div>
        <p className="label">Solde actuel</p>
        <p className={`gros${r.solde < 0 ? ' negatif' : ''}`} style={r.solde < 0 ? { color: '#FCA5A5' } : undefined}>{euros(r.solde)}</p>
      </div>
      <div className="grille2">
        {avecNet && <div><p style={{ margin: 0, fontSize: 12, color: '#CFC9BE' }}>Solde net prévu</p><p style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 600 }}>{euros(r.solde_a_venir)}</p></div>}
        <div><p style={{ margin: 0, fontSize: 12, color: '#CFC9BE' }}>Épargne</p><p style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 600 }}>{euros(r.epargne)}</p></div>
        {Number(r.a_recevoir) > 0 && <div><p style={{ margin: 0, fontSize: 12, color: '#CFC9BE' }}>À recevoir</p><p style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 600 }}>{euros(r.a_recevoir)}</p></div>}
        {Number(r.dettes) > 0 && <div><p style={{ margin: 0, fontSize: 12, color: '#CFC9BE' }}>Dettes</p><p style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 600 }}>{euros(r.dettes)}</p></div>}
      </div>
    </section>
  )
}

export default function Budget({ membre }) {
  if (membre.role !== 'arthur') return <BudgetZoe />
  return <BudgetArthur membre={membre} />
}

function BudgetZoe() {
  const { data: r } = useDonnees(() => sb.rpc('budget_resume').then(ok), [])
  return (
    <>
      <EnTete surtitre={`${fmtMois(aujourdhui())} · résumé`} titre="Budget" />
      <div className="info"><Icone nom="budget" taille={16} />Résumé tenu par Arthur. Le détail des opérations n'apparaît pas ici.</div>
      {!r ? <p className="vide">Chargement…</p> : (
        <>
          <Resume r={r} />
          <section className="carte">
            <h2 className="label">Ce mois-ci</h2>
            <div className="ligne"><span style={{ flex: 1 }}>Total dépensé</span><span style={{ color: 'var(--gris)' }}>{euros(r.depense_mois)}</span></div>
            <div className="ligne"><span style={{ flex: 1 }}>Dont courses</span><span style={{ color: 'var(--gris)' }}>{euros(r.courses_mois)}</span></div>
          </section>
        </>
      )}
    </>
  )
}

function BudgetArthur({ membre }) {
  const toast = useToast()
  const [mois, setMois] = useState(aujourdhui().slice(0, 7))
  const [reglement, setReglement] = useState(null)
  const { data, recharger } = useDonnees(async () => {
    const [r, ops, depart, env, epargne, dettes, charges] = await Promise.all([
      sb.rpc('budget_resume').then(ok),
      sb.from('budget_operations').select('*').order('jour').order('created_at').then(ok),
      sb.from('budget_depart').select('*').eq('id', 1).single().then(ok),
      sb.from('budget_enveloppes').select('*').then(ok),
      sb.from('budget_epargne').select('*').order('montant', { ascending: false }).then(ok),
      sb.from('budget_dettes_suivi').select('*').order('created_at').then(ok),
      sb.from('budget_charges').select('*').order('montant', { ascending: false }).then(ok),
    ])
    return { r, ops, depart, env, epargne, dettes, charges }
  }, [])

  const debut = mois + '-01'
  const fin = plusMois(mois, 1) + '-01'
  const auj = aujourdhui()

  const vue = useMemo(() => {
    if (!data) return null
    const ops = data.ops.filter((o) => o.jour >= data.depart.date_depart)
    const duMois = data.ops.filter((o) => o.jour >= debut && o.jour < fin)
    const depMois = duMois.filter((o) => o.type === 'depense' && o.statut === 'debite' && o.categorie !== 'Épargne')
    const totalDep = depMois.reduce((s, o) => s + Number(o.montant), 0)
    const parts = CATEGORIES_DEPENSES.map((c) => ({ nom: c, valeur: depMois.filter((o) => (CATEGORIES_DEPENSES.includes(o.categorie) ? o.categorie : 'Autre') === c).reduce((s, o) => s + Number(o.montant), 0) }))
      .filter((p) => p.valeur > 0)
    const entMois = duMois.filter((o) => o.type === 'entree' && o.statut === 'debite').reduce((s, o) => s + Number(o.montant), 0)

    // Solde jour par jour depuis le départ (opérations débitées), sur 90 jours au plus.
    const delta = {}
    for (const o of ops) if (o.statut === 'debite') delta[o.jour] = (delta[o.jour] || 0) + SIGNE[o.type] * Number(o.montant)
    let solde = Number(data.depart.solde_depart)
    const points = []
    for (let j = data.depart.date_depart; j <= auj; j = plusJours(j, 1)) {
      solde += delta[j] || 0
      points.push({ x: j, y: Math.round(solde * 100) / 100, etiquette: fmtCourt(j).replace(/^\S+ /, ''), etiquetteLongue: fmtCourt(j) })
    }
    const courbe = points.slice(-90)

    // Entrées / dépenses sur les 6 derniers mois (depuis le départ).
    const moisListe = []
    for (let k = 5; k >= 0; k--) {
      const m = plusMois(auj.slice(0, 7), -k)
      if (plusMois(m, 1) + '-01' <= data.depart.date_depart) continue
      const o = data.ops.filter((x) => x.jour.slice(0, 7) === m)
      moisListe.push({
        nom: nomMoisCourt(m), nomLong: fmtMois(m + '-01'),
        entrees: o.filter((x) => x.type === 'entree' && x.statut === 'debite').reduce((s, x) => s + Number(x.montant), 0),
        depenses: o.filter((x) => x.type === 'depense' && x.statut === 'debite' && x.categorie !== 'Épargne').reduce((s, x) => s + Number(x.montant), 0),
      })
    }
    const jauges = data.env.filter((e) => Number(e.montant) > 0).sort((a, b) => CATEGORIES_DEPENSES.indexOf(a.categorie) - CATEGORIES_DEPENSES.indexOf(b.categorie))
      .map((e) => ({ nom: e.categorie, prevu: Number(e.montant), reel: depMois.filter((o) => o.categorie === e.categorie).reduce((s, o) => s + Number(o.montant), 0) }))
    const attente = data.ops.filter((o) => o.statut === 'a_venir' && o.type === 'entree')
    return { duMois: duMois.filter((o) => o.statut === 'debite').reverse(), totalDep, parts, entMois, courbe, moisListe, jauges, attente }
  }, [data, debut, fin, auj])

  if (!vue) return <><EnTete titre="Budget" /><p className="vide">Chargement…</p></>

  return (
    <>
      <EnTete surtitre="Suivi du budget" titre="Budget">
        {membre.admin && <a href="#/admin" className="btn-rond" aria-label="Gérer le budget"><Icone nom="crayon" /></a>}
      </EnTete>
      <Resume r={data.r} avecNet={false} />
      <section className="carte pad">
        <p className="label">Solde net prévu</p>
        <p style={{ margin: '4px 0 2px', fontSize: 26, fontWeight: 700, color: Number(data.r.solde_a_venir) < 0 ? '#B42318' : undefined }}>{euros(data.r.solde_a_venir)}</p>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--gris)' }}>Solde actuel + à recevoir − dettes − charges à venir</p>
      </section>
      {data.epargne.length > 0 && (
        <section className="carte">
          <h2 className="label">Épargne · {euros(data.r.epargne)}</h2>
          {data.epargne.map((e) => (
            <div className="ligne" key={e.compte} style={{ minHeight: 44 }}><span style={{ flex: 1 }}>{e.compte}</span><span>{euros(e.montant)}</span></div>
          ))}
        </section>
      )}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button className="icone-btn" aria-label="Mois précédent" onClick={() => setMois(plusMois(mois, -1))}><Icone nom="gauche" /></button>
        <strong style={{ fontSize: 16 }}>{fmtMois(debut)}</strong>
        <button className="icone-btn" aria-label="Mois suivant" onClick={() => setMois(plusMois(mois, 1))} disabled={mois >= auj.slice(0, 7)}><Icone nom="droite" /></button>
      </div>
      <div className="grille2">
        <div className="carte pad"><p className="label">Entrées reçues</p><p style={{ margin: '4px 0 0', fontSize: 20, fontWeight: 700 }}>{euros(vue.entMois)}</p></div>
        <div className="carte pad"><p className="label">Dépenses</p><p style={{ margin: '4px 0 0', fontSize: 20, fontWeight: 700 }}>{euros(vue.totalDep)}</p></div>
      </div>
      <section className="carte">
        <h2 className="label">Opérations de {fmtMois(debut).toLowerCase()}</h2>
        {vue.duMois.length === 0 && <p className="vide">Aucune opération.</p>}
        {vue.duMois.map((o) => (
          <div className="ligne" key={o.id}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: o.type === 'depense' ? couleurCategorie(o.categorie) : '#CFC9BE', flex: 'none' }} />
            <div className="corps">
              <span style={{ fontSize: 15 }}>{o.libelle || o.categorie}</span>
              <span className="sous">{fmtCourt(o.jour)} · {o.categorie}{o.statut === 'a_venir' ? ' · à venir' : ''}</span>
            </div>
            <span style={{ fontWeight: 600, color: SIGNE[o.type] > 0 ? 'var(--vert)' : 'var(--encre)' }}>{SIGNE[o.type] > 0 ? '+' : SIGNE[o.type] < 0 ? '−' : ''}{euros(o.montant)}</span>
          </div>
        ))}
      </section>
      <section className="carte pad">
        <h2 className="label" style={{ margin: '0 0 12px' }}>Dépenses par catégorie</h2>
        {vue.parts.length ? <Anneau parts={vue.parts} total={vue.totalDep} /> : <p className="vide">Aucune dépense ce mois-ci.</p>}
      </section>
      {vue.jauges.length > 0 && <section className="carte pad">
        <h2 className="label" style={{ margin: '0 0 12px' }}>Budget prévu / dépensé</h2>
        <Jauges lignes={vue.jauges} />
      </section>}
      {data.charges.length > 0 && <CarteCharges charges={data.charges} ops={data.ops} mois={debut} onRegler={membre.admin ? (charge, op) => setReglement(op ? { op } : { charge, mois: debut }) : undefined} />}
      {vue.attente.length > 0 && (
        <section className="carte">
          <h2 className="label">À recevoir · {euros(vue.attente.reduce((s, o) => s + Number(o.montant), 0))}</h2>
          {vue.attente.map((o) => (
            <div className="ligne" key={o.id}>
              <div className="corps"><span style={{ fontSize: 15 }}>{o.libelle || o.categorie}</span><span className="sous">{o.categorie} · attendu depuis le {fmtCourt(o.jour)}</span></div>
              <span style={{ fontWeight: 600 }}>{euros(o.montant)}</span>
              {membre.admin && <button type="button" className="puce" style={{ minHeight: 34, padding: '0 10px' }} onClick={() => setReglement({ op: o })}>Reçu</button>}
            </div>
          ))}
        </section>
      )}
      {data.dettes.some((d) => Number(d.restant) > 0) && <CarteDettes dettes={data.dettes} />}
      <section className="carte pad">
        <h2 className="label" style={{ margin: '0 0 12px' }}>Évolution du solde</h2>
        {vue.courbe.length > 1 ? <Courbe points={vue.courbe} libelle="Évolution du solde du compte" /> : <p className="vide">La courbe apparaît après le premier jour de suivi.</p>}
      </section>
      <section className="carte pad">
        <h2 className="label" style={{ margin: '0 0 12px' }}>Entrées et dépenses par mois</h2>
        {vue.moisListe.some((m) => m.entrees || m.depenses) ? <BarresMois mois={vue.moisListe} /> : <p className="vide">Le graphique apparaît après tes premières opérations.</p>}
      </section>
      {reglement && <FormReglement {...reglement} onFermer={() => setReglement(null)} onFini={(t) => { setReglement(null); recharger(); toast(t) }} />}
    </>
  )
}

// Fixes : revenus et charges qui reviennent chaque mois, et pour le mois affiché, état de chaque ligne.
// onRegler(charge, op) ouvre la saisie « Reçu / Payé » ; onModifier(charge) ouvre la fiche de la ligne.
export function CarteCharges({ charges, ops = [], mois, onModifier, onRegler }) {
  const actives = charges.filter((c) => c.actif)
  const somme = (l) => l.reduce((s, c) => s + Number(c.montant), 0)
  const revenus = somme(actives.filter((c) => c.type === 'entree'))
  const depenses = somme(actives.filter((c) => c.type !== 'entree'))
  const epargne = somme(actives.filter((c) => c.type !== 'entree' && c.categorie === 'Épargne'))
  const quand = (c) => (c.jour_mois ? ` · le ${c.jour_mois === 1 ? '1er' : c.jour_mois}` : '')
  const ligne = (c) => {
    const entree = c.type === 'entree'
    const op = mois ? ops.find((x) => x.charge_id === c.id && x.charge_mois === mois) : null
    const regle = op?.statut === 'debite'
    const etat = regle ? ` · ${entree ? 'reçu' : 'payé'} le ${fmtCourt(op.jour).replace(/^\S+ /, '')}` : ''
    const infos = (
      <>
        <span className="sous">{c.categorie}{c.actif ? quand(c) : ' · en pause'}</span>
        {etat && <span className="sous" style={{ color: 'var(--vert)', fontWeight: 600 }}>{etat.slice(3)}</span>}
      </>
    )
    return (
      <div className="ligne" key={c.id}>
        <span style={{ width: 10, height: 10, borderRadius: 3, background: entree ? '#CFC9BE' : c.categorie === 'Épargne' ? '#1F6F5C' : couleurCategorie(c.categorie), flex: 'none', opacity: c.actif ? 1 : 0.35 }} />
        {onModifier
          ? <button type="button" className="corps" onClick={() => onModifier(c)} style={{ background: 'none', border: 0, padding: '6px 0', textAlign: 'left' }}><span style={{ fontSize: 15, color: c.actif ? undefined : 'var(--gris)' }}>{c.libelle} <Icone nom="crayon" taille={13} /></span>{infos}</button>
          : <div className="corps"><span style={{ fontSize: 15, color: c.actif ? undefined : 'var(--gris)' }}>{c.libelle}</span>{infos}</div>}
        <span style={{ fontWeight: 600, color: !c.actif ? 'var(--gris)' : entree ? 'var(--vert)' : undefined }}>{entree ? '+' : '−'}{euros(c.montant)}</span>
        {onRegler && c.actif && !regle && <button type="button" className="puce" style={{ minHeight: 34, padding: '0 10px' }} onClick={() => onRegler(c, op)}>{entree ? 'Reçu' : 'Payé'}</button>}
      </div>
    )
  }
  const rev = charges.filter((c) => c.type === 'entree'), dep = charges.filter((c) => c.type !== 'entree')
  const reste = revenus - depenses
  return (
    <section className="carte">
      <h2 className="label">Fixes · chaque mois</h2>
      {rev.length > 0 && <><p className="label" style={{ margin: '10px 0 0', fontSize: 11 }}>Revenus · {euros(revenus)}</p>{rev.map(ligne)}</>}
      <p className="label" style={{ margin: '10px 0 0', fontSize: 11 }}>Charges · {euros(depenses)}</p>
      {dep.map(ligne)}
      {epargne > 0 && <div className="ligne"><span style={{ flex: 1, fontSize: 13, color: 'var(--gris)' }}>Dont épargne (reste à toi)</span><span style={{ fontSize: 13, color: 'var(--gris)' }}>{euros(epargne)}</span></div>}
      {rev.length > 0 && <div className="ligne"><strong style={{ flex: 1 }}>Reste après les fixes</strong><strong style={{ color: reste < 0 ? '#B42318' : undefined }}>{euros(reste)}</strong></div>}
    </section>
  )
}

// « Reçu » / « Payé » : date réelle du paiement (et montant réel). Sur une opération à venir, ou pour une ligne fixe
// pas encore créée ce mois-là (l'opération est alors créée directement comme passée).
export function FormReglement({ op, charge, mois, onFermer, onFini }) {
  const toast = useToast()
  const entree = (op?.type || charge?.type) === 'entree'
  const [jour, setJour] = useState(aujourdhui())
  // Revenu fixe (salaire…) : le montant varie, on le saisit à chaque fois ; le prévu sert de repère.
  const aSaisir = entree && Boolean(charge || op?.charge_id)
  const prevu = Number(op?.montant ?? charge?.montant ?? 0)
  const [montant, setMontant] = useState(aSaisir ? '' : String(op?.montant ?? charge?.montant ?? '').replace('.', ','))
  const valeur = Number(montant.replace(/\s/g, '').replace(',', '.'))
  async function enregistrer(e) {
    e.preventDefault()
    if (!(valeur > 0) || !jour) return
    try {
      if (op) ok(await sb.from('budget_operations').update({ statut: 'debite', jour, montant: valeur }).eq('id', op.id))
      else ok(await sb.from('budget_operations').insert({ type: charge.type, montant: valeur, categorie: charge.categorie, jour, statut: 'debite', libelle: charge.libelle, charge_id: charge.id, charge_mois: mois }))
      onFini(`${op?.libelle || charge?.libelle || 'Opération'} : ${entree ? 'reçu' : 'payé'} le ${fmtCourt(jour).replace(/^\S+ /, '')}`)
    } catch (err) { toast(message(err)) }
  }
  return (
    <Feuille titre={entree ? 'Marquer comme reçu' : 'Marquer comme payé'} onFermer={onFermer}>
      <form onSubmit={enregistrer} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{op?.libelle || charge?.libelle || op?.categorie}</p>
        <div className="grille2">
          <label className="champ"><span>{entree ? 'Date de réception' : 'Date du paiement'}</span><input className="saisie" type="date" value={jour} max={plusJours(aujourdhui(), 31)} onChange={(e) => setJour(e.target.value)} required /></label>
          <label className="champ"><span>{aSaisir ? 'Montant exact reçu (€)' : 'Montant (€)'}</span><input className="saisie" inputMode="decimal" autoFocus={aSaisir} required placeholder={aSaisir ? `prévu ${euros(prevu)}` : undefined} value={montant} onChange={(e) => setMontant(e.target.value.replace(/[^\d,.\s]/g, ''))} /></label>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--gris)' }}>{aSaisir ? `Recopie le montant arrivé sur ton compte (prévu : ${euros(prevu)}). ` : ''}L'opération passe dans le mois de cette date et compte dans ton solde.</p>
        <button className="btn" disabled={!(valeur > 0) || !jour}>{entree ? 'Reçu' : 'Payé'}</button>
      </form>
    </Feuille>
  )
}

export function FormOperation({ op, dettes = [], onFermer, onFini }) {
  const toast = useToast()
  const [type, setType] = useState(op.type || 'depense')
  const [montant, setMontant] = useState(op.montant ? String(op.montant).replace('.', ',') : '')
  const [categorie, setCategorie] = useState(op.categorie || 'Courses')
  const [jour, setJour] = useState(op.jour || aujourdhui())
  const [statut, setStatut] = useState(op.statut || 'debite')
  const [libelle, setLibelle] = useState(op.libelle || '')
  const actives = dettes.filter((d) => Number(d.restant) > 0 || d.id === op.dette_id)
  const [detteId, setDetteId] = useState(op.dette_id || actives[0]?.id || '')
  const valeur = Number(montant.replace(/\s/g, '').replace(',', '.'))

  async function enregistrer(e) {
    e.preventDefault()
    if (!(valeur > 0)) return
    const ligne = { type, montant: valeur, categorie: type === 'depense' ? categorie : type === 'entree' ? (CATEGORIES_ENTREES.includes(categorie) ? categorie : CATEGORIES_ENTREES[0]) : 'Dettes', jour, statut: type === 'dette' ? 'debite' : statut, libelle: libelle.trim() || (type === 'remboursement' ? (dettes.find((d) => d.id === detteId)?.nom || '') : ''), dette_id: type === 'remboursement' ? (detteId || null) : null }
    try {
      if (op.id) ok(await sb.from('budget_operations').update(ligne).eq('id', op.id))
      else ok(await sb.from('budget_operations').insert(ligne))
      onFini()
    } catch (err) { toast(message(err)) }
  }
  async function supprimer() {
    if (!confirm('Supprimer cette opération ?')) return
    try { ok(await sb.from('budget_operations').delete().eq('id', op.id)); onFini() } catch (err) { toast(message(err)) }
  }

  return (
    <Feuille titre={op.id ? 'Modifier l\'opération' : 'Nouvelle opération'} onFermer={onFermer}>
      <form onSubmit={enregistrer} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Segments label="Type" options={TYPES} valeur={type} onChange={setType} />
        <div className="carte pad" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          <label htmlFor="montant" className="label">Montant</label>
          <div className="montant"><input id="montant" inputMode="decimal" placeholder="0,00" value={montant} onChange={(e) => setMontant(e.target.value.replace(/[^\d,.\s]/g, ''))} autoFocus={!op.id} /><span>€</span></div>
        </div>
        {type === 'depense' && <div className="champ"><span>Catégorie</span><Puces label="Catégorie" options={CATEGORIES.map((c) => [c, c])} valeur={categorie} onChange={setCategorie} /></div>}
        {type === 'entree' && <div className="champ"><span>Catégorie</span><Puces label="Catégorie" options={CATEGORIES_ENTREES.map((c) => [c, c])} valeur={CATEGORIES_ENTREES.includes(categorie) ? categorie : CATEGORIES_ENTREES[0]} onChange={setCategorie} /></div>}
        {type === 'dette' && <p className="sous" style={{ margin: 0, fontSize: 13, color: 'var(--gris)' }}>Une nouvelle dette augmente le « reste à rembourser » sans toucher au solde.</p>}
        {type === 'remboursement' && (actives.length ? (
          <div className="champ"><span>Dette remboursée</span>
            <select className="saisie" value={detteId} onChange={(e) => setDetteId(e.target.value)}>
              {actives.map((d) => <option key={d.id} value={d.id}>{d.nom} · {d.creancier} · reste {euros(d.restant)}</option>)}
            </select>
          </div>
        ) : <p className="sous" style={{ margin: 0, fontSize: 13, color: 'var(--gris)' }}>Aucune dette en cours. Le remboursement sort du compte.</p>)}
        <div className="carte">
          <div className="ligne"><label htmlFor="jour" style={{ flex: 1 }}>Date</label><input id="jour" type="date" value={jour} onChange={(e) => setJour(e.target.value)} style={{ border: 0, background: 'transparent', textAlign: 'right' }} /></div>
          {type !== 'dette' && (
            <div className="ligne"><span style={{ flex: 1 }}>Statut</span>
              <div className="puces">{[['debite', 'Débité'], ['a_venir', 'À venir']].map(([v, l]) => <button type="button" key={v} className="puce" style={{ minHeight: 34 }} aria-pressed={statut === v} onClick={() => setStatut(v)}>{l}</button>)}</div>
            </div>
          )}
          <div className="ligne"><label htmlFor="libelle" style={{ flex: 1 }}>Libellé</label><input id="libelle" value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="Ex. Carrefour" maxLength={120} style={{ border: 0, background: 'transparent', textAlign: 'right', width: 180 }} /></div>
        </div>
        {type !== 'dette' && <p className="sous" style={{ margin: 0, fontSize: 12, color: 'var(--gris)', textAlign: 'center' }}>« À venir » compte dans le solde net prévu, pas dans le solde actuel.</p>}
        <button className="btn" disabled={!(valeur > 0)}>Enregistrer</button>
        {op.id && <button type="button" className="btn danger" onClick={supprimer}>Supprimer l'opération</button>}
      </form>
    </Feuille>
  )
}

export function FormDepart({ depart, onFermer, onFini }) {
  const toast = useToast()
  const [f, setF] = useState({ date_depart: depart.date_depart, solde_depart: depart.solde_depart, epargne: depart.epargne, dettes: depart.dettes })
  const champ = (k, l, type = 'number') => (
    <label className="champ"><span>{l}</span><input className="saisie" type={type} step="0.01" inputMode={type === 'number' ? 'decimal' : undefined} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
  )
  async function enregistrer(e) {
    e.preventDefault()
    try {
      ok(await sb.from('budget_depart').update({ date_depart: f.date_depart, solde_depart: Number(f.solde_depart) || 0, epargne: Number(f.epargne) || 0, dettes: Number(f.dettes) || 0 }).eq('id', 1))
      onFini()
    } catch (err) { toast(message(err)) }
  }
  return (
    <Feuille titre="Point de départ" onFermer={onFermer}>
      <form onSubmit={enregistrer} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p style={{ margin: 0, fontSize: 14 }}>Les soldes se calculent à partir de ces montants, puis de chaque opération saisie depuis cette date. Recopie-les depuis ton appli Société Générale le jour où tu commences.</p>
        {champ('date_depart', 'Date de départ', 'date')}
        {champ('solde_depart', 'Solde du compte ce jour-là (€)')}
        {champ('epargne', 'Épargne ce jour-là (€)')}
        {champ('dettes', 'Dettes restant à rembourser (€)')}
        <button className="btn">Enregistrer</button>
      </form>
    </Feuille>
  )
}

export function CarteDettes({ dettes, onRembourser, onModifier }) {
  const actives = dettes.filter((d) => Number(d.restant) > 0)
  const soldees = dettes.filter((d) => Number(d.restant) <= 0)
  const total = actives.reduce((s, d) => s + Number(d.restant), 0)
  const Ligne = ({ d }) => {
    const pct = Number(d.total) > 0 ? Math.min(Number(d.rembourse_total) / Number(d.total), 1) : 1
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '10px 0', borderBottom: '1px solid var(--gris-clair)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
          <button type="button" onClick={onModifier ? () => onModifier(d) : undefined} disabled={!onModifier} style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', fontSize: 15, color: 'inherit' }}>
            {d.nom} <span style={{ fontSize: 12, color: 'var(--gris)' }}>· {d.creancier}</span>
          </button>
          <strong style={{ whiteSpace: 'nowrap' }}>{Number(d.restant) > 0 ? euros(d.restant) : 'Soldée'}</strong>
        </div>
        <div style={{ height: 8, borderRadius: 4, background: 'var(--gris-clair)', overflow: 'hidden' }}>
          <div style={{ width: `${pct * 100}%`, height: '100%', borderRadius: 4, background: 'var(--vert)' }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--gris)' }}>
          <span>{Math.round(pct * 100)} % remboursé sur {euros(d.total)}</span>
          {onRembourser && Number(d.restant) > 0 && <button type="button" className="lien-btn" style={{ minHeight: 24 }} onClick={() => onRembourser(d)}>Rembourser</button>}
        </div>
      </div>
    )
  }
  return (
    <section className="carte">
      <h2 className="label">Dettes en cours · {euros(total)}</h2>
      {actives.length === 0 && <p className="vide">Aucune dette en cours.</p>}
      {actives.map((d) => <Ligne key={d.id} d={d} />)}
      {onModifier && soldees.length > 0 && (
        <>
          <h2 className="label" style={{ marginTop: 12 }}>Soldées</h2>
          {soldees.map((d) => <Ligne key={d.id} d={d} />)}
        </>
      )}
    </section>
  )
}
