import { useEffect, useMemo, useState } from 'react'
import {
  buildHomepageRows,
  homepageMissingTargets,
  type HomepagePortfolioRow,
} from '../lib/homepagePortfolio'
import { fetchPublicPortfolioItems, type PortfolioItem } from '../lib/portfolio'
import { isSupabaseConfigured } from '../lib/supabase'
import { usePublicDepartmentVisibility } from './usePublicDepartmentVisibility'
import { useSettings } from './useSettings'

export function useHomepagePortfolio(language: 'hr' | 'en'): {
  rows: HomepagePortfolioRow[]
  loading: boolean
  christmasActive: boolean
  missing: string[]
} {
  const visibility = usePublicDepartmentVisibility()
  const { settings, isLoading: settingsLoading } = useSettings()
  const [portfolioItems, setPortfolioItems] = useState<PortfolioItem[]>([])
  const [portfolioLoading, setPortfolioLoading] = useState(isSupabaseConfigured)

  const christmasActive = settings?.lrc_homepage_christmas_active === true

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setPortfolioLoading(false)
      return
    }

    let cancelled = false

    async function load() {
      setPortfolioLoading(true)
      try {
        const data = await fetchPublicPortfolioItems()
        if (!cancelled) setPortfolioItems(data)
      } catch (e) {
        console.warn('[HomepagePortfolio] Dohvat portfelja nije uspio.', e)
        if (!cancelled) setPortfolioItems([])
      } finally {
        if (!cancelled) setPortfolioLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [])

  const loading = portfolioLoading || settingsLoading

  const rows = useMemo(() => {
    if (!visibility.ready && settingsLoading) return []
    return buildHomepageRows({
      portfolioItems,
      christmasActive,
      visibility,
      language,
    })
  }, [portfolioItems, christmasActive, visibility, language, settingsLoading])

  const missing = useMemo(() => homepageMissingTargets(portfolioItems), [portfolioItems])

  return { rows, loading, christmasActive, missing }
}