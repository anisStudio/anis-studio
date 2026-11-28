export type PortfolioCategory = 'lrc' | 'interiors' | 'web-atelier'
export type PortfolioBadgeType = 'none' | 'made_to_order' | 'demo'
export type PortfolioHomepageSet = 'default' | 'christmas'

export interface PortfolioItem {
  id: string
  created_at: string
  updated_at: string
  title: string
  title_en: string | null
  description: string | null
  description_en: string | null
  category: PortfolioCategory
  tags: string[]
  image_url: string | null
  image_path: string | null
  image_alt: string | null
  image_alt_en: string | null
  display_order: number
  is_visible: boolean
  is_homepage_featured: boolean
  homepage_order: number
  badge_type: PortfolioBadgeType
  homepage_set: PortfolioHomepageSet
  project_link: string | null
  client_name: string | null
  year_completed: number | null
  created_by: string | null
  updated_by: string | null
}