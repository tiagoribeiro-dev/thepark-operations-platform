// Email de confirmação das reservas criadas à mão no Office (só servidor). As do site recebem o do WordPress.
import Cliente from '@/models/crm/Cliente'
import { enviarEmail } from './email'
import { registarHistorico } from './historico'
import { totais } from './precos'
import { assinatura } from './templates'

const TEXTOS = {
  pt: {
    assunto: 'Reserva confirmada no The Park', ola: 'Olá', confirmada: 'A tua reserva está confirmada:', dia: 'Dia', hora: 'Hora', pessoas: 'Pessoas', reserva: 'Reserva', reservado: 'O que reservaste:',
    total: 'Total', pago: 'Já pago', falta: 'Falta pagar', tudo: 'Está tudo pago.', fim: 'Se precisares de mudar alguma coisa, responde a este email.\n\nAté breve,',
  },
  en: {
    assunto: 'Your booking at The Park is confirmed', ola: 'Hi', confirmada: 'Your booking is confirmed:', dia: 'Date', hora: 'Time', pessoas: 'People', reserva: 'Booking', reservado: 'What you booked:',
    total: 'Total', pago: 'Paid so far', falta: 'Left to pay', tudo: 'Everything is paid.', fim: 'If you need to change anything, just reply to this email.\n\nSee you soon,',
  },
}
const euros = (c: number) => `${(c / 100).toFixed(2).replace('.', ',')} €`

export function emailConfirmacao(b: any, idioma = 'pt', quemEnvia = '') {
  const t = idioma === 'pt' ? TEXTOS.pt : TEXTOS.en
  const dia = b.data.split('-').reverse().join('/')
  const { bruto, pago, emFalta } = totais(b)
  const partes = [
    `${t.ola} ${b.nomeCliente.trim().split(/\s+/)[0]},`,
    t.confirmada,
    `${t.dia}: ${dia}\n${t.hora}: ${b.hora}\n${t.pessoas}: ${b.pessoas || 1}\n${t.reserva}: ${b.numero}`,
  ]
  if (b.linhas.length) partes.push(`${t.reservado}\n${b.linhas.map((l: any) => `- ${l.quantidade}x ${l.nome}`).join('\n')}`)
  // Sem nada a pagar (Free Try Out) não se fala em dinheiro
  if (bruto > 0) partes.push([`${t.total}: ${euros(bruto)}`, ...(emFalta > 0 ? [...(pago > 0 ? [`${t.pago}: ${euros(pago)}`] : []), `${t.falta}: ${euros(emFalta)}`] : [t.tudo])].join('\n'))
  partes.push(`${t.fim}\n${assinatura(quemEnvia, idioma)}`)
  return { assunto: `${t.assunto}: ${dia}, ${b.hora}`, texto: partes.join('\n\n') }
}

/** Manda a confirmação ao cliente. O histórico da reserva diz se foi ou não. */
export async function confirmarReserva(b: any, autor: { id: string; nome: string }) {
  const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' })
  if (!b.emailCliente || b.estado !== 'booked' || b.data < hoje) return
  let para = b.emailCliente
  try {
    const cliente = await Cliente.findById(b.cliente).select('idioma').lean<any>()
    await enviarEmail({ para, ...emailConfirmacao(b, cliente?.idioma || 'pt', autor.nome) })
  } catch (e: any) {
    console.error(`Confirmação da ${b.numero} não foi:`, e?.message ?? e)
    para = `Não foi enviado (${para})`
  }
  await registarHistorico('booking', String(b._id), 'alterado', autor, [{ campo: 'email_confirmacao', de: null, para }])
}
