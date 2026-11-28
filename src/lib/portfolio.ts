import {
  featuredPeersForHomepageReorder as featuredPeersForHomepageReorderCore,
  selectHomepageRows as selectHomepageRowsCore,
} from './homepagePortfolioCore.ts'
import type {
  PortfolioBadgeType,
  PortfolioCategory,
  PortfolioHomepageSet,
  PortfolioItem,
} from './homepagePortfolioTypes.ts'
import { supabase, isSupabaseConfigured } from './supabase.ts'

const PORTFOLIO_BUCKET = 'portfolio-images'
const TABLE = 'portfolio_items'

const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp'])

export type {
  PortfolioBadgeType,
  PortfolioCategory,
  PortfolioHomepageSet,
  PortfolioItem,
} from './homepagePortfolioTypes.ts'

/** Fields accepted on create/update (caller sets `title` + `category` for create). */
export type PortfolioItemInput = {
  title?: string
  title_en?: string | null
  description?: string | null
  description_en?: string | null
  category?: PortfolioCategory
  tags?: string[]
  image_url?: string | null
  image_path?: string | null
  image_alt?: string | null
  image_alt_en?: string | null
  display_order?: number
  is_visible?: boolean
  is_homepage_featured?: boolean
  homepage_order?: number
  badge_type?: PortfolioBadgeType
  homepage_set?: PortfolioHomepageSet
  project_link?: string | null
  client_name?: string | null
  year_completed?: number | null
}

function requireClient(): NonNullable<typeof supabase> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error(
      'Supabase nije konfiguriran. Postavi VITE_SUPABASE_URL i VITE_SUPABASE_ANON_KEY.'
    )
  }
  return supabase
}

function formatSupabaseError(context: string, message: string): Error {
  return new Error(`${context}: ${message}`)
}

async function requireAuthUserId(client: ReturnType<typeof requireClient>): Promise<string> {
  const {
    data: { user },
    error,
  } = await client.auth.getUser()

  if (error) {
    throw formatSupabaseError('Autentikacija', error.message)
  }
  if (!user) {
    throw new Error('Morate biti prijavljeni za tu radnju.')
  }
  return user.id
}

function isPortfolioCategory(v: string): v is PortfolioCategory {
  return v === 'lrc' || v === 'interiors' || v === 'web-atelier'
}

function isBadgeType(v: string): v is PortfolioBadgeType {
  return v === 'none' || v === 'made_to_order' || v === 'demo'
}

function isHomepageSet(v: string): v is PortfolioHomepageSet {
  return v === 'default' || v === 'christmas'
}

function normalizeBadgeType(raw: unknown): PortfolioBadgeType {
  const v = String(raw ?? 'none')
  return isBadgeType(v) ? v : 'none'
}

function normalizeHomepageSet(raw: unknown): PortfolioHomepageSet {
  const v = String(raw ?? 'default')
  return isHomepageSet(v) ? v : 'default'
}

/** Strip paths; keep letters, numbers, dot, hyphen, underscore; fallback "image". */
export function sanitizePortfolioFileName(name: string): string {
  const base = name.replace(/^.*[/\\]/, '')
  const cleaned = base.replace(/[^a-zA-Z0-9.\-_]/g, '_').slice(0, 180)
  return cleaned.length > 0 ? cleaned : 'image'
}

/**
 * Public portfolio: only visible rows. Uses anon key (no session required).
 * Ordered by display_order desc, then created_at desc.
 */
export async function fetchPublicPortfolioItems(): Promise<PortfolioItem[]> {
  const client = requireClient()

  const { data, error } = await client
    .from(TABLE)
    .select('*')
    .eq('is_visible', true)
    .order('display_order', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) {
    throw formatSupabaseError('Dohvat javnog portfelja', error.message)
  }

  return (data ?? []).map(normalizePortfolioRow)
}

/**
 * Public homepage featured rows: visible + featured, homepage_order desc.
 */
export async function fetchHomepageFeaturedPortfolioItems(): Promise<PortfolioItem[]> {
  const client = requireClient()

  const { data, error } = await client
    .from(TABLE)
    .select('*')
    .eq('is_visible', true)
    .eq('is_homepage_featured', true)
    .order('homepage_order', { ascending: false })
    .order('display_order', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) {
    throw formatSupabaseError('Dohvat istaknutih naslovnica', error.message)
  }

  return (data ?? []).map(normalizePortfolioRow)
}

