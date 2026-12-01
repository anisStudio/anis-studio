import { useState } from 'react'
import { renewVrPublicLink } from '../lib/vrPublicLinks'

interface Props {
  projectId: string
  expiresAt: string | null
  onRenewed: (expiresAt: string) => void
}

export function VrPublicLinkPanel({ projectId, expiresAt, onRenewed }: Props) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const isExpired = !!expiresAt && Date.parse(expiresAt) <= Date.now()
  const url = `${window.location.origin}/vr/${encodeURIComponent(projectId)}`

  async function renew() {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      onRenewed(await renewVrPublicLink(projectId))
      setMessage('Poveznica je omogućena na mjesec dana od sada.')
    } catch {
      setError('Poveznica nije obnovljena. Pokušajte ponovno.')
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    setError(null)
    setMessage(null)
    if (!expiresAt || Date.parse(expiresAt) <= Date.now()) {
      setError('Poveznica je istekla ili nije uključena. Prvo je obnovite.')
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      setMessage('Poveznica je kopirana.')
    } catch {
      setError('Kopiranje nije uspjelo. Označite i kopirajte adresu iz polja.')
    }
  }

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 admin-interiors-no-print" aria-label="VR poveznica za klijenta">
      <h2 className="text-sm font-semibold text-slate-900">VR poveznica za klijenta</h2>
      <p className="mt-1 text-xs text-slate-600">
        Poveznica vrijedi jedan kalendarski mjesec od uključivanja ili obnove.
        Nakon isteka klijent treba zatražiti novi pristup.
      </p>
      <p className="mt-2 text-sm text-slate-700">
        {expiresAt
          ? `${isExpired ? 'Istekla:' : 'Vrijedi do:'} ${new Date(expiresAt).toLocaleString('hr-HR', { timeZone: 'Europe/Zagreb' })} (Zagreb). Nakon tog roka pristup je zatvoren.`
          : 'Poveznica još nije uključena.'}
      </p>
      <label className="mt-3 block text-xs text-slate-600" htmlFor="vr-public-link">Adresa za klijenta</label>
      <input id="vr-public-link" readOnly value={url} className="mt-1 w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900" />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={renew} className="rounded bg-plum px-3 py-2 text-sm text-white disabled:opacity-50">
          {busy ? 'Spremam…' : expiresAt ? 'Obnovi na mjesec dana' : 'Omogući na mjesec dana'}
        </button>
        <button type="button" disabled={busy || !expiresAt || isExpired} onClick={copy} className="rounded border border-slate-300 px-3 py-2 text-sm text-slate-700 disabled:opacity-50">Kopiraj poveznicu</button>
      </div>
      {message && <p role="status" className="mt-2 text-sm text-slate-700">{message}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </section>
  )
}
