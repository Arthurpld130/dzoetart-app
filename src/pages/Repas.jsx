import { useState } from 'react'
import { sb, ok, useDonnees, message } from '../lib/api.js'
import { aujourdhui, plusJours, lundiDe, semaine, parse, JOURS_COURTS, fmtCourt } from '../lib/dates.js'
import { Icone, EnTete, Feuille, OngletsCuisine, Segments, useToast } from '../ui.jsx'
import { IDEES_PLATS } from '../lib/idees-plats.js'

export const LIEUX = ['Cabinet', 'Cube', 'Extérieur', 'Maison']
const QUI = [['deux', 'Arthur et Zoé'], ['arthur', 'Juste Arthur'], ['zoe', 'Juste Zoé']]
// Texte des lieux d'un repas : « Maison » ensemble, « Arthur : Cube · Zoé : Cabinet » séparés.
export const texteLieux = (r) => !r ? '' : (r.qui || 'deux') === 'deux' ? (r.lieu || '')
  : [r.lieu_arthur && `Arthur : ${r.lieu_arthur}`, r.lieu_zoe && `Zoé : ${r.lieu_zoe}`].filter(Boolean).join(' · ')


export default function Repas() {
  const toast = useToast()
  const [lundi, setLundi] = useState(lundiDe(aujourdhui()))
  const [edition, setEdition] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const [gestion, setGestion] = useState(false)
  const jours = semaine(lundi)
  const { data, recharger } = useDonnees(async () => {
    const [repas, plats] = await Promise.all([
      sb.from('repas').select('*').gte('jour', lundi).lte('jour', plusJours(lundi, 6)).then(ok),
      sb.from('plats').select('*').order('nom').then(ok),
    ])
    return { repas, plats }
  }, [lundi], ['repas', 'plats'])

  const ligne = (j, m) => data?.repas.find((r) => r.jour === j && r.moment === m)
  const plat = (j, m) => ligne(j, m)?.plat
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
      const dejaPris = new Set((data.repas || []).filter((r) => r.plat).map((r) => r.plat.toLowerCase()))
      const reserve = [...data.plats, ...idees].filter((p) => !dejaPris.has(p.nom.toLowerCase()))
      for (let k = reserve.length - 1; k > 0; k--) { const r = Math.floor(Math.random() * (k + 1)); [reserve[k], reserve[r]] = [reserve[r], reserve[k]] }
      const choix = vides.map((v, n) => ({ ...v, plat: reserve[n % reserve.length].nom, qui: 'deux', lieu: 'Maison' }))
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
                <button key={m} type="button" onClick={() => setEdition({ jour: j, moment: m, existe: Boolean(ligne(j, m)), ...(ligne(j, m) || {}) })}
                  style={{ display: 'flex', gap: 10, fontSize: 14, background: 'none', border: 0, padding: '6px 0', textAlign: 'left', minHeight: 36, alignItems: 'center', color: 'inherit' }}>
                  <span style={{ width: 34, flex: 'none', color: 'var(--gris)', fontSize: 12 }}>{m === 'midi' ? 'Midi' : 'Soir'}</span>
                  {ligne(j, m) ? (
                    <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                      <span style={{ color: 'var(--encre)' }}>{plat(j, m) || texteLieux(ligne(j, m))}{plat(j, m) && (ligne(j, m).qui || 'deux') !== 'deux' && <span style={{ color: 'var(--gris)' }}> ({ligne(j, m).qui === 'arthur' ? 'Arthur' : 'Zoé'})</span>}</span>
                      {plat(j, m) && texteLieux(ligne(j, m)) && <span style={{ fontSize: 12, color: 'var(--gris)' }}>{texteLieux(ligne(j, m))}</span>}
                    </span>
                  ) : <span style={{ color: 'var(--vert)', fontWeight: 600 }}>+ Choisir</span>}
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>
      <button className="btn" onClick={proposerSemaine} disabled={!data || occupe}><Icone nom="repas" taille={18} />Proposer les repas vides de la semaine</button>

      <button className="btn secondaire" onClick={() => setGestion(true)} disabled={!data}><Icone nom="crayon" taille={18} />Mes plats{data ? ` (${data.plats.length})` : ''} · ajouter, modifier</button>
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
      {gestion && data && <MesPlats plats={data.plats} onFermer={() => setGestion(false)} onChange={recharger} />}
      {edition && data && <FormRepas repas={edition} plats={data.plats} onFermer={() => setEdition(null)} onFini={() => { setEdition(null); recharger() }} />}
    </>
  )
}

