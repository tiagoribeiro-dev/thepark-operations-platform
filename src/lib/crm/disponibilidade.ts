// O que já ocupa os campos de jogo em cada dia: reservas, pré-reservas das leads e o que vem do BookNow (só servidor).
import Booking from '@/models/crm/Booking'
import Enquiry from '@/models/crm/Enquiry'
import Reservation from '@/models/Reservation'

export type Ocupado = { hora: string; pessoas: number; nome: string; preReserva?: boolean; minutos?: number; campos?: number[]; bookNow?: string }

// Alugueres de sala e vendas ao balcão não usam os campos
const JOGAM = ['experience', 'kids_party', 'adult_party', 'teambuilding', 'school']
// Tipos das reservas que vieram do BookNow, com os nomes dos nossos
const TIPO_BOOKNOW: Record<string, string> = { birthday: 'kids_party', teambuilding: 'teambuilding', experiencia: 'experience', vrlocal: 'experience' }
const HORA = /^\d{2}:\d{2}$/

/** Pré-reservas ainda a contar: dentro do prazo, ou já aceites (pelo cliente ou Booked) à espera da reserva. */
export const preReservaAtiva = () => ({
  booking: null,
  fase: { $nin: ['lost', 'invoiced'] },
  $or: [{ 'bloqueio.ate': { $gt: new Date() } }, { 'bloqueio.aceiteEm': { $ne: null } }, { fase: 'booked' }],
})

/** Ocupação por dia (AAAA-MM-DD), de "de" a "ate". semLead = não contar a pré-reserva dessa lead. */
export async function ocupacao(de: string, ate: string, semLead = ''): Promise<Record<string, Ocupado[]>> {
  const datas = { $gte: de, $lte: ate }
  const [bookings, leads, antigas] = await Promise.all([
    Booking.find({ data: datas, tipo: { $in: JOGAM }, estado: { $nin: ['cancelled', 'no_show'] }, ...(semLead ? { enquiry: { $ne: semLead } } : {}) })
      .select('data hora horas horasMarcadas campos pessoas nomeCliente').lean<any[]>(),
    Enquiry.find({ 'bloqueio.data': datas, ...preReservaAtiva(), ...(semLead ? { _id: { $ne: semLead } } : {}) }).select('bloqueio nome apelido').lean<any[]>(),
    Reservation.find({ date: datas, bookingId: { $exists: false } }).select('date startTime people customerName eventType').lean<any[]>(),
  ])
  const dias: Record<string, Ocupado[]> = {}
  const juntar = (data: string, o: Ocupado) => { if (HORA.test(o.hora) && o.pessoas > 0) (dias[data] ??= []).push(o) }
  for (const b of bookings) juntar(b.data, { hora: b.hora, pessoas: b.pessoas, nome: b.nomeCliente, minutos: b.horasMarcadas ? b.horas * 60 : undefined, campos: b.campos })
  for (const l of leads) juntar(l.bloqueio.data, { hora: l.bloqueio.hora, pessoas: l.bloqueio.pessoas, minutos: l.bloqueio.minutos, campos: l.bloqueio.campos, nome: [l.nome, l.apelido].filter(Boolean).join(' '), preReserva: true })
  for (const r of antigas) juntar(r.date, { hora: r.startTime ?? '', pessoas: r.people ?? 0, nome: r.customerName ?? '', bookNow: TIPO_BOOKNOW[r.eventType ?? ''] ?? 'other' })
  return dias
}
