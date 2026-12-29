// Regras de pagamento, cancelamento e vouchers (29/12/2026). Só contas: serve no browser e no servidor.
// Ligam-se na página Códigos e só valem para as reservas criadas a partir desse momento.
import { totais } from './precos'

const HORA = 3600_000
export const PRAZO_HORAS = 48 // para cancelar, mudar o dia ou baixar pessoas, e para ter tudo pago
export const DIAS_SINAL = 5 // depois de reservar, para pagar os primeiros 50%
export const MESES_VOUCHER = 6
const GRUPOS = ['kids_party', 'teambuilding', 'school']
const CATEGORIAS_VR = ['experience', 'party', 'teambuilding', 'school']

/** Dia e hora em Lisboa -> instante */
export function inicio(data: string, hora: string) {
  const utc = new Date(`${data}T${hora}:00Z`)
  const lx = new Date(utc.toLocaleString('en-US', { timeZone: 'Europe/Lisbon' }))
  const u = new Date(utc.toLocaleString('en-US', { timeZone: 'UTC' }))
  return new Date(utc.getTime() - (lx.getTime() - u.getTime()))
}
export const aTempo = (data: string, hora: string, agora = Date.now()) => inicio(data, hora).getTime() - agora >= PRAZO_HORAS * HORA

type Opcoes = { vouchers?: boolean; vouchersDesde?: Date | string }
export const regrasNovas = (b: any, op: Opcoes) => !!op.vouchers && !!op.vouchersDesde && b.tipo !== 'sale' && !!b.createdAt && +new Date(b.createdAt) >= +new Date(op.vouchersDesde)
/** Grupos e empresas: pagam 50% para reservar e o resto até 48 horas antes. As experiências de particulares pagam-se até começar. */
export const deGrupo = (b: any): boolean => b.tipo !== 'sale' && (GRUPOS.includes(b.tipo) || b.tipoCliente === 'B2B')
/** Uma empresa precisa sempre de NIF; um particular pode ser "consumidor final", mas a partir de 1000 € a fatura tem de o identificar (CIVA, art. 36.º) */
export const precisaNif = (b: any, centimos: number): boolean => b.tipoCliente === 'B2B' || centimos >= 100_000

// Vouchers nos pagamentos: cartões presente (do site) e vouchers de compensação (com o código em p.voucher)
export const eVoucher = (p: any): boolean => p.metodo === 'voucher'
/** Dinheiro que saiu desta reserva para um voucher: continua faturado aqui, não é um desconto. */
export const eEmissao = (p: any): boolean => p.emissao === true
const somar = (l: any[], f: (p: any) => boolean): number => l.reduce((s, p) => (f(p) ? s + p.valorCentimos : s), 0)
export const emitidoEmVouchers = (b: any): number => -somar(b.pagamentos, eEmissao)
/** O que foi pago com voucher ou cartão presente: já foi faturado a quem o comprou, por isso desconta nesta fatura. */
export const emVoucher = (b: any): number => somar(b.pagamentos, p => eVoucher(p) && !eEmissao(p))
/** Vouchers de compensação usados nesta reserva: código -> quanto ainda está cá */
export function vouchersUsados(b: any): Record<string, number> {
  const r: Record<string, number> = {}
  for (const p of b.pagamentos) if (p.voucher && (!eEmissao(p) || r[p.voucher])) r[p.voucher] = (r[p.voucher] ?? 0) + p.valorCentimos
  return Object.fromEntries(Object.entries(r).filter(([, v]) => v > 0))
}

/** Quanto da reserva é de experiências, já com os descontos (sem comida, bebidas, salas...). Uma linha sem produto conta como experiência. */
export function valorVR(b: any, categoriaDe: (produto: unknown) => string | undefined): number {
  const linhas = b.linhas.filter((l: any) => CATEGORIAS_VR.includes((l.produto && categoriaDe(l.produto)) || 'experience'))
  const todas = totais({ linhas: b.linhas }).bruto
  return todas > 0 ? Math.round((totais({ linhas }).bruto * totais(b).bruto) / todas) : 0
}

/** O que o cliente tem a haver e ainda pode sair em voucher.
 *  Numa reserva cancelada: o que pagou, até ao valor das experiências (cancelamento.tudo = também a comida e as bebidas). Senão: o que está pago a mais. */
export function porDevolver(b: any, novas: boolean, vr: number): number {
  const { pago, emFalta } = totais(b)
  if (b.estado !== 'cancelled') return novas ? Math.max(0, -emFalta) : 0
  const c = b.cancelamento
  return c?.direito ? Math.max(0, Math.min(pago, (c.tudo ? Infinity : vr) - (c.emitido ?? 0))) : 0
}

/** Já pagou os primeiros 50%? */
export const temSinal = (t: { bruto: number; pago: number }) => t.pago >= Math.ceil(t.bruto / 2)

