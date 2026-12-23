const LONGEST_SIDE = 720
const MAX_BYTES = 300_000

const encode = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => { canvas.toBlob(resolve, type, quality) })

/** Shrinks a photo until it fits the API limit. Safari cannot write WebP and answers with PNG, so JPEG is the fallback. */
export async function shrink(file: File): Promise<Blob | null> {
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) return null
  const canvas = document.createElement('canvas')
  const draw = canvas.getContext('2d')!
  for (const side of [LONGEST_SIDE, 480, 320]) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    draw.fillStyle = '#fff'
    draw.fillRect(0, 0, canvas.width, canvas.height)
    draw.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    for (const type of ['image/webp', 'image/jpeg']) {
      const blob = await encode(canvas, type, 0.8)
      if (blob?.type === type && blob.size <= MAX_BYTES) return blob
    }
  }
  return null
}
