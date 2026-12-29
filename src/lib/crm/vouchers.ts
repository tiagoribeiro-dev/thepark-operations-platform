// Vouchers de compensação (só servidor): sair de uma reserva, usar noutra, anular e enviar. As contas estão em ./regras.
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import Cliente from '@/models/crm/Cliente'
import Produto from '@/models/crm/Produto'
import Voucher from '@/models/crm/Voucher'
import { SEM_EMISSAO } from './bookings'
import { prazoEm } from './cartoes'
import { aoCalhas, opcoesCodigos } from './codigos'
import { docsDaConta } from './contaCorrente'
import { eFatura } from './documentos'
import { enviarEmail } from './email'
import { diaLisboa } from './estatisticas'
import { faturas } from './faturacao'
import { registarHistorico } from './historico'
import { cabeNaReserva, estadoVoucher, eVoucher, MESES_VOUCHER, porDevolver, regrasNovas, valorVR, vouchersUsados } from './regras'
import { assinatura } from './templates'

type Autor = { id: string; nome: string }
const euros = (c: number) => `${(c / 100).toFixed(2).replace('.', ',')} €`
const dataPT = (d: string) => d.split('-').reverse().join('/')

/** Recusa com um código que a página sabe explicar; dentro da transação desfaz tudo. */
export class Recusa extends Error {}
/** Tudo ou nada: o voucher e a reserva mudam juntos. */
async function juntos<T>(f: (s: mongoose.ClientSession) => Promise<T>): Promise<T | { erro: string }> {
  await Voucher.init() // o índice do código tem de existir antes
  try {
    return await mongoose.connection.withSession(s => s.withTransaction(() => f(s)))
  } catch (e) {
    if (e instanceof Recusa) return { erro: e.message }
    throw e
  }
}

/** Quanto da reserva é de experiências (vai buscar a categoria de cada produto) */
export async function vrDaReserva(b: any): Promise<number> {
  const ps = await Produto.find({ _id: { $in: b.linhas.map((l: any) => l.produto).filter(Boolean) } }).select('categoria').lean<any[]>()
  const mapa = new Map(ps.map(p => [String(p._id), p.categoria as string]))
  return valorVR(b, p => mapa.get(String(p)))
}

/** O que o cliente pagou já está em faturas? Um voucher leva dinheiro já faturado (com o IVA pago): por isso não paga IVA outra vez quando se usa. */
export const tudoFaturado = (b: any): boolean =>
  docsDaConta(b, 'FT').length > 0 || (b.documentos ?? []).some(eFatura) ||
  b.pagamentos.every((p: any) => p.valorCentimos <= 0 || eVoucher(p) || p.fatura || faturas(b).some(f => (f.pagamentos ?? []).some((x: any) => String(x) === String(p._id))))

/** Passa para voucher o que o cliente tem a haver nesta reserva. O que tinha sido pago com um voucher volta primeiro a esse, com o prazo que ele já tinha. */
export async function emitirVoucher(id: string, autor: Autor): Promise<{ erro: string } | { codigos: string[]; centimos: number }> {
  const op = await opcoesCodigos()
  const r = await juntos(async s => {
    const b: any = await Booking.findOne({ _id: id, ...SEM_EMISSAO }).session(s).lean()
    if (!b) throw new Recusa('mudou')
    const centimos = porDevolver(b, regrasNovas(b, op), await vrDaReserva(b))
    if (centimos <= 0) throw new Recusa('nada')
    if (!tudoFaturado(b)) throw new Recusa('sem_fatura')
    const pagamento = (codigo: string, v: number, nota: string) => ({ valorCentimos: -v, metodo: 'voucher', voucher: codigo, emissao: true, data: new Date(), nota, utilizador: autor })
    const saem: ReturnType<typeof pagamento>[] = []
    let falta = centimos
    for (const [codigo, usado] of Object.entries(vouchersUsados(b))) {
      const v = Math.min(falta, usado)
      if (!v) continue
      const volta = await Voucher.updateOne({ codigo, usadoCentimos: { $gte: v } }, { $inc: { usadoCentimos: -v }, $push: { usos: { reserva: b._id, numero: b.numero, centimos: -v, utilizador: autor } } }, { session: s })
      if (!volta.matchedCount) throw new Recusa('mudou')
      saem.push(pagamento(codigo, v, 'Voltou ao voucher'))
      falta -= v
    }
    if (falta > 0) {
      const codigo = `VC-${aoCalhas(4)}-${aoCalhas(4)}`
      const cancelada = b.estado === 'cancelled'
      await Voucher.create([{
        codigo, valorCentimos: falta, validade: prazoEm(diaLisboa(new Date()), MESES_VOUCHER), reserva: b._id, numero: b.numero,
        motivo: cancelada ? 'cancelamento' : 'pessoas', excecao: cancelada && !!b.cancelamento?.excecao, tudo: cancelada && !!b.cancelamento?.tudo, criadoPor: autor,
      }], { session: s })
      saem.push(pagamento(codigo, falta, 'Passou para voucher'))
    }
    const mudou = await Booking.updateOne(
      { _id: id, updatedAt: b.updatedAt, ...SEM_EMISSAO },
      { $push: { pagamentos: { $each: saem } }, ...(b.estado === 'cancelled' ? { $inc: { 'cancelamento.emitido': centimos } } : {}) },
      { session: s },
    )
    if (!mudou.matchedCount) throw new Recusa('mudou')
    return { codigos: saem.map(p => p.voucher), centimos, saem }
  })
  if ('erro' in r) return r
  await registarHistorico('booking', id, 'alterado', autor, r.saem.map(p => ({ campo: 'voucher', de: null, para: `${p.voucher}: ${euros(-p.valorCentimos)} (${p.nota.toLowerCase()})` })))
  return { codigos: r.codigos, centimos: r.centimos }
}

