import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { LrcFramedPhoto } from '../components/LrcFramedPhoto'
import { PortfolioImageLightbox } from '../components/PortfolioImageLightbox'
import {
  homepageBadgeLabel,
  homepageMarqueeDirection,
  type HomepagePortfolioCard,
  type HomepagePortfolioRow,
} from '../lib/homepagePortfolio'
import { useHomepagePortfolio } from '../hooks/useHomepagePortfolio'
import { usePublicDepartmentVisibility } from '../hooks/usePublicDepartmentVisibility'

interface PortfolioSectionProps {
  language: 'hr' | 'en'
}

const translations = {
  title: {
    hr: 'Odabrani radovi',
    en: 'Selected works',
  },
  subtitle: {
    hr: 'Pogledajte primjere personaliziranih proizvoda, 3D vizualizacija interijera i demo web-stranica Ani’s Studija.',
    en: 'Browse examples of personalized products, 3D interior visualizations, and Ani’s Studio demo websites.',
  },
  placeholder: {
    hr: 'Uskoro',
    en: 'Coming soon',
  },
  portfolioCta: {
    heading: {
      hr: 'Sviđa vam se što vidite?',
      en: 'Like what you see?',
    },
    subline: {
      hr: 'Javite nam se kratkim upitom — pričamo o vašem projektu i sljedećim koracima.',
      en: "Send a short message — we'll talk about your project and next steps.",
    },
    button: {
      hr: 'Pokreni projekt',
      en: "Let's start a project",
    },
  },
  pause: {
    hr: { label: 'Pauziraj', aria: 'Pauziraj automatsko pomicanje radova' },
    en: { label: 'Pause', aria: 'Pause automatic works scrolling' },
  },
  resume: {
    hr: { label: 'Nastavi', aria: 'Nastavi automatsko pomicanje radova' },
    en: { label: 'Resume', aria: 'Resume automatic works scrolling' },
  },
}

const categoryIcons: Record<string, string> = {
  lrc: '🎁',
  interiors: '🏠',
  'web-atelier': '💻',
}

const MARQUEE_DURATION_SEC = 48
const MARQUEE_DURATION_COARSE_SEC = 64

