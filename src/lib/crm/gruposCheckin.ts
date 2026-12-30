// Grupos do check-in: uma reserva grande dividida pelos funcionários (ex. 4 + 6). Partilhado entre o browser e a API.

export type Grupo = { lugares: number; pessoas: string[] } // pessoas = _id de quem fez check-in

export const MAX_GRUPOS = 20
export const MAX_LUGARES = 100

/** Reparte as pessoas por n grupos, o mais iguais possível: 10 em 3 -> 4, 3, 3. */
export const dividir = (total: number, n: number): Grupo[] =>
  Array.from({ length: n }, (_, i) => ({ lugares: Math.max(1, Math.floor(total / n) + (i < total % n ? 1 : 0)), pessoas: [] }))

/** Põe a pessoa no grupo (null = sem grupo), tirando-a de onde estava. */
export const mover = (grupos: Grupo[], pessoa: string, para: number | null): Grupo[] =>
  grupos.map((g, i) => {
    if (i === para && g.pessoas.includes(pessoa)) return g
    const outras = g.pessoas.filter(p => p !== pessoa)
    return { ...g, pessoas: i === para ? [...outras, pessoa] : outras }
  })

/** O que chega do browser: só pessoas desta reserva e cada uma num só grupo. null = pedido inválido. */
export function limparGrupos(corpo: unknown, daReserva: string[]): Grupo[] | null {
  if (!Array.isArray(corpo) || corpo.length > MAX_GRUPOS) return null
  const livres = new Set(daReserva)
  const grupos: Grupo[] = []
  for (const g of corpo) {
    if (!Number.isInteger(g?.lugares) || g.lugares < 1 || g.lugares > MAX_LUGARES || !Array.isArray(g.pessoas)) return null
    grupos.push({ lugares: g.lugares, pessoas: g.pessoas.filter((p: unknown) => typeof p === 'string' && livres.delete(p)) })
  }
  return grupos
}
