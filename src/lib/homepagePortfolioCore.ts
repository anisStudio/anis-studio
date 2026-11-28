import type { PortfolioCategory, PortfolioItem } from './homepagePortfolioTypes.ts'

export interface SelectHomepageRowsOptions {
  category: PortfolioCategory
  christmasActive: boolean
}

export function sortByHomepageOrder(items: PortfolioItem[]): PortfolioItem[] {
  return [...items].sort((a, b) => {
    if (b.homepage_order !== a.homepage_order) {
      return b.homepage_order - a.homepage_order
    }
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  })
}

/**
 * Featured visible items for one homepage row, with LRC christmas fallback rules.
 */
export function selectHomepageRows(
  items: PortfolioItem[],
  options: SelectHomepageRowsOptions
): PortfolioItem[] {
  const { category, christmasActive } = options
  const featured = items.filter(
    (x) => x.category === category && x.is_visible && x.is_homepage_featured
  )

  const byOrder = (list: PortfolioItem[]) => sortByHomepageOrder(list)

  if (category === 'lrc') {
    if (christmasActive) {
      const christmas = featured.filter((x) => x.homepage_set === 'christmas')
      if (christmas.length > 0) return byOrder(christmas)
      const regular = featured.filter((x) => x.homepage_set === 'default')
      if (regular.length > 0) return byOrder(regular)
      return byOrder(featured)
    }
    const regular = featured.filter((x) => x.homepage_set !== 'christmas')
    if (regular.length > 0) return byOrder(regular)
    return byOrder(featured.filter((x) => x.homepage_set === 'default'))
  }

  const nonChristmas = featured.filter((x) => x.homepage_set !== 'christmas')
  if (nonChristmas.length > 0) return byOrder(nonChristmas)
  return byOrder(featured.filter((x) => x.homepage_set === 'default'))
}

export function featuredPeersForHomepageReorder(
  items: PortfolioItem[],
  row: PortfolioItem
): PortfolioItem[] {
  const peers = items.filter(
    (x) =>
      x.is_homepage_featured &&
      x.category === row.category &&
      x.homepage_set === row.homepage_set
  )
  return sortByHomepageOrder(peers)
}