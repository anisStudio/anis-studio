import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { LrcFramedPhoto } from '../components/LrcFramedPhoto'
import {
  createPortfolioItem,
  fetchAdminPortfolioItems,
  updatePortfolioItem,
  type PortfolioItem,
} from '../lib/portfolio'
import {
  encodeHomepageGalleryTags,
  findLrcPortfolioForCoverBox,
  lrcHomepageCoverBoxes,
  orderSelectedSrcs,
  photosForSrcs,
  selectionFromPortfolioItems,
  selectionsEqual,
  stripHomepageGalleryTags,
  type LrcHomepageCoverBox,
  type LrcHomepageCoverSelection,
} from '../lib/lrcHomepageCovers'

export default function AdminLrcHomepageImagesPage() {
  const boxes = useMemo(() => lrcHomepageCoverBoxes(), [])
  const [items, setItems] = useState<PortfolioItem[]>([])
  const [selection, setSelection] = useState<LrcHomepageCoverSelection>(() =>
    selectionFromPortfolioItems([])
  )
  const [baseline, setBaseline] = useState<LrcHomepageCoverSelection>(() =>
    selectionFromPortfolioItems([])
  )
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const dirty = !selectionsEqual(selection, baseline, boxes)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const rows = await fetchAdminPortfolioItems()
      setItems(rows)
      const next = selectionFromPortfolioItems(rows, boxes)
      setSelection(next)
      setBaseline(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Učitavanje nije uspjelo.')
    } finally {
      setLoading(false)
    }
  }, [boxes])

  useEffect(() => {
    void load()
  }, [load])

  function togglePhoto(box: LrcHomepageCoverBox, src: string) {
    setSelection((prev) => {
      const current = prev[box.code] ?? []
      const next = current.includes(src)
        ? current.filter((s) => s !== src)
        : [...current, src]
      return {
        ...prev,
        [box.code]: orderSelectedSrcs(box, next),
      }
    })
  }

  async function handleSave() {
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      for (const box of boxes) {
        const chosenSrcs = orderSelectedSrcs(box, selection[box.code] ?? [])
        const photos = photosForSrcs(box, chosenSrcs)
        const existing = findLrcPortfolioForCoverBox(items, box)

        if (photos.length === 0) {
          if (existing?.is_homepage_featured) {
            await updatePortfolioItem(existing.id, {
              is_homepage_featured: false,
              homepage_order: 0,
              tags: stripHomepageGalleryTags(existing.tags),
            })
          }
          continue
        }

        const primary = photos[0]
        const otherTags = stripHomepageGalleryTags(existing?.tags ?? [])
        const payload = {
          title: box.titleHr,
          title_en: box.titleEn,
          category: 'lrc' as const,
          image_url: primary.src,
          image_alt: primary.alt.hr,
          image_alt_en: primary.alt.en,
          tags: [...otherTags, ...encodeHomepageGalleryTags(chosenSrcs)],
          is_visible: true,
          is_homepage_featured: true,
          homepage_set: 'default' as const,
          homepage_order: box.homepageOrder,
          badge_type: 'made_to_order' as const,
          project_link: '/lrc/upit',
        }

        if (existing) {
          await updatePortfolioItem(existing.id, payload)
        } else {
          await createPortfolioItem({
            ...payload,
            display_order: box.homepageOrder * 10,
          })
        }
      }

      toast.success('Odabir za naslovnicu spremljen.')
      await load()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Spremanje nije uspjelo.'
      setError(message)
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-slate-900">Slike za naslovnicu</h1>
        <p className="text-sm text-slate-600">
          Označi jednu ili više fotografija po kutiji za LRC red u Odabranim radovima. Svaka kvačica
          je neovisna; bez označenih slika kartica se skriva s naslovnice.
        </p>
        <p className="text-xs text-slate-500">
          Božićni izbor i aktivacija ostaju na{' '}
          <Link to="/admin/portfolio" className="font-medium text-violet-700 hover:underline">
            Portfoliju
          </Link>
          .
        </p>
      </header>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          {error}
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-slate-500">Učitavanje…</p>
      ) : (
        <div className="space-y-8">
          {boxes.map((box) => (
            <CoverBoxGallery
              key={box.code}
              box={box}
              selectedSrcs={selection[box.code] ?? []}
              onToggle={(src) => togglePhoto(box, src)}
            />
          ))}
        </div>
      )}

      <div className="sticky bottom-0 z-10 -mx-4 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <button
          type="button"
          disabled={saving || loading || !dirty}
          onClick={() => void handleSave()}
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-violet-700 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? 'Spremam…' : 'Spremi promjene'}
        </button>
      </div>
    </div>
  )
}

function CoverBoxGallery({
  box,
  selectedSrcs,
  onToggle,
}: {
  box: LrcHomepageCoverBox
  selectedSrcs: string[]
  onToggle: (src: string) => void
}) {
  const selected = new Set(selectedSrcs)
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 className="text-base font-semibold text-slate-900 sm:text-lg">{box.titleHr}</h2>
      <p className="mt-0.5 font-mono text-[11px] text-slate-400">{box.code}</p>

      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {box.photos.map((photo) => {
          const checked = selected.has(photo.src)
          const inputId = `${box.code}-${photo.src}`
          return (
            <li key={photo.src}>
              <label
                htmlFor={inputId}
                className={`flex cursor-pointer flex-col overflow-hidden rounded-lg border transition ${
                  checked
                    ? 'border-violet-500 ring-2 ring-violet-200'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <LrcFramedPhoto
                  src={photo.src}
                  alt={photo.alt.hr}
                  frame={photo.frame}
                  className="relative aspect-[4/3]"
                />
                <span className="flex items-center gap-2 px-2.5 py-2">
                  <input
                    id={inputId}
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggle(photo.src)}
                    className="h-4 w-4 rounded border-slate-300 text-violet-700 focus:ring-violet-500"
                  />
                  <span className="text-xs font-medium text-slate-700">
                    {checked ? 'Na naslovnici' : 'Odaberi'}
                  </span>
                </span>
              </label>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
