import { diaLisboa } from './estatisticas'
import { totais } from './precos'

/** Produtos destas categorias contam no tipo da reserva; os outros (comida, bebidas, categorias criadas pela equipa...) contam como bar. */
export const SEM_BAR = ['experience', 'party', 'teambuilding', 'school', 'room', 'gift_card', 'other']

/** Cada pessoa tem, em cada mês, uma percentagem para cada um destes tipos de venda. */
export const CATEGORIAS_COMISSAO = ['experiencias', 'festas', 'teambuilding', 'play_again', 'bar'] as const
export type CategoriaComissao = (typeof CATEGORIAS_COMISSAO)[number]
export type Percentagens = Partial<Record<CategoriaComissao, number>>
export type ProdutoComissao = { categoria?: string; codigo?: string }

/** Em que tipo de venda conta uma linha: pelo produto (Play Again, bar, festa, team building); os outros pelo tipo da reserva.
 *  Sem produto, numa venda ao balcão, é bar. Escolas, salas e o resto contam como Experiências. */
export function categoriaDaLinha(produto: ProdutoComissao | undefined, tipoReserva = ''): CategoriaComissao {
  if (produto?.codigo === 'play-again') return 'play_again'
  if (produto ? !SEM_BAR.includes(produto.categoria ?? 'other') : tipoReserva === 'sale') return 'bar'
  if (produto?.categoria === 'party') return 'festas'
  if (produto?.categoria === 'teambuilding') return 'teambuilding'
  if (tipoReserva === 'kids_party') return 'festas'
  if (tipoReserva === 'teambuilding') return 'teambuilding'
  return 'experiencias'
}

/** O que se ganha: em cada tipo, o vendido (sem IVA) vezes a percentagem desse tipo. */
export const ganho = (bases: Percentagens, p: Percentagens = {}) =>
  CATEGORIAS_COMISSAO.reduce((s, c) => s + Math.max(0, Math.round(((bases[c] ?? 0) * (p[c] ?? 0)) / 100)), 0)

/** O mês (AAAA-MM) que fica n meses antes ou depois. */
export const outroMes = (mes: string, n: number) => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5)) - 1 + n, 1)).toISOString().slice(0, 7)

/** O que cada pessoa vendeu e os clientes pagaram, por mês, reserva e tipo de venda (CATEGORIAS_COMISSAO), sem IVA.
 *  Cada produto é de quem o juntou; nos antigos, que não o dizem, é do responsável da reserva.
 *  Se a reserva só está paga em parte, conta essa parte de cada produto. */
export function vendasPagas(bookings: any[], produtoDe: (produto: unknown) => ProdutoComissao | undefined) {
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
      const tipo: string = categoriaDaLinha(l.produto ? produtoDe(l.produto) : undefined, b.tipo)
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

/** Quem vendeu mais trabalha mais horas por semana: `horas` a mais para o 1º, a descer por igual até 0 no último.
 *  Só leva quem vendeu alguma coisa; quem vendeu o mesmo fica no mesmo lugar. */
export function rankingDeVendas(vendido: Record<string, number>, horas = 3) {
  const valores = Array.from(new Set(Object.values(vendido).map(v => Math.max(0, v)))).sort((a, b) => b - a)
  return Object.entries(vendido)
    .filter(([, v]) => v > 0)
    .map(([id, v]) => ({ id, lugar: valores.indexOf(v) + 1 }))
    .map(x => ({ ...x, horas: valores.length > 1 ? (horas * (valores.length - x.lugar)) / (valores.length - 1) : 0 }))
    .sort((a, b) => a.lugar - b.lugar)
}

/** O ano de uma pessoa, mês a mês: o que vendeu (no total e em cada tipo) e o que ganhou com as percentagens desse mês. */
export function anoDeComissoes(ano: string, vendas: { mes: string; tipo: string; base: number }[], percentagens: Record<string, Percentagens>) {
  return Array.from({ length: 12 }, (_, i) => {
    const mes = outroMes(`${ano}-01`, i)
    const bases: Percentagens = {}
    for (const v of vendas) if (v.mes === mes) bases[v.tipo as CategoriaComissao] = (bases[v.tipo as CategoriaComissao] ?? 0) + v.base
    return { mes, base: Object.values(bases).reduce((s, x) => s + x, 0), bases, valor: ganho(bases, percentagens[mes]) }
  })
}
