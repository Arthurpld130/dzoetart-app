import { useState } from 'react'
import { envoyerCode, verifierCode, message } from '../lib/api.js'

export default function Connexion() {
  const [email, setEmail] = useState('')
  const [envoye, setEnvoye] = useState(false)
  const [code, setCode] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState('')

  async function envoyer(e) {
    e.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setErreur('Entre une adresse e-mail valide.'); return }
    setOccupe(true); setErreur('')
    try { await envoyerCode(email); setEnvoye(true) } catch (err) { setErreur(message(err)) } finally { setOccupe(false) }
  }
  async function verifier(e) {
    e.preventDefault()
    if (!/^\d{6,10}$/.test(code.trim())) { setErreur('Entre le code reçu par e-mail.'); return }
    setOccupe(true); setErreur('')
    try { await verifierCode(email, code) } catch (err) { setErreur(message(err)) } finally { setOccupe(false) }
  }

  return (
    <div className="connexion">
      <img src="/icon-192.png" alt="" width="72" height="72" style={{ borderRadius: 18 }} />
      <div>
        <p className="surtitre">Dzoetart</p>
        <h1 className="titre">{envoye ? 'Regarde tes e-mails' : 'Connexion'}</h1>
      </div>
      {!envoye ? (
        <form onSubmit={envoyer} noValidate>
          <p style={{ margin: 0 }}>Entre ton adresse e-mail : tu reçois un code pour te connecter, sans mot de passe.</p>
          <label className="champ"><span>Adresse e-mail</span>
            <input className="saisie" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {erreur && <p className="erreur" role="alert">{erreur}</p>}
          <button className="btn" disabled={occupe}>{occupe ? 'Envoi…' : 'Recevoir mon code'}</button>
        </form>
      ) : (
        <form onSubmit={verifier} noValidate>
          <p style={{ margin: 0 }}>Un code vient de partir vers <strong>{email.trim().toLowerCase()}</strong>. Recopie-le ici.</p>
          <label className="champ"><span>Code reçu par e-mail</span>
            <input className="saisie" inputMode="numeric" autoComplete="one-time-code" value={code} maxLength={10}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          </label>
          {erreur && <p className="erreur" role="alert">{erreur}</p>}
          <button className="btn" disabled={occupe}>{occupe ? 'Vérification…' : 'Me connecter'}</button>
          <button type="button" className="lien-btn" onClick={() => { setEnvoye(false); setCode(''); setErreur('') }}>Changer d'adresse ou renvoyer un code</button>
          <p className="sous" style={{ margin: 0, fontSize: 13, color: 'var(--gris)' }}>Rien reçu après 2 minutes ? Regarde dans les courriers indésirables.</p>
        </form>
      )}
    </div>
  )
}
