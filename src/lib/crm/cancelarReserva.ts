import Booking from '@/models/crm/Booking'
import { SEM_EMISSAO } from './bookings'
import { opcoesCodigos } from './codigos'
import { editarBooking } from './editarBooking'
import { registarHistorico } from './historico'
import { aTempo, lerPedido, regrasNovas } from './regras'
import { emitirVoucher } from './vouchers'

const quando = (n: number) => new Date(n).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Lisbon' })

/** Cancelar uma reserva com as regras de 29/12/2026: até 48 horas antes, o que o cliente pagou pelas experiências passa a voucher.
 *  Só um gestor pode dizer que fomos nós (nossa), abrir uma exceção (excecao) ou juntar a comida e as bebidas ao voucher (tudo).
 *  Numa reserva já cancelada, um gestor ainda pode abrir a exceção. Devolve [estado HTTP, resposta]. */
export async function cancelarReserva(id: string, c: any, autor: { id: string; nome: string }, gestor: boolean): Promise<[number, Record<string, unknown>]> {
  const [op, b]: any[] = [await opcoesCodigos(), await Booking.findById(id).lean()]
  if (!b) return [404, { error: 'nao_encontrado' }]
  if (!op.vouchers || b.tipo === 'sale') return [409, { error: 'desligado' }]
  const pedido = lerPedido(c?.pedidoEm, b)
  if (pedido === null) return [400, { error: 'pedido' }]
  const nossa = c?.nossa === true, excecao = c?.excecao === true
  if ((nossa || excecao || c?.tudo === true) && !gestor) return [403, { error: 'forbidden' }]
  const motivo = typeof c?.motivo === 'string' ? c.motivo.trim().slice(0, 500) : ''
  if (excecao && !motivo) return [400, { error: 'motivo' }]
  const ja = b.estado === 'cancelled'
  if (ja && !(gestor && (nossa || excecao))) return [409, { error: 'ja_cancelada' }]

  const naHora = aTempo(b.data, b.hora, pedido)
  const direito = nossa || excecao || (regrasNovas(b, op) && naHora)
  const cancelamento = { pedidoEm: new Date(pedido), aTempo: naHora, nossa, excecao, tudo: nossa || c?.tudo === true, direito, emitido: 0, por: autor }
  // Primeiro fica escrito o que se decidiu: se o resto falhar, é só voltar a carregar
  const r = await Booking.updateOne(
    { _id: id, estado: b.estado, 'cancelamento.emitido': { $not: { $gt: 0 } }, ...SEM_EMISSAO },
    { $set: { cancelamento, ...(motivo ? { motivoCancelamento: motivo } : {}) } },
  )
  if (!r.matchedCount) return [409, { error: ja ? 'ja_cancelada' : 'mudou' }]
  if (!ja) {
    const [estado, resposta] = await editarBooking(id, { estado: 'cancelled', forcar: true }, autor, { gestor, cancelar: true })
    if (estado !== 200) return [estado, resposta]
  }
  await registarHistorico('booking', id, 'alterado', autor, [{
    campo: 'cancelamento', de: null,
    para: `Pedido recebido a ${quando(pedido)}, ${naHora ? 'a tempo' : 'a menos de 48 horas'}${nossa ? '. Cancelada pelo The Park' : excecao ? '. Exceção autorizada' : ''}${motivo ? `. ${motivo}` : ''}`,
  }])
  // Se fomos nós a cancelar, o cliente pode querer o dinheiro de volta: o voucher só sai quando ele o escolher
  const v = direito && !nossa ? await emitirVoucher(id, autor) : null
  return [200, { ok: true, ...(v && ('erro' in v ? { porque: v.erro } : v)) }]
}
