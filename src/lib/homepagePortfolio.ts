import { DEMO_PHOTO_PUBLIC_DIR } from '../components/webAtelierDemos/photoSlot.ts'
import { CARD_COVERS } from '../components/webAtelierDemos/webAtelierDemoCovers.ts'
import {
  coverBoxForPortfolioTitle,
  decodeHomepageGallerySrcs,
} from './lrcHomepageCovers.ts'
import type { PublicDepartmentVisibility } from './publicServiceAccess.ts'
import { selectHomepageRows } from './homepagePortfolioCore.ts'
import type { PortfolioBadgeType, PortfolioCategory, PortfolioItem } from './homepagePortfolioTypes.ts'
import { WEB_ATELIER_DEMOS, type WebAtelierDemoSlug } from './webAtelierDemos.ts'

export const HOMEPAGE_TARGETS = {
  lrc: 3,
  interiors: 4,
  webAtelier: 3,
} as const

/** Shared temporary LRC placeholder — never treat as a real homepage photo. */
const LRC_PLACEHOLDER_IMAGE_PATHS = ['/images/pricing/lrc.png'] as const

/** True when the card has a real photo ready for the homepage (not empty / shared placeholder). */
export function hasRealHomepageImage(imageUrl: string | null | undefined): boolean {
  const url = imageUrl?.trim()
  if (!url) return false
  for (const placeholder of LRC_PLACEHOLDER_IMAGE_PATHS) {
    if (url === placeholder || url.endsWith(placeholder)) return false
  }
  return true
}

export type HomepageRowCategory = 'lrc' | 'interiors' | 'web-atelier'

/** Marquee travel per homepage row — matches department emphasis, mirrors testimonial lanes. */
export type HomepageMarqueeDirection = 'left' | 'right'

export function homepageMarqueeDirection(category: HomepageRowCategory): HomepageMarqueeDirection {
  if (category === 'interiors') return 'right'
  return 'left'
}

export type HomepageCardBadge = 'none' | 'made_to_order' | 'demo'

export interface HomepagePortfolioCardImage {
  url: string
  alt: string
}

export interface HomepagePortfolioCard {
  key: string
  category: HomepageRowCategory
  title: string
  imageUrl: string | null
  imageAlt: string | null
  /** Ordered gallery for in-card browsing (LRC multi-select). */
  images: HomepagePortfolioCardImage[]
  description: string | null
  badge: HomepageCardBadge
  href: string | null
}

export interface HomepagePortfolioRow {
  category: HomepageRowCategory
  heading: { hr: string; en: string }
  cards: HomepagePortfolioCard[]
}

const ROW_HEADINGS: Record<HomepageRowCategory, { hr: string; en: string }> = {
  lrc: {
    hr: 'Ani’s LRC — graviranje, personalizirani pokloni i radovi od epoksidne smole',
    en: 'Ani’s LRC — engraving, personalized gifts and epoxy resin works',
  },
  interiors: { hr: 'Interijeri — vizualizacije i prostor', en: 'Interiors — visualizations & space' },
  'web-atelier': { hr: 'Web Atelier — stranice i demo primjeri', en: 'Web Atelier — sites & demo examples' },
}

export function homepageBadgeLabel(
  badge: HomepageCardBadge,
  language: 'hr' | 'en'
): string | null {
  if (badge === 'none') return null
  if (badge === 'made_to_order') {
    return language === 'hr' ? 'Izrada po narudžbi' : 'Made to order'
  }
  return language === 'hr' ? 'Demo stranica' : 'Demo page'
}

function titleForLanguage(item: PortfolioItem, language: 'hr' | 'en'): string {
  if (language === 'en') {
    const t = item.title_en?.trim()
    if (t) return t
  }
  return item.title.trim() || ''
}

function descriptionForLanguage(item: PortfolioItem, language: 'hr' | 'en'): string | null {
  if (language === 'en') {
    const dEn = item.description_en?.trim()
    if (dEn) return dEn
    const dHr = item.description?.trim()
    if (dHr) return dHr
    return null
  }
  const d = item.description?.trim()
  return d ? d : null
}

function imageAltForLanguage(item: PortfolioItem, language: 'hr' | 'en'): string | null {
  if (language === 'en') {
    const a = item.image_alt_en?.trim()
    if (a) return a
    const aHr = item.image_alt?.trim()
    if (aHr) return aHr
    return titleForLanguage(item, language)
  }
  const a = item.image_alt?.trim()
  if (a) return a
  return titleForLanguage(item, language)
}

