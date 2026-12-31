import { useState } from 'react'
import { sb, ok, useDonnees, message } from '../lib/api.js'
import { aujourdhui, fmtMois, fmtCourt, euros } from '../lib/dates.js'
import { Icone, EnTete, Segments, useToast } from '../ui.jsx'
import { FormOperation, FormDepart, SIGNE, CarteDettes, CarteCharges, FormReglement, CATEGORIES, CATEGORIES_ENTREES } from './Budget.jsx'
import { Feuille, Puces, Interrupteur } from '../ui.jsx'
import { CATEGORIES_DEPENSES, couleurCategorie } from '../charts.jsx'

const plusMois = (m, n) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }

export default function Admin({ membre }) {
  const toast = useToast()
  const [onglet, setOnglet] = useState('operations')
  const [mois, setMois] = useState(aujourdhui().slice(0, 7))
  const [saisie, setSaisie] = useState(null)
  const [depart, setDepart] = useState(false)
  const [env, setEnv] = useState(null)
  const [dette, setDette] = useState(null)
  const [charge, setCharge] = useState(null)
  const [reglement, setReglement] = useState(null)

  const { data, recharger } = useDonnees(async () => {
    const [ops, dep, enveloppes, r, attente, epargne, dettes, charges, opsCharges] = await Promise.all([
      sb.from('budget_operations').select('*').eq('statut', 'debite').gte('jour', mois + '-01').lt('jour', plusMois(mois, 1) + '-01').order('jour', { ascending: false }).order('created_at', { ascending: false }).then(ok),
      sb.from('budget_depart').select('*').eq('id', 1).single().then(ok),
      sb.from('budget_enveloppes').select('*').then(ok),
      sb.rpc('budget_resume').then(ok),
      sb.from('budget_operations').select('*').eq('statut', 'a_venir').order('jour').then(ok),
      sb.from('budget_epargne').select('*').order('compte').then(ok),
      sb.from('budget_dettes_suivi').select('*').order('created_at').then(ok),
      sb.from('budget_charges').select('*').order('montant', { ascending: false }).then(ok),
      sb.from('budget_operations').select('id,type,libelle,categorie,montant,jour,charge_id,charge_mois,statut').eq('charge_mois', aujourdhui().slice(0, 7) + '-01').then(ok),
    ])
    return { ops, dep, enveloppes, r, attente, epargne, dettes, charges, opsCharges }
  }, [mois])

  if (!membre.admin) return <><EnTete titre="Admin" /><p className="vide">Cette page est réservée à l'administrateur du budget.</p></>
  if (!data) return <><EnTete titre="Admin budget" /><p className="vide">Chargement…</p></>

  const valeursEnv = env || Object.fromEntries(CATEGORIES_DEPENSES.map((c) => [c, String(data.enveloppes.find((e) => e.categorie === c)?.montant ?? 0)]))
  const totalEnv = Object.values(valeursEnv).reduce((s, v) => s + (Number(String(v).replace(',', '.')) || 0), 0)

  async function enregistrerEnveloppes() {
    try {
      const lignes = CATEGORIES_DEPENSES.map((c) => ({ categorie: c, montant: Math.max(0, Number(String(valeursEnv[c]).replace(',', '.')) || 0) }))
      ok(await sb.from('budget_enveloppes').upsert(lignes))
      setEnv(null); recharger(); toast('Budgets mensuels enregistrés')
    } catch (e) { toast(message(e)) }
  }


  async function genererCharges() {
    try {
      const n = ok(await sb.rpc('budget_generer_charges', { p_mois: aujourdhui().slice(0, 7) + '-01' }))
      recharger(); toast(n ? `${n} ligne${n > 1 ? 's' : ''} ajoutée${n > 1 ? 's' : ''} en « à venir »` : 'Déjà fait pour ce mois-ci')
    } catch (e) { toast(message(e)) }
  }

  const totaux = data.ops.reduce((t, o) => { t[o.type] = (t[o.type] || 0) + Number(o.montant); return t }, {})

  return (
    <>
      <EnTete surtitre="Réservé à Arthur" titre="Admin budget">
        <a href="#/budget" className="btn-rond" aria-label="Voir le suivi" style={{ background: 'var(--creux)', color: 'var(--encre)', border: '1px solid var(--trait)' }}><Icone nom="budget" /></a>
      </EnTete>
      <button className="btn" onClick={() => setSaisie({})}><Icone nom="plus" taille={18} />Saisir une opération</button>
      <Segments label="Rubrique" options={[['operations', 'Opérations'], ['charges', 'Fixes'], ['dettes', 'Dettes'], ['budgets', 'Budgets'], ['depart', 'Départ']]} valeur={onglet} onChange={setOnglet} />

      {onglet === 'operations' && (
        <>
          {data.attente.length > 0 && (
            <section className="carte">
              <h2 className="label">En attente · {data.attente.length}</h2>
              {data.attente.map((o) => (
                <div className="ligne" key={o.id}>
                  <button type="button" className="corps" onClick={() => setSaisie(o)} style={{ background: 'none', border: 0, padding: '6px 0', textAlign: 'left' }}>
                    <span style={{ fontSize: 15 }}>{o.libelle || o.categorie} · <strong>{euros(o.montant)}</strong></span>
                    <span className="sous">{o.categorie} · depuis le {fmtCourt(o.jour)}</span>
                  </button>
                  <button type="button" className="puce" style={{ minHeight: 36 }} onClick={() => setReglement({ op: o })}>{o.type === 'entree' ? 'Reçu' : 'Payé'}</button>
                </div>
              ))}
            </section>
          )}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <button className="icone-btn" aria-label="Mois précédent" onClick={() => setMois(plusMois(mois, -1))}><Icone nom="gauche" /></button>
            <strong style={{ fontSize: 16 }}>{fmtMois(mois + '-01')}</strong>
            <button className="icone-btn" aria-label="Mois suivant" onClick={() => setMois(plusMois(mois, 1))}><Icone nom="droite" /></button>
          </div>
          <div className="carte pad" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, fontSize: 13 }}>
            <div><p className="label">Entrées</p><strong>{euros(totaux.entree || 0)}</strong></div>
            <div><p className="label">Dépenses</p><strong>{euros(totaux.depense || 0)}</strong></div>
            <div><p className="label">Opérations</p><strong>{data.ops.length}</strong></div>
          </div>
          <section className="carte">
            {data.ops.length === 0 && <p className="vide">Aucune opération ce mois-ci.</p>}
            {data.ops.map((o) => (
              <button type="button" className="ligne" key={o.id} onClick={() => setSaisie(o)} style={{ width: '100%', background: 'none', borderLeft: 0, borderRight: 0, borderTop: 0, textAlign: 'left', padding: 0 }}>
                <span style={{ width: 10, height: 10, borderRadius: 3, background: o.type === 'depense' ? couleurCategorie(o.categorie) : 'var(--gris)', flex: 'none' }} />
                <div className="corps">
                  <span style={{ fontSize: 15 }}>{o.libelle || o.categorie}</span>
                  <span className="sous">{fmtCourt(o.jour)} · {o.categorie}{o.statut === 'a_venir' ? ' · à venir' : ''}{o.type === 'dette' ? ' · nouvelle dette' : ''}{o.type === 'remboursement' ? ' · remboursement' : ''}</span>
                </div>
                <span style={{ fontWeight: 600, color: SIGNE[o.type] > 0 ? 'var(--vert)' : 'var(--encre)' }}>{SIGNE[o.type] > 0 ? '+' : SIGNE[o.type] < 0 ? '−' : ''}{euros(o.montant)}</span>
                <Icone nom="crayon" taille={16} />
              </button>
            ))}
          </section>
        </>
      )}

      {onglet === 'charges' && (
        <>
          <CarteCharges charges={data.charges} ops={data.opsCharges} mois={aujourdhui().slice(0, 7) + '-01'} onModifier={setCharge} onRegler={(c, op) => setReglement(op ? { op } : { charge: c, mois: aujourdhui().slice(0, 7) + '-01' })} />
          <button className="btn secondaire" onClick={() => setCharge({})}><Icone nom="plus" taille={18} />Ajouter un revenu ou une charge</button>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--gris)' }}>Le 1er de chaque mois, les revenus et charges actifs sont ajoutés en « à venir » et comptés dans le Solde net prévu. Passe-les en « Reçu » ou « Payé » dans Opérations quand ils passent sur ton compte.</p>
          <button className="btn secondaire" onClick={genererCharges}>Créer les fixes de {fmtMois(aujourdhui()).toLowerCase()}</button>
        </>
      )}

      {onglet === 'dettes' && (
        <>
          <CarteDettes dettes={data.dettes} onRembourser={(d) => setSaisie({ type: 'remboursement', dette_id: d.id })} onModifier={setDette} />
          <button className="btn secondaire" onClick={() => setDette({})}><Icone nom="plus" taille={18} />Ajouter une dette</button>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--gris)' }}>« Rembourser » enregistre une sortie du compte liée à la dette : le restant dû baisse tout seul.</p>
        </>
      )}

      {onglet === 'budgets' && (
        <>
          <p style={{ margin: 0, fontSize: 14 }}>Montant que tu prévois de dépenser chaque mois par catégorie. Le suivi compare ces montants à tes dépenses réelles. Laisse 0 pour ne pas suivre une catégorie.</p>
          <section className="carte">
            {CATEGORIES_DEPENSES.map((c) => (
              <div className="ligne" key={c}>
                <span style={{ width: 10, height: 10, borderRadius: 3, background: couleurCategorie(c), flex: 'none' }} />
                <label htmlFor={'env-' + c} style={{ flex: 1, fontSize: 15 }}>{c}</label>
                <input id={'env-' + c} inputMode="decimal" value={valeursEnv[c]} onChange={(e) => setEnv({ ...valeursEnv, [c]: e.target.value.replace(/[^\d,.]/g, '') })}
                  style={{ width: 90, textAlign: 'right', border: '1px solid var(--bord)', borderRadius: 10, padding: '8px 10px', fontSize: 15 }} />
                <span style={{ color: 'var(--gris)' }}>€</span>
              </div>
            ))}
            <div className="ligne"><strong style={{ flex: 1 }}>Total par mois</strong><strong>{euros(totalEnv)}</strong></div>
          </section>
          <button className="btn" onClick={enregistrerEnveloppes} disabled={!env}>Enregistrer les budgets</button>
        </>
      )}

      {onglet === 'depart' && (
        <>
          <section className="carte">
            <div className="ligne"><span style={{ flex: 1 }}>Date de départ</span><strong>{fmtCourt(data.dep.date_depart)}</strong></div>
            <div className="ligne"><span style={{ flex: 1 }}>Solde du compte ce jour-là</span><strong>{euros(data.dep.solde_depart)}</strong></div>
            <div className="ligne"><span style={{ flex: 1 }}>Dettes à rembourser</span><strong>{euros(data.dep.dettes)}</strong></div>
          </section>
          <section className="carte">
            <div className="ligne"><span style={{ flex: 1 }}>Solde actuel calculé</span><strong>{euros(data.r.solde)}</strong></div>
            <div className="ligne"><span style={{ flex: 1 }}>Solde net prévu</span><strong>{euros(data.r.solde_a_venir)}</strong></div>
          </section>
          <Epargne key={JSON.stringify(data.epargne)} comptes={data.epargne} onFini={recharger} />
          <p style={{ margin: 0, fontSize: 13, color: 'var(--gris)' }}>Une fois par semaine, compare le solde calculé avec ton appli Société Générale. S'il y a un écart, une opération manque.</p>
          <button className="btn secondaire" onClick={() => setDepart(true)}><Icone nom="crayon" taille={18} />Modifier le point de départ</button>
        </>
      )}

      {saisie && <FormOperation op={saisie} dettes={data.dettes} onFermer={() => setSaisie(null)} onFini={() => { setSaisie(null); recharger(); toast('Opération enregistrée') }} />}
      {reglement && <FormReglement {...reglement} onFermer={() => setReglement(null)} onFini={(t) => { setReglement(null); recharger(); toast(t) }} />}
      {charge && <FormCharge charge={charge} onFermer={() => setCharge(null)} onFini={(t) => { setCharge(null); recharger(); toast(t) }} />}
      {dette && <FormDette dette={dette} onFermer={() => setDette(null)} onFini={() => { setDette(null); recharger() }} />}
      {depart && <FormDepart depart={data.dep} onFermer={() => setDepart(false)} onFini={() => { setDepart(false); recharger() }} />}
    </>
  )
}

