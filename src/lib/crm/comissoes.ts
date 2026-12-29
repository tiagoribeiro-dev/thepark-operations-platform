import { semEspacos } from './documentos'
import { totais } from './precos'

/** Produtos destas categorias contam no tipo da reserva; os outros (comida, bebidas, categorias criadas pela equipa...) contam como bar. */
export const SEM_BAR = ['experience', 'party', 'teambuilding', 'school', 'room', 'gift_card', 'other']

/** Em que tipo de venda conta cada produto. Os quatro primeiros são "Experiências VR" no plano: têm todos a mesma percentagem. */
export const CATEGORIAS_COMISSAO = ['experiencias', 'festas', 'teambuilding', 'play_again', 'bar'] as const
export type CategoriaComissao = (typeof CATEGORIAS_COMISSAO)[number]
export type ProdutoComissao = { categoria?: string; codigo?: string; comissao?: string }
/** 'fora' = o que não dá comissão (menus, bar aberto, salas, experiências de reservas feitas no site...). */
export type TipoVenda = CategoriaComissao | 'fora'
export type Bases = Partial<Record<TipoVenda, number>>

/** O plano do chefe (26 dez 2026), sempre sem IVA: a percentagem das experiências depende do que o The Park já faturou nesse mês. */
export const PLANO_COMISSOES = [
  { ate: 1_500_000, percentagem: 0 },
  { ate: 2_000_000, percentagem: 10 },
  { ate: 2_500_000, percentagem: 15 },
  { ate: Infinity, percentagem: 20 },
]
/** O bar dá sempre o mesmo, a quem o vende. */
export const COMISSAO_BAR = 15
export const escalaoDe = (faturado: number) => PLANO_COMISSOES.findIndex(e => faturado < e.ate)

/** A percentagem de uma venda feita quando o The Park já tinha faturado `antes`: cada uma só conta na parcela que passa o limite
 *  (14 900 € + 300 € -> 100 € a 0% e 200 € a 10% = 20 €, ou seja 6,67%). */
export function percentagemDaVenda(antes: number, valor: number) {
  if (valor <= 0) return 0
  let de = 0
  return PLANO_COMISSOES.reduce((s, e) => {
    const parcela = Math.max(0, Math.min(antes + valor, e.ate) - Math.max(antes, de))
    de = e.ate
    return s + parcela * e.percentagem
  }, 0) / valor
}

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

/** Quanto se vai ganhar com uma venda, com a percentagem em que o mês vai. */
// shortcut: uma venda que passa um limite mostra aqui a percentagem de antes dele; a página Comissões faz a conta certa por parcelas
export const ganho = (bases: Bases, percentagem: number) =>
  CATEGORIAS_COMISSAO.reduce((s, c) => s + Math.round(((bases[c] ?? 0) * (c === 'bar' ? COMISSAO_BAR : percentagem)) / 100), 0)

/** O mês (AAAA-MM) que fica n meses antes ou depois. */
export const outroMes = (mes: string, n: number) => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5)) - 1 + n, 1)).toISOString().slice(0, 7)

type Parte = { pessoa: string; peso: number; parte?: 'criou' | 'fechou'; dividida?: number }
/** Pesos de cada pessoa no que se vende numa reserva de uma lead: quem criou 3 por cada uma das n que fecharam, e cada uma destas 7 (30% / 70%).
 *  criou '' = pedido feito pelo cliente no site: os 30% não vão para ninguém. */
function partesDoNegocio(criou: string | undefined, fecharam: string[]): Parte[] {
  const n = fecharam.length > 1 ? { dividida: fecharam.length } : {}
  if (criou === undefined || (fecharam.length === 1 && fecharam[0] === criou)) return fecharam.map(pessoa => ({ pessoa, peso: 1, ...n }))
  return [{ pessoa: criou, peso: 3 * fecharam.length, parte: 'criou' }, ...fecharam.map(pessoa => ({ pessoa, peso: 7, parte: 'fechou' as const, ...n }))]
}

const momento = (d: Date | string) => new Date(d).toLocaleString('sv-SE', { timeZone: 'Europe/Lisbon' }) // AAAA-MM-DD HH:MM:SS

/** O que cada pessoa vendeu e os clientes pagaram, por mês, reserva e tipo de venda (CATEGORIAS_COMISSAO), sem IVA.
 *  Cada produto é de quem o juntou; nos antigos, que não o dizem, é do responsável da reserva.
 *  Se a reserva só está paga em parte, conta essa parte de cada produto.
 *  Reserva feita no site: as experiências não dão comissão, mesmo as que a equipa junte depois.
 *  Reserva de uma lead: as experiências que quem a fechou lá pôs (quem fez a reserva, ou as pessoas da lead se eram várias: partilha)
 *  dividem-se 30% para quem criou a lead (criouLead, ver criadorDaLead) e 70% para quem a fechou, em partes iguais.
 *  O bar e o Play Again são sempre de quem os vendeu, e o que outra pessoa juntou depois é dela.
 *  quando, total e documentos: para saber em que escalão caiu (ver comComissao). */
