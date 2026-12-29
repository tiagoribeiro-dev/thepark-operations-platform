// Conta-corrente do cliente no Cloudware: sai logo a fatura (FT) do total, um recibo (RG) por cada pagamento e uma nota de crédito (NC) quando o valor baixa.
// Só contas, sem internet nem base de dados. Desligado (CONTA_CORRENTE=1 na Vercel) até a contabilidade validar.
import { eFatura, semEspacos } from './documentos'
import { totais } from './precos'
import { eEmissao, emitidoEmVouchers, emVoucher, eVoucher } from './regras'
import { eur, faturas, modo, pagamentosPos, porFaturar, referencia, type MetodoPos } from './faturacao'

/** O que ficou numa linha de uma fatura (ou de uma nota de crédito). fila = nº da linha no documento do Cloudware */
export type ItemConta = { linha: unknown; fila: number; posId: number; quantidade: number; precoCentimos: number; centimos: number }

export const contaLigada = () => process.env.CONTA_CORRENTE === '1'
const tipo = (f: any) => semEspacos(f?.numero ?? '').slice(0, 2)
const casas = (n: number, c: number) => Math.round(n * 10 ** c) / 10 ** c
const soma = (l: any[], k: string): number => l.reduce((s, x) => s + x[k], 0)

/** Documentos do Office nesta reserva, de um tipo: FT, NC ou RG */
export const docsDaConta = (b: any, t: 'FT' | 'NC' | 'RG', m = modo()) => faturas(b, m).filter(f => tipo(f) === t)
const eMinha = (b: any, numero: string, m = modo()) => docsDaConta(b, 'FT', m).some(f => semEspacos(f.numero) === semEspacos(numero))
/** Faturas feitas à mão no Cloudware: aí a equipa acaba a conta lá */
const temFaturaAMao = (b: any, m = modo()) => [...(b.pagamentos ?? []).map((p: any) => p.fatura), ...(b.documentos ?? [])].some(n => n && eFatura(n) && !eMinha(b, n, m))

/** Esta reserva fatura-se em conta-corrente? Sim se já tem uma fatura dessas (mesmo cancelada: falta a nota de crédito), ou se ainda falta pagar alguma coisa. */
export const emConta = (b: any, m = modo()): boolean =>
  (docsDaConta(b, 'FT', m).length > 0 || (contaLigada() && b.tipo !== 'sale' && b.estado !== 'cancelled' && !temFaturaAMao(b, m) && totais(porFaturar(b, m)).emFalta > 0))

/** Reparte um total pelos pesos, sem perder cêntimos */
function repartir(total: number, pesos: number[]) {
  const todos = pesos.reduce((s, p) => s + p, 0)
  let ate = 0
  let dado = 0
  return pesos.map(p => {
    ate += p
    const x = (todos > 0 ? Math.round((total * ate) / todos) : 0) - dado
    dado += x
    return x
  })
}
const cheio = (l: any) => Math.max(0, l.quantidade * l.precoCentimos - (l.descontoCentimos ?? 0))
const valores = (linhas: any[], desconto: number): Record<string, number> => {
  const partes = repartir(desconto, linhas.map(cheio))
  return Object.fromEntries(linhas.map((l, i) => [String(l._id), Math.max(0, cheio(l) - partes[i])]))
}

/** Produto de uma fatura a crédito: ainda pode baixar ou sair, com nota de crédito (os de uma fatura-recibo não). */
export const podeCreditar = (b: any, linha: unknown, m = modo()) => docsDaConta(b, 'FT', m).some(f => (f.itens ?? []).some((i: any) => String(i.linha) === String(linha)))

