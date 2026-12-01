import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAdminAuth } from '../providers/AdminAuthProvider'

type Factor = { id: string; friendly_name?: string; status: string }
/** Sensitive enrollment data stays in component memory; never logged or persisted. */
export function AdminMfaPanel({
  challengeOnly = false,
}: {
  challengeOnly?: boolean
}) {
  const { refreshAuthorization, logout } = useAdminAuth()
  const [factors, setFactors] = useState<Factor[]>([])
  const [factorId, setFactorId] = useState('')
  const [managedFactorId, setManagedFactorId] = useState('')
  const [qr, setQr] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(false)
  const [message, setMessage] = useState('')
  const [confirmRemoval, setConfirmRemoval] = useState(false)

  const load = useCallback(async () => {
    if (!supabase) return
    try {
      const { data, error } = await supabase.auth.mfa.listFactors()
      if (error) {
        setMessage('Provjera faktora nije uspjela. Pokušajte ponovo.')
        return
      }
      const totp = data.all.filter((f) => f.factor_type === 'totp')
      setFactors(totp)
      setReady(true)
      setFactorId((current) =>
        data.totp.some((f) => f.id === current)
          ? current
          : data.totp[0]?.id || '',
      )
      setManagedFactorId((current) =>
        totp.some((f) => f.id === current)
          ? current
          : data.totp[0]?.id || totp[0]?.id || '',
      )
    } catch {
      setMessage('Veza nije dostupna. Ponovite provjeru faktora.')
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function enroll() {
    if (!supabase || busy) return
    setBusy(true)
    setMessage('')
    try {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Ani Studio ' + new Date().toISOString().slice(0, 19),
      })
      if (error) {
        setMessage('Dodavanje autentifikatora nije uspjelo. Pokušajte ponovo.')
        return
      }
      setFactorId(data.id)
      setManagedFactorId(data.id)
      setConfirmRemoval(false)
      setQr(data.totp.qr_code)
      setCode('')
    } catch {
      setMessage('Veza nije dostupna. Pokušajte ponovo.')
    } finally {
      setBusy(false)
    }
  }
  async function verify(e: React.FormEvent) {
    e.preventDefault()
    if (!supabase || busy || !factorId || !/^\d{6}$/.test(code)) return
    setBusy(true)
    setMessage('')
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId,
        code,
      })
      setCode('')
      if (error) {
        setMessage('Kod nije prihvaćen. Unesite novi kod iz autentifikatora.')
        return
      }
      setQr('')
      setMessage('Autentifikator je potvrđen. Provjeravam pristup...')
      await load()
      await refreshAuthorization()
    } catch {
      setMessage('Veza nije dostupna. Pokušajte ponovo.')
    } finally {
      setBusy(false)
    }
  }
  async function remove() {
    if (!supabase || busy || !confirmRemoval || !managedFactorId) return
    setBusy(true)
    setMessage('')
    try {
      const { error } = await supabase.auth.mfa.unenroll({
        factorId: managedFactorId,
      })
      if (error) {
        setMessage(
          'Uklanjanje nije uspjelo. Potvrdite prijavu kodom pa pokušajte ponovo.',
        )
        return
      }
      setQr('')
      setCode('')
      setFactorId('')
      setManagedFactorId('')
      setConfirmRemoval(false)
      await supabase.auth.refreshSession()
      await load()
      await refreshAuthorization()
      setMessage('Odabrani autentifikator je uklonjen.')
    } catch {
      setMessage('Veza nije dostupna. Pokušajte ponovo.')
    } finally {
      setBusy(false)
    }
  }
  const verified = factors.filter((f) => f.status === 'verified')
  return (
    <section
      className="admin-scope mx-auto my-6 max-w-xl rounded-xl bg-white p-6 text-slate-900 shadow-sm"
      aria-label="Autentifikator"
    >
      <h2 className="text-lg font-semibold">
        {challengeOnly ? 'Potvrdite prijavu' : 'Dodatna zaštita prijave (TOTP)'}
      </h2>
      <p className="my-3 text-sm">
        {challengeOnly
          ? 'Unesite kod iz svog autentifikatora za nastavak u administraciju.'
          : 'Dodavanje je dobrovoljno. Nakon potvrde autentifikatora svaka nova prijava tražit će i njegov kod. Prije potvrde sigurno spremite oporavak autentifikatora.'}
      </p>
      {!ready && (
        <button type="button" onClick={() => void load()}>
          Ponovi provjeru faktora
        </button>
      )}
      {!challengeOnly && ready && !qr && (
        <>
          <p className="my-2 text-sm">
            Potvrđenih autentifikatora: {verified.length}
          </p>
          <button
            type="button"
            className="rounded bg-slate-800 px-4 py-2 text-white"
            disabled={busy}
            onClick={() => void enroll()}
          >
            Dodaj autentifikator
          </button>
        </>
      )}
      {qr && (
        <div className="my-4">
          <p>
            Skenirajte QR svojim autentifikatorom. QR i kod nemojte slati u
            chat.
          </p>
          <img
            src={qr}
            alt="Privatni QR za vaš autentifikator"
            className="h-56 w-56"
          />
        </div>
      )}
      {(qr || verified.length > 0) && (
        <form className="my-4 space-y-3" onSubmit={verify}>
          {!qr && (
            <label className="block">
              Autentifikator
              <select
                aria-label="Autentifikator"
                className="ml-2 border p-2"
                value={factorId}
                onChange={(e) => setFactorId(e.target.value)}
              >
                {verified.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.friendly_name || 'Autentifikator'}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="block">
            Kod iz autentifikatora
            <input
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              className="ml-2 w-32 border p-2"
            />
          </label>
          <button
            type="submit"
            disabled={busy || code.length !== 6}
            className="rounded bg-slate-800 px-4 py-2 text-white"
          >
            Potvrdi kod
          </button>
        </form>
      )}
      {!challengeOnly &&
        ready &&
        (managedFactorId || factors.some((f) => f.status !== 'verified')) && (
          <div className="my-4 space-y-2">
            {!qr && factors.length > 0 && (
              <label className="block">
                Autentifikator za uklanjanje
                <select
                  aria-label="Autentifikator za uklanjanje"
                  value={managedFactorId}
                  onChange={(e) => {
                    setManagedFactorId(e.target.value)
                    setConfirmRemoval(false)
                  }}
                >
                  {factors.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.friendly_name || 'Autentifikator'} (
                      {f.status === 'verified' ? 'potvrđen' : 'nepotvrđen'})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="block text-sm">
              <input
                type="checkbox"
                checked={confirmRemoval}
                onChange={(e) => setConfirmRemoval(e.target.checked)}
              />{' '}
              Želim ukloniti odabrani autentifikator. Uklanjanjem posljednjeg
              potvrđenog faktora gubim dodatnu zaštitu prijave.
            </label>
            <button
              type="button"
              disabled={busy || !confirmRemoval || !managedFactorId}
              onClick={() => void remove()}
            >
              Ukloni odabrani autentifikator
            </button>
          </div>
        )}
      {message && (
        <p role="status" className="my-3 text-sm">
          {message}
        </p>
      )}
      {challengeOnly && (
        <>
          <p className="my-3 text-sm">
            Ako ste izgubili uređaj, koristite sigurnosnu kopiju autentifikatora
            ili zatražite provjeru identiteta od vlasnika Supabase projekta.
            Reset lozinke ne uklanja MFA.
          </p>
          <button type="button" onClick={() => void logout()}>
            Odjavi se
          </button>
        </>
      )}
    </section>
  )
}