/**
 * Admin: all rows. Requires authenticated session (RLS).
 */
export async function fetchAdminPortfolioItems(): Promise<PortfolioItem[]> {
  const client = requireClient()
  await requireAuthUserId(client)

  const { data, error } = await client
    .from(TABLE)
    .select('*')
    .order('display_order', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) {
    throw formatSupabaseError('Dohvat admin portfelja', error.message)
  }

  return (data ?? []).map(normalizePortfolioRow)
}

/**
 * Create row. Requires auth. Sets created_by / updated_by to current user.
 */
export async function createPortfolioItem(
  input: PortfolioItemInput & { title: string; category: PortfolioCategory }
): Promise<PortfolioItem> {
  const client = requireClient()
  const userId = await requireAuthUserId(client)

  const payload = {
    title: input.title,
    category: input.category,
    title_en: input.title_en ?? null,
    description: input.description ?? null,
    description_en: input.description_en ?? null,
    tags: input.tags ?? [],
    image_url: input.image_url ?? null,
    image_path: input.image_path ?? null,
    image_alt: input.image_alt ?? null,
    image_alt_en: input.image_alt_en ?? null,
    display_order: input.display_order ?? 0,
    is_visible: input.is_visible ?? true,
    is_homepage_featured: input.is_homepage_featured ?? false,
    homepage_order: input.homepage_order ?? 0,
    badge_type: input.badge_type ?? 'none',
    homepage_set: input.homepage_set ?? 'default',
    project_link: input.project_link ?? null,
    client_name: input.client_name ?? null,
    year_completed: input.year_completed ?? null,
    created_by: userId,
    updated_by: userId,
  }

  const { data, error } = await client.from(TABLE).insert(payload).select('*').single()

  if (error) {
    throw formatSupabaseError('Stvaranje portfolio stavke', error.message)
  }

  return normalizePortfolioRow(data)
}

/**
 * Partial update. Requires auth. Sets updated_by to current user.
 */
export async function updatePortfolioItem(
  id: string,
  input: PortfolioItemInput
): Promise<PortfolioItem> {
  const client = requireClient()
  const userId = await requireAuthUserId(client)

  const patch: Record<string, unknown> = { ...input, updated_by: userId }

  Object.keys(patch).forEach((key) => {
    if (patch[key] === undefined) {
      delete patch[key]
    }
  })

  if ('category' in patch && typeof patch.category === 'string' && !isPortfolioCategory(patch.category)) {
    throw new Error('Nevažeća kategorija. Dozvoljeno: lrc, interiors, web-atelier.')
  }
  if ('badge_type' in patch && typeof patch.badge_type === 'string' && !isBadgeType(patch.badge_type)) {
    throw new Error('Nevažeći badge. Dozvoljeno: none, made_to_order, demo.')
  }
  if ('homepage_set' in patch && typeof patch.homepage_set === 'string' && !isHomepageSet(patch.homepage_set)) {
    throw new Error('Nevažeći homepage set. Dozvoljeno: default, christmas.')
  }

  const { data, error } = await client
    .from(TABLE)
    .update(patch)
    .eq('id', id)
    .select('*')
    .single()

  if (error) {
    throw formatSupabaseError('Ažuriranje portfolio stavke', error.message)
  }

  return normalizePortfolioRow(data)
}

export async function deletePortfolioItem(id: string): Promise<void> {
  const client = requireClient()
  await requireAuthUserId(client)

  const { error } = await client.from(TABLE).delete().eq('id', id)

  if (error) {
    throw formatSupabaseError('Brisanje portfolio stavke', error.message)
  }
}

export type PortfolioAdjacentReorderDirection = 'up' | 'down'

/**
 * Admin: change display order relative to the neighbour in the **same sorted list** as
 * `fetchAdminPortfolioItems` (display_order desc, then created_at desc).
 * Swaps `display_order` when values differ; if both equal, nudges the moved row so the visual order changes.
 */
