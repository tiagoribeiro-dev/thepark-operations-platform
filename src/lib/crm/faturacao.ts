// Faturação no Cloudware (POS da Cegid/Vendus). Só servidor.
// Sem FATURACAO_MODO=normal tudo sai em modo de testes (não vai para as Finanças).
import { eFatura, numeroDoc, semEspacos } from './documentos'
import { totais } from './precos'
import { outroMes, type Faturado } from './comissoes'

const BASE = 'https://pos.cloudware.pt/ws/v1.1/'
export const temChave = () => !!process.env.VENDUS_API_KEY
export const modo = (): 'normal' | 'tests' => (process.env.FATURACAO_MODO === 'normal' ? 'normal' : 'tests')
/** O sinal com fatura no dia em que se recebe (CIVA, art. 36.º n.º 1 c). Desligado até a contabilidade confirmar: sem FATURAR_SINAL=1 só sai fatura com tudo pago. */
export const faturaSinal = () => process.env.FATURAR_SINAL === '1'

export type ProdutoPos = { id: number; title: string; gross_price: string; tax_id: string; status: string; reference: string; category_id: number; stock_control: number; stock: number; unit_id: number }
export type MetodoPos = { id: number; title: string; type: string; status: string }
type Documento = { id: number; number: string; type: string; status?: string; external_reference?: string; amount_gross: string; output?: string }

/** O Cloudware respondeu que não (nada foi emitido). Outros erros (rede, tempo) não dão essa certeza. */
export class ErroPos extends Error {}