/** Paga uma reserva com um voucher, até ao que ele tem e ao que falta das experiências. */
export async function usarVoucher(id: string, codigo: string, autor: Autor): Promise<{ erro: string } | { centimos: number; resta: number }> {
  const r = await juntos(async s => {
    const [v, b]: any[] = [await Voucher.findOne({ codigo }).session(s).lean(), await Booking.findOne({ _id: id, ...SEM_EMISSAO }).session(s).lean()]
    if (!v) throw new Recusa('voucher_nao_existe')
    if (!b || b.estado === 'cancelled') throw new Recusa('mudou')
    const estado = estadoVoucher(v, diaLisboa(new Date()))
    if (estado !== 'ativo' && estado !== 'parcial') throw new Recusa(`voucher_${estado}`)
    const centimos = cabeNaReserva(v, b, await vrDaReserva(b))
    if (centimos <= 0) throw new Recusa('voucher_nao_cabe')
    await Voucher.updateOne({ _id: v._id }, { $inc: { usadoCentimos: centimos }, $push: { usos: { reserva: b._id, numero: b.numero, centimos, utilizador: autor } } }, { session: s })
    const mudou = await Booking.updateOne(
      { _id: id, updatedAt: b.updatedAt, ...SEM_EMISSAO },
      { $push: { pagamentos: { valorCentimos: centimos, metodo: 'voucher', voucher: codigo, data: new Date(), nota: '', utilizador: autor } } },
      { session: s },
    )
    if (!mudou.matchedCount) throw new Recusa('mudou')
    return { centimos, resta: v.valorCentimos - v.usadoCentimos - centimos }
  })
  if ('erro' in r) return r
  await registarHistorico('booking', id, 'alterado', autor, [{ campo: 'voucher', de: null, para: `${codigo}: pagou ${euros(r.centimos)}` }])
  return r
}

/** Tira de uma reserva um voucher usado por engano: o valor volta ao voucher. Depois de faturado já não dá. */
export async function anularUso(id: string, pagamentoId: string, autor: Autor): Promise<{ erro: string } | { ok: true }> {
  const r = await juntos(async s => {
    const b: any = await Booking.findOne({ _id: id, ...SEM_EMISSAO }).session(s).lean()
    const p = b?.pagamentos.find((x: any) => String(x._id) === pagamentoId)
    if (!p?.voucher || p.emissao || faturas(b).length || vouchersUsados(b)[p.voucher] !== p.valorCentimos) throw new Recusa('faturada')
    await Voucher.updateOne({ codigo: p.voucher }, { $inc: { usadoCentimos: -p.valorCentimos }, $push: { usos: { reserva: b._id, numero: b.numero, centimos: -p.valorCentimos, utilizador: autor } } }, { session: s })
    const mudou = await Booking.updateOne({ _id: id, updatedAt: b.updatedAt, ...SEM_EMISSAO }, { $pull: { pagamentos: { _id: p._id } } }, { session: s })
    if (!mudou.matchedCount) throw new Recusa('mudou')
    return { codigo: p.voucher as string, centimos: p.valorCentimos as number }
  })
  if ('erro' in r) return r
  await registarHistorico('booking', id, 'alterado', autor, [{ campo: 'voucher', de: `${r.codigo}: ${euros(r.centimos)}`, para: null }])
  return { ok: true }
}