export async function applyAdminPortfolioAdjacentOrder(
  sortedItems: PortfolioItem[],
  index: number,
  direction: PortfolioAdjacentReorderDirection
): Promise<void> {
  const patch = computeAdjacentDisplayOrderPatch(sortedItems, index, direction)
  if (!patch) return

  for (const { id, display_order } of patch) {
    await updatePortfolioItem(id, { display_order })
  }
}

function computeAdjacentDisplayOrderPatch(
  sorted: PortfolioItem[],
  index: number,
  direction: PortfolioAdjacentReorderDirection
): { id: string; display_order: number }[] | null {
  if (direction === 'up') {
    if (index <= 0) return null
    const cur = sorted[index]
    const other = sorted[index - 1]
    if (cur.display_order !== other.display_order) {
      return [
        { id: cur.id, display_order: other.display_order },
        { id: other.id, display_order: cur.display_order },
      ]
    }
    return [{ id: cur.id, display_order: other.display_order + 1 }]
  }

  if (index >= sorted.length - 1) return null
  const cur = sorted[index]
  const other = sorted[index + 1]
  if (cur.display_order !== other.display_order) {
    return [
      { id: cur.id, display_order: other.display_order },
      { id: other.id, display_order: cur.display_order },
    ]
  }
  return [{ id: cur.id, display_order: other.display_order - 1 }]
}

export type HomepageAdjacentReorderDirection = 'up' | 'down'

function computeAdjacentHomepageOrderPatch(
  sorted: PortfolioItem[],
  index: number,
  direction: HomepageAdjacentReorderDirection
): { id: string; homepage_order: number }[] | null {
  if (direction === 'up') {
    if (index <= 0) return null
    const cur = sorted[index]
    const other = sorted[index - 1]
    if (cur.homepage_order !== other.homepage_order) {
      return [
        { id: cur.id, homepage_order: other.homepage_order },
        { id: other.id, homepage_order: cur.homepage_order },
      ]
    }
    return [{ id: cur.id, homepage_order: other.homepage_order + 1 }]
  }

  if (index >= sorted.length - 1) return null
  const cur = sorted[index]
  const other = sorted[index + 1]
  if (cur.homepage_order !== other.homepage_order) {
    return [
      { id: cur.id, homepage_order: other.homepage_order },
      { id: other.id, homepage_order: cur.homepage_order },
    ]
  }
  return [{ id: cur.id, homepage_order: other.homepage_order - 1 }]
}

/**
 * Admin: swap homepage_order among featured peers (same category + homepage_set).
 */
export async function applyAdminHomepageAdjacentOrder(
  sortedFeaturedPeers: PortfolioItem[],
  index: number,
  direction: HomepageAdjacentReorderDirection
): Promise<void> {
  const patch = computeAdjacentHomepageOrderPatch(sortedFeaturedPeers, index, direction)
  if (!patch) return

  for (const { id, homepage_order } of patch) {
    await updatePortfolioItem(id, { homepage_order })
  }
}

export {
  featuredPeersForHomepageReorderCore as featuredPeersForHomepageReorder,
  selectHomepageRowsCore as selectHomepageRows,
}
export type { SelectHomepageRowsOptions } from './homepagePortfolioCore.ts'

export interface PortfolioImageUploadResult {
  publicUrl: string
  path: string
}

/**
 * Upload image to portfolio-images. Requires authenticated session.
 * Path: `{category}/{uuid}-{safeFileName}`
 */
export async function uploadPortfolioImage(
  file: File,
  category: PortfolioCategory
): Promise<PortfolioImageUploadResult> {
  const client = requireClient()
  await requireAuthUserId(client)

  if (!isPortfolioCategory(category)) {
    throw new Error('Nevažeća kategorija za upload. Koristi lrc, interiors ili web-atelier.')
  }

  const mime = (file.type || '').toLowerCase()
  if (!ALLOWED_IMAGE_MIME.has(mime)) {
    throw new Error(
      'Dopušteni formati slike su JPEG, PNG i WebP. Provjeri tip datoteke i ekstenziju.'
    )
  }

  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('Datoteka je prevelika. Maksimalno 10 MB.')
  }

  const safe = sanitizePortfolioFileName(file.name)
  const objectPath = `${category}/${crypto.randomUUID()}-${safe}`

  const { data, error } = await client.storage
    .from(PORTFOLIO_BUCKET)
    .upload(objectPath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: mime || undefined,
    })

  if (error) {
    throw formatSupabaseError('Upload slike u portfolio-images', error.message)
  }

  const rawPath = data?.path ?? objectPath
  const normalizedPath = normalizePortfolioImageObjectPath(
    typeof rawPath === 'string' ? rawPath : objectPath
  )
  const { data: urlData } = client.storage.from(PORTFOLIO_BUCKET).getPublicUrl(normalizedPath)

  if (!urlData?.publicUrl) {
    throw new Error('Upload je uspio, ali javni URL nije dostupan. Provjeri da je bucket javan.')
  }

  return { publicUrl: urlData.publicUrl, path: normalizedPath }
}