const pedir = (caminho: string, init?: RequestInit) =>
  fetch(BASE + caminho, {
    ...init,
    cache: 'no-store',
    signal: AbortSignal.timeout(25_000),
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${process.env.VENDUS_API_KEY}:`).toString('base64'),
      'Content-Type': 'application/json',
    },
  })

async function pos<T>(caminho: string, init?: RequestInit): Promise<T | null> {
  const r = await pedir(caminho, init)
  const j: any = await r.json()
  if (j?.errors) {
    const msg = Array.isArray(j.errors) ? j.errors.map((e: any) => e.message).join(' ') : String(j.errors)
    if (msg === 'No data') return null // lista vazia
    if (r.status >= 500) throw new Error(msg)
    throw new ErroPos(msg)
  }
  if (!r.ok) throw new Error(`Cloudware ${r.status}`)
  return j
}

export const produtosPos = async () => ((await pos<ProdutoPos[]>('products/?per_page=1000')) ?? []).filter(p => p.status === 'on')
export const categoriasPos = async () => (await pos<{ id: number; title: string }[]>('products/categories/?per_page=1000')) ?? []
export const metodosPos = async () => ((await pos<MetodoPos[]>('documents/paymentmethods/')) ?? []).filter(m => m.status === 'on')
const CAIXA_ONLINE = 17878652 // "Website/Booking": só para as reservas online
/** O Cloudware só aceita as caixas do tipo API (recusa a do balcão, "ThePark VR - Matosinhos"). */
const caixas = async () => ((await pos<{ id: number; type: string; situation: string }[]>('registers/')) ?? []).filter(c => c.type.toLowerCase() === 'api' && c.situation === 'on')
/** A caixa do Office. */
export const caixaApi = async () => (await caixas()).find(c => c.id !== CAIXA_ONLINE)
const eVoucher = (p: any) => p.metodo === 'voucher'
/** O que foi pago com voucher ou cartão presente: já foi faturado a quem o comprou, por isso desconta nesta fatura. */
export const emVoucher = (b: any): number => b.pagamentos.filter(eVoucher).reduce((s: number, p: any) => s + p.valorCentimos, 0)
export const pagaNoSite = (b: any): boolean => {
  const ps = b.pagamentos.filter((p: any) => !eVoucher(p))
  return ps.length > 0 && ps.every((p: any) => p.metodo === 'stripe')
}
/** A caixa que fatura esta reserva: a online se foi toda paga no site, senão a do Office. */
export const caixaDaReserva = async (b: any) => (await caixas()).find(c => (c.id === CAIXA_ONLINE) === pagaNoSite(b))
export const pdfDocumento = (id: number, m: string) => pedir(`documents/${id}.pdf?mode=${m}`)
/** O talão de 80 mm, em base64. Formato: 'html', ou 'escpos' para mandar direto para a impressora. */
export async function talao(id: number, m: string, formato: string) {
  const d = await pos<{ output?: string }>(`documents/${id}/?mode=${m}&output=${formato}`)
  if (!d?.output) throw new Error('O Cloudware não devolveu o talão')
  return d.output
}
export const lerTalao = (base64: string) => Buffer.from(base64, 'base64').toString()

// As de teste levam TESTE na referência e nas notas, para ninguém as confundir com as verdadeiras
const referencia = (numero: string, m: string) => (m === 'tests' ? `TESTE-${numero}` : numero)

export type DocLigado = { id: number; numero: string; total: string; anulado: boolean }
export type DocReserva = DocLigado & { modo: string; ligados: DocLigado[] }

/** Um documento feito no Cloudware (de qualquer tipo), pelo número. */
export const procurarDocumento = async (numero: string) =>
  (await pos<Documento[]>(`documents/?mode=normal&q=${encodeURIComponent(numeroDoc(numero))}`))?.find(x => semEspacos(x.number) === semEspacos(numero))

type DocDoDia = { number: string; status?: string; amount_gross: string; amount_net: string; date: string; local_time: string }
/** Faturado em cêntimos, com IVA: faturas menos notas de crédito. Os anulados, os recibos (a fatura já conta) e os orçamentos ficam de fora. */
export function somarFaturado(docs: Pick<DocDoDia, 'number' | 'status' | 'amount_gross'>[]) {
  const validos = docs.filter(d => d.status !== 'A')
  const faturasDoDia = validos.filter(d => eFatura(d.number))
  const soma = (l: typeof docs) => l.reduce((s, d) => s + Math.round(Number(d.amount_gross) * 100), 0)
  return { n: faturasDoDia.length, centimos: soma(faturasDoDia) - soma(validos.filter(d => /^NC/.test(semEspacos(d.number)))) }
}
/** Tudo o que se faturou no Cloudware entre os dois dias: balcão, Office e site. */
// shortcut: lê até 1000 documentos (em dezembro foram uns 300 em 23 dias); passar a ler por páginas se um mês lá chegar
export const documentosEntre = async (de: string, ate: string) => (await pos<DocDoDia[]>(`documents/?mode=normal&since=${de}&until=${ate}&per_page=1000`)) ?? []

/** O que o The Park faturou num mês, sem IVA, documento a documento: decide o escalão das comissões. */
export async function faturadoNoMes(mes: string): Promise<Faturado> {
  const ultimo = new Date(Date.parse(`${outroMes(mes, 1)}-01`) - 86_400_000).toISOString().slice(0, 10)
  const docs = await documentosEntre(`${mes}-01`, ultimo)
  return docs.flatMap(d => {
    const numero = semEspacos(d.number)
    if (d.status === 'A' || !(eFatura(numero) || /^NC/.test(numero))) return []
    return [{ quando: `${d.date} ${d.local_time.slice(11)}`, centimos: Math.round(Number(d.amount_net) * 100) * (/^NC/.test(numero) ? -1 : 1), numero }]
  })
}

/** Todos os documentos da reserva no Cloudware: as faturas (do Office ou escritas à mão nos pagamentos), os juntados à mão
 *  (orçamentos, pró-formas...) e, de cada um, os que o Cloudware lhe ligou (recibos, notas de crédito...). */
export async function documentosDaReserva(b: any): Promise<DocReserva[]> {
  const doOffice = faturas(b, 'tests').map((f: any) => ({ id: f.id as number, modo: f.modo as string }))
  const aMao = Array.from(new Set<string>([...b.pagamentos.map((p: any) => p.fatura), ...(b.documentos ?? [])].filter(Boolean)))
  const achados = await Promise.all(aMao.map(async n => {
    const d = await procurarDocumento(n)
    return d && { id: d.id, modo: 'normal' }
  }))
  const lista = [...doOffice, ...achados].filter((x): x is { id: number; modo: string } => !!x?.id)
  return Promise.all(lista.filter((x, i) => lista.findIndex(y => y.id === x.id) === i).map(async ({ id, modo: m }) => {
    const d: any = await pos(`documents/${id}/?mode=${m}`)
    const estado = (x: any) => (typeof x?.status === 'object' ? x.status?.id : x?.status) === 'A'
    return {
      id, modo: m, numero: d.number, total: d.amount_gross, anulado: estado(d),
      ligados: (d.related_docs ?? []).map((r: any) => ({ id: r.id, numero: r.number, total: r.amount, anulado: estado(r) })),
    }
  }))
}

/** Um documento, só se for desta reserva. */
export const documentoDaReserva = async (b: any, id: string): Promise<{ id: number; numero: string; modo: string } | undefined> =>
  faturas(b, 'tests').find(x => String(x.id) === id)
    ?? (await documentosDaReserva(b)).flatMap(d => [d, ...d.ligados.map(l => ({ ...l, modo: d.modo }))]).find(x => String(x.id) === id)

/** Fatura já emitida com esta referência (para nunca emitir duas vezes). */
export async function procurarFatura(numero: string) {
  const ref = referencia(numero, modo())
  const lista = await pos<Documento[]>(`documents/?mode=${modo()}&type=FR&external_reference=${encodeURIComponent(ref)}`)
  return lista?.find(d => d.external_reference === ref && d.status !== 'A')
}

/** Faturas já emitidas desta reserva. As de teste só contam enquanto se está em modo de testes. */
export const faturas = (b: any, m = modo()): any[] => [...(b.faturasAntigas ?? []), b.fatura].filter(f => f?.estado === 'emitida' && (f.modo === 'normal' || f.modo === m))

/** A reserva só com o que ainda não está em nenhuma fatura (ex. as pessoas que se juntaram depois de faturar). */
export function porFaturar(b: any, m = modo()): { linhas: any[]; pagamentos: any[]; [k: string]: any } {
  const ja = faturas(b, m)
  const resto = (k: 'linhas' | 'pagamentos'): any[] => {
    const ids = new Set(ja.flatMap(f => f[k] ?? []).map(String))
    return (b[k] ?? []).filter((x: any) => !ids.has(String(x._id)))
  }
  // sinais: os que a próxima fatura ainda tem de descontar. O desconto geral da reserva foi todo na primeira que não era de sinal
  const ultima = ja.map(f => !f.sinal).lastIndexOf(true)
  return { ...b, linhas: resto('linhas'), pagamentos: resto('pagamentos'), sinais: ja.slice(ultima + 1), descontoCentimos: ultima >= 0 ? 0 : b.descontoCentimos }
}

const somar = (l: any[], k: string): number => l.reduce((s, x) => s + x[k], 0)

/** De uma reserva já passada por porFaturar, em cêntimos: o que falta faturar, o que falta pagar e quanto levaria a fatura que sair agora (0 = ainda não pode sair). */
export function aFaturar(b: any) {
  const voucher = emVoucher(b)
  const falta = totais(b).bruto - voucher - somar(b.sinais ?? [], 'totalCentimos')
  const pago = somar(b.pagamentos, 'valorCentimos') - voucher
  return { falta, emFalta: falta - pago, agora: pago === falta || (faturaSinal() && pago < falta) ? pago : 0 }
}

/** Reparte cêntimos pelos pesos; a soma dá sempre o total. */
function repartir(total: number, pesos: number[]) {
  const soma = pesos.reduce((s, p) => s + p, 0)
  let ate = 0
  let dado = 0
  return pesos.map(p => {
    ate += p
    const x = Math.round((total * ate) / soma) - dado
    dado += x
    return x
  })
}

/** O que falta faturar de cada linha (com decimais): sem o desconto geral, sem o pago com voucher e sem o sinal, que desconta na taxa de IVA em que foi faturado. */
function faltaPorLinha(b: any): { taxa: number; falta: number }[] {
  const linhas = b.linhas.map((l: any) => ({ taxa: l.taxaIva as number, valor: Math.max(0, l.quantidade * l.precoCentimos - (l.descontoCentimos ?? 0)) }))
  const fator = (totais(b).bruto - emVoucher(b)) / somar(linhas, 'valor')
  const sinais = (b.sinais ?? []).flatMap((f: any) => f.sinal)
  return linhas.map(({ taxa, valor }: any) => {
    const daTaxa = fator * somar(linhas.filter((l: any) => l.taxa === taxa), 'valor')
    return { taxa, falta: valor ? valor * fator * (1 - somar(sinais.filter((s: any) => s.taxa === taxa), 'centimos') / daTaxa) : 0 }
  })
}

/** Se ainda falta pagar, a fatura que sai é a do sinal: quanto é de cada taxa de IVA, na proporção do que falta faturar. */
export function sinalPorTaxa(b: any): { taxa: number; centimos: number }[] | undefined {
  const { falta, emFalta } = aFaturar(b)
  if (emFalta <= 0) return
  const linhas = faltaPorLinha(b)
  const taxas = Array.from(new Set(linhas.map(l => l.taxa)))
  const valores = repartir(falta - emFalta, taxas.map(x => somar(linhas.filter(l => l.taxa === x), 'falta')))
  return taxas.map((taxa, i) => ({ taxa, centimos: valores[i] })).filter(x => x.centimos > 0)
}

/** Os pagamentos que estão numa fatura deste valor: todos ou, se entretanto entraram mais, só os primeiros. */
export function pagamentosDaFatura(pagamentos: any[], centimos: number): any[] {
  if (somar(pagamentos.filter(p => !eVoucher(p)), 'valorCentimos') === centimos) return pagamentos
  let soma = 0
  const i = pagamentos.findIndex(p => !eVoucher(p) && (soma += p.valorCentimos) === centimos)
  return i < 0 ? pagamentos : pagamentos.slice(0, i + 1)
}

/** Referência da próxima fatura: BKN-1 e, se já houve outras, BKN-1-2, BKN-1-3... */
export function refFatura(b: any, m: string): string {
  const n = (b.faturasAntigas ?? []).filter((f: any) => f.modo === m).length
  return n ? `${b.numero}-${n + 1}` : b.numero
}

export async function emitir(corpo: object) {
  const d = await pos<Documento>('documents/', { method: 'POST', body: JSON.stringify(corpo) })
  if (!d?.id || !d.number) throw new Error('Resposta inesperada do Cloudware')
  return d
}

export function nifValido(nif: string) {
  if (!/^[1-9]\d{8}$/.test(nif) || nif === '999999990') return false
  const soma = nif.slice(0, 8).split('').reduce((s, d, i) => s + Number(d) * (9 - i), 0)
  return Number(nif[8]) === (soma % 11 < 2 ? 0 : 11 - (soma % 11))
}

const TIPO_METODO: Record<string, string> = { cash: 'NU', card: 'CD', mbway: 'MBWAY', transfer: 'TB' }
export const TAXA: Record<string, number> = { NOR: 23, INT: 13, RED: 6, ISE: 0, NS: 0 }
const TAXA_ID: Record<number, string> = { 23: 'NOR', 13: 'INT', 6: 'RED' }
const eur = (c: number) => (c / 100).toFixed(2)

type NovoPos = { nome: string; precoCentimos: number; taxaIva: number; referencia: string; categoriaId: number; controlarStock: boolean; stock: number }

/** Cria o produto no Cloudware. Devolve o id de lá e se o stock inicial ficou gravado. */
export async function criarProdutoPos(p: NovoPos) {
  const taxa = TAXA_ID[p.taxaIva]
  if (!taxa) throw new ErroPos('os produtos isentos de IVA têm de ser criados lá.')
  const [existentes, lojas, categorias] = await Promise.all([
    pos<ProdutoPos[]>('products/?per_page=1000&status=all'),
    pos<{ id: number; status: string }[]>('stores/'),
    categoriasPos(),
  ])
  const simples = (x: string) => x.trim().toLowerCase()
  if (existentes?.some(x => simples(x.title) === simples(p.nome))) throw new ErroPos('já existe lá um produto com este nome.')
  const categoria = categorias.find(c => c.id === p.categoriaId)?.title
  if (!categoria) throw new ErroPos('escolha a categoria.')
  const loja = lojas?.find(l => l.status === 'on')
  if (p.controlarStock && !loja) throw new ErroPos('não há nenhuma loja ativa.')

  const novo = await pos<ProdutoPos>('products/', {
    method: 'POST',
    body: JSON.stringify({
      title: p.nome,
      reference: p.referencia,
      gross_price: eur(p.precoCentimos),
      tax_id: taxa,
      category_id: p.categoriaId,
      type_id: p.controlarStock ? 'P' : 'S',
      stock_control: p.controlarStock ? 1 : 0,
      ...(p.controlarStock ? { stock_type: 'M' } : {}),
      ...(existentes?.[0] ? { unit_id: existentes[0].unit_id } : {}),
    }),
  })
  const id = Number(novo?.id)
  if (!id) throw new Error('Resposta inesperada do Cloudware')
  if (!p.controlarStock || p.stock <= 0) return { id, categoria, stockOk: true }
  try {
    await pos('products/stocks/', { method: 'POST', body: JSON.stringify({ product_id: id, type: 'reset', amount: p.stock, store_id: loja!.id, obs: 'Stock inicial (Bookings)' }) })
    return { id, categoria, stockOk: true }
  } catch (e) {
    console.error('Erro ao gravar stock no Cloudware:', e)
    return { id, categoria, stockOk: false } // o produto já lá está; só falta o stock
  }
}

/** Tira (remove) ou repõe (add) no stock do Cloudware, sem fatura: as bebidas dos packs já foram pagas.
 *  Devolve, por id de lá, como ficou: saiu (ou voltou), nao_controla (lá não tem stock) ou falhou. */
export async function mexerStock(itens: { posId?: number; quantidade: number }[], tipo: 'remove' | 'add', obs: string) {
  const estado: Record<number, 'saiu' | 'nao_controla' | 'falhou'> = {}
  let loja: { id: number } | undefined
  let produtos: ProdutoPos[] = []
  if (temChave()) {
    try {
      const [lojas, lista] = await Promise.all([pos<{ id: number; status: string }[]>('stores/'), produtosPos()])
      loja = lojas?.find(l => l.status === 'on')
      produtos = lista
    } catch (e) {
      console.error('Erro ao ler o Cloudware para o stock:', e)
    }
  }
  for (const i of itens) {
    if (!i.posId) continue
    const p = produtos.find(x => x.id === i.posId)
    if (p && !p.stock_control) { estado[i.posId] = 'nao_controla'; continue }
    if (!loja || !p) { estado[i.posId] = 'falhou'; continue }
    try {
      await pos('products/stocks/', { method: 'POST', body: JSON.stringify({ product_id: i.posId, type: tipo, amount: i.quantidade, store_id: loja.id, obs: obs.slice(0, 200) }) })
      estado[i.posId] = 'saiu'
    } catch (e) {
      console.error('Erro ao mexer no stock do Cloudware:', e)
      estado[i.posId] = 'falhou'
    }
  }
  return estado
}

type Dados = {
  booking: any
  ligacoes: Record<string, number> // id da linha -> id do produto no Cloudware
  produtos: ProdutoPos[]
  metodos: MetodoPos[]
  caixa: number
  nif: string
  nome: string
  modo: 'normal' | 'tests'
  formato: string // do talão
  atendente?: string // quem faturou no Office (o "Operador" é o dono da chave do Cloudware); sai por cima do "V/ Ref." com o nº da reserva
}

/** Corpo da fatura-recibo, ou o motivo (em português) por que não se pode emitir. */
export function prepararFatura({ booking: b, ligacoes, produtos, metodos, caixa, nif, nome, modo: m, formato, atendente }: Dados): { corpo: object } | { erro: string } {
  const t = totais(b)
  if (b.estado === 'cancelled') return { erro: 'A reserva está cancelada.' }
  if (t.bruto <= 0) return { erro: 'A reserva não tem nada para faturar.' }
  const { falta, emFalta, agora } = aFaturar(b)
  const sinais: any[] = b.sinais ?? []
  if (sinais.length && falta <= 0) return { erro: falta < 0 ? `O sinal já faturado passa ${eur(-falta)} € do valor da reserva: é preciso uma nota de crédito no Cloudware.` : 'O sinal já faturado cobre tudo: não há mais nada para faturar.' }
  if (emFalta !== 0 && agora <= 0) return { erro: emFalta > 0 ? `Ainda faltam pagar ${eur(emFalta)} €.` : `Está pago a mais: ${eur(-emFalta)} €.` }
  // Os pagamentos com nº já têm a fatura feita à mão no Cloudware: não se fatura duas vezes (nas de teste não faz mal)
  const aMao = Array.from(new Set([...b.pagamentos.map((p: any) => p.fatura).filter(Boolean), ...(b.documentos ?? []).filter(eFatura)]))
  if (m === 'normal' && aMao.length) return { erro: `Já há fatura feita à mão (${aMao.join(', ')}). Faça o resto também no Cloudware.` }
  const voucher = emVoucher(b)
  if (voucher < 0) return { erro: 'Foi devolvido mais em voucher do que o que tinha sido pago. Faça a fatura no Cloudware.' }
  if (voucher >= t.bruto) return { erro: 'Foi tudo pago com voucher ou cartão presente: não há nada para faturar.' }
  const pais = b.empresa?.pais || 'PT'
  if (nif && pais === 'PT' && !nifValido(nif)) return { erro: 'O NIF não é válido.' }
  if (nif && !nome) return { erro: 'Falta o nome para a fatura com NIF.' }

  // Com um sinal por descontar, cada linha leva já o seu desconto final: assim o IVA das duas faturas dá o da reserva
  const porLinha = faltaPorLinha(b)
  if (sinais.length && (porLinha.some(l => l.falta < -0.01) || Math.abs(somar(porLinha, 'falta') - falta) > 0.5)) return { erro: 'Os produtos mudaram e o sinal já foi faturado com outro IVA: é preciso uma nota de crédito no Cloudware.' }
  const valores = sinais.length ? repartir(falta, porLinha.map(l => l.falta)) : []
  const sinal = sinalPorTaxa(b)
  const items = []
  for (const { taxa, centimos } of sinal ?? []) {
    const p = produtos.find(x => /^sinal\b/i.test(x.title.trim()) && TAXA[x.tax_id] === taxa)
    if (!p) return { erro: `Falta criar no Cloudware o produto "Sinal" com IVA de ${taxa}%.` }
    const oque = b.linhas.filter((l: any) => l.taxaIva === taxa && l.precoCentimos > 0).map((l: any) => `${l.quantidade}x ${l.nome}`).join(', ')
    items.push({ id: p.id, qty: 1, gross_price: eur(centimos), text: `Adiantamento da reserva ${b.numero}: ${oque}`.slice(0, 250) })
  }
  for (const l of sinal ? [] : b.linhas) {
    if (l.precoCentimos === 0) continue // ofertas não vão à fatura
    const p = produtos.find(x => x.id === ligacoes[String(l._id)])
    if (!p) return { erro: `Escolha o produto do Cloudware para "${l.nome}".` }
    if (TAXA[p.tax_id] !== l.taxaIva) return { erro: `IVA diferente em "${l.nome}": aqui ${l.taxaIva}%, no Cloudware ${TAXA[p.tax_id] ?? p.tax_id}%.` }
    const desconto = sinais.length ? l.quantidade * l.precoCentimos - valores[b.linhas.indexOf(l)] : l.descontoCentimos
    items.push({ id: p.id, qty: l.quantidade, gross_price: eur(l.precoCentimos), ...(desconto > 0 ? { discount_amount: eur(desconto) } : {}) })
  }

  // Um valor por método (os reembolsos descontam no mesmo método)
  const porMetodo = new Map<string, number>()
  for (const p of b.pagamentos) if (!eVoucher(p)) porMetodo.set(p.metodo, (porMetodo.get(p.metodo) ?? 0) + p.valorCentimos)
  const payments = []
  for (const [metodo, valor] of Array.from(porMetodo)) {
    if (valor === 0) continue
    const mp = metodos.find(x => (metodo === 'stripe' ? /stripe|website/i.test(x.title) : x.type === TIPO_METODO[metodo]))
    if (valor < 0 || !mp) return { erro: `O pagamento "${metodo}" não dá para faturar por aqui. Faça a fatura no Cloudware.` }
    payments.push({ id: String(mp.id), amount: eur(valor) })
  }

  // A referência externa do Cloudware é o nº da reserva (evita faturas repetidas); a do cliente sai escrita na fatura
  const temDesconto = t.descontoGeral > 0 || b.linhas.some((l: any) => l.descontoCentimos > 0)
  const notas = [temDesconto && b.codigoPromocional && `Código de desconto: ${b.codigoPromocional}`, atendente && `Feito por: ${atendente}`, b.empresa?.po && `Referência externa: ${b.empresa.po}`, voucher > 0 && `Pago com voucher ou cartão presente: ${eur(voucher)} €`, ...sinais.map(f => `Sinal já faturado e descontado aqui: ${f.numero} (${eur(f.totalCentimos)} €)`), m === 'tests' && 'TESTE - SEM VALOR. Documento de teste do sistema de reservas.'].filter(Boolean).join('\n')

  return {
    corpo: {
      mode: m,
      type: 'FR',
      register_id: caixa,
      output: formato, // o talão vem logo na resposta
      external_reference: referencia(b.numero, m),
      ...(notas ? { notes: notas } : {}),
      tx_id: `thepark-${m}-${b.numero}`,
      stock_operation: m === 'normal' && !sinal ? 'out' : 'none',
      items,
      payments,
      ...(!sinal && !sinais.length && t.descontoGeral + voucher > 0 ? { discount_amount: eur(t.descontoGeral + voucher) } : {}),
      // Sem NIF não se manda cliente (fica consumidor final)
      ...(nif ? { client: { fiscal_id: nif, name: nome, country: pais, address: b.empresa?.morada || '', postalcode: b.empresa?.codigoPostal || '', city: b.empresa?.cidade || '' } } : {}),
    },
  }
}
