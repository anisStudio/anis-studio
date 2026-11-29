import { useEffect, useState } from 'react'
import { fetchLrcInquiryPhotos, type LrcInquiryPhoto } from '../lib/lrcInquiryPhotos'

export default function LrcInquiryPhotos({ inquiryId }: { inquiryId: string }) {
  const [photos, setPhotos] = useState<LrcInquiryPhoto[] | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  // Refresh short-lived private links while this row remains open.
  useEffect(() => {
    if (!photos?.length) return
    const timer = window.setTimeout(() => setPhotos(null), 240000)
    return () => window.clearTimeout(timer)
  }, [photos])
  async function load() {
    setLoading(true); setError('')
    try { setPhotos(await fetchLrcInquiryPhotos(inquiryId)) }
    catch (e) { setError(e instanceof Error ? e.message : 'Fotografije nisu učitane.') }
    finally { setLoading(false) }
  }
  return <div className="mt-3">
    <button type="button" onClick={load} disabled={loading} className="text-xs text-violet-700 underline disabled:opacity-50">
      {loading ? 'Učitavam fotografije…' : photos === null ? 'Prikaži fotografije' : 'Osvježi fotografije'}
    </button>
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    {photos?.length === 0 && <p className="text-xs text-slate-500">Bez priloženih fotografija.</p>}
    <div className="mt-2 flex flex-wrap gap-2">{photos?.map(photo => <a key={photo.id} href={photo.url} target="_blank" rel="noopener noreferrer" title={photo.original_name}>
      <img src={photo.url} alt={photo.original_name} className="h-20 w-20 rounded-lg border object-cover" />
      <span className="block max-w-20 truncate text-xs">{photo.original_name}</span>
    </a>)}</div>
  </div>
}