function FormRepas({ repas, plats: mesPlats, onFermer, onFini }) {
  const toast = useToast()
  const [qui, setQui] = useState(repas.qui || 'deux')
  const [lieu, setLieu] = useState(repas.lieu || (repas.existe ? '' : 'Maison'))
  const [lieuA, setLieuA] = useState(repas.lieu_arthur || '')
  const [lieuZ, setLieuZ] = useState(repas.lieu_zoe || '')
  const [nom, setNom] = useState(repas.plat || '')
  const plats = [...mesPlats, ...IDEES_PLATS.filter((i) => !mesPlats.some((p) => p.nom.toLowerCase() === i.nom.toLowerCase()))]
  const ensemble = qui === 'deux'
  const valide = nom.trim() || (ensemble ? lieu : lieuA || lieuZ)

  async function enregistrer(e) {
    e.preventDefault()
    if (!valide) return
    const n = nom.trim()
    try {
      ok(await sb.from('repas').upsert({ jour: repas.jour, moment: repas.moment, plat: n || null, qui,
        lieu: ensemble ? lieu || null : null, lieu_arthur: ensemble ? null : lieuA || null, lieu_zoe: ensemble ? null : lieuZ || null }))
      // Le plat rejoint « mes plats » pour le retrouver la prochaine fois (rien n'est ajouté aux courses).
      if (n && !mesPlats.some((p) => p.nom.toLowerCase() === n.toLowerCase())) ok(await sb.from('plats').upsert({ nom: n }, { onConflict: 'nom', ignoreDuplicates: true }))
      onFini()
    } catch (err) { toast(message(err)) }
  }
  async function vider() {
    try { ok(await sb.from('repas').delete().eq('jour', repas.jour).eq('moment', repas.moment)); onFini() } catch (err) { toast(message(err)) }
  }
  const choixLieu = (valeur, changer, label) => (
    <div className="puces" role="group" aria-label={label}>
      {LIEUX.map((l) => <button type="button" key={l} className="puce" aria-pressed={valeur === l} onClick={() => changer(valeur === l ? '' : l)}>{l}</button>)}
    </div>
  )

  return (
    <Feuille titre={`${repas.moment === 'midi' ? 'Midi' : 'Soir'} · ${fmtCourt(repas.jour)}`} onFermer={onFermer}>
      <form onSubmit={enregistrer} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="champ"><span>Qui mange ?</span>
          <Segments label="Qui mange" valeur={qui} onChange={setQui} options={QUI} />
        </div>
        {ensemble ? (
          <div className="champ"><span>Où ?</span>{choixLieu(lieu, setLieu, 'Lieu')}</div>
        ) : (
          <>
            <div className="champ"><span>Arthur : où ?</span>{choixLieu(lieuA, setLieuA, 'Lieu d\'Arthur')}</div>
            <div className="champ"><span>Zoé : où ?</span>{choixLieu(lieuZ, setLieuZ, 'Lieu de Zoé')}</div>
          </>
        )}
        <label className="champ"><span>{ensemble ? 'Plat (facultatif)' : `Plat de ${qui === 'arthur' ? 'Arthur' : 'Zoé'} (facultatif)`}</span>
          <input className="saisie" list="plats-connus" value={nom} onChange={(e) => setNom(e.target.value)} maxLength={120} placeholder="Ex. Pâtes bolognaise" />
          <datalist id="plats-connus">{plats.map((p) => <option key={p.nom} value={p.nom} />)}</datalist>
        </label>
        <div className="puces" style={{ maxHeight: 180, overflowY: 'auto' }}>
          {plats.map((p) => <button type="button" key={p.nom} className="puce" aria-pressed={p.nom === nom} onClick={() => setNom(p.nom === nom ? '' : p.nom)}>{p.nom}</button>)}
        </div>
        <button className="btn" disabled={!valide}>Enregistrer</button>
        {repas.existe && <button type="button" className="btn danger" onClick={vider}>Retirer ce repas</button>}
      </form>
    </Feuille>
  )
}

