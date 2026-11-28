import {
  approvedLrcProducts,
  averageRgbHex,
  edgePixels,
  LRC_FRAME_FALLBACK,
} from './lrcCatalog'

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Fotografiju nije moguće pročitati.'))
    image.src = url
  })
}

/** Catalog frame color for a public LRC photo path, if known. */
export function lrcFrameColorForSrc(src: string): string | null {
  const path = src.trim()
  if (!path) return null
  for (const product of approvedLrcProducts()) {
    const photo = product.photos.find((p) => p.src === path)
    if (photo?.frame) return photo.frame
  }
  return null
}

/** Average left / right edge columns for cream side fills. */
export async function sampleSideEdgeColors(
  src: string,
  fallback: string = LRC_FRAME_FALLBACK
): Promise<{ left: string; right: string }> {
  try {
    const image = await loadImage(src)
    const sourceWidth = image.naturalWidth
    const sourceHeight = image.naturalHeight
    if (sourceWidth < 1 || sourceHeight < 1) return { left: fallback, right: fallback }

    const scale = Math.min(1, 96 / Math.max(sourceWidth, sourceHeight))
    const width = Math.max(2, Math.round(sourceWidth * scale))
    const height = Math.max(1, Math.round(sourceHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return { left: fallback, right: fallback }
    context.drawImage(image, 0, 0, width, height)
    const { data } = context.getImageData(0, 0, width, height)

    const leftSamples: Array<[number, number, number]> = []
    const rightSamples: Array<[number, number, number]> = []
    const take = (x: number, y: number, into: Array<[number, number, number]>) => {
      const offset = (y * width + x) * 4
      if ((data[offset + 3] ?? 0) < 16) return
      into.push([data[offset] ?? 0, data[offset + 1] ?? 0, data[offset + 2] ?? 0])
    }
    for (let y = 0; y < height; y += 1) {
      take(0, y, leftSamples)
      if (width > 2) take(1, y, leftSamples)
      take(width - 1, y, rightSamples)
      if (width > 2) take(width - 2, y, rightSamples)
    }

    return {
      left: averageRgbHex(leftSamples) || fallback,
      right: averageRgbHex(rightSamples) || fallback,
    }
  } catch {
    return { left: fallback, right: fallback }
  }
}

/**
 * Boja okvira je prosjek lijevog i desnog ruba.
 * Cijeli kadar ostaje u datoteci: platno samo mjeri boju i ne izrezuje sliku.
 */
export async function frameColorFromImageFile(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const image = await loadImage(url)
    const sourceWidth = image.naturalWidth
    const sourceHeight = image.naturalHeight
    if (sourceWidth < 1 || sourceHeight < 1) return LRC_FRAME_FALLBACK
    const scale = Math.min(1, 128 / Math.max(sourceWidth, sourceHeight))
    const width = Math.max(1, Math.round(sourceWidth * scale))
    const height = Math.max(1, Math.round(sourceHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return LRC_FRAME_FALLBACK
    context.drawImage(image, 0, 0, width, height)
    const pixels = context.getImageData(0, 0, width, height)
    return averageRgbHex(edgePixels(width, height, pixels.data))
  } finally {
    URL.revokeObjectURL(url)
  }
}
