// Email de confirmação das reservas Free Try Out feitas no Office (só servidor).
import Cliente from '@/models/crm/Cliente'
import Produto from '@/models/crm/Produto'
import { enviarEmail } from './email'
import { registarHistorico } from './historico'

type Reserva = { _id: unknown; numero: string; data: string; hora: string; pessoas?: number; nomeCliente: string; emailCliente?: string; cliente?: unknown; linhas: { produto?: unknown }[] }

export function emailTryOut(b: Reserva, idioma = 'pt') {
  const nome = b.nomeCliente.trim().split(/\s+/)[0]
  const dia = b.data.split('-').reverse().join('/')
  return idioma === 'pt'
    ? {
        assunto: `Reserva confirmada no The Park: ${dia}, ${b.hora}`,
        texto: `Olá ${nome},\n\nA tua reserva está confirmada:\n\nExperiência: Free Try Out (grátis)\nDia: ${dia}\nHora: ${b.hora}\nPessoas: ${b.pessoas || 1}\nReserva: ${b.numero}\n\nSe precisares de mudar alguma coisa, responde a este email.\n\nAté breve,\nThe Park VR Porto`,
      }
    : {
        assunto: `Your booking at The Park is confirmed: ${dia}, ${b.hora}`,
        texto: `Hi ${nome},\n\nYour booking is confirmed:\n\nExperience: Free Try Out (free)\nDate: ${dia}\nTime: ${b.hora}\nPeople: ${b.pessoas || 1}\nBooking: ${b.numero}\n\nIf you need to change anything, just reply to this email.\n\nSee you soon,\nThe Park VR Porto`,
      }
}

/** Se a reserva tem um Free Try Out, manda a confirmação ao cliente. O histórico da reserva diz se foi ou não. */
export async function confirmarTryOut(b: Reserva, autor: { id: string; nome: string }) {
  const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' })
  if (!b.emailCliente || b.data < hoje) return
  if (!(await Produto.exists({ _id: { $in: b.linhas.map(l => l.produto) }, codigo: 'free-try-out' }))) return
  let para = b.emailCliente
  try {
    const cliente = await Cliente.findById(b.cliente).select('idioma').lean<any>()
    await enviarEmail({ para, ...emailTryOut(b, cliente?.idioma || 'pt') })
  } catch (e: any) {
    console.error(`Confirmação da ${b.numero} não foi:`, e?.message ?? e)
    para = `Não foi enviado (${para})`
  }
  await registarHistorico('booking', String(b._id), 'alterado', autor, [{ campo: 'email_confirmacao', de: null, para }])
}
