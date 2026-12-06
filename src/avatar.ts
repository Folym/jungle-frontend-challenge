import { avatarLimit, avatarTypes } from './account'

const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const pngEnd = [0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]

function matchesBytes(bytes: Uint8Array, offset: number, signature: number[]) {
  return offset >= 0 && signature.every((value, index) => bytes[offset + index] === value)
}

function matchesImageFormat(bytes: Uint8Array, type: string) {
  switch (type) {
    case 'image/png':
      return matchesBytes(bytes, 0, pngSignature) && matchesBytes(bytes, bytes.length - pngEnd.length, pngEnd)
    case 'image/jpeg':
      return matchesBytes(bytes, 0, [0xff, 0xd8, 0xff])
    case 'image/webp':
      return matchesBytes(bytes, 0, [0x52, 0x49, 0x46, 0x46]) &&
        matchesBytes(bytes, 8, [0x57, 0x45, 0x42, 0x50]) &&
        new DataView(bytes.buffer).getUint32(4, true) + 8 === bytes.length
    default:
      return false
  }
}

export async function validAvatarDataUrl(value: string) {
  if (value.length > Math.ceil(avatarLimit / 3) * 4 + 40) return false
  const match = /^data:(image\/[\w-]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value)
  if (!match || !avatarTypes.includes(match[1]) || match[2].length % 4 !== 0) return false

  try {
    const [, type, encoded] = match
    const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0))
    if (bytes.length > avatarLimit || !matchesImageFormat(bytes, type)) return false
    const bitmap = await createImageBitmap(new Blob([bytes], { type }))
    bitmap.close()
    return true
  } catch {
    return false
  }
}
