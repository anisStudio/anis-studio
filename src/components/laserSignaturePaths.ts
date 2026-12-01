// Coordinates traced in the approved 2172 × 724 artwork, then normalized 1:2.
// A terminates at (676,465); V has its own turning left arm and vertex (663,585).
export interface SignatureStroke {
  d: string
  shape?: string
  x?: number
  y?: number
  weight?: number
  maskWidth?: number
  duration?: number
  kind?: 'ribbon' | 'letter' | 'arc' | 'star'
  label?: string
}
const half = (d: string) => d.replace(/-?\d*\.?\d+/g, (n) => String(Number(n) / 2))
const glyphs: Record<string, string[]> = {
  A: ['M0 26 L10 0 L20 26', 'M4 17 H16'],
  N: ['M0 26 V0 L19 26 V0'],
  M: ['M0 26 V0 L12 22 L24 0 V26'],
  R: ['M0 26 V0 H10 C23 0 23 14 10 14 H0', 'M10 14 L22 26'],
  I: ['M5 0 V26'],
  J: ['M15 0 V19 C15 29 0 29 0 20'],
  V: ['M0 0 L10 26 L20 0'],
  C: ['M20 3 C-6 -11 -6 37 20 23'],
  E: ['M19 0 H0 V26 H19', 'M0 13 H15'],
  T: ['M0 0 H22', 'M11 0 V26'],
  Ć: ['M20 3 C-6 -11 -6 37 20 23', 'M10 -6 L16 -13'],
}
const name: SignatureStroke[] = []
let cursor = 425
for (const letter of 'ANAMARIJA VINCETIĆ') {
  if (letter === ' ') { cursor += 19; continue }
  for (const d of glyphs[letter]) name.push({ d, x: cursor, y: 194, weight: 2.9, kind: 'letter', label: letter })
  cursor += letter === 'I' ? 21 : letter === 'M' ? 36 : 32
}
export const signatureStrokes: SignatureStroke[] = [
  {
    label: 'A — ascending diagonal and independent descending terminal', kind: 'ribbon', duration: 1050, maskWidth: 22,
    d: half('M143 654 C264.5 651 388.5 504.25 517.5 372 L775.5 107.5 Q798 87 788.5 109 C782 139 737 241 706 312 C675 383 631 443 676 465'),
    shape: half('M143 654 C267 644 384.5 501 515 369 L776 105 C788 90 803 88 798 105 C788 139 743 241 712 312 C681 383 637 443 676 465 C625 443 669 383 700 312 C731 241 776 139 779 113 L780 107 C783 98 784 99 775 110 L520 375 C392.5 507.5 262 658 143 654 Z'),
  },
  {
    label: 'V — sweeping cross stroke, rounded turn and descending left arm', kind: 'ribbon', duration: 850, maskWidth: 22,
    d: half('M105 574 C120 492 266 403 428 352 C548 314 668 281 736 275 C777 267 785 285 768 327 C746 390 670 550 663 585'),
    shape: half('M105 574 C117 490 262 400 425 347 C542 309 660 279 729 270 C763 264 784 274 783 299 C782 341 731 431 696 513 C678 555 666 583 663 588 C656 591 650 582 654 568 C671 520 721 410 756 324 C770 293 773 282 753 279 C685 278 545 319 429 358 C263 410 135 499 105 574 Z'),
  },
  {
    label: 'V — distinct rising right arm and tapered upper terminal', kind: 'ribbon', duration: 800, maskWidth: 23,
    d: half('M663 585 C739 479.5 898 306.5 1041.5 216 C1136 163 1266.5 131.5 1337 173'),
    shape: half('M659 584 C712 470 891 296 1034 206 C1137 154 1313 130 1337 173 C1220 133 1135 172 1049 226 C905 317 766 489 675 581 C668 591 661 594 659 584 Z'),
  },
  {
    label: 'Circular hairline', kind: 'arc', duration: 180, weight: 1.2,
    d: half('M341 354 C328 228 418 125 563 82 C732 20 947 54 980 220 C989 300 950 354 901 378'),
  },
  ...name,
  {
    label: 'Tapered lower flourish', kind: 'ribbon', duration: 650, maskWidth: 15,
    d: half('M663 585 C737 492 965 472 1206 485 C1416 484 1521 521 1693 515 C1817 525 1914 505 1982 455'),
    shape: half('M662 585 C737 485 965 467 1206 480 C1416 479 1521 516 1693 510 C1817 520 1914 501 1982 455 C1906 517 1811 530 1692 520 C1527 525 1425 500 1207 490 C971 477 753 496 662 585 Z'),
  },
  {
    label: 'Filled four-point star', kind: 'star', duration: 230, maskWidth: 16,
    d: half('M1982 412 C1982 441 1972 449 1942 454 C1972 455 1982 464 1982 496 C1982 465 1991 455 2023 454 C1991 452 1982 441 1982 412 Z'),
    shape: half('M1982 412 C1982 441 1972 449 1942 454 C1972 455 1982 464 1982 496 C1982 465 1991 455 2023 454 C1991 452 1982 441 1982 412 Z'),
  },
]
export const signatureWaves = [
  half('M0 352 C115 327 147 181 327 178 C397 176 443 192 486 213 C412 164 331 151 258 174 C131 214 111 319 0 383 Z'),
  half('M100 662 C225 681 354 577 501 580 C659 585 680 701 906 660 C1091 626 1130 555 1275 547 C1090 570 1091 644 905 680 C674 724 635 603 502 596 C352 588 221 694 100 662 Z'),
  half('M221 600 C354 551 470 566 590 610 C720 657 822 674 963 635 C804 690 699 674 584 628 C464 582 359 564 221 600 Z'),
]
const travel = 13
const fixed = signatureStrokes.reduce((sum, stroke) => sum + (stroke.duration ?? 0), 0)
const letterDuration = (5650 - 120 - fixed - travel * (signatureStrokes.length - 1)) / name.length
let elapsed = 120
export const signatureTimeline = signatureStrokes.map((stroke) => {
  const start = elapsed
  const duration = stroke.duration ?? letterDuration
  elapsed += duration + travel
  return { start, duration, end: start + duration }
})
