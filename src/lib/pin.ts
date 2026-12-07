// O PIN de cada pessoa e os aparelhos onde ela já entrou (só servidor).
// O PIN guarda-se cifrado (e não em hash como a password) porque os admins têm de o conseguir ver.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

const chave = (para: string) => createHash('sha256').update(`${para}:${process.env.NEXTAUTH_SECRET}`).digest()

export function cifrarPin(pin: string, id: string): string {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', chave('pin'), iv).setAAD(Buffer.from(id))
  const dados = Buffer.concat([c.update(pin, 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), dados]).toString('base64')
}

/** null = a pessoa ainda não tem PIN (ou o NEXTAUTH_SECRET mudou e tem de criar outro). */
export function decifrarPin(cifra: unknown, id: string): string | null {
  if (typeof cifra !== 'string') return null
  try {
    const b = Buffer.from(cifra, 'base64')
    const d = createDecipheriv('aes-256-gcm', chave('pin'), b.subarray(0, 12)).setAAD(Buffer.from(id)).setAuthTag(b.subarray(12, 28))
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')
  } catch {
    return null
  }
}

// --- Aparelhos conhecidos: cookie com os ids de quem já entrou nele, assinado para não se poder inventar ---

export const COOKIE_APARELHO = 'aparelho'
const assinatura = (ids: string) => createHmac('sha256', chave('aparelho')).update(ids).digest('hex')

export function quemEntrouAqui(cookie: string | undefined): string[] {
  const [ids = '', sig = ''] = (cookie ?? '').split('.')
  const certa = assinatura(ids)
  if (sig.length !== certa.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(certa))) return []
  return ids.split('-')
}

export function juntarAoAparelho(cookie: string | undefined, id: string): string {
  const ids = [id, ...quemEntrouAqui(cookie).filter(x => x !== id)].slice(0, 40).join('-')
  return `${ids}.${assinatura(ids)}`
}
