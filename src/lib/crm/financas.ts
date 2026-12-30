// As contas da Gestão Financeira. Não importar aqui nada só de servidor. Valores em cêntimos.
import { diasEntre, somarDias } from './estatisticas'

export const GRUPOS_VENDA = ['experiencias', 'festas', 'teambuilding', 'escolas', 'catering', 'bar', 'vales', 'outros'] as const
export type GrupoVenda = (typeof GRUPOS_VENDA)[number]
export const TAXAS_IVA = [0, 6, 13, 23] as const
/** As que se escrevem à mão */
export const CATEGORIAS_DESPESA = ['renda', 'contas', 'bar', 'catering', 'franchise', 'equipa', 'marketing', 'programas', 'manutencao', 'outras'] as const
export type CategoriaDespesa = (typeof CATEGORIAS_DESPESA)[number]
/** As que o Office já sabe, e depois as escritas */
export const CUSTOS = ['horas', 'comissoes', 'anuncios', ...CATEGORIAS_DESPESA] as const
export type Custo = (typeof CUSTOS)[number]

const BAR = /café|chá|água|refrigerante|cerveja|vinho|champanhe|gin|whisky|chocolate|gelado|pastilha|snack|comida|\blata\b/i
/** Em que grupo entra um produto da fatura, pela categoria dele no Cloudware e pelo nome */
export function grupoDe(titulo: string, categoria = ''): GrupoVenda {
  // After School Legends e Weekend Warriors são as festas de semana e de fim de semana
  if (/festas? anivers/i.test(categoria) || /anivers|after school|weekend warriors/i.test(titulo)) return 'festas'
  if (/school trip|escola|visita de estudo/i.test(titulo)) return 'escolas'
  if (/gift|voucher|vale |cartão presente/i.test(titulo)) return 'vales'
  if (/team ?building/i.test(categoria)) return 'teambuilding'
  if (/bar aberto|bebidas/i.test(titulo)) return 'bar'
  if (/catering/i.test(categoria) || /^menu/i.test(titulo)) return 'catering'
  if (/experiência/i.test(categoria)) return 'experiencias'
  return BAR.test(`${categoria} ${titulo}`) ? 'bar' : 'outros'
}

const cent = (v: unknown) => Math.round(Number(v || 0) * 100)
/** Reparte um total na proporção das partes; a soma dá sempre o total, ao cêntimo */
function repartir(partes: number[], total: number) {
  const soma = partes.reduce((s, p) => s + p, 0)
  let ate = 0, dado = 0
  return partes.map((p, i) => {
    ate += p
    const agora = i === partes.length - 1 || !soma ? total : Math.round((total * ate) / soma)
    const v = agora - dado
    dado = agora
    return v
  })
}

/** Um documento do Cloudware (fatura ou nota de crédito) como se guarda. O desconto geral reparte-se pelos produtos. */
export function lerFatura(d: any, categoriaDe: (produto: number) => string | undefined) {
  const sinal = /^NC/.test(d.number) ? -1 : 1
  const itens: any[] = d.items?.length ? d.items : [{ title: '', qty: 1, amounts: { gross_total: d.amount_gross, net_total: d.amount_net } }]
  const bruto = repartir(itens.map(i => cent(i.amounts.gross_total)), cent(d.amount_gross))
  const liquido = repartir(itens.map(i => cent(i.amounts.net_total)), cent(d.amount_net))
  return {
    _id: Number(d.id), numero: String(d.number), dia: String(d.date).slice(0, 10), quando: `${String(d.date).slice(0, 10)} ${String(d.local_time ?? '').slice(11)}`, anulada: (typeof d.status === 'object' ? d.status?.id : d.status) === 'A',
    bruto: sinal * cent(d.amount_gross), liquido: sinal * cent(d.amount_net),
    porPagar: sinal > 0 ? cent(d.debt?.unpaid) : 0, vence: String(d.date_due ?? '').slice(0, 10),
    taxas: (d.taxes ?? []).map((t: any) => ({ taxa: Number(t.rate), base: sinal * cent(t.base), iva: sinal * cent(t.amount) })),
    itens: itens.map((i, n) => ({ grupo: grupoDe(i.title ?? '', categoriaDe(Number(i.id))), titulo: String(i.title ?? ''), qtd: sinal * Number(i.qty ?? 1), bruto: sinal * bruto[n], liquido: sinal * liquido[n] })),
  }
}

