import { useId, useLayoutEffect, useRef } from 'react'
import { signatureStrokes, signatureTimeline, signatureWaves } from './laserSignaturePaths'
import './LaserSignature.css'

interface LaserSignatureProps { language?: 'hr' | 'en' }

export default function LaserSignature({ language = 'hr' }: LaserSignatureProps) {
  const id = useId().replace(/:/g, '')
  const svgRef = useRef<SVGSVGElement>(null)

  useLayoutEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const paths = Array.from(svg.querySelectorAll<SVGPathElement>('[data-stroke]'))
    const lengths = paths.map((path) => path.getTotalLength())
    const beam = svg.querySelector<SVGGElement>('[data-beam]')!
    const focus = svg.querySelector<SVGGElement>('[data-focus]')!
    const trail = svg.querySelector<SVGGElement>('[data-trail]')!
    const tailPaths = Array.from(trail.querySelectorAll<SVGPathElement>('path'))
    const flash = svg.querySelector<SVGGElement>('[data-flash]')!
    const particles = Array.from(focus.querySelectorAll<SVGCircleElement>('[data-particle]'))
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let started = false
    let finished = false
    let startedAt: number | undefined
    let index = 0
    let observer: IntersectionObserver | undefined

    const finish = () => {
      finished = true
      cancelAnimationFrame(frame)
      observer?.disconnect()
      paths.forEach((path) => { path.style.strokeDashoffset = '0'; path.setAttribute('stroke-linecap', 'round') })
      beam.style.opacity = focus.style.opacity = trail.style.opacity = flash.style.opacity = '0'
      svg.dataset.state = 'complete'
    }
    const tick = (now: number) => {
      if (startedAt === undefined) startedAt = now
      const time = now - startedAt
      if (time >= 6000) { finish(); return }
      while (index < paths.length && time >= signatureTimeline[index].end) {
        paths[index].style.strokeDashoffset = '0'
        paths[index].setAttribute('stroke-linecap', 'round')
        index++
      }
      const active = signatureTimeline[index]
      const engraving = active && time >= active.start
      beam.style.opacity = focus.style.opacity = trail.style.opacity = engraving ? '1' : '0'
      if (engraving) {
        const progress = Math.min(1, (time - active.start) / active.duration)
        const distance = lengths[index] * progress
        const point = paths[index].getPointAtLength(distance)
        const stroke = signatureStrokes[index]
        const x = point.x + (stroke.x ?? 0)
        const y = point.y + (stroke.y ?? 0)
        paths[index].style.strokeDashoffset = String(1 - progress)
        // Beam and reveal share the very same arc-length position, including
        // each letter's translation. No interpolated jumps between strokes.
        beam.setAttribute('transform', `translate(${x} ${y})`)
        focus.setAttribute('transform', `translate(${x} ${y})`)
        const points = Array.from({ length: 7 }, (_, sample) => {
          const p = paths[index].getPointAtLength(Math.max(0, distance - (6 - sample) * 2))
          return `${sample ? 'L' : 'M'}${p.x + (stroke.x ?? 0)} ${p.y + (stroke.y ?? 0)}`
        })
        tailPaths.forEach((path) => path.setAttribute('d', points.join(' ')))
        particles.forEach((particle, n) => {
          const phase = ((time / 300 + n / particles.length) % 1)
          const angle = n * 2.4 - 1
          particle.setAttribute('cx', String(Math.cos(angle) * phase * 14))
          particle.setAttribute('cy', String(Math.sin(angle) * phase * 11 - phase * 4))
          particle.style.opacity = String((1 - phase) * 0.65)
        })
      }
      flash.style.opacity = time > 5650 ? String(Math.sin((time - 5650) / 350 * Math.PI) * 0.8) : '0'
      frame = requestAnimationFrame(tick)
    }
    paths.forEach((path) => { path.style.strokeDashoffset = '1'; path.setAttribute('stroke-linecap', 'butt') })
    svg.dataset.state = 'waiting'
    const onMotionChange = () => { if (motion.matches) finish() }
    motion.addEventListener('change', onMotionChange)
    if (motion.matches || !('IntersectionObserver' in window)) finish()
    else {
      observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.35 || started || finished) return
        started = true
        svg.dataset.state = 'engraving'
        observer?.disconnect()
        frame = requestAnimationFrame(tick)
      }, { threshold: 0.35 })
      observer.observe(svg)
    }
    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
      motion.removeEventListener('change', onMotionChange)
    }
  }, [])

  return (
    <div className="laser-signature">
      <svg ref={svgRef} viewBox="0 0 1086 362" role="img" aria-labelledby={`${id}-title ${id}-desc`}>
        <title id={`${id}-title`}>Anamarija Vincetić</title>
        <desc id={`${id}-desc`}>{language === 'hr'
          ? 'Autorski potpis: isprepleteni inicijali AV, ime Anamarija Vincetić i završna krivulja s četverokrakom zvjezdicom.'
          : 'Author signature: intertwined AV initials, the name Anamarija Vincetić and a curved flourish ending in a four-point star.'}</desc>
        <defs>
          <linearGradient id={`${id}-metal`} x1="0" y1="0" x2="0.8" y2="1">
            <stop className="signature-metal-1" /><stop offset="0.18" className="signature-metal-2" /><stop offset="0.43" className="signature-metal-3" /><stop offset="0.51" className="signature-metal-4" /><stop offset="0.6" className="signature-metal-2" /><stop offset="0.85" className="signature-metal-3" /><stop offset="1" className="signature-metal-1" />
          </linearGradient>
          <linearGradient id={`${id}-wave`}><stop stopColor="#b66de5" stopOpacity="0" /><stop offset="0.45" stopColor="#be8de2" stopOpacity="0.45" /><stop offset="1" stopColor="#f0caff" stopOpacity="0" /></linearGradient>
          <filter id={`${id}-relief`} x="-10%" y="-15%" width="120%" height="140%" colorInterpolationFilters="sRGB">
            <feDropShadow dx="0.7" dy="1.3" stdDeviation="1.15" floodColor="#321044" floodOpacity="0.28" />
          </filter>
          <filter id={`${id}-glow`} x="-100%" y="-100%" width="300%" height="300%" colorInterpolationFilters="sRGB"><feGaussianBlur stdDeviation="3" /></filter>
          <radialGradient id={`${id}-halo`}><stop stopColor="#fff5ff" stopOpacity="0.95" /><stop offset="0.22" stopColor="#eeabff" stopOpacity="0.85" /><stop offset="1" stopColor="#b64cff" stopOpacity="0" /></radialGradient>
          {signatureStrokes.map((stroke, n) => (
            <mask key={n} id={`${id}-reveal-${n}`} maskUnits="userSpaceOnUse" x="0" y="0" width="1086" height="362" style={{ maskType: 'luminance' }}>
              <path data-stroke="" data-part={stroke.label} d={stroke.d} transform={`translate(${stroke.x ?? 0} ${stroke.y ?? 0})`} fill="none" stroke="white" strokeWidth={stroke.maskWidth ?? (stroke.weight ?? 2) + 1} strokeLinecap="butt" strokeLinejoin="round" pathLength="1" strokeDasharray="1 1" />
            </mask>
          ))}
        </defs>
        <g className="signature-atmosphere" aria-hidden="true" fill={`url(#${id}-wave)`}>
          {signatureWaves.map((d, n) => <path key={n} d={d} />)}
        </g>
        <g strokeLinecap="round" strokeLinejoin="round" className="signature-art">
          {signatureStrokes.map((stroke, n) => (
            <g key={n} mask={`url(#${id}-reveal-${n})`} data-art-part={stroke.kind}>
              {stroke.shape ? <g filter={`url(#${id}-relief)`}>
                <path d={stroke.shape} fill={`url(#${id}-metal)`} />
                <path d={stroke.shape} fill="none" className="signature-rim" strokeWidth="0.55" />
              </g> : <path d={stroke.d} transform={`translate(${stroke.x ?? 0} ${stroke.y ?? 0})`} fill="none" stroke={stroke.kind === 'letter' ? 'var(--signature-letter-ink)' : 'var(--signature-arc-ink)'} strokeWidth={stroke.weight} />}
            </g>
          ))}
        </g>
        <g aria-hidden="true" className="signature-effects">
          <g data-trail="" opacity="0" fill="none" strokeLinecap="round">
            <path stroke="#d77bff" strokeWidth="10" opacity="0.65" filter={`url(#${id}-glow)`} />
            <path stroke="#ffe0ff" strokeWidth="2.4" opacity="0.95" />
          </g>
          <g data-beam="" opacity="0">
            <path d="M700 -480 L0 0" stroke="#b64cff" strokeWidth="11" opacity="0.6" filter={`url(#${id}-glow)`} />
            <path d="M700 -480 L0 0" stroke="#bd50ff" strokeWidth="4" />
            <path d="M700 -480 L0 0" stroke="#fff4ff" strokeWidth="1.35" />
          </g>
          <g data-focus="" opacity="0">
            <circle r="30" fill={`url(#${id}-halo)`} /><circle r="7" fill="#d884ff" opacity="0.8" /><circle r="3.6" fill="#fffaff" />
            {[0, 1, 2, 3, 4].map((n) => <circle key={n} data-particle="" r={n % 2 ? 0.75 : 1.1} fill="#ecb3ff" />)}
          </g>
          <g data-flash="" opacity="0" transform="translate(991 227)">
            <circle r="39" fill={`url(#${id}-halo)`} />
            <path d="M0 -23 Q0 0 23 0 Q0 0 0 23 Q0 0 -23 0 Q0 0 0 -23" fill="#fbeaff" />
          </g>
        </g>
      </svg>
    </div>
  )
}
