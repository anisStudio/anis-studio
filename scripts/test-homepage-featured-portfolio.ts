/**
 * Homepage featured portfolio — unit checks for selection, badges, and demo fill.
 * No network / production DB.
 */
import assert from 'node:assert/strict'
import {
  HOMEPAGE_TARGETS,
  buildHomepageRows,
  defaultWebAtelierDemoHomepageOrder,
  hasRealHomepageImage,
  homepageBadgeLabel,
  homepageMarqueeDirection,
} from '../src/lib/homepagePortfolio.ts'
import { selectHomepageRows } from '../src/lib/homepagePortfolioCore.ts'
import type { PortfolioItem } from '../src/lib/homepagePortfolioTypes.ts'
import {
  decodeHomepageGallerySrcs,
  encodeHomepageGalleryTags,
  lrcHomepageCoverBoxes,
  orderSelectedSrcs,
  selectionFromPortfolioItems,
} from '../src/lib/lrcHomepageCovers.ts'

function baseItem(overrides: Partial<PortfolioItem> & Pick<PortfolioItem, 'id' | 'category'>): PortfolioItem {
  const now = '2026-01-01T00:00:00Z'
  return {
    created_at: now,
    updated_at: now,
    title: 'Test',
    title_en: null,
    description: null,
    description_en: null,
    tags: [],
    image_url: null,
    image_path: null,
    image_alt: null,
    image_alt_en: null,
    display_order: 0,
    is_visible: true,
    is_homepage_featured: false,
    homepage_order: 0,
    badge_type: 'none',
    homepage_set: 'default',
    project_link: null,
    client_name: null,
    year_completed: null,
    created_by: null,
    updated_by: null,
  ...overrides,
    title: overrides.title ?? 'Test',
  }
}

// --- selectHomepageRows: LRC christmas ---
{
  const items: PortfolioItem[] = [
    baseItem({
      id: '1',
      category: 'lrc',
      is_homepage_featured: true,
      homepage_set: 'christmas',
      homepage_order: 10,
      title: 'Božić A',
    }),
    baseItem({
      id: '2',
      category: 'lrc',
      is_homepage_featured: true,
      homepage_set: 'default',
      homepage_order: 20,
      title: 'Redovno',
    }),
  ]
  const christmas = selectHomepageRows(items, { category: 'lrc', christmasActive: true })
  assert.equal(christmas.length, 1)
  assert.equal(christmas[0].id, '1')

  const regular = selectHomepageRows(items, { category: 'lrc', christmasActive: false })
  assert.equal(regular[0].id, '2')
}

// --- christmas active but empty → fall back to default ---
{
  const items: PortfolioItem[] = [
    baseItem({
      id: '3',
      category: 'lrc',
      is_homepage_featured: true,
      homepage_set: 'default',
      homepage_order: 5,
    }),
  ]
  const picked = selectHomepageRows(items, { category: 'lrc', christmasActive: true })
  assert.equal(picked.length, 1)
  assert.equal(picked[0].homepage_set, 'default')
}

// --- badge labels ---
{
  assert.equal(homepageBadgeLabel('made_to_order', 'hr'), 'Izrada po narudžbi')
  assert.equal(homepageBadgeLabel('demo', 'en'), 'Demo page')
  assert.equal(homepageBadgeLabel('none', 'hr'), null)
}

// --- buildHomepageRows: WA demo fill ---
{
  const rows = buildHomepageRows({
    portfolioItems: [],
    christmasActive: false,
    visibility: { lrc: false, interiors: false, webAtelier: true },
    language: 'hr',
  })
  assert.equal(rows.length, 1)
  assert.equal(rows[0].category, 'web-atelier')
  assert.ok(rows[0].cards.length >= HOMEPAGE_TARGETS.webAtelier)
  assert.ok(rows[0].cards.every((c) => c.badge === 'demo' && c.href?.startsWith('/web-atelier/demo/')))
  assert.ok(rows[0].cards.every((c) => c.imageUrl?.includes('/images/web-atelier-demos/wa-demo-')))
}

// --- WA auto-fill must not restore a demo the admin intentionally hid ---
{
  const rows = buildHomepageRows({
    portfolioItems: [
      baseItem({
        id: 'wa-featured-1',
        category: 'web-atelier',
        is_homepage_featured: true,
        homepage_order: 2,
        badge_type: 'demo',
        title: 'Cvjećarnica — START',
        project_link: '/web-atelier/demo/cvjecarna',
        image_url: '/images/web-atelier-demos/wa-demo-cvjecarna.webp',
      }),
      baseItem({
        id: 'wa-featured-2',
        category: 'web-atelier',
        is_homepage_featured: true,
        homepage_order: 1,
        badge_type: 'demo',
        title: 'Pet grooming salon — PRO',
        project_link: '/web-atelier/demo/grooming',
        image_url: '/images/web-atelier-demos/wa-demo-grooming.webp',
      }),
      baseItem({
        id: 'wa-hidden',
        category: 'web-atelier',
        is_homepage_featured: false,
        homepage_order: 0,
        badge_type: 'demo',
        title: 'Studio interijera — PREMIUM',
        project_link: '/web-atelier/demo/interijeri',
        image_url: '/images/web-atelier-demos/wa-demo-interijeri.webp',
      }),
    ],
    christmasActive: false,
    visibility: { lrc: false, interiors: false, webAtelier: true },
    language: 'hr',
  })
  assert.equal(rows[0].cards.length, 2)
  assert.ok(!rows[0].cards.some((c) => c.href === '/web-atelier/demo/interijeri'))
}