export type Credito = ItemConta & { fatura: string; tirar: number; fator: number } // fator = parte do preço que sobrou depois do desconto da fatura
/** O que falta emitir nesta reserva, em cêntimos e por esta ordem: fatura, nota de crédito e recibo. */
export function porAcertar(b: any, m = modo()) {
  const cancelada = b.estado === 'cancelled'
  const fts = docsDaConta(b, 'FT', m)
  const notas: ItemConta[] = docsDaConta(b, 'NC', m).flatMap(f => f.itens ?? [])
  // O que já tinha sido pago e faturado de uma vez (FR) não entra nesta conta
  const frs = faturas(b, m).filter(f => !['FT', 'NC', 'RG'].includes(tipo(f)))
  const dasFrs = new Set(frs.flatMap(f => [...(f.linhas ?? []), ...(f.pagamentos ?? [])]).map(String))
  const linhas: any[] = b.linhas.filter((l: any) => !dasFrs.has(String(l._id)))
  const pagamentos: any[] = b.pagamentos.filter((p: any) => !dasFrs.has(String(p._id)))

  // O desconto geral e os vouchers (já faturados a quem os comprou) descontam na primeira fatura
  const itens: (ItemConta & { fatura: string })[] = fts.flatMap(f => (f.itens ?? []).map((i: any) => ({ ...i, fatura: f.numero })))
  const naFatura = new Set(itens.map(i => String(i.linha)))
  const naPrimeira = new Set((fts[0]?.itens ?? []).map((i: any) => String(i.linha)))
  const primeiras = fts.length ? linhas.filter(l => naPrimeira.has(String(l._id))) : linhas
  const desconto = (frs.length ? 0 : b.descontoCentimos ?? 0) + emVoucher({ pagamentos })
  const maximo = primeiras.reduce((s, l) => s + cheio(l), 0)
  const valor = { ...valores(linhas.filter(l => !primeiras.includes(l)), 0), ...valores(primeiras, Math.min(desconto, maximo)) }

  const novas = cancelada ? [] : linhas.filter(l => l.precoCentimos > 0 && !naFatura.has(String(l._id)))
  const creditos: Credito[] = itens.map(i => {
    const dadas = notas.filter(n => String(n.linha) === String(i.linha))
    const centimos = i.centimos - soma(dadas, 'centimos')
    return { ...i, centimos, quantidade: casas(i.quantidade - soma(dadas, 'quantidade'), 5), tirar: centimos - (cancelada ? 0 : valor[String(i.linha)] ?? 0), fator: i.centimos / (i.quantidade * i.precoCentimos) }
  })
  // Ao repartir o desconto uma linha pode subir um cêntimo: tira-se da maior. Mais do que isso é o preço que subiu.
  const subiu = creditos.reduce((s, c) => s + Math.min(0, c.tirar), 0)
  const maior = creditos.reduce<Credito | undefined>((x, c) => (!x || c.tirar > x.tirar ? c : x), undefined)
  if (maior && maior.tirar > 0) maior.tirar = Math.max(0, maior.tirar + subiu)
  for (const c of creditos) c.tirar = Math.max(0, c.tirar)
  const erro = cancelada ? '' : -subiu > creditos.length ? 'Um produto já faturado ficou mais caro. Faça o acerto no Cloudware.'
    : fts.length && desconto > maximo ? 'O desconto e os vouchers passam o valor da fatura. Faça o acerto no Cloudware.' : ''

  const semRecibo = pagamentos.filter(p => !eVoucher(p) && (!p.fatura || eMinha(b, p.fatura, m)) && !docsDaConta(b, 'RG', m).some(f => (f.pagamentos ?? []).some((x: any) => String(x) === String(p._id))))
  const recebido = soma(pagamentos.filter(p => !eVoucher(p) && !semRecibo.includes(p)), 'valorCentimos')
  const fatura = novas.reduce((s, l) => s + valor[String(l._id)], 0)
  // O que o cliente já pagou não se credita: fica-lhe em voucher (ou fica retido, num cancelamento fora do prazo). A nota é só do que ainda deve.
  const deve = soma(fts, 'totalCentimos') + fatura - soma(docsDaConta(b, 'NC', m), 'totalCentimos') - soma(pagamentos.filter(p => !eVoucher(p)), 'valorCentimos')
  const baixou = soma(creditos, 'tirar')
  const credito = Math.max(0, Math.min(baixou - emitidoEmVouchers({ pagamentos }), deve))
  if (credito < baixou) repartir(credito, creditos.map(c => c.tirar)).forEach((v, i) => { creditos[i].tirar = v })
  return {
    fatura, credito, recibo: soma(semRecibo, 'valorCentimos'), erro,
    novas, valor, creditos: creditos.filter(c => c.tirar > 0), semRecibo, vouchers: pagamentos.filter(p => eVoucher(p) && !eEmissao(p)),
    porReceber: soma(fts, 'totalCentimos') - soma(docsDaConta(b, 'NC', m), 'totalCentimos') - recebido, // o que o Cloudware deve ter em dívida agora
  }
}