/** Cancela um voucher que nunca se usou: o valor volta a ficar a favor do cliente na reserva de onde saiu. */
export async function cancelarVoucher(codigo: string, motivo: string, autor: Autor): Promise<{ erro: string } | { ok: true }> {
  const r = await juntos(async s => {
    const v: any = await Voucher.findOneAndUpdate({ codigo, cancelado: null, 'usos.0': { $exists: false } }, { $set: { cancelado: { em: new Date(), por: autor, motivo } } }, { session: s }).lean()
    if (!v) throw new Recusa('voucher_usado')
    const b: any = await Booking.findOne({ _id: v.reserva, ...SEM_EMISSAO }).session(s).lean()
    if (!b) throw new Recusa('mudou')
    await Booking.updateOne({ _id: v.reserva }, { $pull: { pagamentos: { voucher: codigo, emissao: true } }, ...(b.cancelamento ? { $inc: { 'cancelamento.emitido': -v.valorCentimos } } : {}) }, { session: s })
    return { reserva: String(v.reserva), centimos: v.valorCentimos as number }
  })
  if ('erro' in r) return r
  await registarHistorico('booking', r.reserva, 'alterado', autor, [{ campo: 'voucher', de: `${codigo}: ${euros(r.centimos)}`, para: `Cancelado${motivo ? `: ${motivo}` : ''}` }])
  return { ok: true }
}

/** O que se diz ao cliente, no email e no WhatsApp */
export function textoVoucher(v: any, nome: string, idioma: string) {
  const resta = euros(v.valorCentimos - v.usadoCentimos), dia = dataPT(v.validade), primeiro = nome.trim().split(/\s+/)[0]
  const linhas = idioma === 'pt'
    ? [`Olá${primeiro ? ` ${primeiro}` : ''},`, `Aqui está o teu voucher do The Park VR Porto, da reserva ${v.numero}:`, `Código: ${v.codigo}\nValor: ${resta}\nUsar até: ${dia}`,
      `Para o usar, faz uma nova reserva connosco até esse dia e diz-nos o código. Se a nova reserva custar mais, pagas só a diferença; se custar menos, o resto fica no voucher.`,
      `O voucher é pessoal, não se troca por dinheiro e serve para ${v.tudo ? 'qualquer serviço do The Park' : 'as experiências de realidade virtual. Não inclui comida nem bebidas'}. Os teus direitos legais mantêm-se.`]
    : [`Hi${primeiro ? ` ${primeiro}` : ''},`, `Here is your voucher for The Park VR Porto, from booking ${v.numero}:`, `Code: ${v.codigo}\nValue: ${resta}\nUse it by: ${dia}`,
      `To use it, make a new booking with us by that date and tell us the code. If the new booking costs more, you only pay the difference; if it costs less, the rest stays on the voucher.`,
      `The voucher is personal, cannot be exchanged for cash and is valid for ${v.tudo ? 'any service at The Park' : 'our virtual reality experiences. Food and drinks are not included'}. Your statutory rights are not affected.`]
  return linhas.join('\n\n')
}

/** Manda o voucher ao cliente por email. */
export async function enviarVoucher(v: any, para: string, autor: Autor) {
  const b: any = await Booking.findById(v.reserva).select('nomeCliente cliente').lean()
  const idioma = (b?.cliente && (await Cliente.findById(b.cliente).select('idioma').lean<any>())?.idioma) || 'pt'
  await enviarEmail({
    para, assunto: idioma === 'pt' ? 'O teu voucher do The Park' : 'Your voucher for The Park',
    texto: `${textoVoucher(v, b?.nomeCliente ?? '', idioma)}\n\n${idioma === 'pt' ? 'Até breve,' : 'See you soon,'}\n${assinatura(autor.nome, idioma)}`,
  })
  await Voucher.updateOne({ _id: v._id }, { $set: { enviadoEm: new Date(), enviadoPara: para } }, { timestamps: false })
  await registarHistorico('booking', String(v.reserva), 'alterado', autor, [{ campo: 'voucher enviado', de: null, para: `${v.codigo} → ${para}` }])
}

/** Os vouchers que saíram desta reserva e os que cá foram usados, como a página os mostra */
export async function vouchersDaReserva(b: any) {
  const codigos = b.pagamentos.map((p: any) => p.voucher).filter(Boolean)
  const l = await Voucher.find({ $or: [{ reserva: b._id }, { codigo: { $in: codigos } }] }).sort({ createdAt: 1 }).lean<any[]>()
  const hoje = diaLisboa(new Date())
  return l.map(v => ({
    codigo: v.codigo as string, valorCentimos: v.valorCentimos as number, usadoCentimos: v.usadoCentimos as number, validade: v.validade as string,
    estado: estadoVoucher(v, hoje), daqui: String(v.reserva) === String(b._id), numero: v.numero as string, enviadoEm: v.enviadoEm, enviadoPara: v.enviadoPara as string | undefined,
    texto: textoVoucher(v, b.nomeCliente ?? '', b.cliente?.idioma ?? 'pt'),
  }))
}