// --- made_to_order href fallback (needs a real photo to appear on homepage) ---
{
  const rows = buildHomepageRows({
    portfolioItems: [
      baseItem({
        id: 'lrc-mto',
        category: 'lrc',
        is_homepage_featured: true,
        badge_type: 'made_to_order',
        title: 'Custom poklon',
        image_url: 'https://example.test/portfolio/lrc-real.webp',
      }),
    ],
    christmasActive: false,
    visibility: { lrc: true, interiors: false, webAtelier: false },
    language: 'hr',
  })
  assert.equal(rows[0].cards[0].href, '/lrc/upit')
  assert.equal(rows[0].cards[0].badge, 'made_to_order')
}

// --- LRC without real photo → hide entire LRC row ---
{
  assert.equal(hasRealHomepageImage('/images/pricing/lrc.png'), false)
  assert.equal(hasRealHomepageImage(null), false)
  assert.equal(hasRealHomepageImage('https://cdn.example/real.webp'), true)

  const rows = buildHomepageRows({
    portfolioItems: [
      baseItem({
        id: 'lrc-placeholder',
        category: 'lrc',
        is_homepage_featured: true,
        title: 'Placeholder',
        image_url: '/images/pricing/lrc.png',
      }),
      baseItem({
        id: 'int-1',
        category: 'interiors',
        is_homepage_featured: true,
        title: 'Kuhinja',
        image_url: 'https://cdn.example/kitchen.webp',
      }),
    ],
    christmasActive: false,
    visibility: { lrc: true, interiors: true, webAtelier: false },
    language: 'hr',
  })
  assert.ok(!rows.some((r) => r.category === 'lrc'))
  assert.equal(rows[0].category, 'interiors')
}

// --- WA demo fill order matches department page ---
{
  const rows = buildHomepageRows({
    portfolioItems: [],
    christmasActive: false,
    visibility: { lrc: false, interiors: false, webAtelier: true },
    language: 'hr',
  })
  assert.deepEqual(
    rows[0].cards.map((c) => c.href),
    [
      '/web-atelier/demo/cvjecarna',
      '/web-atelier/demo/grooming',
      '/web-atelier/demo/interijeri',
    ]
  )
  assert.equal(defaultWebAtelierDemoHomepageOrder('/web-atelier/demo/cvjecarna'), 3)
  assert.equal(defaultWebAtelierDemoHomepageOrder('/web-atelier/demo/grooming'), 2)
  assert.equal(defaultWebAtelierDemoHomepageOrder('/web-atelier/demo/interijeri'), 1)
}

// --- marquee directions ---
{
  assert.equal(homepageMarqueeDirection('lrc'), 'left')
  assert.equal(homepageMarqueeDirection('interiors'), 'right')
  assert.equal(homepageMarqueeDirection('web-atelier'), 'left')
}

// --- LRC multi-select covers: 0 / 1 / many ---
{
  const boxes = lrcHomepageCoverBoxes()
  assert.ok(boxes.length >= 1)
  const box = boxes[0]
  assert.ok(box.photos.length >= 2)
  const srcA = box.photos[0].src
  const srcB = box.photos[1].src
  // Gallery order preserved even if selection is reversed
  assert.deepEqual(orderSelectedSrcs(box, [srcB, srcA]), [srcA, srcB])

  // Legacy single image_url → one selected photo
  {
    const legacy = baseItem({
      id: 'legacy-1',
      category: 'lrc',
      title: box.titleHr,
      is_homepage_featured: true,
      image_url: srcA,
      tags: [],
    })
    assert.deepEqual(decodeHomepageGallerySrcs(legacy, box), [srcA])
    const sel = selectionFromPortfolioItems([legacy], boxes)
    assert.deepEqual(sel[box.code], [srcA])
  }

  // Tags with multiple photos → gallery-ordered images on card
  {
    const multi = baseItem({
      id: 'multi-1',
      category: 'lrc',
      title: box.titleHr,
      is_homepage_featured: true,
      image_url: srcB,
      tags: encodeHomepageGalleryTags([srcB, srcA]),
      badge_type: 'made_to_order',
      project_link: '/lrc/upit',
    })
    const rows = buildHomepageRows({
      portfolioItems: [multi],
      christmasActive: false,
      visibility: { lrc: true, interiors: false, webAtelier: false },
      language: 'hr',
    })
    assert.equal(rows.length, 1)
    assert.equal(rows[0].cards.length, 1)
    assert.deepEqual(
      rows[0].cards[0].images.map((img) => img.url),
      [srcA, srcB]
    )
    assert.equal(rows[0].cards[0].imageUrl, srcA)
  }

  // Zero selected / unfeatured → hide LRC card (and row if alone)
  {
    const empty = baseItem({
      id: 'empty-1',
      category: 'lrc',
      title: box.titleHr,
      is_homepage_featured: false,
      image_url: srcA,
      tags: encodeHomepageGalleryTags([srcA]),
    })
    const rows = buildHomepageRows({
      portfolioItems: [empty],
      christmasActive: false,
      visibility: { lrc: true, interiors: false, webAtelier: false },
      language: 'hr',
    })
    assert.ok(!rows.some((r) => r.category === 'lrc'))
  }
}

console.log('homepage-featured-portfolio: OK')