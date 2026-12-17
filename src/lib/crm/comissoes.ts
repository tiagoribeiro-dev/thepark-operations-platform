import { diaLisboa } from './estatisticas'
import { totais } from './precos'

/** Produtos destas categorias contam no tipo da reserva; os outros (comida, bebidas, categorias criadas pela equipa...) contam como bar. */
export const SEM_BAR = ['experience', 'party', 'teambuilding', 'school', 'room', 'gift_card', 'other']

/** Cada pessoa tem, em cada mês, uma percentagem para cada um destes tipos de venda. */
export const CATEGORIAS_COMISSAO = ['experiencias', 'festas', 'teambuilding', 'play_again', 'bar'] as const
export type CategoriaComissao = (typeof CATEGORIAS_COMISSAO)[number]
export type Percentagens = Partial<Record<CategoriaComissao, number>>
export type ProdutoComissao = { categoria?: string; codigo?: string; comissao?: string }
/** 'fora' = produtos sem comissão (menus, bar aberto, salas...): contam para o total do mês mas não dão comissão. */
export type TipoVenda = CategoriaComissao | 'fora'
export type Bases = Partial<Record<TipoVenda, number>>

/** O plano da casa, sobre o valor sem IVA: as percentagens de toda a gente sobem com o que o The Park vendeu no mês (tudo). */
export const PLANO_COMISSOES: { ate: number; percentagens: Required<Percentagens> }[] = [
  { ate: 1_250_000, percentagens: { experiencias: 5, festas: 5, teambuilding: 5, play_again: 25, bar: 5 } },
  { ate: 2_500_000, percentagens: { experiencias: 10, festas: 10, teambuilding: 10, play_again: 30, bar: 10 } },
  { ate: Infinity, percentagens: { experiencias: 15, festas: 15, teambuilding: 15, play_again: 35, bar: 15 } },
]

/** As percentagens de uma pessoa num mês: as do escalão a que o The Park chegou, menos as que o admin mudou só para ela. */
export const percentagensDoMes = (vendidoPark: number, proprias: Percentagens = {}): Required<Percentagens> => ({
  ...PLANO_COMISSOES.find(e => vendidoPark < e.ate)!.percentagens,
  ...proprias,
})

/** Em que tipo de venda conta uma linha: o que o admin marcou no produto (colunas em Produtos; 'nenhuma' = sem comissão).
 *  Produto sem nada marcado (ex. acabado de criar): pela categoria e pelo tipo da reserva. Sem produto, numa venda ao balcão, é bar. */
export function categoriaDaLinha(produto: ProdutoComissao | undefined, tipoReserva = ''): TipoVenda {
  if (produto?.comissao === 'nenhuma') return 'fora'
  if ((CATEGORIAS_COMISSAO as readonly string[]).includes(produto?.comissao ?? '')) return produto!.comissao as CategoriaComissao
  if (produto?.codigo === 'play-again') return 'play_again'
  if (produto && ['room', 'gift_card'].includes(produto.categoria ?? '')) return 'fora'
  if (produto ? !SEM_BAR.includes(produto.categoria ?? 'other') : tipoReserva === 'sale') return 'bar'
  if (produto?.categoria === 'party') return 'festas'
  if (produto?.categoria === 'teambuilding') return 'teambuilding'
  if (tipoReserva === 'kids_party') return 'festas'
  if (tipoReserva === 'teambuilding') return 'teambuilding'
  return 'experiencias'
}

/** O que se ganha: em cada tipo, o vendido (sem IVA) vezes a percentagem desse tipo. */
export const ganho = (bases: Bases, p: Percentagens = {}) =>
  CATEGORIAS_COMISSAO.reduce((s, c) => s + Math.max(0, Math.round(((bases[c] ?? 0) * (p[c] ?? 0)) / 100)), 0)

/** O mês (AAAA-MM) que fica n meses antes ou depois. */
export const outroMes = (mes: string, n: number) => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5)) - 1 + n, 1)).toISOString().slice(0, 7)

