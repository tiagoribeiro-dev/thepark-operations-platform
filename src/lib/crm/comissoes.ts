import { totais } from './precos'

/** Produtos destas categorias contam no tipo da reserva; os outros (comida, bebidas, categorias criadas pela equipa...) contam como bar. */
export const SEM_BAR = ['experience', 'party', 'teambuilding', 'school', 'room', 'gift_card', 'other']

export const diaLisboa = (d: Date | string) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' })

/** O que uma pessoa vendeu e os clientes pagaram num mês (AAAA-MM), por reserva e por tipo, sem IVA.
 *  Cada produto é de quem o juntou; nos antigos, que não o dizem, é do responsável da reserva.
 *  Se a reserva só está paga em parte, conta essa parte de cada produto. */
export function vendasPagas(eu: string, bookings: any[], mes: string, eBar: (produto: unknown) => boolean) {
  return bookings.flatMap(b => {
    const t = totais(b)
    const pagamentos = b.pagamentos.filter((p: any) => diaLisboa(p.data).startsWith(mes))
    const { pago } = totais({ pagamentos })
    if (t.bruto <= 0 || pago === 0) return []
    const tipos = new Map<string, any[]>()
    for (const l of b.linhas) {
      if ((l.utilizador?.id || b.responsavel?.id) !== eu || l.precoCentimos === 0) continue
      const tipo = b.tipo === 'sale' || eBar(l.produto) ? 'bar' : b.tipo
      tipos.set(tipo, [...(tipos.get(tipo) ?? []), l])
    }
    const pagoEm: string = pagamentos.map((p: any) => diaLisboa(p.data)).sort().pop()
    return Array.from(tipos, ([tipo, linhas]) => ({
      tipo, id: String(b._id), numero: b.numero as string, nome: b.nomeCliente as string, pagoEm,
      produtos: linhas.map(l => `${l.quantidade}x ${l.nome}`).join(', '),
      base: Math.round((totais({ linhas }).liquido * pago) / (t.bruto + t.descontoGeral)),
    }))
  }).sort((a, b) => b.pagoEm.localeCompare(a.pagoEm))
}
