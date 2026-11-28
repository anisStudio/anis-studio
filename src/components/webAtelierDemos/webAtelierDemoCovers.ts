import type { WebAtelierDemoSlug } from '../../lib/webAtelierDemos'

/** Real page screenshots for the three portfolio cards. Kept at 16:10 to match the card frame. */
export const CARD_COVERS: Record<WebAtelierDemoSlug, { file: string; alt: { hr: string; en: string } }> = {
  cvjecarna: {
    file: 'wa-demo-cvjecarna.webp',
    alt: {
      hr: 'Snimka demo stranice Cvjećarnica — START',
      en: 'Screenshot of the Florist — START demo page',
    },
  },
  grooming: {
    file: 'wa-demo-grooming.webp',
    alt: {
      hr: 'Snimka demo stranice Salon za njegu ljubimaca — PRO',
      en: 'Screenshot of the Pet grooming salon — PRO demo page',
    },
  },
  interijeri: {
    file: 'wa-demo-interijeri.webp',
    alt: {
      hr: 'Snimka demo stranice Studio interijera — PREMIUM',
      en: 'Screenshot of the Interior studio — PREMIUM demo page',
    },
  },
}