const fimDoMes = (mes: string) => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).toISOString().slice(0, 10)
const mudarMes = (mes: string, n: number) => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7)
/** O mesmo dia n meses antes; o último dia do mês dá o último do outro */
function recuar(dia: string, n: number) {
  const fim = fimDoMes(mudarMes(dia, -n))
  const igual = `${fim.slice(0, 8)}${dia.slice(8)}`
  return dia === fimDoMes(dia) || igual > fim ? fim : igual
}
export type Periodo = { de: string; ate: string }
/** O período pedido até hoje (o que ainda não aconteceu não conta), o anterior e o do ano passado, com os mesmos dias, para se poder comparar */
export function periodos(de: string, ate: string, hoje: string): { atual: Periodo; antes: Periodo; homologo: Periodo } {
  const fim = ate > hoje && de <= hoje ? hoje : ate
  const meses = (Number(fim.slice(0, 4)) - Number(de.slice(0, 4))) * 12 + Number(fim.slice(5, 7)) - Number(de.slice(5, 7)) + 1
  const n = diasEntre(de, fim)
  return {
    atual: { de, ate: fim },
    antes: de.endsWith('-01') ? { de: `${mudarMes(de, -meses)}-01`, ate: recuar(fim, meses) } : { de: somarDias(de, -n), ate: somarDias(de, -1) },
    homologo: { de: de.endsWith('-01') ? `${mudarMes(de, -12)}-01` : recuar(de, 12), ate: recuar(fim, 12) },
  }
}

export type DespesaEscrita = { _id: string; nome: string; categoria: CategoriaDespesa; valorCentimos: number; taxaIva: number; mensal: boolean; dia: string; fim?: string }
/** Quanto de uma despesa cabe num período: a mensal conta por dias, para meio mês pagar meia renda. */
export function despesaNo(d: DespesaEscrita, { de, ate }: Periodo) {
  let bruto = 0
  if (!d.mensal) bruto = d.dia >= de && d.dia <= ate ? d.valorCentimos : 0
  else for (let mes = de.slice(0, 7); mes <= ate.slice(0, 7); mes = mudarMes(mes, 1)) {
    const ultimo = fimDoMes(mes)
    const a = [de, d.dia, `${mes}-01`].sort()[2], b = [ate, d.fim || '9999', ultimo].sort()[0]
    if (a <= b) bruto += (d.valorCentimos * diasEntre(a, b)) / Number(ultimo.slice(8))
  }
  bruto = Math.round(bruto)
  const liquido = Math.round(bruto / (1 + d.taxaIva / 100))
  return { bruto, liquido, iva: bruto - liquido }
}

export type VendaDia = { dia: string; grupo: GrupoVenda; bruto: number; liquido: number }
export type IvaDia = { dia: string; taxa: number; base: number; iva: number }
export type Dados = {
  vendas: VendaDia[]
  iva: IvaDia[]
  custos: { dia: string; custo: 'horas' | 'comissoes' | 'anuncios'; valor: number }[]
  horas: { dia: string; minutos: number }[]
  despesas: DespesaEscrita[]
  reservas: { dia: string; tipo: string; pessoas: number; valor: number }[]
  porReceber: { numero: string; dia: string; vence: string; valor: number }[]
}

/** Os dados de 2025 até este dia não estão completos; antes destes meses dá para comparar só o total */
const SEM_DADOS = { de: '2025-07-01', ate: '2025-09-30' }
/** Dá para comparar com este período? total = o que se vendeu ao todo; tipos = as festas, as experiências... */
export const comparavel = ({ de, ate }: Periodo) => ({ total: ate < SEM_DADOS.de || de > SEM_DADOS.ate, tipos: de > SEM_DADOS.ate })

const no = ({ de, ate }: Periodo) => (x: { dia: string }) => x.dia >= de && x.dia <= ate
const somar = <T>(l: T[], f: (x: T) => number) => l.reduce((s, x) => s + f(x), 0)

