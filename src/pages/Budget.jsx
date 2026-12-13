import { useState, useMemo } from 'react'
import { sb, ok, useDonnees, message } from '../lib/api.js'
import { aujourdhui, plusJours, fmtMois, fmtCourt, euros } from '../lib/dates.js'
import { Anneau, Courbe, BarresMois, Jauges, CATEGORIES_DEPENSES, couleurCategorie } from '../charts.jsx'

const plusMois = (m, n) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
const nomMoisCourt = (m) => ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][Number(m.slice(5, 7)) - 1]
import { Icone, EnTete, Feuille, Segments, Puces, useToast } from '../ui.jsx'

export const CATEGORIES = ['Courses', 'Logement', 'Transport', 'Abonnements', 'Loisirs', 'Santé', 'Sport', 'Épargne', 'Autre']
export const TYPES = [['depense', 'Dépense'], ['entree', 'Entrée'], ['dette', 'Dette'], ['remboursement', 'Rembours.']]
export const SIGNE = { depense: -1, remboursement: -1, entree: 1, dette: 0 }

function Resume({ r }) {
  return (
    <section className="sombre">
      <div>
        <p className="label">Solde actuel</p>
        <p className={`gros${r.solde < 0 ? ' negatif' : ''}`} style={r.solde < 0 ? { color: '#FCA5A5' } : undefined}>{euros(r.solde)}</p>
      </div>
      <div className="grille2">
        <div><p style={{ margin: 0, fontSize: 12, color: '#CFC9BE' }}>Après débits à venir</p><p style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 600 }}>{euros(r.solde_a_venir)}</p></div>
        <div><p style={{ margin: 0, fontSize: 12, color: '#CFC9BE' }}>Épargne</p><p style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 600 }}>{euros(r.epargne)}</p></div>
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
  const [mois, setMois] = useState(aujourdhui().slice(0, 7))
  const { data } = useDonnees(async () => {
    const [r, ops, depart, env] = await Promise.all([
      sb.rpc('budget_resume').then(ok),
      sb.from('budget_operations').select('*').order('jour').order('created_at').then(ok),
      sb.from('budget_depart').select('*').eq('id', 1).single().then(ok),
      sb.from('budget_enveloppes').select('*').then(ok),
    ])
    return { r, ops, depart, env }
  }, [])

  const debut = mois + '-01'
  const fin = plusMois(mois, 1) + '-01'
  const auj = aujourdhui()

  const vue = useMemo(() => {
    if (!data) return null
    const ops = data.ops.filter((o) => o.jour >= data.depart.date_depart)
    const duMois = data.ops.filter((o) => o.jour >= debut && o.jour < fin)
    const depMois = duMois.filter((o) => o.type === 'depense' && o.categorie !== 'Épargne')
    const totalDep = depMois.reduce((s, o) => s + Number(o.montant), 0)
    const parts = CATEGORIES_DEPENSES.map((c) => ({ nom: c, valeur: depMois.filter((o) => (CATEGORIES_DEPENSES.includes(o.categorie) ? o.categorie : 'Autre') === c).reduce((s, o) => s + Number(o.montant), 0) }))
      .filter((p) => p.valeur > 0)
    const entMois = duMois.filter((o) => o.type === 'entree').reduce((s, o) => s + Number(o.montant), 0)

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
        entrees: o.filter((x) => x.type === 'entree').reduce((s, x) => s + Number(x.montant), 0),
        depenses: o.filter((x) => x.type === 'depense' && x.categorie !== 'Épargne').reduce((s, x) => s + Number(x.montant), 0),
      })
    }
    const jauges = data.env.filter((e) => Number(e.montant) > 0).sort((a, b) => CATEGORIES_DEPENSES.indexOf(a.categorie) - CATEGORIES_DEPENSES.indexOf(b.categorie))
      .map((e) => ({ nom: e.categorie, prevu: Number(e.montant), reel: depMois.filter((o) => o.categorie === e.categorie).reduce((s, o) => s + Number(o.montant), 0) }))
    return { duMois: [...duMois].reverse(), totalDep, parts, entMois, courbe, moisListe, jauges }
  }, [data, debut, fin, auj])

  if (!vue) return <><EnTete titre="Budget" /><p className="vide">Chargement…</p></>

  return (
    <>
      <EnTete surtitre="Suivi du budget" titre="Budget">
        {membre.admin && <a href="#/admin" className="btn-rond" aria-label="Gérer le budget"><Icone nom="crayon" /></a>}
      </EnTete>
      <Resume r={data.r} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button className="icone-btn" aria-label="Mois précédent" onClick={() => setMois(plusMois(mois, -1))}><Icone nom="gauche" /></button>
        <strong style={{ fontSize: 16 }}>{fmtMois(debut)}</strong>
        <button className="icone-btn" aria-label="Mois suivant" onClick={() => setMois(plusMois(mois, 1))} disabled={mois >= auj.slice(0, 7)}><Icone nom="droite" /></button>
      </div>
      <div className="grille2">
        <div className="carte pad"><p className="label">Entrées</p><p style={{ margin: '4px 0 0', fontSize: 20, fontWeight: 700 }}>{euros(vue.entMois)}</p></div>
        <div className="carte pad"><p className="label">Dépenses</p><p style={{ margin: '4px 0 0', fontSize: 20, fontWeight: 700 }}>{euros(vue.totalDep)}</p></div>
      </div>
      <section className="carte pad">
        <h2 className="label" style={{ margin: '0 0 12px' }}>Dépenses par catégorie</h2>
        {vue.parts.length ? <Anneau parts={vue.parts} total={vue.totalDep} /> : <p className="vide">Aucune dépense ce mois-ci.</p>}
      </section>
      <section className="carte pad">
        <h2 className="label" style={{ margin: '0 0 12px' }}>Budget prévu / dépensé</h2>
        {vue.jauges.length ? <Jauges lignes={vue.jauges} /> : <p className="vide">Aucun budget mensuel fixé.{membre.admin && <> <a href="#/admin">Fixer les budgets</a></>}</p>}
      </section>
      <section className="carte pad">
        <h2 className="label" style={{ margin: '0 0 12px' }}>Évolution du solde</h2>
        {vue.courbe.length > 1 ? <Courbe points={vue.courbe} libelle="Évolution du solde du compte" /> : <p className="vide">La courbe apparaît après le premier jour de suivi.</p>}
      </section>
      <section className="carte pad">
        <h2 className="label" style={{ margin: '0 0 12px' }}>Entrées et dépenses par mois</h2>
        {vue.moisListe.some((m) => m.entrees || m.depenses) ? <BarresMois mois={vue.moisListe} /> : <p className="vide">Le graphique apparaît après tes premières opérations.</p>}
      </section>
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
    </>
  )
}