// Mes plats : la liste des plats proposés quand on choisit un repas. Ajouter, renommer, supprimer.
function MesPlats({ plats, onFermer, onChange }) {
  const toast = useToast()
  const [nouveau, setNouveau] = useState('')
  const [edite, setEdite] = useState(null) // { ancien, nom }
  const [occupe, setOccupe] = useState(false)
  const existe = (n, sauf) => plats.some((p) => p.nom.toLowerCase() === n.toLowerCase() && p.nom !== sauf)

  async function ajouter(e) {
    e.preventDefault()
    const n = nouveau.trim()
    if (!n) return
    if (existe(n)) { toast(`« ${n} » est déjà dans tes plats`); return }
    setOccupe(true)
    try { ok(await sb.from('plats').insert({ nom: n })); setNouveau(''); onChange() } catch (err) { toast(message(err)) } finally { setOccupe(false) }
  }
  async function renommer(e) {
    e.preventDefault()
    const n = edite.nom.trim()
    if (!n || n === edite.ancien) { setEdite(null); return }
    if (existe(n, edite.ancien)) { toast(`« ${n} » est déjà dans tes plats`); return }
    setOccupe(true)
    try {
      ok(await sb.from('plats').update({ nom: n }).eq('nom', edite.ancien))
      // Les repas à venir qui portaient l'ancien nom prennent le nouveau.
      ok(await sb.from('repas').update({ plat: n }).eq('plat', edite.ancien).gte('jour', aujourdhui()))
      setEdite(null); onChange()
    } catch (err) { toast(message(err)) } finally { setOccupe(false) }
  }
  async function supprimer(nom) {
    if (!confirm(`Retirer « ${nom} » de tes plats ? Les repas déjà planifiés ne changent pas.`)) return
    try { ok(await sb.from('plats').delete().eq('nom', nom)); onChange() } catch (err) { toast(message(err)) }
  }

  return (
    <Feuille titre="Mes plats" onFermer={onFermer}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <form onSubmit={ajouter} style={{ display: 'flex', gap: 8 }}>
          <label style={{ flex: 1 }}><span style={{ position: 'absolute', left: -9999 }}>Nouveau plat</span>
            <input className="saisie" value={nouveau} onChange={(e) => setNouveau(e.target.value)} maxLength={120} placeholder="Nouveau plat, ex. Lasagnes" />
          </label>
          <button className="btn" disabled={!nouveau.trim() || occupe} style={{ width: 'auto', flex: 'none', paddingInline: 18 }}>Ajouter</button>
        </form>
        {plats.length === 0 ? <p style={{ margin: 0, color: 'var(--gris)', fontSize: 14 }}>Aucun plat pour l'instant.</p> : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {plats.map((p, i) => (
              <div key={p.nom} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 48, borderTop: i ? '1px solid var(--trait)' : 0 }}>
                {edite?.ancien === p.nom ? (
                  <form onSubmit={renommer} style={{ display: 'flex', gap: 8, flex: 1 }}>
                    <input className="saisie" value={edite.nom} onChange={(e) => setEdite({ ...edite, nom: e.target.value })} maxLength={120} autoFocus aria-label={`Nouveau nom pour ${p.nom}`} style={{ flex: 1, minWidth: 0 }} />
                    <button className="btn" disabled={!edite.nom.trim() || occupe} style={{ width: 'auto', flex: 'none', paddingInline: 14 }}>OK</button>
                  </form>
                ) : (
                  <>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 15 }}>{p.nom}</span>
                    <button type="button" className="lien-btn" onClick={() => setEdite({ ancien: p.nom, nom: p.nom })} style={{ minHeight: 40, padding: '0 8px' }}>Modifier</button>
                    <button type="button" className="icone-btn" aria-label={`Supprimer ${p.nom}`} onClick={() => supprimer(p.nom)}><Icone nom="croix" taille={16} /></button>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
        <p style={{ margin: 0, fontSize: 12, color: 'var(--gris)' }}>Renommer un plat met aussi à jour les repas à venir qui le portent.</p>
      </div>
    </Feuille>
  )
}