export function vendasPagas(bookings: any[], produtoDe: (produto: unknown) => ProdutoComissao | undefined) {
  return bookings.flatMap(b => {
    const t = totais(b)
    if (t.bruto <= 0) return []
    const meses = new Map<string, { pago: number; quando: string }>()
    for (const p of b.pagamentos) {
      if (p.voucher) continue // um voucher de compensação já deu comissão a quem fez a primeira reserva
      const quando = momento(p.data)
      const m = meses.get(quando.slice(0, 7)) ?? { pago: 0, quando: '' }
      meses.set(quando.slice(0, 7), { pago: m.pago + p.valorCentimos, quando: quando > m.quando ? quando : m.quando })
    }
    const documentos: string[] = [b.fatura?.numero, ...(b.faturasAntigas ?? []).map((f: any) => f.numero), ...(b.documentos ?? []), ...b.pagamentos.map((p: any) => p.fatura)].filter(Boolean).map(semEspacos)
    const parteDoMes = (linhas: any[], pago: number) => Math.round((totais({ linhas }).liquido * pago) / (t.bruto + t.descontoGeral))
    const socios: string[] = (b.partilha ?? []).map((p: any) => p.id)
    const grupos = new Map<string, { partes: Parte[]; tipo: string; linhas: any[] }>()
    for (const l of b.linhas) {
      const pessoa: string = l.utilizador?.id || b.responsavel?.id
      if (!pessoa || l.precoCentimos === 0) continue
      const categoria = categoriaDaLinha(l.produto ? produtoDe(l.produto) : undefined, b.tipo)
      const daReserva = ['experiencias', 'festas', 'teambuilding'].includes(categoria)
      const tipo = daReserva && b.origem === 'website' ? 'fora' : categoria
      const doNegocio = daReserva && [...socios, b.criadoPor?.id].includes(pessoa)
      const partes = doNegocio ? partesDoNegocio(b.criouLead?.id, socios.length > 1 ? socios : [pessoa]) : [{ pessoa, peso: 1 }]
      const chave = `${tipo} ${JSON.stringify(partes)}`
      const g = grupos.get(chave) ?? { partes, tipo, linhas: [] }
      g.linhas.push(l)
      grupos.set(chave, g)
    }
    return Array.from(meses).filter(([, m]) => m.pago !== 0).flatMap(([mes, m]) => Array.from(grupos.values()).flatMap(({ partes, tipo, linhas }) => {
      const base = parteDoMes(linhas, m.pago)
      const total = partes.reduce((s, p) => s + p.peso, 0)
      let ate = 0 // as partes somam sempre o total, ao cêntimo
      return partes.map(({ peso, ...parte }) => {
        const antes = Math.round((base * ate) / total)
        ate += peso
        return {
          ...parte, mes, tipo, id: String(b._id), numero: b.numero as string, nome: b.nomeCliente as string,
          pagoEm: m.quando.slice(0, 10), quando: m.quando, total: parteDoMes(b.linhas, m.pago), documentos,
          produtos: linhas.map(l => `${l.quantidade}x ${l.nome}`).join(', '),
          base: Math.round((base * ate) / total) - antes,
        }
      })
    }))
  }).filter(v => v.pessoa).sort((a, b) => b.pagoEm.localeCompare(a.pagoEm))
}

/** O que o The Park faturou num mês, sem IVA, documento a documento (notas de crédito negativas); quando = AAAA-MM-DD HH:MM:SS em Lisboa. */
export type Faturado = { quando: string; centimos: number; numero: string }[]

/** Junta a cada venda a percentagem e a comissão, pelo que o The Park já tinha faturado nesse mês quando o cliente pagou.
 *  A reserva conta como uma venda só (com o menu e o resto), por isso passar um limite reparte-se por tudo o que lá está. */
export function comComissao(vendas: ReturnType<typeof vendasPagas>, faturado: Record<string, Faturado>) {
  return vendas.map(({ quando, total, documentos, ...v }) => {
    const antes = () => (faturado[v.mes] ?? []).reduce((s, d) => (d.quando < quando && !documentos.includes(d.numero) ? s + d.centimos : s), 0)
    const percentagem = v.tipo === 'fora' ? 0 : v.tipo === 'bar' ? COMISSAO_BAR : percentagemDaVenda(antes(), Math.abs(total))
    return { ...v, percentagem, valor: Math.round((v.base * percentagem) / 100) }
  })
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

/** O ano de uma pessoa, mês a mês: o que vendeu e o que ganhou, ao todo, nas experiências (com o Play Again) e no bar. */
export function anoDeComissoes(ano: string, vendas: { mes: string; tipo: string; base: number; valor: number }[]) {
  return Array.from({ length: 12 }, (_, i) => {
    const mes = outroMes(`${ano}-01`, i)
    const soma = (entra: (tipo: string) => boolean) => vendas.reduce((s, v) => (v.mes === mes && entra(v.tipo) ? { base: s.base + v.base, valor: s.valor + v.valor } : s), { base: 0, valor: 0 })
    return { mes, ...soma(() => true), experiencias: soma(tipo => tipo !== 'bar' && tipo !== 'fora'), bar: soma(tipo => tipo === 'bar') }
  })
}
