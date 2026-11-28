import { useEffect, useState } from 'react'
import clsx from 'clsx'
import { LRC_FRAME_FALLBACK, softenLrcFrame } from '../lib/lrcCatalog'
import { lrcFrameColorForSrc, sampleSideEdgeColors } from '../lib/lrcPhotoFrame'

/**
 * Full-bleed LRC photo in a fixed frame: contain (no crop), cream side fills
 * from left/right edges, soft blur blend. Shared by admin thumbs and homepage LRC cards.
 */
export function LrcFramedPhoto({
  src,
  alt,
  frame,
  className,
  /** Leave cream below the product (e.g. for carousel dots overlay). */
  bottomSafe = false,
}: {
  src: string
  alt: string
  /** Optional known catalog frame color; otherwise looked up / sampled. */
  frame?: string
  className?: string
  bottomSafe?: boolean
}) {
  const fallback = frame || lrcFrameColorForSrc(src) || LRC_FRAME_FALLBACK
  const [sides, setSides] = useState({ left: fallback, right: fallback })

  useEffect(() => {
    let cancelled = false
    setSides({ left: fallback, right: fallback })
    void sampleSideEdgeColors(src, fallback).then((next) => {
      if (!cancelled) setSides(next)
    })
    return () => {
      cancelled = true
    }
  }, [src, fallback])

  const leftSoft = softenLrcFrame(sides.left)
  const rightSoft = softenLrcFrame(sides.right)

  return (
    <span className={clsx('overflow-hidden', className)} style={{ backgroundColor: sides.left }}>
      <img
        src={src}
        alt=""
        aria-hidden
        loading="lazy"
        decoding="async"
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full scale-[1.15] object-cover blur-2xl"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: `linear-gradient(90deg, ${leftSoft} 0%, ${sides.left}88 18%, transparent 38%, transparent 62%, ${sides.right}88 82%, ${rightSoft} 100%)`,
        }}
      />
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        draggable={false}
        className="absolute left-1/2 max-w-full -translate-x-1/2 object-contain object-center"
        style={{
          top: 0,
          // Reserve cream under the product for overlay carousel dots (~32px).
          bottom: bottomSafe ? 32 : 0,
          maxHeight: bottomSafe ? 'calc(100% - 32px)' : '100%',
          marginTop: 'auto',
          marginBottom: 'auto',
          boxShadow: `0 0 36px 22px ${sides.left}, 0 0 36px 22px ${sides.right}`,
        }}
      />
    </span>
  )
}