export function FormOperation({ op, onFermer, onFini }) {
  const toast = useToast()
  const [type, setType] = useState(op.type || 'depense')
  const [montant, setMontant] = useState(op.montant ? String(op.montant).replace('.', ',') : '')
  const [categorie, setCategorie] = useState(op.categorie || 'Courses')
  const [jour, setJour] = useState(op.jour || aujourdhui())
  const [statut, setStatut] = useState(op.statut || 'debite')
  const [libelle, setLibelle] = useState(op.libelle || '')
  const valeur = Number(montant.replace(/\s/g, '').replace(',', '.'))

  async function enregistrer(e) {
    e.preventDefault()
    if (!(valeur > 0)) return
    const ligne = { type, montant: valeur, categorie: type === 'entree' ? (categorie === 'Courses' ? 'Revenus' : categorie) : type === 'dette' || type === 'remboursement' ? 'Dettes' : categorie, jour, statut, libelle: libelle.trim() }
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
        {type === 'entree' && <div className="champ"><span>Catégorie</span><Puces label="Catégorie" options={['Revenus', 'Remboursement reçu', 'Autre'].map((c) => [c, c])} valeur={categorie === 'Courses' ? 'Revenus' : categorie} onChange={setCategorie} /></div>}
        {type === 'dette' && <p className="sous" style={{ margin: 0, fontSize: 13, color: 'var(--gris)' }}>Une nouvelle dette augmente le « reste à rembourser » sans toucher au solde.</p>}
        {type === 'remboursement' && <p className="sous" style={{ margin: 0, fontSize: 13, color: 'var(--gris)' }}>Un remboursement sort du compte et diminue le « reste à rembourser ».</p>}
        <div className="carte">
          <div className="ligne"><label htmlFor="jour" style={{ flex: 1 }}>Date</label><input id="jour" type="date" value={jour} onChange={(e) => setJour(e.target.value)} style={{ border: 0, background: 'transparent', textAlign: 'right' }} /></div>
          {type !== 'dette' && (
            <div className="ligne"><span style={{ flex: 1 }}>Statut</span>
              <div className="puces">{[['debite', 'Débité'], ['a_venir', 'À venir']].map(([v, l]) => <button type="button" key={v} className="puce" style={{ minHeight: 34 }} aria-pressed={statut === v} onClick={() => setStatut(v)}>{l}</button>)}</div>
            </div>
          )}
          <div className="ligne"><label htmlFor="libelle" style={{ flex: 1 }}>Libellé</label><input id="libelle" value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="Ex. Carrefour" maxLength={120} style={{ border: 0, background: 'transparent', textAlign: 'right', width: 180 }} /></div>
        </div>
        {type !== 'dette' && <p className="sous" style={{ margin: 0, fontSize: 12, color: 'var(--gris)', textAlign: 'center' }}>« À venir » compte dans le solde après débits à venir, pas dans le solde actuel.</p>}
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
