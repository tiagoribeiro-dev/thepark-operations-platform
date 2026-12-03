import { timingSafeEqual } from 'crypto'

/** Compara a chave recebida com a esperada sem revelar nada pelo tempo de resposta. */
export function chaveCerta(recebida: string | null, esperada: string | undefined): boolean {
  if (!recebida || !esperada) return false
  const a = Buffer.from(recebida)
  const b = Buffer.from(esperada)
  return a.length === b.length && timingSafeEqual(a, b)
}
