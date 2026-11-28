/**
 * LRC homepage cover selection — maps approved catalog product codes
 * to Odabrani radovi portfolio rows (default set only).
 * Multiple catalog photos per product are stored in portfolio tags.
 */
import {
  APPROVED_LRC_CODES,
  approvedLrcProducts,
  type LrcCatalogPhoto,
} from './lrcCatalog.ts'
import type { PortfolioItem } from './homepagePortfolioTypes.ts'

export type LrcHomepageCoverCode = (typeof APPROVED_LRC_CODES)[number]

export interface LrcHomepageCoverBox {
  code: LrcHomepageCoverCode
  titleHr: string
  titleEn: string
  photos: LrcCatalogPhoto[]
  /** Higher = earlier on the homepage row. */
  homepageOrder: number
}

/** Selected catalog photo srcs per product (gallery order). Empty = hidden from homepage. */
export type LrcHomepageCoverSelection = Record<LrcHomepageCoverCode, string[]>

/** Tag prefix for homepage gallery srcs on portfolio_items.tags */
export const LRC_HP_TAG_PREFIX = 'lrc_hp:'

export function lrcHomepageCoverBoxes(): LrcHomepageCoverBox[] {
  const products = approvedLrcProducts()
  const total = products.length
  return products.map((product, index) => ({
    code: product.code as LrcHomepageCoverCode,
    titleHr: product.title.hr,
    titleEn: product.title.en,
    photos: product.photos.map((p) => ({ ...p, alt: { ...p.alt }, caption: { ...p.caption } })),
    homepageOrder: total - index,
  }))
}

export function emptyLrcHomepageCoverSelection(): LrcHomepageCoverSelection {
  const out = {} as LrcHomepageCoverSelection
  for (const code of APPROVED_LRC_CODES) {
    out[code] = []
  }
  return out
}

export function findLrcPortfolioForCoverBox(
  items: readonly PortfolioItem[],
  box: LrcHomepageCoverBox
): PortfolioItem | null {
  const matches = items.filter(
    (item) =>
      item.category === 'lrc' &&
      item.homepage_set !== 'christmas' &&
      item.title.trim() === box.titleHr
  )
  if (matches.length === 0) return null
  const featured = matches.find((m) => m.is_homepage_featured)
  return featured ?? matches[0]
}

/** Keep catalog gallery order for selected srcs. */
export function orderSelectedSrcs(box: LrcHomepageCoverBox, selected: readonly string[]): string[] {
  const chosen = new Set(selected)
  return box.photos.map((p) => p.src).filter((src) => chosen.has(src))
}

export function encodeHomepageGalleryTags(srcs: readonly string[]): string[] {
  return srcs.map((src) => `${LRC_HP_TAG_PREFIX}${src}`)
}

export function stripHomepageGalleryTags(tags: readonly string[]): string[] {
  return tags.filter((t) => !t.startsWith(LRC_HP_TAG_PREFIX))
}

/**
 * Resolve selected gallery srcs from tags (+ legacy single image_url).
 * Result is filtered to allowed catalog photos and ordered like the gallery.
 */
export function decodeHomepageGallerySrcs(
  item: Pick<PortfolioItem, 'tags' | 'image_url' | 'is_homepage_featured'>,
  box: LrcHomepageCoverBox
): string[] {
  if (!item.is_homepage_featured) return []
  const allowed = new Set(box.photos.map((p) => p.src))
  const fromTags = item.tags
    .filter((t) => t.startsWith(LRC_HP_TAG_PREFIX))
    .map((t) => t.slice(LRC_HP_TAG_PREFIX.length))
    .filter((src) => allowed.has(src))

  if (fromTags.length > 0) {
    return orderSelectedSrcs(box, fromTags)
  }

  const url = item.image_url?.trim() || null
  if (url && allowed.has(url)) return [url]
  return []
}

/**
 * Load current homepage picks from portfolio rows.
 * Existing single-image picks become a one-item selection.
 */
export function selectionFromPortfolioItems(
  items: readonly PortfolioItem[],
  boxes: readonly LrcHomepageCoverBox[] = lrcHomepageCoverBoxes()
): LrcHomepageCoverSelection {
  const selection = emptyLrcHomepageCoverSelection()
  for (const box of boxes) {
    const row = findLrcPortfolioForCoverBox(items, box)
    selection[box.code] = row ? decodeHomepageGallerySrcs(row, box) : []
  }
  return selection
}

export function photoForSrc(
  box: LrcHomepageCoverBox,
  src: string | null | undefined
): LrcCatalogPhoto | null {
  if (!src) return null
  return box.photos.find((p) => p.src === src) ?? null
}

export function photosForSrcs(
  box: LrcHomepageCoverBox,
  srcs: readonly string[]
): LrcCatalogPhoto[] {
  return orderSelectedSrcs(box, srcs)
    .map((src) => photoForSrc(box, src))
    .filter((p): p is LrcCatalogPhoto => Boolean(p))
}

export function selectionsEqual(
  a: LrcHomepageCoverSelection,
  b: LrcHomepageCoverSelection,
  boxes: readonly LrcHomepageCoverBox[] = lrcHomepageCoverBoxes()
): boolean {
  return boxes.every((box) => {
    const left = a[box.code] ?? []
    const right = b[box.code] ?? []
    if (left.length !== right.length) return false
    return left.every((src, i) => src === right[i])
  })
}

/** Find cover box by portfolio title (HR), if any. */
export function coverBoxForPortfolioTitle(title: string): LrcHomepageCoverBox | null {
  const t = title.trim()
  return lrcHomepageCoverBoxes().find((b) => b.titleHr === t) ?? null
}
