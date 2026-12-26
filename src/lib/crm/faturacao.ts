// Faturação no Cloudware (POS da Cegid/Vendus). Só servidor.
// Sem FATURACAO_MODO=normal tudo sai em modo de testes (não vai para as Finanças).
import { eFatura, numeroDoc, semEspacos } from './documentos'
import { totais } from './precos'
import { outroMes, type Faturado } from './comissoes'

const BASE = 'https://pos.cloudware.pt/ws/v1.1/'
export const temChave = () => !!process.env.VENDUS_API_KEY
export const modo = (): 'normal' | 'tests' => (process.env.FATURACAO_MODO === 'normal' ? 'normal' : 'tests')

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
  // o desconto geral da reserva foi todo na primeira
  return { ...b, linhas: resto('linhas'), pagamentos: resto('pagamentos'), descontoCentimos: ja.length ? 0 : b.descontoCentimos }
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
  if (t.emFalta !== 0) return { erro: t.emFalta > 0 ? `Ainda faltam pagar ${eur(t.emFalta)} €.` : `Está pago a mais: ${eur(-t.emFalta)} €.` }
  // Os pagamentos com nº já têm a fatura feita à mão no Cloudware: não se fatura duas vezes (nas de teste não faz mal)
  const aMao = Array.from(new Set([...b.pagamentos.map((p: any) => p.fatura).filter(Boolean), ...(b.documentos ?? []).filter(eFatura)]))
  if (m === 'normal' && aMao.length) return { erro: `Já há fatura feita à mão (${aMao.join(', ')}). Faça o resto também no Cloudware.` }
  const voucher = emVoucher(b)
  if (voucher < 0) return { erro: 'Foi devolvido mais em voucher do que o que tinha sido pago. Faça a fatura no Cloudware.' }
  if (voucher >= t.bruto) return { erro: 'Foi tudo pago com voucher ou cartão presente: não há nada para faturar.' }
  const pais = b.empresa?.pais || 'PT'
  if (nif && pais === 'PT' && !nifValido(nif)) return { erro: 'O NIF não é válido.' }
  if (nif && !nome) return { erro: 'Falta o nome para a fatura com NIF.' }

  const items = []
  for (const l of b.linhas) {
    if (l.precoCentimos === 0) continue // ofertas não vão à fatura
    const p = produtos.find(x => x.id === ligacoes[String(l._id)])
    if (!p) return { erro: `Escolha o produto do Cloudware para "${l.nome}".` }
    if (TAXA[p.tax_id] !== l.taxaIva) return { erro: `IVA diferente em "${l.nome}": aqui ${l.taxaIva}%, no Cloudware ${TAXA[p.tax_id] ?? p.tax_id}%.` }
    items.push({ id: p.id, qty: l.quantidade, gross_price: eur(l.precoCentimos), ...(l.descontoCentimos > 0 ? { discount_amount: eur(l.descontoCentimos) } : {}) })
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
  const notas = [temDesconto && b.codigoPromocional && `Código de desconto: ${b.codigoPromocional}`, atendente && `Feito por: ${atendente}`, b.empresa?.po && `Referência externa: ${b.empresa.po}`, voucher > 0 && `Pago com voucher ou cartão presente: ${eur(voucher)} €`, m === 'tests' && 'TESTE - SEM VALOR. Documento de teste do sistema de reservas.'].filter(Boolean).join('\n')

  return {
    corpo: {
      mode: m,
      type: 'FR',
      register_id: caixa,
      output: formato, // o talão vem logo na resposta
      external_reference: referencia(b.numero, m),
      ...(notas ? { notes: notas } : {}),
      tx_id: `thepark-${m}-${b.numero}`,
      stock_operation: m === 'normal' ? 'out' : 'none',
      items,
      payments,
      ...(t.descontoGeral + voucher > 0 ? { discount_amount: eur(t.descontoGeral + voucher) } : {}),
      // Sem NIF não se manda cliente (fica consumidor final)
      ...(nif ? { client: { fiscal_id: nif, name: nome, country: pais, address: b.empresa?.morada || '', postalcode: b.empresa?.codigoPostal || '', city: b.empresa?.cidade || '' } } : {}),
    },
  }
}
