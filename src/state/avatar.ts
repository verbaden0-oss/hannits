/** Обработка пользовательской аватарки на клиенте: квадратный кроп 256×256 и сжатие в WebP/JPEG data URL. */

const AVATAR_SIZE = 256
const MAX_INPUT_BYTES = 15 * 1024 * 1024
const MAX_DATA_URL_LENGTH = 100_000

export type AvatarErrorCode = 'invalid-type' | 'too-large' | 'decode-failed'

export class AvatarError extends Error {
  readonly code: AvatarErrorCode
  constructor(code: AvatarErrorCode) {
    super(code)
    this.code = code
  }
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new AvatarError('decode-failed'))
    }
    reader.onerror = () => reject(new AvatarError('decode-failed'))
    reader.readAsDataURL(file)
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new AvatarError('decode-failed'))
    img.src = src
  })
}

function encodeCanvas(canvas: HTMLCanvasElement): string {
  const webp = canvas.toDataURL('image/webp', 0.84)
  if (webp.startsWith('data:image/webp') && webp.length <= MAX_DATA_URL_LENGTH) {
    return webp
  }
  const jpeg = canvas.toDataURL('image/jpeg', 0.84)
  if (jpeg.length <= MAX_DATA_URL_LENGTH) {
    return jpeg
  }
  return canvas.toDataURL('image/jpeg', 0.68)
}

/** Принимает файл изображения, обрезает по центру в квадрат 256×256 и возвращает компактный data URL. */
export async function processAvatarFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new AvatarError('invalid-type')
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new AvatarError('too-large')
  }

  const rawUrl = await readAsDataUrl(file)
  const img = await loadImage(rawUrl)

  const width = img.naturalWidth || img.width
  const height = img.naturalHeight || img.height
  if (!width || !height) {
    throw new AvatarError('decode-failed')
  }

  const side = Math.min(width, height)
  const sx = Math.round((width - side) / 2)
  const sy = Math.round((height - side) / 2)

  const canvas = document.createElement('canvas')
  canvas.width = AVATAR_SIZE
  canvas.height = AVATAR_SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new AvatarError('decode-failed')
  }

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE)

  const dataUrl = encodeCanvas(canvas)
  if (!dataUrl.startsWith('data:image/') || dataUrl.length > 120_000) {
    throw new AvatarError('decode-failed')
  }
  return dataUrl
}