function badgeFromDb(badge: PortfolioBadgeType): HomepageCardBadge {
  if (badge === 'made_to_order' || badge === 'demo') return badge
  return 'none'
}

function resolvePortfolioHref(item: PortfolioItem): string | null {
  const link = item.project_link?.trim()
  if (link) return link
  if (item.badge_type === 'made_to_order' && item.category === 'lrc') {
    return '/lrc/upit'
  }
  return null
}

function galleryImagesForItem(
  item: PortfolioItem,
  language: 'hr' | 'en'
): HomepagePortfolioCardImage[] {
  if (item.category === 'lrc') {
    const box = coverBoxForPortfolioTitle(item.title)
    if (box) {
      const srcs = decodeHomepageGallerySrcs(item, box)
      if (srcs.length > 0) {
        return srcs.map((src) => {
          const photo = box.photos.find((p) => p.src === src)
          return {
            url: src,
            alt: photo ? photo.alt[language] : imageAltForLanguage(item, language) || titleForLanguage(item, language),
          }
        })
      }
    }
  }

  const url = item.image_url?.trim() || null
  if (!url || !hasRealHomepageImage(url)) return []
  return [
    {
      url,
      alt: imageAltForLanguage(item, language) || titleForLanguage(item, language),
    },
  ]
}

function mapItemToCard(item: PortfolioItem, language: 'hr' | 'en'): HomepagePortfolioCard {
  const badge = badgeFromDb(item.badge_type)
  let href = resolvePortfolioHref(item)
  if (badge === 'demo' && !href) {
    const link = item.project_link?.trim()
    href = link || null
  }

  const images = galleryImagesForItem(item, language)
  const primary = images[0] ?? null

  return {
    key: item.id,
    category: item.category,
    title: titleForLanguage(item, language),
    imageUrl: primary?.url ?? null,
    imageAlt: primary?.alt ?? null,
    images,
    description: descriptionForLanguage(item, language),
    badge,
    href,
  }
}

function visibleCategoryItems(
  portfolioItems: PortfolioItem[],
  category: PortfolioCategory
): PortfolioItem[] {
  return [...portfolioItems]
    .filter((x) => x.category === category && x.is_visible)
    .sort((a, b) => {
      if (b.display_order !== a.display_order) return b.display_order - a.display_order
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })
}

function lrcItemHasHomepagePhotos(item: PortfolioItem): boolean {
  const box = coverBoxForPortfolioTitle(item.title)
  if (box) {
    return decodeHomepageGallerySrcs(item, box).length > 0
  }
  return hasRealHomepageImage(item.image_url)
}

function withRealImageIfLrc(
  items: PortfolioItem[],
  category: HomepageRowCategory
): PortfolioItem[] {
  if (category !== 'lrc') return items
  return items.filter((item) => lrcItemHasHomepagePhotos(item))
}

function pickRowItems(
  portfolioItems: PortfolioItem[],
  category: HomepageRowCategory,
  target: number,
  christmasActive: boolean
): PortfolioItem[] {
  const featured = withRealImageIfLrc(
    selectHomepageRows(portfolioItems, {
      category,
      christmasActive: category === 'lrc' ? christmasActive : false,
    }),
    category
  )

  if (featured.length > 0) {
    return featured.slice(0, target)
  }

  return withRealImageIfLrc(visibleCategoryItems(portfolioItems, category), category).slice(
    0,
    target
  )
}

/**
 * Default homepage_order for a WA demo path, aligned with WEB_ATELIER_DEMOS
 * (Cvjećarnica → Grooming → Interijeri). Higher = earlier on the homepage.
 * Admin can override via homepage_order; this is only for seeds / fill order.
 */
export function defaultWebAtelierDemoHomepageOrder(path: string): number | null {
  const idx = WEB_ATELIER_DEMOS.findIndex((d) => d.path === path)
  if (idx < 0) return null
  return WEB_ATELIER_DEMOS.length - idx
}

function webAtelierDemoImageUrl(slug: WebAtelierDemoSlug): string | null {
  const cover = CARD_COVERS[slug]
  if (!cover?.file) return null
  return `${DEMO_PHOTO_PUBLIC_DIR}/${cover.file}`
}

function webAtelierDemoImageAlt(slug: WebAtelierDemoSlug, language: 'hr' | 'en'): string {
  return CARD_COVERS[slug].alt[language]
}