/**
 * Canonical object key inside the portfolio-images bucket (matches storage.objects.name).
 * Strips leading slashes and accidental "portfolio-images/" prefix from older clients.
 */
export function normalizePortfolioImageObjectPath(storagePath: string): string {
  let p = storagePath.trim().replace(/^\/+/g, '')
  const prefixed = `${PORTFOLIO_BUCKET}/`
  while (p.startsWith(prefixed)) {
    p = p.slice(prefixed.length).trim().replace(/^\/+/g, '')
  }
  return p
}

/**
 * Remove object from portfolio-images bucket. Requires authenticated session.
 * Storage RLS must allow authenticated SELECT + DELETE on this bucket row (see portfolio_images_storage.sql).
 */
export async function deletePortfolioImage(storagePath: string): Promise<void> {
  const client = requireClient()
  await requireAuthUserId(client)

  const normalized = normalizePortfolioImageObjectPath(storagePath)
  if (!normalized) {
    throw new Error('Nedostaje putanja datoteke u bucketu.')
  }

  const { data: removed, error } = await client.storage
    .from(PORTFOLIO_BUCKET)
    .remove([normalized])

  if (error) {
    throw formatSupabaseError(
      'Brisanje slike iz portfolio-images',
      `${error.message} (putanja: ${JSON.stringify(normalized)})`
    )
  }

  if (!removed?.length) {
    throw formatSupabaseError(
      'Brisanje slike iz portfolio-images',
      `Ništa nije uklonjeno (prazan Storage odgovor). Putanja u bucketu: ${JSON.stringify(normalized)}. Provjeri RLS: treba politika SELECT "portfolio_images_authenticated_select" uz DELETE.`
    )
  }
}

function normalizePortfolioRow(row: Record<string, unknown>): PortfolioItem {
  const category = String(row.category ?? '')
  if (!isPortfolioCategory(category)) {
    throw new Error(`Neočekivana kategorija u bazi: ${category}`)
  }

  const tagsRaw = row.tags
  const tags = Array.isArray(tagsRaw)
    ? tagsRaw.map((t) => String(t))
    : []

  return {
    id: String(row.id),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    title: String(row.title ?? ''),
    title_en: row.title_en != null ? String(row.title_en) : null,
    description: row.description != null ? String(row.description) : null,
    description_en: row.description_en != null ? String(row.description_en) : null,
    category,
    tags,
    image_url: row.image_url != null ? String(row.image_url) : null,
    image_path: row.image_path != null ? String(row.image_path) : null,
    image_alt: row.image_alt != null ? String(row.image_alt) : null,
    image_alt_en: row.image_alt_en != null ? String(row.image_alt_en) : null,
    display_order: Number(row.display_order ?? 0),
    is_visible: Boolean(row.is_visible),
    is_homepage_featured: Boolean(row.is_homepage_featured ?? false),
    homepage_order: Number(row.homepage_order ?? 0),
    badge_type: normalizeBadgeType(row.badge_type),
    homepage_set: normalizeHomepageSet(row.homepage_set),
    project_link: row.project_link != null ? String(row.project_link) : null,
    client_name: row.client_name != null ? String(row.client_name) : null,
    year_completed: (() => {
      if (row.year_completed == null || row.year_completed === '') return null
      const y = Number(row.year_completed)
      return Number.isFinite(y) ? y : null
    })(),
    created_by: row.created_by != null ? String(row.created_by) : null,
    updated_by: row.updated_by != null ? String(row.updated_by) : null,
  }
}
