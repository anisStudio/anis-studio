import React, { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { TableSkeleton } from '../components/Skeleton'
import { HOMEPAGE_TARGETS, countFeaturedByCategory } from '../lib/homepagePortfolio'
import {
  applyAdminHomepageAdjacentOrder,
  applyAdminPortfolioAdjacentOrder,
  createPortfolioItem,
  deletePortfolioImage,
  deletePortfolioItem,
  featuredPeersForHomepageReorder,
  fetchAdminPortfolioItems,
  updatePortfolioItem,
  uploadPortfolioImage,
  type PortfolioBadgeType,
  type PortfolioCategory,
  type PortfolioHomepageSet,
  type PortfolioItem,
  type PortfolioItemInput,
} from '../lib/portfolio'
import { useSettings } from '../hooks/useSettings'

const CATEGORY_OPTIONS: { value: PortfolioCategory; label: string }[] = [
  { value: 'lrc', label: 'LRC' },
  { value: 'interiors', label: 'Interiors' },
  { value: 'web-atelier', label: 'Web atelier' },
]

const ACCEPT_IMAGES = 'image/jpeg,image/png,image/webp'

function emptyForm(category: PortfolioCategory = 'interiors'): PortfolioFormDraft {
  return {
    title: '',
    title_en: '',
    description: '',
    description_en: '',
    category,
    tagsCsv: '',
    image_alt: '',
    image_alt_en: '',
    display_order: 0,
    is_visible: true,
    project_link: '',
    client_name: '',
    year_completed_input: '',
    is_homepage_featured: false,
    homepage_order: 0,
    badge_type: 'none',
    homepage_set: 'default',
  }
}

const BADGE_OPTIONS: { value: PortfolioBadgeType; label: string }[] = [
  { value: 'none', label: 'Bez oznake' },
  { value: 'made_to_order', label: 'Izrada po narudžbi → /lrc/upit' },
  { value: 'demo', label: 'Demo stranica' },
]

const HOMEPAGE_SET_OPTIONS: { value: PortfolioHomepageSet; label: string }[] = [
  { value: 'default', label: 'Redovni izbor' },
  { value: 'christmas', label: 'Božićni set (LRC)' },
]

interface PortfolioFormDraft {
  title: string
  title_en: string
  description: string
  description_en: string
  category: PortfolioCategory
  tagsCsv: string
  image_alt: string
  image_alt_en: string
  display_order: number
  is_visible: boolean
  project_link: string
  client_name: string
  year_completed_input: string
  is_homepage_featured: boolean
  homepage_order: number
  badge_type: PortfolioBadgeType
  homepage_set: PortfolioHomepageSet
}

function itemToForm(item: PortfolioItem): PortfolioFormDraft {
  return {
    title: item.title,
    title_en: item.title_en ?? '',
    description: item.description ?? '',
    description_en: item.description_en ?? '',
    category: item.category,
    tagsCsv: item.tags.join(', '),
    image_alt: item.image_alt ?? '',
    image_alt_en: item.image_alt_en ?? '',
    display_order: item.display_order,
    is_visible: item.is_visible,
    project_link: item.project_link ?? '',
    client_name: item.client_name ?? '',
    year_completed_input:
      item.year_completed != null && Number.isFinite(item.year_completed)
        ? String(item.year_completed)
        : '',
    is_homepage_featured: item.is_homepage_featured,
    homepage_order: item.homepage_order,
    badge_type: item.badge_type,
    homepage_set: item.homepage_set,
  }
}

function parseTags(csv: string): string[] {
  return csv
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
}

function parseYear(s: string): number | null {
  const t = s.trim()
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

export default function AdminPortfolioPage() {
  const { settings, updateSettings } = useSettings()
  const [items, setItems] = useState<PortfolioItem[]>([])
  const [isLoadingList, setIsLoadingList] = useState(true)
  const [listError, setListError] = useState<string | null>(null)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<PortfolioFormDraft>(() => emptyForm())

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [blobPreviewUrl, setBlobPreviewUrl] = useState<string | null>(null)
  const [persistedImageUrl, setPersistedImageUrl] = useState<string | null>(null)

  const [formError, setFormError] = useState<string | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [storageCleanupWarning, setStorageCleanupWarning] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [reorderingId, setReorderingId] = useState<string | null>(null)
  const [homepageReorderingId, setHomepageReorderingId] = useState<string | null>(null)
  const [christmasToggleBusy, setChristmasToggleBusy] = useState(false)

  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => {
      if (b.display_order !== a.display_order) {
        return b.display_order - a.display_order
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })
  }, [items])

  useEffect(() => {
    if (!selectedFile) {
      setBlobPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(selectedFile)
    setBlobPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [selectedFile])

  const loadItems = useCallback(async () => {
    setIsLoadingList(true)
    setListError(null)
    try {
      const data = await fetchAdminPortfolioItems()
      setItems(data)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Neočekivana greška pri dohvatu liste.'
      setListError(msg)
    } finally {
      setIsLoadingList(false)
    }
  }, [])

  useEffect(() => {
    void loadItems()
  }, [loadItems])

  const previewUrl = useMemo(
    () => blobPreviewUrl ?? persistedImageUrl,
    [blobPreviewUrl, persistedImageUrl]
  )

  const resetFormToNew = useCallback(() => {
    setEditingId(null)
    setForm(emptyForm())
    setSelectedFile(null)
    setPersistedImageUrl(null)
    setFormError(null)
    setUploadError(null)
    setStorageCleanupWarning(null)
  }, [])

  const fillFormFromItem = useCallback((item: PortfolioItem) => {
    setEditingId(item.id)
    setForm(itemToForm(item))
    setSelectedFile(null)
    setPersistedImageUrl(item.image_url)
    setFormError(null)
    setUploadError(null)
    setStorageCleanupWarning(null)
  }, [])

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null)
    const file = e.target.files?.[0] ?? null
    e.target.value = ''
    if (!file) {
      setSelectedFile(null)
      return
    }

    const mime = (file.type || '').toLowerCase()
    const ok = mime === 'image/jpeg' || mime === 'image/png' || mime === 'image/webp'
    if (!ok) {
      setUploadError('Dopušteni formati su JPEG, PNG i WebP.')
      setSelectedFile(null)
      return
    }

    setSelectedFile(file)
  }

  const buildPayloadBase = (): PortfolioItemInput => {
    const tags = parseTags(form.tagsCsv)
    const year = parseYear(form.year_completed_input)

    const project_link_trim = form.project_link.trim()

    return {
      description: form.description.trim() || null,
      description_en: form.description_en.trim() || null,
      category: form.category,
      tags,
      image_alt: form.image_alt.trim() || null,
      image_alt_en: form.image_alt_en.trim() || null,
      display_order: Number.isFinite(form.display_order) ? form.display_order : 0,
      is_visible: form.is_visible,
      project_link: project_link_trim || null,
      client_name: form.client_name.trim() || null,
      year_completed: year,
      is_homepage_featured: form.is_homepage_featured,
      homepage_order: Number.isFinite(form.homepage_order) ? form.homepage_order : 0,
      badge_type: form.badge_type,
      homepage_set: form.homepage_set,
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    setUploadError(null)
    setStorageCleanupWarning(null)

    const titleTrim = form.title.trim()
    if (!titleTrim) {
      setFormError('Naslov je obavezan.')
      return
    }

    setIsSaving(true)

    try {
      const existing =
        editingId != null ? items.find((x) => x.id === editingId) : undefined

      const previousStoragePathRaw =
        editingId != null && selectedFile ? existing?.image_path : undefined
      const previousStoragePath =
        typeof previousStoragePathRaw === 'string' && previousStoragePathRaw.trim() !== ''
          ? previousStoragePathRaw.trim()
          : null

      let image_url: string | null = existing?.image_url ?? persistedImageUrl
      let image_path: string | null = existing?.image_path ?? null

      if (selectedFile) {
        try {
          const up = await uploadPortfolioImage(selectedFile, form.category)
          image_url = up.publicUrl
          image_path = up.path
        } catch (upErr) {
          const um = upErr instanceof Error ? upErr.message : 'Upload nije uspio.'
          setUploadError(um)
          return
        }
      }

      const base = buildPayloadBase()

      if (editingId != null) {
        const updated = await updatePortfolioItem(editingId, {
          title: titleTrim,
          title_en: form.title_en.trim() || null,
          ...base,
          image_url,
          image_path,
        })
        setItems((prev) => prev.map((x) => (x.id === updated.id ? updated : x)))
        fillFormFromItem(updated)

        if (
          previousStoragePath &&
          image_path &&
          previousStoragePath !== image_path
        ) {
          try {
            await deletePortfolioImage(previousStoragePath)
          } catch (cleanErr) {
            const cm =
              cleanErr instanceof Error
                ? cleanErr.message
                : 'Brisanje stare slike iz spremišta nije uspjelo.'
            console.warn(
              '[portfolio admin] Zamjena slike je u bazi spremljena, ali stara Storage datoteka nije uklonjena.',
              { previousPath: previousStoragePath, newPath: image_path, detail: cm }
            )
            setStorageCleanupWarning(
              `Stavka je spremljena u bazu, ali čišćenje stare slike možda nije uspjelo. Stara putanja (pokušaj brisanja): ${previousStoragePath}. ${cm}`
            )
          }
        }
      } else {
        const created = await createPortfolioItem({
          title: titleTrim,
          title_en: form.title_en.trim() || null,
          category: form.category,
          ...base,
          image_url,
          image_path,
        })
        setItems((prev) => [created, ...prev])
        resetFormToNew()
      }

      setSelectedFile(null)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Greška pri spremanju.'
      setFormError(msg)
    } finally {
      setIsSaving(false)
    }
  }

  const handleHomepageReorder = async (row: PortfolioItem, direction: 'up' | 'down') => {
    if (!row.is_homepage_featured) return
    const peers = featuredPeersForHomepageReorder(items, row)
    const index = peers.findIndex((x) => x.id === row.id)
    if (index < 0) return
    if (direction === 'up' && index === 0) return
    if (direction === 'down' && index === peers.length - 1) return

    setHomepageReorderingId(row.id)
    try {
      await applyAdminHomepageAdjacentOrder(peers, index, direction)
      await loadItems()
      toast.success(
        direction === 'up'
          ? 'Red naslovnice pomaknut gore.'
          : 'Red naslovnice pomaknut dolje.'
      )
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Promjena reda naslovnice nije uspjela.'
      toast.error(msg)
      try {
        await loadItems()
      } catch {
        /* ignore */
      }
    } finally {
      setHomepageReorderingId(null)
    }
  }

  const handleChristmasToggle = async (active: boolean) => {
    setChristmasToggleBusy(true)
    try {
      const result = await updateSettings(
        { lrc_homepage_christmas_active: active },
        { reportError: true }
      )
      if (result.success) {
        toast.success(active ? 'Božićni LRC set aktiviran.' : 'Vraćen redovni LRC izbor.')
      } else {
        toast.error(result.error ?? 'Postavka nije spremljena.')
      }
    } finally {
      setChristmasToggleBusy(false)
    }
  }

  const featuredCounts = useMemo(
    () => ({
      lrc: countFeaturedByCategory(items, 'lrc'),
      interiors: countFeaturedByCategory(items, 'interiors'),
      webAtelier: countFeaturedByCategory(items, 'web-atelier'),
    }),
    [items]
  )

  const christmasActive = settings?.lrc_homepage_christmas_active === true

  const handleReorder = async (row: PortfolioItem, direction: 'up' | 'down') => {
    const index = sortedItems.findIndex((x) => x.id === row.id)
    if (index < 0) return
    if (direction === 'up' && index === 0) return
    if (direction === 'down' && index === sortedItems.length - 1) return

    setReorderingId(row.id)
    try {
      await applyAdminPortfolioAdjacentOrder(sortedItems, index, direction)
      await loadItems()
      toast.success(
        direction === 'up'
          ? 'Portfolio stavka je pomaknuta gore.'
          : 'Portfolio stavka je pomaknuta dolje.'
      )
    } catch (e) {
      const msg =
        e instanceof Error ? e.message : 'Promjena redoslijeda nije uspjela.'
      toast.error(msg)
      try {
        await loadItems()
      } catch {
        /* keep existing list if refresh fails */
      }
    } finally {
      setReorderingId(null)
    }
  }

  const handleDelete = async (item: PortfolioItem) => {
    const ok = window.confirm(
      `Obrisati stavku "${item.title}"? Ovo se ne može poništiti.`
    )
    if (!ok) return

    const storagePathToRemove =
      typeof item.image_path === 'string' && item.image_path.trim() !== ''
        ? item.image_path.trim()
        : null

    setDeletingId(item.id)
    setFormError(null)
    setStorageCleanupWarning(null)
    try {
      await deletePortfolioItem(item.id)
      setItems((prev) => prev.filter((x) => x.id !== item.id))
      if (editingId === item.id) {
        resetFormToNew()
      }
      if (storagePathToRemove) {
        try {
          await deletePortfolioImage(storagePathToRemove)
        } catch (cleanErr) {
          const attemptedPath = storagePathToRemove
          const cm =
            cleanErr instanceof Error
              ? cleanErr.message
              : 'Brisanje slike iz spremišta nije uspjelo.'
          console.warn(
            '[portfolio admin] Stavka obrisana u bazi, ali čišćenje Storage nije uspjelo.',
            { attemptedPath, detail: cm }
          )
          setStorageCleanupWarning(
            `Stavka je uklonjena iz liste, ali slika možda još je u Storage. Pokušana putanja u bucketu: ${attemptedPath}. ${cm}`
          )
        }
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Brisanje nije uspjelo.'
      setFormError(msg)
    } finally {
      setDeletingId(null)
    }
  }

  const inputClass =
    'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500'

  const labelClass = 'block text-sm font-medium text-slate-700'

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-6xl space-y-8">
        <header className="border-b border-slate-200 pb-4">
          <h1 className="text-2xl font-semibold text-slate-900">Portfolio</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Upravljanje portfolio stavkama i slikama za javni prikaz. Unesi hrvatski sadržaj kao glavni tekst. Engleska polja su opcionalna — ako nisu popunjena, javni EN prikaz koristi hrvatski tekst kao fallback. Stvori novu stavku, uređuj postojeće ili obriši unos; promjene se odnose samo na admin i bazu podataka prema pravima pristupa.
          </p>
        </header>

        {listError && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
            {listError}
          </div>
        )}

        {storageCleanupWarning && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            {storageCleanupWarning}
          </div>
        )}

        {formError && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
            {formError}
          </div>
        )}

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Naslovnica — Odabrani radovi</h2>
          <p className="mt-1 text-sm text-slate-600">
            Cilj: LRC {featuredCounts.lrc}/{HOMEPAGE_TARGETS.lrc}, Interijeri{' '}
            {featuredCounts.interiors}/{HOMEPAGE_TARGETS.interiors}, Web Atelier{' '}
            {featuredCounts.webAtelier}/{HOMEPAGE_TARGETS.webAtelier} istaknutih stavki.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={christmasToggleBusy || christmasActive}
              onClick={() => void handleChristmasToggle(true)}
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-900 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Aktiviraj Božić
            </button>
            <button
              type="button"
              disabled={christmasToggleBusy || !christmasActive}
              onClick={() => void handleChristmasToggle(false)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Vrati redovni izbor
            </button>
            <span className="self-center text-sm text-slate-600">
              LRC Božić: {christmasActive ? 'aktivno' : 'neaktivno'}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Božić utječe samo na red LRC na naslovnici. Stavke označite setom „Božićni set“ i istaknite
            na naslovnici.
          </p>
        </section>

        <div className="grid gap-8 lg:grid-cols-[1fr,minmax(320px,400px)]">
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-slate-900">Stavke</h2>

            {isLoadingList && <TableSkeleton rows={6} />}

            {!isLoadingList && !listError && items.length === 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
                Još nema portfolio stavki. Koristi obrazac desno ili ispod za dodavanje prve stavke.
              </div>
            )}

            {!isLoadingList && !listError && items.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Redosljed
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Naslov
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Kategorija
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Naslovnica
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Vidljivo
                      </th>
                      <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Akcije
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sortedItems.map((row, rowIndex) => {
                      const isActive = editingId === row.id
                      const isFirst = rowIndex === 0
                      const isLast = rowIndex === sortedItems.length - 1
                      const reorderBusy = reorderingId === row.id
                      const homepagePeers = row.is_homepage_featured
                        ? featuredPeersForHomepageReorder(items, row)
                        : []
                      const homepageIndex = homepagePeers.findIndex((x) => x.id === row.id)
                      const homepageFirst = homepageIndex <= 0
                      const homepageLast =
                        homepageIndex < 0 || homepageIndex >= homepagePeers.length - 1
                      const homepageBusy = homepageReorderingId === row.id
                      return (
                        <tr
                          key={row.id}
                          className={isActive ? 'bg-violet-50/70' : 'hover:bg-slate-50'}
                        >
                          <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                            <div className="flex items-center gap-1.5">
                              <span className="tabular-nums">{row.display_order}</span>
                              <span className="inline-flex shrink-0 flex-col gap-0.5">
                                <button
                                  type="button"
                                  className="flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-30"
                                  title="Gore"
                                  aria-label="Pomakni gore"
                                  disabled={
                                    isFirst || isSaving || reorderBusy || deletingId != null
                                  }
                                  onClick={() => void handleReorder(row, 'up')}
                                >
                                  <span className="text-xs leading-none" aria-hidden>
                                    ↑
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-30"
                                  title="Dolje"
                                  aria-label="Pomakni dolje"
                                  disabled={
                                    isLast || isSaving || reorderBusy || deletingId != null
                                  }
                                  onClick={() => void handleReorder(row, 'down')}
                                >
                                  <span className="text-xs leading-none" aria-hidden>
                                    ↓
                                  </span>
                                </button>
                              </span>
                            </div>
                          </td>
                          <td className="max-w-xs px-3 py-2 font-medium text-slate-900">
                            {row.title}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                            {row.category}
                          </td>
                          <td className="px-3 py-2 text-slate-700">
                            {row.is_homepage_featured ? (
                              <div className="flex flex-col gap-1">
                                <span className="text-xs font-semibold text-violet-800">
                                  Istaknuto
                                  {row.homepage_set === 'christmas' ? ' · Božić' : ''}
                                  {row.badge_type !== 'none' ? ` · ${row.badge_type}` : ''}
                                </span>
                                <div className="flex items-center gap-1">
                                  <span className="tabular-nums text-xs">{row.homepage_order}</span>
                                  <span className="inline-flex shrink-0 flex-col gap-0.5">
                                    <button
                                      type="button"
                                      className="flex h-5 w-5 items-center justify-center rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-30"
                                      title="Naslovnica gore"
                                      aria-label="Pomakni na naslovnici gore"
                                      disabled={
                                        homepageFirst ||
                                        isSaving ||
                                        homepageBusy ||
                                        deletingId != null
                                      }
                                      onClick={() => void handleHomepageReorder(row, 'up')}
                                    >
                                      <span className="text-[10px] leading-none" aria-hidden>
                                        ↑
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      className="flex h-5 w-5 items-center justify-center rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-30"
                                      title="Naslovnica dolje"
                                      aria-label="Pomakni na naslovnici dolje"
                                      disabled={
                                        homepageLast ||
                                        isSaving ||
                                        homepageBusy ||
                                        deletingId != null
                                      }
                                      onClick={() => void handleHomepageReorder(row, 'down')}
                                    >
                                      <span className="text-[10px] leading-none" aria-hidden>
                                        ↓
                                      </span>
                                    </button>
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                            {row.is_visible ? 'Da' : 'Ne'}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right">
                            <button
                              type="button"
                              className="mr-2 text-violet-700 hover:underline disabled:opacity-50"
                              onClick={() => fillFormFromItem(row)}
                              disabled={isSaving || reorderBusy}
                            >
                              Uredi
                            </button>
                            <button
                              type="button"
                              className="text-red-700 hover:underline disabled:opacity-50"
                              onClick={() => void handleDelete(row)}
                              disabled={
                                deletingId === row.id || isSaving || reorderBusy
                              }
                            >
                              {deletingId === row.id ? 'Brišem…' : 'Obriši'}
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-start justify-between gap-2">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingId ? 'Uredi stavku' : 'Nova stavka'}
              </h2>
              {(editingId != null || form.title.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => resetFormToNew()}
                  className="shrink-0 text-sm font-medium text-slate-600 hover:text-violet-700"
                  disabled={isSaving}
                >
                  Očisti obrazac
                </button>
              )}
            </div>

            <form className="space-y-4" onSubmit={handleSubmit}>
              <div>
                <label className={labelClass} htmlFor="pf-title">
                  Naslov (HR) <span className="text-red-600">*</span>
                </label>
                <input
                  id="pf-title"
                  className={inputClass}
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  disabled={isSaving}
                  required
                />
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  <strong className="font-medium text-slate-600">Naslov:</strong> neka jasno kaže što je
                  na prikazu (prostor, namjena ili varijanta).
                </p>
              </div>

              <div>
                <label className={labelClass} htmlFor="pf-title-en">
                  Naslov (EN) <span className="text-slate-400 font-normal text-xs">— opcionalno</span>
                </label>
                <input
                  id="pf-title-en"
                  className={inputClass}
                  value={form.title_en}
                  onChange={(e) => setForm((f) => ({ ...f, title_en: e.target.value }))}
                  disabled={isSaving}
                  placeholder="English title"
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="pf-desc">
                  Opis (HR)
                </label>
                <textarea
                  id="pf-desc"
                  rows={3}
                  className={`${inputClass} resize-y min-h-[4.5rem]`}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  disabled={isSaving}
                />
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  <strong className="font-medium text-slate-600">Opis:</strong> u jednoj ili dvije
                  rečenice — što je cilj prikaza, koji dio prostora ili što se uspoređuje.
                </p>
              </div>

              <div>
                <label className={labelClass} htmlFor="pf-desc-en">
                  Opis (EN) <span className="text-slate-400 font-normal text-xs">— opcionalno</span>
                </label>
                <textarea
                  id="pf-desc-en"
                  rows={3}
                  className={`${inputClass} resize-y min-h-[4.5rem]`}
                  value={form.description_en}
                  onChange={(e) => setForm((f) => ({ ...f, description_en: e.target.value }))}
                  disabled={isSaving}
                  placeholder="English description"
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="pf-category">
                  Kategorija <span className="text-red-600">*</span>
                </label>
                <select
                  id="pf-category"
                  className={inputClass}
                  value={form.category}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      category: e.target.value as PortfolioCategory,
                    }))
                  }
                  disabled={isSaving}
                  required
                >
                  {CATEGORY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass} htmlFor="pf-tags">
                  Oznake (odvojene zarezom)
                </label>
                <input
                  id="pf-tags"
                  className={inputClass}
                  value={form.tagsCsv}
                  onChange={(e) => setForm((f) => ({ ...f, tagsCsv: e.target.value }))}
                  placeholder="vizualni identitet, web"
                  disabled={isSaving}
                />
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  <strong className="font-medium text-slate-600">Oznake:</strong> npr. kuhinja, dnevni
                  boravak, hodnik, fotorealistični prikaz, varijante, raspored — odvojene zarezom.
                </p>
              </div>

              <div>
                <label className={labelClass} htmlFor="pf-file">
                  Slika (JPEG, PNG, WebP; do 10 MB)
                </label>
                <input
                  id="pf-file"
                  type="file"
                  accept={ACCEPT_IMAGES}
                  className="mt-1 block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-violet-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-violet-800 hover:file:bg-violet-100"
                  onChange={handleFileChange}
                  disabled={isSaving}
                />
                {uploadError && (
                  <p className="mt-2 text-sm font-medium text-red-700">{uploadError}</p>
                )}
                {previewUrl && (
                  <div className="mt-3">
                    <p className="mb-1 text-xs font-medium text-slate-500">Pregled</p>
                    <img
                      src={previewUrl}
                      alt=""
                      className="max-h-40 max-w-full rounded-lg border border-slate-200 object-contain"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className={labelClass} htmlFor="pf-alt">
                  Alt tekst slike (HR)
                </label>
                <input
                  id="pf-alt"
                  className={inputClass}
                  value={form.image_alt}
                  onChange={(e) => setForm((f) => ({ ...f, image_alt: e.target.value }))}
                  disabled={isSaving}
                />
                <p className="mt-1 text-xs text-slate-500">
                  Kratki opis za pristupačnost (čitači zaslona).
                </p>
              </div>

              <div>
                <label className={labelClass} htmlFor="pf-alt-en">
                  Alt tekst slike (EN) <span className="text-slate-400 font-normal text-xs">— opcionalno</span>
                </label>
                <input
                  id="pf-alt-en"
                  className={inputClass}
                  value={form.image_alt_en}
                  onChange={(e) => setForm((f) => ({ ...f, image_alt_en: e.target.value }))}
                  disabled={isSaving}
                  placeholder="English image alt text"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="pf-order">
                    Redosljed prikaza
                  </label>
                  <input
                    id="pf-order"
                    type="number"
                    className={inputClass}
                    value={form.display_order}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        display_order: Number(e.target.value) || 0,
                      }))
                    }
                    disabled={isSaving}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="pf-year">
                    Godina završetka
                  </label>
                  <input
                    id="pf-year"
                    type="number"
                    inputMode="numeric"
                    className={inputClass}
                    value={form.year_completed_input}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, year_completed_input: e.target.value }))
                    }
                    placeholder="2024"
                    disabled={isSaving}
                  />
                </div>
              </div>

              <div className="rounded-lg border border-violet-100 bg-violet-50/40 p-4 space-y-4">
                <p className="text-sm font-semibold text-slate-800">Naslovnica — odabrani radovi</p>
                <div className="flex items-center gap-3">
                  <input
                    id="pf-homepage-featured"
                    type="checkbox"
                    checked={form.is_homepage_featured}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, is_homepage_featured: e.target.checked }))
                    }
                    disabled={isSaving}
                    className="h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                  />
                  <label htmlFor="pf-homepage-featured" className="text-sm font-medium text-slate-700">
                    Prikaži na naslovnici
                  </label>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClass} htmlFor="pf-homepage-order">
                      Red na naslovnici
                    </label>
                    <input
                      id="pf-homepage-order"
                      type="number"
                      className={inputClass}
                      value={form.homepage_order}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          homepage_order: Number(e.target.value) || 0,
                        }))
                      }
                      disabled={isSaving}
                    />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="pf-badge">
                      Oznaka na kartici
                    </label>
                    <select
                      id="pf-badge"
                      className={inputClass}
                      value={form.badge_type}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          badge_type: e.target.value as PortfolioBadgeType,
                        }))
                      }
                      disabled={isSaving}
                    >
                      {BADGE_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className={labelClass} htmlFor="pf-homepage-set">
                    Set naslovnice
                  </label>
                  <select
                    id="pf-homepage-set"
                    className={inputClass}
                    value={form.homepage_set}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        homepage_set: e.target.value as PortfolioHomepageSet,
                      }))
                    }
                    disabled={isSaving}
                  >
                    {HOMEPAGE_SET_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-slate-500">
                    Božićni set utječe samo na LRC red kada je „Aktiviraj Božić“ uključen.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <input
                  id="pf-visible"
                  type="checkbox"
                  checked={form.is_visible}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, is_visible: e.target.checked }))
                  }
                  disabled={isSaving}
                  className="h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                />
                <label htmlFor="pf-visible" className="text-sm font-medium text-slate-700">
                  Vidljivo na javnom portfelju
                </label>
              </div>

              <div>
                <label className={labelClass} htmlFor="pf-link">
                  Poveznica projekta
                </label>
                <input
                  id="pf-link"
                  type="url"
                  className={inputClass}
                  value={form.project_link}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, project_link: e.target.value }))
                  }
                  placeholder="https://"
                  disabled={isSaving}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="pf-client">
                  Ime klijenta
                </label>
                <input
                  id="pf-client"
                  className={inputClass}
                  value={form.client_name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, client_name: e.target.value }))
                  }
                  disabled={isSaving}
                />
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSaving ? 'Spremanje…' : editingId ? 'Spremi promjene' : 'Spremi stavku'}
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </div>
  )
}