// Comptes d'épargne (LDD, LEP, assurance vie…) : montant actuel de chacun.
function Epargne({ comptes, onFini }) {
  const toast = useToast()
  const [lignes, setLignes] = useState(comptes.map((c) => ({ compte: c.compte, montant: String(c.montant).replace('.', ','), ancien: c.compte })))
  const total = lignes.reduce((s, l) => s + (Number(l.montant.replace(',', '.')) || 0), 0)
  async function enregistrer() {
    try {
      const garder = lignes.filter((l) => l.compte.trim())
      const supprimes = comptes.map((c) => c.compte).filter((c) => !garder.some((l) => l.compte.trim() === c))
      if (supprimes.length) ok(await sb.from('budget_epargne').delete().in('compte', supprimes))
      if (garder.length) ok(await sb.from('budget_epargne').upsert(garder.map((l) => ({ compte: l.compte.trim(), montant: Number(l.montant.replace(',', '.')) || 0 }))))
      toast('Épargne enregistrée'); onFini()
    } catch (e) { toast(message(e)) }
  }
  const maj = (i, k, v) => setLignes(lignes.map((l, j) => (j === i ? { ...l, [k]: v } : l)))
  return (
    <section className="carte">
      <h2 className="label">Comptes d'épargne · {euros(total)}</h2>
      {lignes.map((l, i) => (
        <div className="ligne" key={i}>
          <input aria-label="Nom du compte" value={l.compte} onChange={(e) => maj(i, 'compte', e.target.value)} placeholder="Ex. Livret A" style={{ flex: 1, minWidth: 0, border: 0, fontSize: 15, background: 'transparent' }} />
          <input aria-label={`Montant ${l.compte}`} inputMode="decimal" value={l.montant} onChange={(e) => maj(i, 'montant', e.target.value.replace(/[^\d,.-]/g, ''))} style={{ width: 100, textAlign: 'right', border: '1px solid var(--bord)', borderRadius: 10, padding: '8px 10px', fontSize: 15 }} />
          <span style={{ color: 'var(--gris)' }}>€</span>
          <button type="button" className="icone-btn" aria-label={`Retirer ${l.compte}`} onClick={() => setLignes(lignes.filter((_, j) => j !== i))}><Icone nom="croix" taille={16} /></button>
        </div>
      ))}
      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0' }}>
        <button type="button" className="lien-btn" onClick={() => setLignes([...lignes, { compte: '', montant: '0' }])}>+ Ajouter un compte</button>
        <button type="button" className="lien-btn" onClick={enregistrer}>Enregistrer</button>
      </div>
    </section>
  )
}

