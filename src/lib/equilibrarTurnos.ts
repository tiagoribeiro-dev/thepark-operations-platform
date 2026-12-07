export type Turno = { dia: number; inicio: number; fim: number; pessoa: string } // inicio e fim em meias horas

/**
 * Dá e troca turnos entre pessoas até as horas ficarem o mais iguais possível.
 * @param extra horas a mais que cada pessoa deve ter (o ranking de vendas)
 * @param pode se a pessoa pode fazer o turno; `outros` são os turnos que não estão a ser trocados
 */
export function equilibrarTurnos(
  iniciais: Turno[],
  pessoas: string[],
  extra: Record<string, number>,
  pode: (pessoa: string, turno: Turno, outros: Turno[]) => boolean,
): Turno[] {
  const turnos = iniciais.map(t => ({ ...t }))
  const horas = (t: Turno) => (t.fim - t.inicio) / 2
  const conta: Record<string, number> = {}
  for (const p of pessoas) conta[p] = -(extra[p] ?? 0)
  for (const t of turnos) conta[t.pessoa] += horas(t)

  // Só aceita quem não tem outro turno nesse dia
  const aceita = (p: string, t: Turno, sem?: Turno) => {
    const outros = turnos.filter(x => x !== t && x !== sem)
    return !outros.some(x => x.pessoa === p && x.dia === t.dia) && pode(p, t, outros)
  }
  // Quanto melhora passar d horas de a para b (0 ou menos = não melhora)
  const ganho = (a: string, b: string, d: number) => d * (conta[a] - conta[b] - d)

  for (let voltas = 0; voltas < 1000; voltas++) {
    let melhor = 1e-9
    let fazer: (() => void) | null = null
    const passar = (t: Turno, para: string) => {
      conta[t.pessoa] -= horas(t)
      conta[para] += horas(t)
      t.pessoa = para
    }
    for (const t of turnos) {
      const a = t.pessoa
      for (const b of pessoas) {
        const g = b === a ? 0 : ganho(a, b, horas(t))
        if (g > melhor && aceita(b, t)) {
          melhor = g
          fazer = () => passar(t, b)
        }
      }
      for (const u of turnos) {
        const b = u.pessoa
        const d = horas(t) - horas(u)
        const g = b === a || d <= 0 ? 0 : ganho(a, b, d)
        if (g > melhor && aceita(b, t, u) && aceita(a, u, t)) {
          melhor = g
          fazer = () => { passar(t, b); passar(u, a) }
        }
      }
    }
    if (!fazer) break
    fazer()
  }
  return turnos
}
