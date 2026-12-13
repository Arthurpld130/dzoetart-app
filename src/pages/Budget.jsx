import { useState } from 'react'
import { sb, ok, useDonnees, message } from '../lib/api.js'
import { aujourdhui, fmtMois, fmtCourt, euros } from '../lib/dates.js'
import { Icone, EnTete, Feuille, Segments, Puces, useToast } from '../ui.jsx'

const CATEGORIES = ['Courses', 'Logement', 'Transport', 'Abonnements', 'Loisirs', 'Santé', 'Sport', 'Épargne', 'Autre']
const TYPES = [['depense', 'Dépense'], ['entree', 'Entrée'], ['dette', 'Dette'], ['remboursement', 'Rembours.']]
const SIGNE = { depense: -1, remboursement: -1, entree: 1, dette: 0 }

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
  return <BudgetArthur />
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

function BudgetArthur() {
  const toast = useToast()
  const [saisie, setSaisie] = useState(null)
  const [reglages, setReglages] = useState(false)
  const debutMois = aujourdhui().slice(0, 8) + '01'
  const { data, recharger } = useDonnees(async () => {
    const [r, ops, depart] = await Promise.all([
      sb.rpc('budget_resume').then(ok),
      sb.from('budget_operations').select('*').gte('jour', debutMois).order('jour', { ascending: false }).order('created_at', { ascending: false }).then(ok),
      sb.from('budget_depart').select('*').eq('id', 1).single().then(ok),
    ])
    return { r, ops, depart }
  }, [debutMois])

  if (!data) return <><EnTete titre="Budget" /><p className="vide">Chargement…</p></>
  const parCat = CATEGORIES.map((c) => [c, data.ops.filter((o) => o.type === 'depense' && o.categorie === c).reduce((s, o) => s + Number(o.montant), 0)]).filter(([, v]) => v > 0)

  return (
    <>
      <EnTete surtitre={fmtMois(aujourdhui())} titre="Budget">
        <button className="icone-btn" aria-label="Point de départ" onClick={() => setReglages(true)}><Icone nom="crayon" /></button>
      </EnTete>
      <div className="info"><Icone nom="cadenas" taille={16} />Saisie manuelle. Zoé voit seulement le résumé.</div>
      <Resume r={data.r} />
      <button className="btn" onClick={() => setSaisie({})}><Icone nom="plus" taille={18} />Saisir une opération</button>
      <section className="carte">
        <h2 className="label">Dépenses du mois</h2>
        {parCat.length === 0 && <p className="vide">Aucune dépense ce mois-ci.</p>}
        {parCat.map(([c, v]) => <div className="ligne" key={c} style={{ minHeight: 44 }}><span style={{ flex: 1 }}>{c}</span><span style={{ color: 'var(--gris)' }}>{euros(v)}</span></div>)}
      </section>
      <section className="carte">
        <h2 className="label">Dettes</h2>
        <div className="ligne" style={{ minHeight: 44 }}><span style={{ flex: 1 }}>Reste à rembourser</span><span style={{ color: 'var(--gris)' }}>{euros(data.r.dettes)}</span></div>
      </section>
      <section className="carte">
        <h2 className="label">Opérations du mois</h2>
        {data.ops.length === 0 && <p className="vide">Aucune opération.</p>}
        {data.ops.map((o) => (
          <button type="button" className="ligne" key={o.id} onClick={() => setSaisie(o)} style={{ width: '100%', background: 'none', borderLeft: 0, borderRight: 0, borderTop: 0, textAlign: 'left', padding: 0 }}>
            <div className="corps">
              <span style={{ fontSize: 15 }}>{o.libelle || o.categorie}</span>
              <span className="sous">{fmtCourt(o.jour)} · {o.categorie}{o.statut === 'a_venir' ? ' · à venir' : ''}{o.type === 'dette' ? ' · dette' : ''}</span>
            </div>
            <span style={{ fontWeight: 600, color: SIGNE[o.type] > 0 ? 'var(--vert)' : 'var(--encre)' }}>{SIGNE[o.type] > 0 ? '+' : SIGNE[o.type] < 0 ? '−' : ''}{euros(o.montant)}</span>
          </button>
        ))}
      </section>
      {saisie && <FormOperation op={saisie} onFermer={() => setSaisie(null)} onFini={() => { setSaisie(null); recharger(); toast('Opération enregistrée') }} />}
      {reglages && <FormDepart depart={data.depart} onFermer={() => setReglages(false)} onFini={() => { setReglages(false); recharger() }} />}
    </>
  )
}

function FormOperation({ op, onFermer, onFini }) {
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

function FormDepart({ depart, onFermer, onFini }) {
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