function FormDette({ dette, onFermer, onFini }) {
  const toast = useToast()
  const [f, setF] = useState({ nom: dette.nom || '', creancier: dette.creancier || '', type: dette.type || 'Autre', total: dette.total != null ? String(dette.total).replace('.', ',') : '', rembourse: dette.rembourse != null ? String(dette.rembourse).replace('.', ',') : '0', notes: dette.notes || '' })
  const n = (v) => Number(String(v).replace(/\s/g, '').replace(',', '.')) || 0
  const champ = (k, l, props = {}) => <label className="champ"><span>{l}</span><input className="saisie" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...props} /></label>
  async function enregistrer(e) {
    e.preventDefault()
    const ligne = { nom: f.nom.trim(), creancier: f.creancier.trim(), type: f.type, total: n(f.total), rembourse: n(f.rembourse), notes: f.notes.trim() }
    try {
      if (dette.id) ok(await sb.from('budget_dettes').update(ligne).eq('id', dette.id))
      else ok(await sb.from('budget_dettes').insert(ligne))
      onFini()
    } catch (err) { toast(message(err)) }
  }
  async function supprimer() {
    if (!confirm(`Supprimer la dette « ${dette.nom} » ? Les remboursements déjà saisis restent dans les opérations.`)) return
    try { ok(await sb.from('budget_dettes').delete().eq('id', dette.id)); onFini() } catch (err) { toast(message(err)) }
  }
  return (
    <Feuille titre={dette.id ? 'Modifier la dette' : 'Nouvelle dette'} onFermer={onFermer}>
      <form onSubmit={enregistrer} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {champ('nom', 'Dette', { placeholder: 'Ex. Crédit voiture', maxLength: 80 })}
        {champ('creancier', 'Créancier', { placeholder: 'Ex. Banque', maxLength: 80 })}
        <div className="champ"><span>Type</span>
          <select className="saisie" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
            {['Crédit conso', 'Crédit immobilier', 'Prêt personnel', 'Autre'].map((x) => <option key={x}>{x}</option>)}
          </select>
        </div>
        <div className="grille2">
          {champ('total', 'Montant total (€)', { inputMode: 'decimal' })}
          {champ('rembourse', 'Déjà remboursé (€)', { inputMode: 'decimal' })}
        </div>
        {dette.id && <p style={{ margin: 0, fontSize: 13, color: 'var(--gris)' }}>Les remboursements saisis depuis l'app s'ajoutent à « déjà remboursé ». Total remboursé aujourd'hui : {euros(dette.rembourse_total)}.</p>}
        {champ('notes', 'Notes', { maxLength: 300 })}
        <button className="btn" disabled={!f.nom.trim() || !(n(f.total) > 0)}>Enregistrer</button>
        {dette.id && <button type="button" className="btn danger" onClick={supprimer}>Supprimer la dette</button>}
      </form>
    </Feuille>
  )
}

