import { useState } from 'react'
import { sb, ok, useDonnees, message } from '../lib/api.js'
import { aujourdhui, fmtMois, fmtCourt, euros } from '../lib/dates.js'
import { Icone, EnTete, Segments, useToast } from '../ui.jsx'
import { FormOperation, FormDepart, SIGNE } from './Budget.jsx'
import { CATEGORIES_DEPENSES, couleurCategorie } from '../charts.jsx'

const plusMois = (m, n) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }

export default function Admin({ membre }) {
  const toast = useToast()
  const [onglet, setOnglet] = useState('operations')
  const [mois, setMois] = useState(aujourdhui().slice(0, 7))
  const [saisie, setSaisie] = useState(null)
  const [depart, setDepart] = useState(false)
  const [env, setEnv] = useState(null)

  const { data, recharger } = useDonnees(async () => {
    const [ops, dep, enveloppes, r] = await Promise.all([
      sb.from('budget_operations').select('*').gte('jour', mois + '-01').lt('jour', plusMois(mois, 1) + '-01').order('jour', { ascending: false }).order('created_at', { ascending: false }).then(ok),
      sb.from('budget_depart').select('*').eq('id', 1).single().then(ok),
      sb.from('budget_enveloppes').select('*').then(ok),
      sb.rpc('budget_resume').then(ok),
    ])
    return { ops, dep, enveloppes, r }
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

  const totaux = data.ops.reduce((t, o) => { t[o.type] = (t[o.type] || 0) + Number(o.montant); return t }, {})

  return (
    <>
      <EnTete surtitre="Réservé à Arthur" titre="Admin budget">
        <a href="#/budget" className="btn-rond" aria-label="Voir le suivi" style={{ background: '#1B1A18' }}><Icone nom="budget" /></a>
      </EnTete>
      <button className="btn" onClick={() => setSaisie({})}><Icone nom="plus" taille={18} />Saisir une opération</button>
      <Segments label="Rubrique" options={[['operations', 'Opérations'], ['budgets', 'Budgets'], ['depart', 'Départ']]} valeur={onglet} onChange={setOnglet} />

      {onglet === 'operations' && (
        <>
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
                <span style={{ width: 10, height: 10, borderRadius: 3, background: o.type === 'depense' ? couleurCategorie(o.categorie) : '#CFC9BE', flex: 'none' }} />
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
            <div className="ligne"><span style={{ flex: 1 }}>Épargne</span><strong>{euros(data.dep.epargne)}</strong></div>
            <div className="ligne"><span style={{ flex: 1 }}>Dettes à rembourser</span><strong>{euros(data.dep.dettes)}</strong></div>
          </section>
          <section className="carte">
            <div className="ligne"><span style={{ flex: 1 }}>Solde actuel calculé</span><strong>{euros(data.r.solde)}</strong></div>
            <div className="ligne"><span style={{ flex: 1 }}>Après débits à venir</span><strong>{euros(data.r.solde_a_venir)}</strong></div>
          </section>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--gris)' }}>Une fois par semaine, compare le solde calculé avec ton appli Société Générale. S'il y a un écart, une opération manque.</p>
          <button className="btn secondaire" onClick={() => setDepart(true)}><Icone nom="crayon" taille={18} />Modifier le point de départ</button>
        </>
      )}

      {saisie && <FormOperation op={saisie} onFermer={() => setSaisie(null)} onFini={() => { setSaisie(null); recharger(); toast('Opération enregistrée') }} />}
      {depart && <FormDepart depart={data.dep} onFermer={() => setDepart(false)} onFini={() => { setDepart(false); recharger() }} />}
    </>
  )
}