function usePrefersReducedMotion() {
  const [reduce, setReduce] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduce(mq.matches)
    const onChange = () => setReduce(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduce
}

function useCoarsePointer() {
  const [coarse, setCoarse] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)')
    setCoarse(mq.matches)
    const onChange = () => setCoarse(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return coarse
}

interface FeaturedRowProps {
  row: HomepagePortfolioRow
  language: 'hr' | 'en'
  onOpenLightbox: (card: HomepagePortfolioCard) => void
  prefersReducedMotion: boolean
  autoPaused: boolean
}

function FeaturedRow({
  row,
  language,
  onOpenLightbox,
  prefersReducedMotion,
  autoPaused,
}: FeaturedRowProps) {
  const direction = homepageMarqueeDirection(row.category)
  const isCoarse = useCoarsePointer()
  const rowRef = useRef<HTMLDivElement>(null)
  const [touchHold, setTouchHold] = useState(false)

  const paused = autoPaused || touchHold
  const useMarquee = !prefersReducedMotion && row.cards.length > 1
  const displayCards = useMarquee ? [...row.cards, ...row.cards] : row.cards

  if (!useMarquee) {
    return (
      <div className="space-y-4">
        <h3 className="font-heading text-lg font-semibold tracking-tight text-plum/90 dark:text-pearl sm:text-xl">
          {row.heading[language]}
        </h3>
        <div
          className="homepage-portfolio-scroll flex items-stretch gap-4 overflow-x-auto pb-1 snap-x snap-mandatory md:gap-5"
          data-homepage-row={row.category}
        >
          {row.cards.map((card) => (
            <FeaturedCard
              key={card.key}
              card={card}
              language={language}
              onOpenLightbox={onOpenLightbox}
            />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h3 className="font-heading text-lg font-semibold tracking-tight text-plum/90 dark:text-pearl sm:text-xl">
        {row.heading[language]}
      </h3>

      <div
        ref={rowRef}
        data-homepage-row={row.category}
        data-coarse-pointer={isCoarse ? 'true' : 'false'}
        data-paused={paused ? 'true' : 'false'}
        data-marquee-dir={direction}
        onPointerDown={() => {
          if (isCoarse) setTouchHold(true)
        }}
        onPointerUp={() => setTouchHold(false)}
        onPointerCancel={() => setTouchHold(false)}
        className={
          isCoarse && paused
            ? 'homepage-portfolio-marquee-row homepage-portfolio-scroll relative overflow-x-auto overflow-y-visible snap-x snap-mandatory'
            : 'homepage-portfolio-marquee-row relative overflow-x-hidden overflow-y-visible'
        }
      >
        <div
          className="homepage-portfolio-marquee-track isolate flex w-max items-stretch gap-4 md:gap-5"
          style={{
            animationDuration: `${isCoarse ? MARQUEE_DURATION_COARSE_SEC : MARQUEE_DURATION_SEC}s`,
          }}
        >
          {displayCards.map((card, index) => (
            <FeaturedCard
              key={`${card.key}-${index}`}
              card={card}
              language={language}
              onOpenLightbox={onOpenLightbox}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

interface FeaturedCardProps {
  card: HomepagePortfolioCard
  language: 'hr' | 'en'
  onOpenLightbox: (card: HomepagePortfolioCard) => void
}

function FeaturedCardMedia({
  card,
  language,
}: {
  card: HomepagePortfolioCard
  language: 'hr' | 'en'
}) {
  const images =
    card.images.length > 0
      ? card.images
      : card.imageUrl
        ? [{ url: card.imageUrl, alt: card.imageAlt ?? '' }]
        : []
  const [index, setIndex] = useState(0)
  const touchStartX = useRef<number | null>(null)
  const isLrc = card.category === 'lrc'

  useEffect(() => {
    setIndex(0)
  }, [card.key, images.length])

  const safeIndex = images.length === 0 ? 0 : ((index % images.length) + images.length) % images.length
  const current = images[safeIndex]
  const multi = images.length > 1

  function go(delta: number) {
    if (!multi) return
    setIndex((i) => (i + delta + images.length) % images.length)
  }

  function stopNav(e: SyntheticEvent) {
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <div
      className="relative aspect-[4/3] w-full shrink-0 overflow-hidden border-b border-amethyst/[0.14] dark:border-lavender/10"
      onClick={multi ? stopNav : undefined}
      onPointerDown={
        multi
          ? (e) => {
              touchStartX.current = e.clientX
            }
          : undefined
      }
      onPointerUp={
        multi
          ? (e) => {
              const start = touchStartX.current
              touchStartX.current = null
              if (start == null) return
              const dx = e.clientX - start
              if (Math.abs(dx) < 36) return
              stopNav(e)
              go(dx < 0 ? 1 : -1)
            }
          : undefined
      }
      onPointerCancel={() => {
        touchStartX.current = null
      }}
    >
      {current && isLrc ? (
        <LrcFramedPhoto
          src={current.url}
          alt={current.alt}
          bottomSafe={multi}
          className="absolute inset-0 h-full w-full"
        />
      ) : current ? (
        <img
          src={current.url}
          alt={current.alt}
          loading="lazy"
          decoding="async"
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
      ) : (
        <>
          <div className="absolute inset-0 bg-gradient-to-br from-lavender/30 via-amethyst/20 to-lavender/30 dark:from-lavender/15 dark:via-amethyst/10 dark:to-lavender/15" />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-3xl opacity-60 dark:opacity-50" aria-hidden>
              {categoryIcons[card.category]}
            </span>
            <p className="mt-1 text-[10px] font-medium text-plum/70 dark:text-pearl/50 sm:text-xs">
              {translations.placeholder[language]}
            </p>
          </div>
        </>
      )}

      {multi ? (
        <>
          <button
            type="button"
            aria-label={language === 'hr' ? 'Prethodna fotografija' : 'Previous photo'}
            className="absolute left-1.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-sm text-white backdrop-blur-sm transition hover:bg-black/60"
            onClick={(e) => {
              stopNav(e)
              go(-1)
            }}
            onPointerDown={stopNav}
          >
            ‹
          </button>
          <button
            type="button"
            aria-label={language === 'hr' ? 'Sljedeća fotografija' : 'Next photo'}
            className="absolute right-1.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-sm text-white backdrop-blur-sm transition hover:bg-black/60"
            onClick={(e) => {
              stopNav(e)
              go(1)
            }}
            onPointerDown={stopNav}
          >
            ›
          </button>
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-center bg-transparent pb-1.5 sm:pb-2"
            role="tablist"
            aria-label={language === 'hr' ? 'Fotografije proizvoda' : 'Product photos'}
          >
            {images.map((img, i) => {
              const active = i === safeIndex
              return (
                <button
                  key={img.url}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={
                    language === 'hr'
                      ? `Fotografija ${i + 1} od ${images.length}`
                      : `Photo ${i + 1} of ${images.length}`
                  }
                  aria-current={active ? true : undefined}
                  className="pointer-events-auto !min-h-10 !min-w-8 flex h-10 w-8 shrink-0 items-center justify-center bg-transparent sm:!min-h-8 sm:!min-w-6 sm:h-8 sm:w-6"
                  onClick={(e) => {
                    stopNav(e)
                    setIndex(i)
                  }}
                  onPointerDown={stopNav}
                >
                  <span
                    className={`rounded-full transition ${
                      active
                        ? 'h-1.5 w-1.5 shadow-[0_0_0_2px_rgba(90,47,230,0.28)] dark:bg-lavender dark:shadow-[0_0_0_2px_rgba(189,166,255,0.35)]'
                        : 'h-1.5 w-1.5 bg-plum/45 dark:bg-pearl/55'
                    }`}
                    style={
                      active
                        ? { backgroundColor: 'var(--clr-primary-dark, #5A2FE6)' }
                        : undefined
                    }
                  />
                </button>
              )
            })}
          </div>
        </>
      ) : null}
    </div>
  )
}

function FeaturedCard({ card, language, onOpenLightbox }: FeaturedCardProps) {
  const badgeLabel = homepageBadgeLabel(card.badge, language)
  const cardClassName = `
    surface-premium group flex h-auto min-h-full w-[min(82vw,260px)] shrink-0 snap-start flex-col self-stretch overflow-hidden rounded-2xl text-left
    transition-all duration-300 hover:-translate-y-0.5 md:w-[min(28vw,300px)] lg:w-[min(24vw,320px)]
  `

  const body = (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5 px-3 pb-3 pt-2.5 sm:gap-2 sm:px-3.5 sm:pb-3.5 sm:pt-3">
      <h4 className="min-h-[2.5em] text-xs font-semibold leading-snug text-plum/90 dark:text-pearl group-hover:text-amethyst dark:group-hover:text-lavender sm:min-h-[2.5em] sm:text-sm">
        {card.title}
      </h4>
      <div className="mt-auto flex min-h-[1.375rem] items-end">
        {badgeLabel ? (
          <span className="inline-flex w-fit max-w-full items-center rounded-full border border-amethyst/25 bg-amethyst/10 px-2 py-0.5 text-[10px] font-semibold text-amethyst dark:border-lavender/25 dark:bg-lavender/15 dark:text-lavender sm:text-[11px]">
            {badgeLabel}
          </span>
        ) : null}
      </div>
    </div>
  )

  const multi = card.images.length > 1

  // Multi-image cards: media is outside the Link so swipe/dots never open LRC upit.
  if (card.href && multi) {
    const isExternal = /^https?:\/\//i.test(card.href)
    return (
      <article data-homepage-card className={cardClassName}>
        <FeaturedCardMedia card={card} language={language} />
        {isExternal ? (
          <a
            href={card.href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-0 flex-1 flex-col cursor-pointer"
          >
            {body}
          </a>
        ) : (
          <Link to={card.href} className="flex min-h-0 flex-1 flex-col cursor-pointer">
            {body}
          </Link>
        )}
      </article>
    )
  }

  const inner = (
    <>
      <FeaturedCardMedia card={card} language={language} />
      {body}
    </>
  )

  if (card.href) {
    const isExternal = /^https?:\/\//i.test(card.href)
    if (isExternal) {
      return (
        <a
          data-homepage-card
          href={card.href}
          target="_blank"
          rel="noopener noreferrer"
          className={`${cardClassName} cursor-pointer`}
        >
          {inner}
        </a>
      )
    }
    return (
      <Link data-homepage-card to={card.href} className={`${cardClassName} cursor-pointer`}>
        {inner}
      </Link>
    )
  }

  return (
    <button
      data-homepage-card
      type="button"
      className={`${cardClassName} cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[--color-primary] focus-visible:ring-offset-2 dark:focus-visible:ring-lavender/60 dark:focus-visible:ring-offset-slate-900`}
      onClick={() => onOpenLightbox(card)}
      aria-label={
        language === 'hr' ? `Otvori povećani prikaz: ${card.title}` : `Open enlarged preview: ${card.title}`
      }
    >
      {inner}
    </button>
  )
}

export default function PortfolioSection({ language }: PortfolioSectionProps) {
  usePublicDepartmentVisibility()
  const { rows, loading } = useHomepagePortfolio(language)
  const [lightboxCard, setLightboxCard] = useState<HomepagePortfolioCard | null>(null)
  const prefersReducedMotion = usePrefersReducedMotion()
  const isCoarse = useCoarsePointer()
  const [autoPaused, setAutoPaused] = useState(false)

  const lightboxNavCards = rows.flatMap((r) => r.cards.filter((c) => c.imageUrl))
  const showLightboxNav = lightboxNavCards.length > 1

  const pauseCopy = autoPaused ? translations.resume[language] : translations.pause[language]

  const categoryLabelFor = (cat: HomepagePortfolioCard['category']) => {
    if (language === 'hr') {
      return cat === 'lrc' ? 'LRC' : cat === 'interiors' ? 'Interijeri' : 'Web Atelier'
    }
    return cat === 'lrc' ? 'LRC' : cat === 'interiors' ? 'Interiors' : 'Web Atelier'
  }

  const goLightboxPrev = useCallback(() => {
    if (!lightboxCard || lightboxNavCards.length < 2) return
    const i = lightboxNavCards.findIndex((x) => x.key === lightboxCard.key)
    const idx = i < 0 ? lightboxNavCards.length - 1 : (i - 1 + lightboxNavCards.length) % lightboxNavCards.length
    setLightboxCard(lightboxNavCards[idx])
  }, [lightboxCard, lightboxNavCards])

  const goLightboxNext = useCallback(() => {
    if (!lightboxCard || lightboxNavCards.length < 2) return
    const i = lightboxNavCards.findIndex((x) => x.key === lightboxCard.key)
    const idx = i < 0 ? 0 : (i + 1) % lightboxNavCards.length
    setLightboxCard(lightboxNavCards[idx])
  }, [lightboxCard, lightboxNavCards])

  if (!loading && rows.length === 0) return null

  return (
    <section
      id="portfolio"
      className="section-with-bg relative overflow-x-clip px-4 py-10 sm:px-6 sm:py-12 md:px-8 md:py-14"
    >
      <style>{`
        @keyframes homepage-portfolio-marquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .homepage-portfolio-marquee-track {
          animation-name: homepage-portfolio-marquee;
          animation-timing-function: linear;
          animation-iteration-count: infinite;
          will-change: transform;
        }
        .homepage-portfolio-marquee-row[data-marquee-dir="right"] .homepage-portfolio-marquee-track {
          animation-direction: reverse;
        }
        @media (hover: hover) and (pointer: fine) {
          .homepage-portfolio-marquee-row:hover .homepage-portfolio-marquee-track {
            animation-play-state: paused;
          }
        }
        .homepage-portfolio-marquee-row:not([data-coarse-pointer="true"]):focus-within .homepage-portfolio-marquee-track {
          animation-play-state: paused;
        }
        .homepage-portfolio-marquee-row[data-paused="true"] .homepage-portfolio-marquee-track {
          animation-play-state: paused;
        }
        .homepage-portfolio-marquee-row[data-coarse-pointer="true"]:not([data-paused="true"]) .homepage-portfolio-marquee-track {
          animation-play-state: running;
        }
        .homepage-portfolio-scroll {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        .homepage-portfolio-scroll::-webkit-scrollbar {
          display: none;
        }
        @media (prefers-reduced-motion: reduce) {
          .homepage-portfolio-marquee-track {
            animation: none !important;
            transform: none !important;
          }
        }
      `}</style>

      <div className="relative z-10 mx-auto min-w-0 max-w-7xl">
        <div className="mb-8 text-center sm:mb-10">
          <h2 className="mb-3 font-heading text-2xl font-bold tracking-tight text-balance text-plum/90 dark:text-pearl sm:mb-3 sm:text-3xl md:text-4xl">
            {translations.title[language]}
          </h2>
          <p className="mx-auto max-w-2xl px-1 text-base leading-relaxed text-plum/80 dark:text-pearl/75 sm:text-[1.0625rem]">
            {translations.subtitle[language]}
          </p>
        </div>

        {!prefersReducedMotion ? (
          <div className="mb-5 flex justify-center sm:mb-6">
            <button
              type="button"
              className={
                isCoarse
                  ? 'inline-flex min-h-[40px] min-w-[6.5rem] items-center justify-center rounded-full border border-amethyst/25 bg-white/75 px-4 py-2 text-xs font-semibold tracking-wide text-plum/90 shadow-sm backdrop-blur-sm transition hover:border-amethyst/40 dark:border-lavender/22 dark:bg-white/[0.09] dark:text-pearl/92 dark:hover:border-lavender/35'
                  : 'inline-flex min-h-[36px] min-w-[6.5rem] items-center justify-center rounded-full border border-amethyst/20 bg-white/60 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-plum/80 shadow-sm backdrop-blur-sm transition hover:border-amethyst/35 dark:border-lavender/18 dark:bg-white/[0.07] dark:text-pearl/85'
              }
              aria-pressed={autoPaused}
              aria-label={pauseCopy.aria}
              onClick={() => setAutoPaused((v) => !v)}
            >
              {pauseCopy.label}
            </button>
          </div>
        ) : null}

        <div
          className={`mx-auto max-w-6xl space-y-10 sm:space-y-12 ${loading ? 'opacity-90' : 'opacity-100'}`}
          aria-busy={loading}
        >
          {rows.map((row) => (
            <FeaturedRow
              key={row.category}
              row={row}
              language={language}
              onOpenLightbox={setLightboxCard}
              prefersReducedMotion={prefersReducedMotion}
              autoPaused={autoPaused}
            />
          ))}
        </div>

        <div className="mx-auto mt-10 max-w-xl sm:mt-12" aria-labelledby="portfolio-cta-heading">
          <div className="surface-premium rounded-2xl p-6 text-center sm:p-8">
            <h3
              id="portfolio-cta-heading"
              className="font-heading text-xl font-bold tracking-tight text-balance text-plum/95 dark:text-pearl sm:text-2xl"
            >
              {translations.portfolioCta.heading[language]}
            </h3>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-plum/78 dark:text-pearl/72 sm:mt-4 sm:text-[0.9375rem]">
              {translations.portfolioCta.subline[language]}
            </p>
            <Link
              to="/kontakt"
              className="btn btn-primary mt-6 inline-flex min-h-[48px] w-full max-w-sm items-center justify-center px-8 py-3 text-base font-semibold shadow-md transition-all duration-300 hover:shadow-lg sm:mt-7 sm:w-auto sm:px-10 sm:py-3.5"
            >
              {translations.portfolioCta.button[language]}
            </Link>
          </div>
        </div>
      </div>

      {lightboxCard?.imageUrl && typeof document !== 'undefined'
        ? createPortal(
            <PortfolioImageLightbox
              language={language}
              imageUrl={lightboxCard.imageUrl}
              imageAlt={lightboxCard.imageAlt ?? lightboxCard.title}
              title={lightboxCard.title}
              description={lightboxCard.description}
              showNav={showLightboxNav}
              onClose={() => setLightboxCard(null)}
              onPrev={goLightboxPrev}
              onNext={goLightboxNext}
              badge={
                <span className="portfolio-lightbox-badge inline-flex max-w-full shrink-0 items-center justify-center gap-1.5 rounded-full border border-lavender/40 bg-lavender/15 px-3 py-1.5 text-xs font-semibold text-white sm:text-sm">
                  <span className="shrink-0">{categoryIcons[lightboxCard.category]}</span>
                  <span>{categoryLabelFor(lightboxCard.category)}</span>
                </span>
              }
            />,
            document.body
          )
        : null}
    </section>
  )
}