function FormCharge({ charge, onFermer, onFini }) {
  const toast = useToast()
  const [f, setF] = useState({ type: charge.type || 'depense', libelle: charge.libelle || '', montant: charge.montant != null ? String(charge.montant).replace('.', ',') : '', categorie: charge.categorie || 'Abonnements', jour: charge.jour_mois ? String(charge.jour_mois) : '', actif: charge.actif ?? true })
  const montant = Number(String(f.montant).replace(/\s/g, '').replace(',', '.')) || 0
  const jour = Math.round(Number(f.jour))
  async function enregistrer(e) {
    e.preventDefault()
    const ligne = { type: f.type, libelle: f.libelle.trim(), montant, categorie: f.categorie, jour_mois: jour >= 1 && jour <= 31 ? jour : null, actif: f.actif }
    try {
      if (charge.id) ok(await sb.from('budget_charges').update(ligne).eq('id', charge.id))
      else ok(await sb.from('budget_charges').insert(ligne))
      onFini('Enregistré')
    } catch (err) { toast(message(err)) }
  }
  async function supprimer() {
    if (!confirm(`Supprimer « ${charge.libelle} » ? Les prélèvements déjà créés restent dans les opérations.`)) return
    try { ok(await sb.from('budget_charges').delete().eq('id', charge.id)); onFini('Supprimé') } catch (err) { toast(message(err)) }
  }
  return (
    <Feuille titre={charge.id ? (f.type === 'entree' ? 'Modifier le revenu' : 'Modifier la charge') : 'Nouveau fixe mensuel'} onFermer={onFermer}>
      <form onSubmit={enregistrer} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Segments label="Type" options={[['depense', 'Charge'], ['entree', 'Revenu']]} valeur={f.type} onChange={(t) => setF({ ...f, type: t, categorie: t === 'entree' ? CATEGORIES_ENTREES[0] : 'Abonnements' })} />
        <label className="champ"><span>{f.type === 'entree' ? 'Revenu' : 'Charge'}</span><input className="saisie" value={f.libelle} onChange={(e) => setF({ ...f, libelle: e.target.value })} placeholder="Ex. Abonnement salle" maxLength={80} /></label>
        <div className="grille2">
          <label className="champ"><span>Montant par mois (€)</span><input className="saisie" inputMode="decimal" value={f.montant} onChange={(e) => setF({ ...f, montant: e.target.value.replace(/[^\d,.\s]/g, '') })} /></label>
          <label className="champ"><span>{f.type === 'entree' ? "Jour d'arrivée" : 'Jour du prélèvement'}</span><input className="saisie" inputMode="numeric" value={f.jour} onChange={(e) => setF({ ...f, jour: e.target.value.replace(/\D/g, '').slice(0, 2) })} placeholder="1 à 31" /></label>
        </div>
        <div className="champ"><span>Catégorie</span><Puces label="Catégorie" options={(f.type === 'entree' ? CATEGORIES_ENTREES : CATEGORIES).map((c) => [c, c])} valeur={f.categorie} onChange={(c) => setF({ ...f, categorie: c })} /></div>
        <div className="ligne" style={{ borderBottom: 0 }}>
          <span style={{ flex: 1, fontSize: 15 }}>Actif</span>
          <Interrupteur label="Actif" actif={f.actif} onChange={(v) => setF({ ...f, actif: v })} />
        </div>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--gris)' }}>En pause, la ligne n'est plus ajoutée chaque mois. Sans jour précisé, elle est comptée le 1er.</p>
        <button className="btn" disabled={!f.libelle.trim() || !(montant > 0)}>Enregistrer</button>
        {charge.id && <button type="button" className="btn danger" onClick={supprimer}>Supprimer</button>}
      </form>
    </Feuille>
  )
}
