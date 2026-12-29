// Shared by the website (to open letters) and build.mjs (to lock them).
const ROUNDS = 600000

export const normalize = s => s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')

const bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0))

export async function deriveKey(name, code, salt) {
  const secret = new TextEncoder().encode(JSON.stringify([normalize(name), normalize(code)]))
  const base = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

// Returns { name, letter, picture? }, or null when the name and code match nobody.
export async function unlock({ salt, items }, name, code) {
  const key = await deriveKey(name, code, bytes(salt))
  for (const { iv, data } of items) {
    try {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(iv) }, key, bytes(data))
      return JSON.parse(new TextDecoder().decode(plain))
    } catch { /* not this friend's letter */ }
  }
  return null
}
