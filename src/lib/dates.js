// Dates au format « AAAA-MM-JJ » (jour local du téléphone), comme dans la base.
const pad = (n) => String(n).padStart(2, '0')
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const aujourdhui = () => iso(new Date())
export const plusJours = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d) }
export const isoDow = (s) => ((parse(s).getDay() + 6) % 7) + 1 // 1 = lundi … 7 = dimanche
export const lundiDe = (s) => plusJours(s, 1 - isoDow(s))
export const semaine = (lundi) => Array.from({ length: 7 }, (_, i) => plusJours(lundi, i))

export const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
export const JOURS_COURTS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
export const LETTRES = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

export const fmtJour = (s) => { const d = parse(s); return `${JOURS[isoDow(s) - 1]} ${d.getDate()} ${MOIS[d.getMonth()]}` }
export const fmtJourMaj = (s) => { const t = fmtJour(s); return t[0].toUpperCase() + t.slice(1) }
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
export const fmtCourt = (s) => { const d = parse(s); return `${JOURS_COURTS[isoDow(s) - 1].toLowerCase()}. ${d.getDate()} ${MOIS_COURTS[d.getMonth()]}` }
export const fmtMois = (s) => { const d = parse(s); const m = MOIS[d.getMonth()]; return `${m[0].toUpperCase()}${m.slice(1)} ${d.getFullYear()}` }
export const fmtHeure = (t) => (t ? t.slice(0, 5).replace(':', 'h') : '')

// Même règle que la fonction tombe_le de la base.
export function tombeLe(freq, jours, jourMois, date, jour) {
  if (freq === 'quotidien') return true
  if (freq === 'jours') return (jours || []).includes(isoDow(jour))
  if (freq === 'mensuel') {
    const d = parse(jour)
    const dernier = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
    return d.getDate() === Math.min(jourMois || 1, dernier)
  }
  return date === jour // aucune, une_fois
}

export function libelleFrequence(r) {
  const h = r.heure ? ` · ${fmtHeure(r.heure)}` : ''
  if (r.frequence === 'quotidien' || r.recurrence === 'quotidien') return `Chaque jour${h}`
  if (r.frequence === 'jours' || r.recurrence === 'jours') {
    const j = [...(r.jours || [])].sort().map((n) => JOURS[n - 1])
    const txt = j.length === 0 ? 'Aucun jour' : j.length === 1 ? `Chaque ${j[0]}` : j.slice(0, -1).join(', ') + ' et ' + j[j.length - 1]
    return txt[0].toUpperCase() + txt.slice(1) + h
  }
  if (r.frequence === 'mensuel' || r.recurrence === 'mensuel') return `Le ${r.jour_mois || 1} de chaque mois${h}`
  const d = r.date_unique || r.jour
  return d ? `Une fois · ${fmtCourt(d)}${h}` : `Sans date${h}`
}

export const euros = (n) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(n) || 0)

// Un événement couvre-t-il ce jour ? (jour_fin facultatif, pour les événements sur plusieurs jours)
export const couvre = (e, j) => e.jour <= j && j <= (e.jour_fin || e.jour)

// Heure d'un événement pour un jour donné : « 20h », « 20h-22h30 » ; sur plusieurs jours « dès 10h » le premier jour, « jusqu'à 18h » le dernier.
const hc = (t) => (t ? t.slice(0, 5).replace(':', 'h').replace(/h00$/, 'h') : '')
export const heureEvt = (e, j) => {
  const fin = e.jour_fin || e.jour
  if (fin === e.jour) return e.heure_fin ? `${hc(e.heure)}-${hc(e.heure_fin)}` : hc(e.heure)
  const d = j === e.jour ? e.heure : null, f = j === fin ? e.heure_fin : null
  return d && f ? `${hc(d)}-${hc(f)}` : d ? `dès ${hc(d)}` : f ? `jusqu'à ${hc(f)}` : ''
}