/** Até quando se paga: sinal = os primeiros 50% (só grupos e empresas), resto = tudo. Marcada em cima da hora: até começar. */
export function prazosPagamento(b: any, novas: boolean): { sinal?: Date; resto: Date } {
  const comeca = inicio(b.data, b.hora)
  const criada = +new Date(b.createdAt ?? 0)
  const resto = new Date(+comeca - PRAZO_HORAS * HORA)
  if (!novas || !deGrupo(b) || +resto <= criada) return { resto: comeca }
  return { sinal: new Date(Math.min(criada + DIAS_SINAL * 24 * HORA, +resto)), resto }
}

export type EstadoFinanceiro = 'aguarda' | 'parcial' | 'paga' | 'atraso' | 'saldo' | 'cancelada' | 'regularizada'
export type ContaReserva = {
  estado: EstadoFinanceiro; inicial: number; atual: number; faturado: number; creditado: number; recebido: number; comVoucher: number; emVouchers: number
  emDivida: number; aHaver: number; percentagem: number; prazo?: Date; sinal?: number; novas: boolean
}
/** Os números da conta de uma reserva, todos em cêntimos. faturado e creditado = documentos do Cloudware; porCreditar = nota de crédito por fazer. */
export function contaDaReserva(b: any, x: { novas: boolean; vr: number; faturado: number; creditado: number; porCreditar: number; agora?: number }): ContaReserva {
  const t = totais(b)
  const agora = x.agora ?? Date.now()
  const cancelada = b.estado === 'cancelled'
  const aHaver = porDevolver(b, x.novas, x.vr) || (cancelada ? 0 : Math.max(0, -t.emFalta))
  const emDivida = cancelada ? 0 : Math.max(0, t.emFalta)
  const prazos = prazosPagamento(b, x.novas)
  const falta50 = !!prazos.sinal && !temSinal(t)
  const prazo = falta50 ? prazos.sinal! : prazos.resto
  const mexida = b.pagamentos.length > 0 || x.faturado > 0
  return {
    estado: cancelada ? (b.cancelamento && mexida && !aHaver && !x.porCreditar ? 'regularizada' : 'cancelada')
      : aHaver > 0 ? 'saldo' : emDivida === 0 ? 'paga' : agora > +prazo ? 'atraso' : t.pago > 0 ? 'parcial' : 'aguarda',
    inicial: b.valorInicialCentimos ?? b.encomenda?.totalCentimos ?? t.bruto, atual: t.bruto,
    faturado: x.faturado, creditado: x.creditado,
    recebido: somar(b.pagamentos, p => !eVoucher(p)), comVoucher: emVoucher(b), emVouchers: emitidoEmVouchers(b),
    emDivida, aHaver, percentagem: t.bruto > 0 ? Math.min(100, Math.floor((Math.max(0, t.pago) * 100) / t.bruto)) : 100,
    ...(emDivida > 0 ? { prazo } : {}), ...(falta50 ? { sinal: Math.ceil(t.bruto / 2) - t.pago } : {}), novas: x.novas,
  }
}

export const ESTADOS_VOUCHER = ['ativo', 'parcial', 'usado', 'expirado', 'cancelado'] as const
export type EstadoVoucher = (typeof ESTADOS_VOUCHER)[number]
export function estadoVoucher(v: { valorCentimos: number; usadoCentimos: number; validade: string; cancelado?: unknown }, hoje: string): EstadoVoucher {
  if (v.cancelado) return 'cancelado'
  if (v.usadoCentimos >= v.valorCentimos) return 'usado'
  if (v.validade < hoje) return 'expirado'
  return v.usadoCentimos > 0 ? 'parcial' : 'ativo'
}
/** Quanto deste voucher cabe nesta reserva: só paga experiências, a não ser que um gestor o tenha aberto a tudo (tudo). */
export function cabeNaReserva(v: { valorCentimos: number; usadoCentimos: number; tudo?: boolean }, b: any, vr: number): number {
  const ja = Object.values(vouchersUsados(b)).reduce((s, x) => s + x, 0)
  return Math.max(0, Math.min(v.valorCentimos - v.usadoCentimos, totais(b).emFalta, v.tudo ? Infinity : vr - ja))
}
/** "vc abcd-efgh" ou "VCABCDEFGH" -> "VC-ABCD-EFGH" */
export const arrumarVoucher = (s: string) => {
  const n = s.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return /^VC[A-Z0-9]{8}$/.test(n) ? `VC-${n.slice(2, 6)}-${n.slice(6)}` : ''
}
/** Quando é que o pedido do cliente chegou: é daí que se contam as 48 horas. Sem nada = agora; null = data impossível (no futuro ou antes de a reserva existir). */
export function lerPedido(v: unknown, b: any, agora = Date.now()): number | null {
  if (v == null || v === '') return agora
  const n = +new Date(String(v))
  return Number.isFinite(n) && n <= agora + 60_000 && n >= +new Date(b.createdAt ?? 0) - 60_000 ? n : null
}
