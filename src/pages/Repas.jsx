import { useState } from 'react'
import { sb, ok, useDonnees, message } from '../lib/api.js'
import { aujourdhui, plusJours, lundiDe, semaine, parse, JOURS_COURTS, fmtCourt } from '../lib/dates.js'
import { Icone, EnTete, Feuille, OngletsCuisine, useToast } from '../ui.jsx'
import { IDEES_PLATS } from '../lib/idees-plats.js'


export default function Repas() {
  const toast = useToast()
  const [lundi, setLundi] = useState(lundiDe(aujourdhui()))
  const [edition, setEdition] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const jours = semaine(lundi)
  const { data, recharger } = useDonnees(async () => {
    const [repas, plats] = await Promise.all([
      sb.from('repas').select('*').gte('jour', lundi).lte('jour', plusJours(lundi, 6)).then(ok),
      sb.from('plats').select('*').order('nom').then(ok),
    ])
    return { repas, plats }
  }, [lundi], ['repas'])

  const plat = (j, m) => data?.repas.find((r) => r.jour === j && r.moment === m)?.plat
  const connus = new Set((data?.plats || []).map((p) => p.nom.toLowerCase()))
  const idees = IDEES_PLATS.filter((p) => !connus.has(p.nom.toLowerCase()))

  // Ajoute les idées à « mes plats » (rien n'est ajouté aux courses).
  async function ajouterIdees() {
    setOccupe(true)
    try {
      ok(await sb.from('plats').upsert(idees, { onConflict: 'nom', ignoreDuplicates: true }))
      toast(`${idees.length} plats ajoutés à tes plats`)
      recharger()
    } catch (e) { toast(message(e)) } finally { setOccupe(false) }
  }

  // Remplit les repas vides de la semaine affichée avec des plats variés (tes plats + les idées), sans doublon dans la semaine.
  async function proposerSemaine() {
    setOccupe(true)
    try {
      const vides = jours.flatMap((j) => ['midi', 'soir'].filter((m) => !plat(j, m)).map((m) => ({ jour: j, moment: m })))
      if (!vides.length) { toast('Tous les repas de la semaine sont déjà choisis.'); return }
      const dejaPris = new Set((data.repas || []).map((r) => r.plat.toLowerCase()))
      const reserve = [...data.plats, ...idees].filter((p) => !dejaPris.has(p.nom.toLowerCase()))
      for (let k = reserve.length - 1; k > 0; k--) { const r = Math.floor(Math.random() * (k + 1)); [reserve[k], reserve[r]] = [reserve[r], reserve[k]] }
      const choix = vides.map((v, n) => ({ ...v, plat: reserve[n % reserve.length].nom }))
      const nouveaux = idees.filter((p) => choix.some((c) => c.plat === p.nom))
      if (nouveaux.length) ok(await sb.from('plats').upsert(nouveaux, { onConflict: 'nom', ignoreDuplicates: true }))
      ok(await sb.from('repas').upsert(choix))
      toast(`${choix.length} repas proposés · touche un repas pour le changer`)
      recharger()
    } catch (e) { toast(message(e)) } finally { setOccupe(false) }
  }

  return (
    <>
      <EnTete surtitre={`Semaine du ${fmtCourt(lundi)} au ${fmtCourt(plusJours(lundi, 6))}`} titre="Repas" />
      <OngletsCuisine valeur="repas" />
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button className="lien-btn" onClick={() => setLundi(plusJours(lundi, -7))}>← Semaine précédente</button>
        <button className="lien-btn" onClick={() => setLundi(plusJours(lundi, 7))}>Semaine suivante →</button>
      </div>
      <section className="carte" style={{ padding: '4px 16px' }}>
        {jours.map((j, i) => (
          <div key={j} style={{ display: 'flex', gap: 14, padding: '8px 0', borderBottom: i < 6 ? '1px solid var(--gris-clair)' : 0 }}>
            <span style={{ width: 34, fontWeight: 600, fontSize: 14, paddingTop: 10 }}>{JOURS_COURTS[i]}<br /><span style={{ fontWeight: 400, color: 'var(--gris)', fontSize: 12 }}>{parse(j).getDate()}</span></span>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              {['midi', 'soir'].map((m) => (
                <button key={m} type="button" onClick={() => setEdition({ jour: j, moment: m, plat: plat(j, m) || '' })}
                  style={{ display: 'flex', gap: 10, fontSize: 14, background: 'none', border: 0, padding: '6px 0', textAlign: 'left', minHeight: 36, alignItems: 'center' }}>
                  <span style={{ width: 34, color: 'var(--gris)', fontSize: 12 }}>{m === 'midi' ? 'Midi' : 'Soir'}</span>
                  <span style={{ color: plat(j, m) ? 'var(--encre)' : 'var(--vert)', fontWeight: plat(j, m) ? 400 : 600 }}>{plat(j, m) || '+ Choisir un plat'}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>
      <button className="btn" onClick={proposerSemaine} disabled={!data || occupe}><Icone nom="repas" taille={18} />Proposer les repas vides de la semaine</button>

      {data && idees.length > 0 && (
        <section className="carte" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Idées de plats simples</h2>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--gris)' }}>Sans légumes, sauf haricots, petits pois et carottes.</p>
          </div>
          <div className="puces">{idees.map((p) => <span key={p.nom} className="puce" style={{ cursor: 'default', display: 'inline-flex', alignItems: 'center' }}>{p.nom}</span>)}</div>
          <button className="btn secondaire" onClick={ajouterIdees} disabled={occupe}>Ajouter ces {idees.length} plats à mes plats</button>
        </section>
      )}
      {edition && data && <FormRepas repas={edition} plats={data.plats} onFermer={() => setEdition(null)} onFini={() => { setEdition(null); recharger() }} />}
    </>
  )
}

function FormRepas({ repas, plats: mesPlats, onFermer, onFini }) {
  const toast = useToast()
  const [nom, setNom] = useState(repas.plat)
  const plats = [...mesPlats, ...IDEES_PLATS.filter((i) => !mesPlats.some((p) => p.nom.toLowerCase() === i.nom.toLowerCase()))]

  async function enregistrer(e) {
    e.preventDefault()
    const n = nom.trim()
    try {
      ok(await sb.from('repas').upsert({ jour: repas.jour, moment: repas.moment, plat: n }))
      // Le plat rejoint « mes plats » pour le retrouver la prochaine fois (rien n'est ajouté aux courses).
      if (!mesPlats.some((p) => p.nom.toLowerCase() === n.toLowerCase())) ok(await sb.from('plats').upsert({ nom: n }, { onConflict: 'nom', ignoreDuplicates: true }))
      onFini()
    } catch (err) { toast(message(err)) }
  }
  async function vider() {
    try { ok(await sb.from('repas').delete().eq('jour', repas.jour).eq('moment', repas.moment)); onFini() } catch (err) { toast(message(err)) }
  }

  return (
    <Feuille titre={`${repas.moment === 'midi' ? 'Midi' : 'Soir'} · ${fmtCourt(repas.jour)}`} onFermer={onFermer}>
      <form onSubmit={enregistrer} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label className="champ"><span>Plat</span>
          <input className="saisie" list="plats-connus" value={nom} onChange={(e) => setNom(e.target.value)} maxLength={120} placeholder="Ex. Pâtes bolognaise" autoFocus={!repas.plat} />
          <datalist id="plats-connus">{plats.map((p) => <option key={p.nom} value={p.nom} />)}</datalist>
        </label>
        <div className="puces" style={{ maxHeight: 220, overflowY: 'auto' }}>
          {plats.map((p) => <button type="button" key={p.nom} className="puce" aria-pressed={p.nom === nom} onClick={() => setNom(p.nom)}>{p.nom}</button>)}
        </div>
        <button className="btn" disabled={!nom.trim()}>Enregistrer</button>
        {repas.plat && <button type="button" className="btn danger" onClick={vider}>Retirer ce repas</button>}
      </form>
    </Feuille>
  )
}