/** Tudo o que se vendeu e gastou num período. sobra = vendas sem IVA menos as despesas que se conhecem. */
export function contasDe(d: Dados, p: Periodo) {
  const dentro = no(p)
  const v = d.vendas.filter(dentro)
  const grupos = GRUPOS_VENDA.map(grupo => {
    const g = v.filter(x => x.grupo === grupo)
    return { grupo, bruto: somar(g, x => x.bruto), liquido: somar(g, x => x.liquido) }
  })
  const escritas = d.despesas.map(x => ({ categoria: x.categoria, taxa: x.taxaIva, ...despesaNo(x, p) })).filter(x => x.bruto)
  const custos = CUSTOS.map(custo => ({
    custo, valor: somar(d.custos.filter(x => x.custo === custo && dentro(x)), x => x.valor) + somar(escritas.filter(x => x.categoria === custo), x => x.liquido),
  }))
  const cobrado = d.iva.filter(dentro)
  const taxas = Array.from(new Set([6, 13, 23, ...cobrado.map(x => x.taxa)])).sort((a, b) => a - b).map(taxa => ({
    taxa,
    base: somar(cobrado.filter(x => x.taxa === taxa), x => x.base), iva: somar(cobrado.filter(x => x.taxa === taxa), x => x.iva),
    descontar: somar(escritas.filter(x => x.taxa === taxa), x => x.iva),
  }))
  const reservas = Array.from(new Set(d.reservas.map(r => r.tipo))).map(tipo => {
    const g = d.reservas.filter(r => r.tipo === tipo && dentro(r)), pagas = g.filter(r => r.valor > 0)
    return { tipo, n: g.length, pessoas: somar(g, r => r.pessoas), valor: somar(g, r => r.valor), media: pagas.length ? somar(pagas, r => r.valor) / pagas.length : null }
  })
  const liquido = somar(grupos, g => g.liquido), gasto = somar(custos, c => c.valor)
  return {
    ...p, comparavel: comparavel(p), bruto: somar(grupos, g => g.bruto), liquido, gasto, sobra: liquido - gasto, grupos, custos, taxas, reservas,
    cobrado: somar(taxas, t => t.iva), descontar: somar(taxas, t => t.descontar), minutos: somar(d.horas.filter(dentro), h => h.minutos),
  }
}
export type Contas = ReturnType<typeof contasDe>

/** variacao = null quando não há com que comparar */
export const variacao = (agora: number, antes: number) => (antes > 0 ? (agora - antes) / antes : null)

export type Sinal =
  | { tom: 'bom' | 'mau'; que: 'vendas' | 'homologo'; agora: number; antes: number }
  | { tom: 'bom' | 'mau'; que: 'grupo'; grupo: GrupoVenda; agora: number; antes: number }
  | { tom: 'bom' | 'mau'; que: 'reservas'; tipo: string; agora: number; antes: number }
  | { tom: 'bom' | 'mau'; que: 'equipa'; agora: number; antes: number } // a parte das vendas, de 0 a 1
  | { tom: 'atencao'; que: 'depende'; grupo: GrupoVenda; agora: number; antes: number } // sem este tipo as vendas tinham descido
  | { tom: 'atencao'; que: 'prejuizo'; valor: number }
  | { tom: 'atencao'; que: 'receber'; n: number; valor: number }
  | { tom: 'atencao'; que: 'faltam'; categorias: CategoriaDespesa[] }
  | { tom: 'atencao'; que: 'sem_horas' }

