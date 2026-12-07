import { diaLisboa } from './estatisticas'
import { comissao, totais } from './precos'

/** Produtos destas categorias contam no tipo da reserva; os outros (comida, bebidas, categorias criadas pela equipa...) contam como bar. */
export const SEM_BAR = ['experience', 'party', 'teambuilding', 'school', 'room', 'gift_card', 'other']

/** O mês (AAAA-MM) que fica n meses antes ou depois. */
export const outroMes = (mes: string, n: number) => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5)) - 1 + n, 1)).toISOString().slice(0, 7)

/** O que cada pessoa vendeu e os clientes pagaram, por mês, reserva e tipo, sem IVA.
 *  Cada produto é de quem o juntou; nos antigos, que não o dizem, é do responsável da reserva.
 *  Se a reserva só está paga em parte, conta essa parte de cada produto. */
export function vendasPagas(bookings: any[], eBar: (produto: unknown) => boolean) {
  return bookings.flatMap(b => {
    const t = totais(b)
    if (t.bruto <= 0) return []
    const meses = new Map<string, { pago: number; pagoEm: string }>()
    for (const p of b.pagamentos) {
      const dia = diaLisboa(p.data)
      const m = meses.get(dia.slice(0, 7)) ?? { pago: 0, pagoEm: '' }
      meses.set(dia.slice(0, 7), { pago: m.pago + p.valorCentimos, pagoEm: dia > m.pagoEm ? dia : m.pagoEm })
    }
    const grupos = new Map<string, { pessoa: string; tipo: string; linhas: any[] }>()
    for (const l of b.linhas) {
      const pessoa: string = l.utilizador?.id || b.responsavel?.id
      if (!pessoa || l.precoCentimos === 0) continue
      const tipo: string = b.tipo === 'sale' || eBar(l.produto) ? 'bar' : b.tipo
      const g = grupos.get(`${pessoa} ${tipo}`) ?? { pessoa, tipo, linhas: [] }
      g.linhas.push(l)
      grupos.set(`${pessoa} ${tipo}`, g)
    }
    return Array.from(meses).filter(([, m]) => m.pago !== 0).flatMap(([mes, m]) => Array.from(grupos.values(), ({ pessoa, tipo, linhas }) => ({
      pessoa, mes, tipo, id: String(b._id), numero: b.numero as string, nome: b.nomeCliente as string, pagoEm: m.pagoEm,
      produtos: linhas.map(l => `${l.quantidade}x ${l.nome}`).join(', '),
      base: Math.round((totais({ linhas }).liquido * m.pago) / (t.bruto + t.descontoGeral)),
    })))
  }).sort((a, b) => b.pagoEm.localeCompare(a.pagoEm))
}

/** O ano de uma pessoa, mês a mês: o que vendeu, a percentagem desse mês e o que ganhou. */
export function anoDeComissoes(ano: string, vendas: { mes: string; base: number }[], escaloes: Record<string, { de: number; percentagem: number }[]>) {
  return Array.from({ length: 12 }, (_, i) => {
    const mes = outroMes(`${ano}-01`, i)
    const base = vendas.reduce((s, v) => s + (v.mes === mes ? v.base : 0), 0)
    return { mes, base, ...comissao(base, escaloes[mes] ?? []) }
  })
}