/** Os primeiros pagamentos que somam este valor certo, ou nenhuns */
export function queSomam(pagamentos: any[], centimos: number) {
  let s = 0
  const n = pagamentos.findIndex(p => (s += p.valorCentimos) === centimos)
  return pagamentos.slice(0, n + 1)
}

type Pedido = { numero: string; caixa: number; modo: 'normal' | 'tests'; formato: string; atendente?: string }
function comum({ numero, caixa, modo: m, formato, atendente }: Pedido, nota = '') {
  const notes = [nota, atendente && `Feito por: ${atendente}`, m === 'tests' && 'TESTE - SEM VALOR. Documento de teste do sistema de reservas.'].filter(Boolean).join('\n')
  return { mode: m, register_id: caixa, output: formato, external_reference: referencia(numero, m), tx_id: `thepark-${m}-${numero}`, ...(notes ? { notes } : {}) }
}

/** Nota de crédito do que baixou. O Cloudware ignora o preço e o desconto que se mandam e usa os da fatura: só a quantidade acerta o valor.
 *  A conta dele: arredonda o preço cheio de cada linha (quantidade x preço), aplica-lhe o desconto da fatura, soma tudo e arredonda. */
export function prepararNota(p: Pedido, creditos: Credito[], pessoas: number, cancelada = false): { corpo: object; itens: ItemConta[] } {
  const cheios = creditos.map(c => Math.round(c.tirar / c.fator))
  const aMais = (i: number) => cheios[i] * creditos[i].fator - creditos[i].tirar
  const erro = () => Math.round(creditos.reduce((s, c, i) => s + cheios[i] * c.fator, 0)) - soma(creditos, 'tirar')
  for (let n = 0; n < 5 && erro(); n++) {
    const passo = -Math.sign(erro())
    cheios[creditos.map((_, i) => i).sort((x, y) => passo * (aMais(x) - aMais(y)))[0]] += passo // a linha que mais se afastou
  }
  const itens = creditos.map(({ linha, fila, posId, quantidade, precoCentimos, tirar, fatura }, i) => {
    // Com o mínimo de casas decimais (aceita 5): 5 participantes, e não 5,0001
    const c = [0, 1, 2, 3, 4].find(x => Math.round(casas(cheios[i] / precoCentimos, x) * precoCentimos) === cheios[i])
    return { linha, fila, posId, fatura, precoCentimos, centimos: tirar, quantidade: Math.min(quantidade, casas(cheios[i] / precoCentimos, c ?? 5)) }
  })
  return {
    corpo: {
      ...comum(p, cancelada ? 'Reserva cancelada' : `Alteração da reserva${pessoas ? `: ficam ${pessoas} participantes` : ''}`), type: 'NC',
      stock_operation: p.modo === 'normal' ? 'in' : 'none',
      items: itens.map(i => ({ id: i.posId, qty: i.quantidade, reference_document: { document_number: i.fatura, document_row: i.fila } })),
    },
    itens: itens.map(({ fatura, ...i }) => i),
  }
}

/** Recibo dos pagamentos que ainda não o têm. emDivida = o que o Cloudware diz que falta em cada fatura (se for a mais, ele corta o valor sem avisar). */
export function prepararRecibo(p: Pedido, pagamentos: any[], emDivida: { numero: string; centimos: number }[], metodos: MetodoPos[]): { corpo: object } | { erro: string } {
  const total = soma(pagamentos, 'valorCentimos')
  const divida = soma(emDivida, 'centimos')
  if (total <= 0) return { erro: 'Não há nenhum pagamento à espera de recibo.' }
  if (total > divida) return { erro: `Foi recebido mais do que falta pagar na fatura (${eur(total)} € para ${eur(divida)} €). Faça o acerto no Cloudware.` }
  const pago = pagamentosPos(pagamentos, metodos)
  if ('erro' in pago) return pago
  return { corpo: { ...comum(p), type: 'RG', payments: pago.payments, invoices: emDivida.filter(d => d.centimos > 0).map(d => ({ document_number: d.numero })) } }
}