/** O que cada pessoa vendeu e os clientes pagaram, por mês, reserva e tipo de venda (CATEGORIAS_COMISSAO), sem IVA.
 *  Cada produto é de quem o juntou; nos antigos, que não o dizem, é do responsável da reserva.
 *  Se a reserva só está paga em parte, conta essa parte de cada produto.
 *  Reserva de uma lead com várias pessoas (partilha): o que uma delas ou quem fez a reserva lá pôs divide-se por todas em partes iguais.
 *  Fica de fora o Play Again, que é sempre de quem o vendeu, e o que outra pessoa da equipa juntou depois. */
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
    const socios: string[] = (b.partilha ?? []).map((p: any) => p.id)
    const grupos = new Map<string, { pessoas: string[]; tipo: string; linhas: any[] }>()
    for (const l of b.linhas) {
      const pessoa: string = l.utilizador?.id || b.responsavel?.id
      if (!pessoa || l.precoCentimos === 0) continue
      const tipo: string = categoriaDaLinha(l.produto ? produtoDe(l.produto) : undefined, b.tipo)
      const pessoas = socios.length > 1 && tipo !== 'play_again' && [...socios, b.criadoPor?.id].includes(pessoa) ? socios : [pessoa]
      const g = grupos.get(`${pessoas} ${tipo}`) ?? { pessoas, tipo, linhas: [] }
      g.linhas.push(l)
      grupos.set(`${pessoas} ${tipo}`, g)
    }
    return Array.from(meses).filter(([, m]) => m.pago !== 0).flatMap(([mes, m]) => Array.from(grupos.values()).flatMap(({ pessoas, tipo, linhas }) => {
      const base = Math.round((totais({ linhas }).liquido * m.pago) / (t.bruto + t.descontoGeral))
      const ate = (i: number) => Math.round((base * i) / pessoas.length) // as partes somam sempre o total, ao cêntimo
      return pessoas.map((pessoa, i) => ({
        pessoa, mes, tipo, id: String(b._id), numero: b.numero as string, nome: b.nomeCliente as string, pagoEm: m.pagoEm,
        produtos: linhas.map(l => `${l.quantidade}x ${l.nome}`).join(', '),
        base: ate(i + 1) - ate(i),
        ...(pessoas.length > 1 ? { dividida: pessoas.length } : {}),
      }))
    }))
  }).sort((a, b) => b.pagoEm.localeCompare(a.pagoEm))
}

/** Pontos do ranking (Criar Horários): cada reserva criada, cada lead criada e o que se vendeu no bar (sem IVA) */
export const PONTOS = { reserva: 10, lead: 5, bar10Euros: 1 }
export function pontuacoes(ids: string[], c: { reservas: Record<string, number>; leads: Record<string, number>; barCentimos: Record<string, number> }) {
  return ids.map(id => {
    const reservas = c.reservas[id] ?? 0
    const leads = c.leads[id] ?? 0
    const bar = Math.floor(Math.max(0, c.barCentimos[id] ?? 0) / 1000) // 1 ponto por cada 10 €
    return { id, reservas, leads, bar, pontos: reservas * PONTOS.reserva + leads * PONTOS.lead + bar * PONTOS.bar10Euros }
  })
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

/** O que o The Park vendeu (tudo, de toda a gente, sem IVA) e os clientes pagaram, mês a mês: decide a linha do plano. */
export function vendasDoParkPorMes(bookings: any[]) {
  const total: Record<string, number> = {}
  for (const b of bookings) {
    const t = totais(b)
    if (t.bruto <= 0) continue
    const liquido = totais({ linhas: b.linhas }).liquido
    for (const p of b.pagamentos) {
      const mes = diaLisboa(p.data).slice(0, 7)
      total[mes] = (total[mes] ?? 0) + (liquido * p.valorCentimos) / (t.bruto + t.descontoGeral)
    }
  }
  return Object.fromEntries(Object.entries(total).map(([mes, v]) => [mes, Math.round(v)]))
}

/** O ano de uma pessoa, mês a mês: o que vendeu (no total e em cada tipo), a linha do plano, as percentagens desse mês e o que ganhou.
 *  proprias = as percentagens que o admin mudou só para essa pessoa, por mês; doPark = vendasDoParkPorMes. */
export function anoDeComissoes(ano: string, vendas: { mes: string; tipo: string; base: number }[], proprias: Record<string, Percentagens>, doPark: Record<string, number>) {
  return Array.from({ length: 12 }, (_, i) => {
    const mes = outroMes(`${ano}-01`, i)
    const bases: Bases = {}
    for (const v of vendas) if (v.mes === mes) bases[v.tipo as TipoVenda] = (bases[v.tipo as TipoVenda] ?? 0) + v.base
    const base = Object.values(bases).reduce((s, x) => s + x, 0)
    const escalao = PLANO_COMISSOES.findIndex(e => (doPark[mes] ?? 0) < e.ate)
    const percentagens = percentagensDoMes(doPark[mes] ?? 0, proprias[mes])
    return { mes, base, bases, escalao, percentagens, valor: ganho(bases, percentagens) }
  })
}