/**
 * Demo paths that already exist as portfolio rows but are intentionally off the
 * homepage (unfeatured or invisible). Auto-fill must not bring those back.
 */
function suppressedWebAtelierDemoHrefs(portfolioItems: PortfolioItem[]): Set<string> {
  const suppressed = new Set<string>()
  for (const item of portfolioItems) {
    if (item.category !== 'web-atelier') continue
    const href = item.project_link?.trim()
    if (!href?.startsWith('/web-atelier/demo/')) continue
    if (!item.is_visible || !item.is_homepage_featured) {
      suppressed.add(href)
    }
  }
  return suppressed
}

function fillWebAtelierDemos(
  cards: HomepagePortfolioCard[],
  language: 'hr' | 'en',
  target: number,
  portfolioItems: PortfolioItem[]
): HomepagePortfolioCard[] {
  if (cards.length >= target) return cards.slice(0, target)

  const usedHrefs = new Set(
    cards.map((c) => c.href).filter((h): h is string => Boolean(h))
  )
  const suppressed = suppressedWebAtelierDemoHrefs(portfolioItems)

  const out = [...cards]
  for (const demo of WEB_ATELIER_DEMOS) {
    if (out.length >= target) break
    if (usedHrefs.has(demo.path)) continue
    if (suppressed.has(demo.path)) continue
    const imageUrl = webAtelierDemoImageUrl(demo.slug)
    const alt = imageUrl
      ? webAtelierDemoImageAlt(demo.slug, language)
      : language === 'hr'
        ? demo.title.hr
        : demo.title.en
    out.push({
      key: `demo-${demo.slug}`,
      category: 'web-atelier',
      title: language === 'hr' ? demo.title.hr : demo.title.en,
      imageUrl,
      imageAlt: alt,
      images: imageUrl ? [{ url: imageUrl, alt }] : [],
      description: language === 'hr' ? demo.summary.hr : demo.summary.en,
      badge: 'demo',
      href: demo.path,
    })
    usedHrefs.add(demo.path)
  }

  return out.slice(0, target)
}

export interface BuildHomepageRowsInput {
  portfolioItems: PortfolioItem[]
  christmasActive: boolean
  visibility: Pick<PublicDepartmentVisibility, 'lrc' | 'interiors' | 'webAtelier'>
  language: 'hr' | 'en'
}

export function buildHomepageRows(input: BuildHomepageRowsInput): HomepagePortfolioRow[] {
  const { portfolioItems, christmasActive, visibility, language } = input
  const rows: HomepagePortfolioRow[] = []

  const categories: { key: HomepageRowCategory; visible: boolean; target: number }[] = [
    { key: 'lrc', visible: visibility.lrc, target: HOMEPAGE_TARGETS.lrc },
    { key: 'interiors', visible: visibility.interiors, target: HOMEPAGE_TARGETS.interiors },
    { key: 'web-atelier', visible: visibility.webAtelier, target: HOMEPAGE_TARGETS.webAtelier },
  ]

  for (const { key, visible, target } of categories) {
    if (!visible) continue
    const picked = pickRowItems(
      portfolioItems,
      key,
      target,
      key === 'lrc' ? christmasActive : false
    )
    let cards = picked.map((item) => mapItemToCard(item, language))

    if (key === 'web-atelier') {
      cards = fillWebAtelierDemos(cards, language, target, portfolioItems)
    }

    // Empty after LRC real-photo filter (or no items) → skip the row.
    if (cards.length === 0) continue

    rows.push({
      category: key,
      heading: ROW_HEADINGS[key],
      cards,
    })
  }

  return rows
}

export function countFeaturedByCategory(
  items: PortfolioItem[],
  category: PortfolioCategory
): number {
  return items.filter((x) => x.category === category && x.is_homepage_featured).length
}

export function homepageMissingTargets(items: PortfolioItem[]): string[] {
  const missing: string[] = []
  const pairs: { label: string; category: PortfolioCategory; target: number }[] = [
    { label: 'LRC', category: 'lrc', target: HOMEPAGE_TARGETS.lrc },
    { label: 'Interijeri', category: 'interiors', target: HOMEPAGE_TARGETS.interiors },
    { label: 'Web Atelier', category: 'web-atelier', target: HOMEPAGE_TARGETS.webAtelier },
  ]
  for (const { label, category, target } of pairs) {
    const n = countFeaturedByCategory(items, category)
    if (n < target) {
      missing.push(`${label}: ${n}/${target} istaknuto`)
    }
  }
  return missing
}