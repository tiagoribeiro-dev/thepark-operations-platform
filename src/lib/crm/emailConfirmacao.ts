// Email de confirmação das reservas criadas à mão no Office (só servidor). As do site recebem o do WordPress.
import Booking from '@/models/crm/Booking'
import Cliente from '@/models/crm/Cliente'
import { opcoesCodigos } from './codigos'
import { enviarEmail } from './email'
import { registarHistorico } from './historico'
import { totais } from './precos'
import { deGrupo, prazosPagamento, regrasNovas, temSinal } from './regras'
import { assinatura } from './templates'

const TEXTOS = {
  pt: {
    assunto: 'Reserva confirmada no The Park', ola: 'Olá', confirmada: 'A tua reserva está confirmada:', dia: 'Dia', hora: 'Hora', pessoas: 'Pessoas', reserva: 'Reserva', reservado: 'O que reservaste:',
    total: 'Total', pago: 'Já pago', falta: 'Falta pagar', tudo: 'Está tudo pago.', fim: 'Se precisares de mudar alguma coisa, responde a este email.\n\nAté breve,',
    // Só com as regras novas ligadas (./regras)
    pedido: 'Pedido de reserva no The Park', recebida: 'Recebemos o teu pedido de reserva. Fica confirmada quando pagares os primeiros 50%:',
    sinal: 'Para confirmar a reserva: {v}, até {d}.\nPara pagar, responde a este email ou liga para o +351 922 219 649 (chamada para a rede móvel nacional).',
    resto: 'O valor que faltar paga-se até {d}. Até lá confirma-nos também o número final de pessoas.',
    regras: 'Até 48 horas antes podes mudar o dia, baixar o número de pessoas ou cancelar. Se cancelares a tempo, o que pagaste pelas experiências fica num voucher com 6 meses. A menos de 48 horas, o valor não baixa e, se cancelares ou faltares, não há reembolso, voucher nem mudança de dia. Os teus direitos legais mantêm-se.',
  },
  en: {
    assunto: 'Your booking at The Park is confirmed', ola: 'Hi', confirmada: 'Your booking is confirmed:', dia: 'Date', hora: 'Time', pessoas: 'People', reserva: 'Booking', reservado: 'What you booked:',
    total: 'Total', pago: 'Paid so far', falta: 'Left to pay', tudo: 'Everything is paid.', fim: 'If you need to change anything, just reply to this email.\n\nSee you soon,',
    pedido: 'Your booking request at The Park', recebida: 'We have received your booking request. It is confirmed once you pay the first 50%:',
    sinal: 'To confirm the booking: {v}, by {d}.\nTo pay, reply to this email or call +351 922 219 649 (call to the Portuguese mobile network).',
    resto: 'The remaining amount is due by {d}. Please also confirm the final number of people by then.',
    regras: 'Up to 48 hours before, you can change the date, reduce the number of people or cancel. If you cancel in time, what you paid for the experiences becomes a voucher valid for 6 months. With less than 48 hours to go, the price does not go down and, if you cancel or do not show up, there is no refund, voucher or change of date. Your statutory rights are not affected.',
  },
}
const euros = (c: number) => `${(c / 100).toFixed(2).replace('.', ',')} €`
const quando = (d: Date) => d.toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Lisbon' })

/** novas = com as regras de 29/12/2026: diz até quando se paga e as 48 horas. Uma reserva provisória leva o pedido dos primeiros 50%. */
export function emailConfirmacao(b: any, idioma = 'pt', quemEnvia = '', novas = false) {
  const t = idioma === 'pt' ? TEXTOS.pt : TEXTOS.en
  const dia = b.data.split('-').reverse().join('/')
  const { bruto, pago, emFalta } = totais(b)
  const pedido = b.estado === 'provisional'
  const partes = [
    `${t.ola} ${b.nomeCliente.trim().split(/\s+/)[0]},`,
    pedido ? t.recebida : t.confirmada,
    `${t.dia}: ${dia}\n${t.hora}: ${b.hora}\n${t.pessoas}: ${b.pessoas || 1}\n${t.reserva}: ${b.numero}`,
  ]
  if (b.linhas.length) partes.push(`${t.reservado}\n${b.linhas.map((l: any) => `- ${l.quantidade}x ${l.nome}`).join('\n')}`)
  // Sem nada a pagar (Free Try Out) não se fala em dinheiro
  if (bruto > 0) partes.push([`${t.total}: ${euros(bruto)}`, ...(emFalta > 0 ? [...(pago > 0 ? [`${t.pago}: ${euros(pago)}`] : []), `${t.falta}: ${euros(emFalta)}`] : [t.tudo])].join('\n'))
  if (novas && bruto > 0) {
    const p = prazosPagamento(b, true)
    if (pedido) partes.push(t.sinal.replace('{v}', euros(Math.ceil(bruto / 2) - pago)).replace('{d}', quando(p.sinal ?? p.resto)))
    if (deGrupo(b) && p.sinal && emFalta > 0) partes.push(t.resto.replace('{d}', quando(p.resto)))
    partes.push(t.regras)
  }
  partes.push(`${t.fim}\n${assinatura(quemEnvia, idioma)}`)
  return { assunto: `${pedido ? t.pedido : t.assunto}: ${dia}, ${b.hora}`, texto: partes.join('\n\n') }
}

/** Manda a confirmação ao cliente (ou, numa provisória com as regras novas, o pedido dos primeiros 50%). O histórico da reserva diz se foi ou não. */
export async function confirmarReserva(b: any, autor: { id: string; nome: string }) {
  const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' })
  const novas = regrasNovas(b, await opcoesCodigos())
  const pedido = novas && b.estado === 'provisional' && deGrupo(b) && !temSinal(totais(b))
  if (!b.emailCliente || !(b.estado === 'booked' || pedido) || b.data < hoje) return
  let para = b.emailCliente
  try {
    const cliente = await Cliente.findById(b.cliente).select('idioma').lean<any>()
    await enviarEmail({ para, ...emailConfirmacao(b, cliente?.idioma || 'pt', autor.nome, novas) })
  } catch (e: any) {
    console.error(`Confirmação da ${b.numero} não foi:`, e?.message ?? e)
    para = `Não foi enviado (${para})`
  }
  await registarHistorico('booking', String(b._id), 'alterado', autor, [{ campo: 'email_confirmacao', de: null, para }])
}

/** Um grupo provisório que já pagou os primeiros 50% passa a marcado e recebe a confirmação. */
export async function confirmarSePagou(id: string, autor: { id: string; nome: string }) {
  const b: any = await Booking.findOne({ _id: id, estado: 'provisional', encomenda: { $exists: false } }).lean()
  if (!b || !regrasNovas(b, await opcoesCodigos()) || !temSinal(totais(b))) return
  const r = await Booking.updateOne({ _id: id, estado: 'provisional' }, { $set: { estado: 'booked' } })
  if (!r.modifiedCount) return
  await registarHistorico('booking', id, 'alterado', autor, [{ campo: 'estado', de: 'provisional', para: 'booked' }])
  await confirmarReserva({ ...b, estado: 'booked' }, autor)
}
