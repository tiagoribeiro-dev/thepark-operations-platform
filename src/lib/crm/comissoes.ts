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

type Parte = { pessoa: string; peso: number; parte?: 'criou' | 'fechou'; dividida?: number }
/** Pesos de cada pessoa no que se vende numa reserva de uma lead: quem criou 3 por cada uma das n que fecharam, e cada uma destas 7 (30% / 70%). */
function partesDoNegocio(criou: string | undefined, fecharam: string[]): Parte[] {
  const n = fecharam.length > 1 ? { dividida: fecharam.length } : {}
  if (!criou || (fecharam.length === 1 && fecharam[0] === criou)) return fecharam.map(pessoa => ({ pessoa, peso: 1, ...n }))
  return [{ pessoa: criou, peso: 3 * fecharam.length, parte: 'criou' }, ...fecharam.map(pessoa => ({ pessoa, peso: 7, parte: 'fechou' as const, ...n }))]
}

/** O que cada pessoa vendeu e os clientes pagaram, por mês, reserva e tipo de venda (CATEGORIAS_COMISSAO), sem IVA.
 *  Cada produto é de quem o juntou; nos antigos, que não o dizem, é do responsável da reserva.
 *  Se a reserva só está paga em parte, conta essa parte de cada produto.
 *  Reserva de uma lead: o que quem a fechou lá pôs (quem fez a reserva, ou as pessoas da lead se eram várias: partilha) divide-se
 *  30% para quem criou a lead (criouLead, só se for da equipa) e 70% para quem a fechou, em partes iguais. Sem criador, ou se foi
 *  ele sozinho a fechar, é tudo de quem fechou. Fica de fora o Play Again, que é sempre de quem o vendeu, e o que outra pessoa juntou depois. */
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
    const grupos = new Map<string, { partes: Parte[]; tipo: string; linhas: any[] }>()
    for (const l of b.linhas) {
      const pessoa: string = l.utilizador?.id || b.responsavel?.id
      if (!pessoa || l.precoCentimos === 0) continue
      const tipo: string = categoriaDaLinha(l.produto ? produtoDe(l.produto) : undefined, b.tipo)
      const doNegocio = tipo !== 'play_again' && [...socios, b.criadoPor?.id].includes(pessoa)
      const partes = doNegocio ? partesDoNegocio(b.criouLead?.id, socios.length > 1 ? socios : [pessoa]) : [{ pessoa, peso: 1 }]
      const chave = `${tipo} ${JSON.stringify(partes)}`
      const g = grupos.get(chave) ?? { partes, tipo, linhas: [] }
      g.linhas.push(l)
      grupos.set(chave, g)
    }
    return Array.from(meses).filter(([, m]) => m.pago !== 0).flatMap(([mes, m]) => Array.from(grupos.values()).flatMap(({ partes, tipo, linhas }) => {
      const base = Math.round((totais({ linhas }).liquido * m.pago) / (t.bruto + t.descontoGeral))
      const total = partes.reduce((s, p) => s + p.peso, 0)
      let ate = 0 // as partes somam sempre o total, ao cêntimo
      return partes.map(({ peso, ...parte }) => {
        const antes = Math.round((base * ate) / total)
        ate += peso
        return {
          ...parte, mes, tipo, id: String(b._id), numero: b.numero as string, nome: b.nomeCliente as string, pagoEm: m.pagoEm,
          produtos: linhas.map(l => `${l.quantidade}x ${l.nome}`).join(', '),
          base: Math.round((base * ate) / total) - antes,
        }
      })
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