const equipa = (c: Contas) => (c.liquido > 0 && c.minutos ? somar(c.custos.filter(x => ['horas', 'comissoes', 'equipa'].includes(x.custo)), x => x.valor) / c.liquido : null)
/** O que está a melhorar, a piorar e o que precisa de atenção, do mais importante para o menos. Só diferenças que se notam: 10% e 100 € (ou 2 reservas). */
export function sinais(atual: Contas, antes: Contas, homologo: Contas, d: Dados, hoje: string): Sinal[] {
  const lista: (Sinal & { peso: number })[] = []
  const mudou = (a: number, b: number, minimo: number) => b > 0 && Math.abs(a - b) >= minimo && Math.abs(a - b) / b >= 0.1
  const tom = (a: number, b: number) => (a > b ? 'bom' as const : 'mau' as const)
  if (antes.comparavel.total && mudou(atual.liquido, antes.liquido, 10_000)) lista.push({ tom: tom(atual.liquido, antes.liquido), que: 'vendas', agora: atual.liquido, antes: antes.liquido, peso: Infinity })
  if (homologo.de !== antes.de && homologo.comparavel.total && mudou(atual.liquido, homologo.liquido, 10_000)) lista.push({ tom: tom(atual.liquido, homologo.liquido), que: 'homologo', agora: atual.liquido, antes: homologo.liquido, peso: 1e12 })
  if (antes.comparavel.tipos) atual.grupos.forEach((g, i) => {
    const b = antes.grupos[i].liquido
    if (g.grupo !== 'outros' && (b > 0 ? mudou(g.liquido, b, 10_000) : g.liquido >= 10_000)) lista.push({ tom: tom(g.liquido, b), que: 'grupo', grupo: g.grupo, agora: g.liquido, antes: b, peso: Math.abs(g.liquido - b) })
  })
  if (antes.comparavel.tipos) for (const r of atual.reservas) {
    const b = antes.reservas.find(x => x.tipo === r.tipo)?.n ?? 0
    if (['kids_party', 'teambuilding', 'school'].includes(r.tipo) && mudou(r.n, b, 2)) lista.push({ tom: tom(r.n, b), que: 'reservas', tipo: r.tipo, agora: r.n, antes: b, peso: 0 })
  }
  const e = equipa(atual), eAntes = equipa(antes)
  if (e !== null && eAntes !== null && Math.abs(e - eAntes) >= 0.03) lista.push({ tom: e < eAntes ? 'bom' : 'mau', que: 'equipa', agora: e, antes: eAntes, peso: 1e6 })

  const maior = atual.grupos.map((g, i) => ({ grupo: g.grupo, subiu: g.liquido - antes.grupos[i].liquido, agora: atual.liquido - g.liquido, antes: antes.liquido - antes.grupos[i].liquido })).sort((a, b) => b.subiu - a.subiu)[0]
  if (antes.comparavel.tipos && atual.liquido > antes.liquido && mudou(maior.agora, maior.antes, 10_000) && maior.agora < maior.antes) lista.push({ tom: 'atencao', que: 'depende', grupo: maior.grupo, agora: maior.agora, antes: maior.antes, peso: 4 })
  if (atual.sobra < 0) lista.push({ tom: 'atencao', que: 'prejuizo', valor: -atual.sobra, peso: Infinity })
  const vencidas = d.porReceber.filter(f => f.vence && f.vence < hoje)
  if (vencidas.length) lista.push({ tom: 'atencao', que: 'receber', n: vencidas.length, valor: somar(vencidas, f => f.valor), peso: 3 })
  const faltam = (['renda', 'contas', 'bar', 'catering', 'franchise'] as const).filter(c => !atual.custos.find(x => x.custo === c)!.valor)
  if (faltam.length) lista.push({ tom: 'atencao', que: 'faltam', categorias: faltam, peso: 2 })
  if (!atual.minutos) lista.push({ tom: 'atencao', que: 'sem_horas', peso: 1 })
  return lista.sort((a, b) => (b.peso === a.peso ? 0 : b.peso - a.peso)).map(({ peso, ...s }) => s as Sinal)
}

/** Junta as vendas por dia, semana (a partir de segunda) ou mês, com os dias sem vendas a zero */
export function porTempo(vendas: { dia: string; bruto: number; liquido: number }[], { de, ate }: Periodo, passo: 'dia' | 'semana' | 'mes') {
  const chave = (dia: string) => (passo === 'dia' ? dia : passo === 'mes' ? dia.slice(0, 7) : somarDias(dia, -((new Date(`${dia}T12:00:00Z`).getUTCDay() + 6) % 7)))
  const m = new Map<string, { bruto: number; liquido: number }>()
  for (let dia = de; dia <= ate; dia = somarDias(dia, 1)) if (!m.has(chave(dia))) m.set(chave(dia), { bruto: 0, liquido: 0 })
  for (const v of vendas) {
    const x = m.get(chave(v.dia))
    if (x && v.dia >= de && v.dia <= ate) { x.bruto += v.bruto; x.liquido += v.liquido }
  }
  return Array.from(m, ([inicio, x]) => ({ inicio, ...x }))
}

/** Os 12 meses que acabam no do último dia, cada um com as suas contas (o último só até hoje) */
export const mesesDe = (d: Dados, ate: string) => Array.from({ length: 12 }, (_, i) => {
  const mes = mudarMes(ate, i - 11)
  const fim = fimDoMes(mes)
  return { mes, ...contasDe(d, { de: `${mes}-01`, ate: fim > ate ? ate : fim }) }
})
