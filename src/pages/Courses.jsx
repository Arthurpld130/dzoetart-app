import { useState } from 'react'
import { sb, ok, useDonnees, message } from '../lib/api.js'
import { Icone, Case, EnTete, OngletsCuisine, useToast } from '../ui.jsx'

const RAYONS = ['Viande', 'Épicerie', 'Légumes', 'Fruits', 'Frais', 'Surgelés', 'Boissons', 'Maison', 'Autre']

export default function Courses({ membre }) {
  const toast = useToast()
  const [article, setArticle] = useState('')
  const [quantite, setQuantite] = useState('')
  const [rayon, setRayon] = useState('Autre')
  const { data, recharger, setData } = useDonnees(
    () => sb.from('courses').select('*').order('created_at').then(ok), [], ['courses'])

  async function ajouter(e) {
    e.preventDefault()
    if (!article.trim()) return
    try {
      ok(await sb.from('courses').insert({ article: article.trim(), quantite: quantite.trim(), rayon }))
      setArticle(''); setQuantite(''); recharger()
    } catch (err) { toast(message(err)) }
  }
  async function basculer(c) {
    setData(data.map((x) => (x.id === c.id ? { ...x, fait: !c.fait } : x)))
    try { ok(await sb.from('courses').update({ fait: !c.fait }).eq('id', c.id)) } catch (err) { toast(message(err)); recharger() }
  }
  async function supprimer(c) {
    try { ok(await sb.from('courses').delete().eq('id', c.id)); recharger() } catch (err) { toast(message(err)) }
  }
  async function viderCoches() {
    const n = data.filter((c) => c.fait).length
    if (!n || !confirm(`Retirer les ${n} article${n > 1 ? 's' : ''} coché${n > 1 ? 's' : ''} ?`)) return
    try { ok(await sb.from('courses').delete().eq('fait', true)); recharger() } catch (err) { toast(message(err)) }
  }

  const aAcheter = data ? data.filter((c) => !c.fait).length : 0
  const autre = membre.role === 'arthur' ? 'Zoé' : 'Arthur'
  const groupes = RAYONS.map((r) => [r, (data || []).filter((c) => c.rayon === r)]).filter(([, l]) => l.length)

  return (
    <>
      <EnTete surtitre={`Partagée avec ${autre} · ${aAcheter} à acheter`} titre="Courses" />
      <OngletsCuisine valeur="courses" />
      <form onSubmit={ajouter} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <label style={{ flex: 1 }}><span className="sr" style={{ position: 'absolute', left: -9999 }}>Article</span>
            <input className="saisie" value={article} onChange={(e) => setArticle(e.target.value)} placeholder="Ajouter un article…" maxLength={120} />
          </label>
          <button className="btn-rond" style={{ width: 48, height: 48 }} aria-label="Ajouter"><Icone nom="plus" /></button>
        </div>
        {article.trim() && (
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="saisie" style={{ flex: 1 }} value={quantite} onChange={(e) => setQuantite(e.target.value)} placeholder="Quantité (facultatif)" aria-label="Quantité" />
            <select className="saisie" style={{ flex: 1 }} value={rayon} onChange={(e) => setRayon(e.target.value)} aria-label="Rayon">
              {RAYONS.map((r) => <option key={r}>{r}</option>)}
            </select>
          </div>
        )}
      </form>
      {!data && <p className="vide">Chargement…</p>}
      {data && data.length === 0 && <p className="vide">La liste est vide. Ajoute un article, ou génère la liste depuis les repas de la semaine.</p>}
      {groupes.map(([r, liste]) => (
        <section className="carte" key={r}>
          <h2 className="label">{r}</h2>
          {liste.map((c) => (
            <div className="ligne" key={c.id} style={{ minHeight: 44 }}>
              <Case cochee={c.fait} onClick={() => basculer(c)} label={`${c.fait ? 'Décocher' : 'Cocher'} ${c.article}`} />
              <span className={c.fait ? 'barre' : ''} style={{ flex: 1, fontSize: 15 }}>{c.article}</span>
              <span className="sous" style={{ fontSize: 12, color: 'var(--gris)' }}>{c.quantite}</span>
              <button className="icone-btn" aria-label={`Retirer ${c.article}`} onClick={() => supprimer(c)}><Icone nom="croix" taille={16} /></button>
            </div>
          ))}
        </section>
      ))}
      {data && data.some((c) => c.fait) && <button className="btn secondaire" onClick={viderCoches}>Retirer les articles cochés</button>}
    </>
  )
}
