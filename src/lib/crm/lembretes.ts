// Lembretes dos grupos e das empresas, com as regras de 29/12/2026: confirmar o número de pessoas e pagar o resto até 48 horas antes.
// Só com o interruptor das regras novas ligado (página Códigos) e só para reservas criadas depois disso.
import Booking from '@/models/crm/Booking'
import Cliente from '@/models/crm/Cliente'
import { opcoesCodigos } from './codigos'
import { enviarEmail } from './email'
import { registarHistorico } from './historico'
import { totais } from './precos'
import { contaDaReserva, deGrupo, inicio, PRAZO_HORAS, prazosPagamento, regrasNovas } from './regras'
import { SEM_TESTES } from './testes'

const HORA = 3600_000, DIA = 24 * HORA
const SISTEMA = { id: '', nome: 'Lembrete automático' }
export type Lembrete = 'pessoas' | 'pagamento'

/** O lembrete que esta reserva deve receber agora: 5 dias antes, o número de pessoas; 3 dias antes, o que falta pagar (e nunca os dois no mesmo dia). */
export function queLembrete(b: any, agora: number): Lembrete | null {
  const falta = +inicio(b.data, b.hora) - agora
  if (!deGrupo(b) || !b.emailCliente || falta <= PRAZO_HORAS * HORA || falta > 5 * DIA || agora - +new Date(b.createdAt) < DIA || b.lembretes?.tentativas >= 3) return null
  if (!b.lembretes?.pessoas) return 'pessoas'
  return !b.lembretes.pagamento && falta <= 3 * DIA && agora - +new Date(b.lembretes.pessoas) >= DIA && totais(b).emFalta > 0 ? 'pagamento' : null
}

const euros = (c: number) => `${(c / 100).toFixed(2).replace('.', ',')} €`
const TEXTOS = {
  pt: {
    ola: 'Olá', assunto: { pessoas: 'Quantas pessoas vêm ao The Park?', pagamento: 'Falta pagar o resto da tua reserva no The Park' },
    abre: { pessoas: 'Faltam poucos dias para a tua reserva no The Park:', pagamento: 'Ainda falta pagar uma parte da tua reserva no The Park:' },
    linhas: ['Dia', 'Hora', 'Pessoas', 'Reserva'],
    confirma: 'Confirma-nos até {d} quantas pessoas vêm. Até lá ainda podes baixar o número, até ao mínimo contratado; depois disso o valor já não baixa. Se forem mais, vemos se há lugar.',
    falta: 'Falta pagar {v}, até {d}.', como: 'Responde a este email ou liga para o +351 922 219 649 (chamada para a rede móvel nacional).', fim: 'Até breve,\nEquipa The Park',
  },
  en: {
    ola: 'Hi', assunto: { pessoas: 'How many people are coming to The Park?', pagamento: 'Your booking at The Park has an amount left to pay' },
    abre: { pessoas: 'Your booking at The Park is coming up:', pagamento: 'Part of your booking at The Park is still to be paid:' },
    linhas: ['Date', 'Time', 'People', 'Booking'],
    confirma: 'Please confirm by {d} how many people are coming. Until then you can still reduce the number, down to the agreed minimum; after that the price does not go down. If there are more of you, we will check availability.',
    falta: 'Left to pay: {v}, by {d}.', como: 'Reply to this email or call +351 922 219 649 (call to the Portuguese mobile network).', fim: 'See you soon,\nThe Park Team',
  },
}

export function emailLembrete(b: any, qual: Lembrete, idioma = 'pt') {
  const t = idioma === 'pt' ? TEXTOS.pt : TEXTOS.en
  const dia = b.data.split('-').reverse().join('/')
  const ate = prazosPagamento(b, true).resto.toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Lisbon' })
  const { emFalta } = totais(b)
  return {
    assunto: t.assunto[qual],
    texto: [
      `${t.ola} ${b.nomeCliente.trim().split(/\s+/)[0]},`, t.abre[qual],
      [dia, b.hora, b.pessoas || 1, b.numero].map((v, i) => `${t.linhas[i]}: ${v}`).join('\n'),
      qual === 'pessoas' && t.confirma.replace('{d}', ate),
      emFalta > 0 && t.falta.replace('{v}', euros(emFalta)).replace('{d}', ate),
      t.como, t.fim,
    ].filter(Boolean).join('\n\n'),
  }
}

/** Manda os lembretes que estão na hora, entre as 10h e as 20h. Cada um fica marcado antes de sair: se correr duas vezes ao mesmo tempo, só uma manda. */
export async function enviarLembretes(agora = Date.now()) {
  const op = await opcoesCodigos()
  const h = Number(new Date(agora).toLocaleTimeString('en-GB', { timeZone: 'Europe/Lisbon', hour: '2-digit', hour12: false }))
  if (!op.vouchers || h < 10 || h >= 20) return 0
  const dia = (n: number) => new Date(agora + n * DIA).toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' })
  const l: any[] = await Booking.find({ ...SEM_TESTES, data: { $gte: dia(2), $lte: dia(5) }, estado: { $in: ['provisional', 'booked'] }, tipo: { $ne: 'sale' }, createdAt: { $gte: op.vouchersDesde } }).lean()
  let enviados = 0
  for (const b of l) {
    const qual = queLembrete(b, agora)
    if (!qual) continue
    const campo = `lembretes.${qual}`
    const r = await Booking.updateOne({ _id: b._id, [campo]: { $exists: false } }, { $set: { [campo]: new Date(agora) } }, { timestamps: false })
    if (!r.modifiedCount) continue
    try {
      const cliente = b.cliente && (await Cliente.findById(b.cliente).select('idioma').lean<any>())
      await enviarEmail({ para: b.emailCliente, ...emailLembrete(b, qual, cliente?.idioma || 'pt') })
      enviados++
    } catch (e: any) {
      console.error(`Lembrete da ${b.numero} não foi:`, e?.message ?? e)
      await Booking.updateOne({ _id: b._id }, { $unset: { [campo]: 1 }, $inc: { 'lembretes.tentativas': 1 } }, { timestamps: false })
      continue
    }
    await registarHistorico('booking', String(b._id), 'alterado', SISTEMA, [{ campo: `lembrete_${qual}`, de: null, para: b.emailCliente }])
  }
  return enviados
}

/** Reservas com o pagamento em atraso, a mais antiga primeiro (só as das regras novas: nas importadas do BookNow o Office não sabe o que foi pago). */
export async function pagamentosEmAtraso(agora = Date.now()) {
  const op = await opcoesCodigos()
  if (!op.vouchers) return []
  const l: any[] = await Booking.find({ ...SEM_TESTES, estado: { $in: ['provisional', 'booked', 'completed'] }, tipo: { $ne: 'sale' }, createdAt: { $gte: op.vouchersDesde } })
    .select('numero nomeCliente tipo tipoCliente estado data hora createdAt linhas descontoCentimos pagamentos').lean()
  return l.filter(b => regrasNovas(b, op))
    .map(b => ({ b, c: contaDaReserva(b, { novas: true, vr: 0, faturado: 0, creditado: 0, porCreditar: 0, agora }) }))
    .filter(x => x.c.estado === 'atraso')
    .map(({ b, c }) => ({ _id: String(b._id), numero: b.numero as string, nome: b.nomeCliente as string, data: b.data as string, hora: b.hora as string, falta: c.sinal ?? c.emDivida, prazo: c.prazo! }))
    .sort((x, y) => +x.prazo - +y.prazo)
}
