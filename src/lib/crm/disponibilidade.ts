// O que já ocupa os campos de jogo em cada dia: reservas, pré-reservas das leads e o que vem do BookNow (só servidor).
import Booking from '@/models/crm/Booking'
import Enquiry from '@/models/crm/Enquiry'
import Reservation from '@/models/Reservation'
import Fecho from '@/models/crm/Fecho'
import { CAMPOS, POR_CAMPO, cabe, minutos, preReservaNoCaminho } from './campos'

export type Ocupado = { hora: string; pessoas: number; nome: string; preReserva?: boolean; provisoria?: boolean; minutos?: number; campos?: number[]; bookNow?: string; lead?: string; ate?: Date; aceite?: boolean; demo?: boolean; fechado?: boolean }

// Alugueres de sala e vendas ao balcão não usam os campos
const JOGAM = ['experience', 'kids_party', 'teambuilding', 'school']
// Tipos das reservas que vieram do BookNow, com os nomes dos nossos
const TIPO_BOOKNOW: Record<string, string> = { birthday: 'kids_party', teambuilding: 'teambuilding', experiencia: 'experience', vrlocal: 'experience' }
const HORA = /^\d{2}:\d{2}$/
const diaDepois = (d: string) => new Date(Date.parse(d) + 86_400_000).toISOString().slice(0, 10)

/** Pré-reservas ainda a contar: dentro do prazo, ou já aceites (pelo cliente ou Booked) à espera da reserva. */
export const preReservaAtiva = () => ({
  booking: null,
  fase: { $nin: ['lost', 'invoiced'] },
  $or: [{ 'bloqueio.ate': { $gt: new Date() } }, { 'bloqueio.aceiteEm': { $ne: null } }, { fase: 'booked' }],
})

const aceite = (l: any) => !!l.bloqueio.aceiteEm || l.fase === 'booked'

/** Ocupação por dia (AAAA-MM-DD), de "de" a "ate". semLead = não contar a pré-reserva dessa lead; semBooking = não contar essa reserva. */
export async function ocupacao(de: string, ate: string, semLead = '', semBooking = ''): Promise<Record<string, Ocupado[]>> {
  const datas = { $gte: de, $lte: ate }
  const [bookings, leads, antigas, fechos] = await Promise.all([
    Booking.find({ data: datas, tipo: { $in: JOGAM }, estado: { $nin: ['cancelled', 'no_show'] }, ...(semLead ? { enquiry: { $ne: semLead } } : {}), ...(semBooking ? { _id: { $ne: semBooking } } : {}) })
      .select('numero estado data hora horas horasMarcadas campos pessoas nomeCliente').lean<any[]>(),
    Enquiry.find({ 'bloqueio.data': datas, ...preReservaAtiva(), ...(semLead ? { _id: { $ne: semLead } } : {}) }).select('bloqueio nome apelido fase').lean<any[]>(),
    Reservation.find({ date: datas, bookingId: { $exists: false } }).select('date startTime people customerName eventType').lean<any[]>(),
    Fecho.find({ de: { $lte: ate }, ate: { $gte: de } }).lean<any[]>(),
  ])
  const dias: Record<string, Ocupado[]> = {}
  const juntar = (data: string, o: Ocupado) => { if (HORA.test(o.hora) && o.pessoas > 0) (dias[data] ??= []).push(o) }
  for (const b of bookings) juntar(b.data, { hora: b.hora, pessoas: b.pessoas, nome: b.nomeCliente, minutos: b.horasMarcadas ? b.horas * 60 : undefined, campos: b.campos, provisoria: b.estado === 'provisional' || undefined, demo: b.numero.startsWith('DEMO-') || undefined })
  for (const l of leads) juntar(l.bloqueio.data, { hora: l.bloqueio.hora, pessoas: l.bloqueio.pessoas, minutos: l.bloqueio.minutos, campos: l.bloqueio.campos, nome: [l.nome, l.apelido].filter(Boolean).join(' '), preReserva: true, lead: String(l._id), ate: l.bloqueio.ate, aceite: aceite(l), demo: l.bloqueio.utilizador?.nome === 'Demonstração' || undefined })
  // Horas fechadas na página Slots: ocupam esses campos como uma reserva e não deixam marcar por cima (preReservaNoCaminho)
  for (const f of fechos) {
    const campos: number[] = f.campos?.length ? f.campos : Array.from({ length: CAMPOS }, (_, i) => i + 1)
    for (let d = f.de > de ? f.de : de; d <= (f.ate < ate ? f.ate : ate); d = diaDepois(d)) {
      juntar(d, { hora: f.horaDe, minutos: minutos(f.horaAte) - minutos(f.horaDe), pessoas: campos.length * POR_CAMPO, campos, nome: f.motivo ? `Fechado — ${f.motivo}` : 'Fechado', fechado: true })
    }
  }
  for (const r of antigas) juntar(r.date, { hora: r.startTime ?? '', pessoas: r.people ?? 0, nome: r.customerName ?? '', bookNow: TIPO_BOOKNOW[r.eventType ?? ''] ?? 'other' })
  return dias
}

/** A pré-reserva que tem bloqueadas as horas de uma reserva (null = pode marcar-se). sem = a própria reserva e a lead de onde veio. */
export async function horasBloqueadas(b: any, sem: { lead?: string; booking?: string } = {}) {
  if (!JOGAM.includes(b.tipo) || ['cancelled', 'no_show'].includes(b.estado) || !HORA.test(b.hora)) return null
  const doDia = (await ocupacao(b.data, b.data, sem.lead, sem.booking))[b.data] ?? []
  return preReservaNoCaminho(doDia, { hora: b.hora, pessoas: b.pessoas, minutos: b.horasMarcadas ? b.horas * 60 : undefined, campos: b.campos }) ?? null
}

/** O grupo cabe todo nos campos à hora dele? Sem contar com a própria reserva e a lead de onde veio. */
export async function cabeNosCampos(b: any, sem: { lead?: string; booking?: string } = {}) {
  if (!JOGAM.includes(b.tipo) || ['cancelled', 'no_show'].includes(b.estado) || !HORA.test(b.hora)) return true
  const doDia = (await ocupacao(b.data, b.data, sem.lead, sem.booking))[b.data] ?? []
  return cabe(doDia, b.hora, b.pessoas)
}

/** Pré-reservas de hoje em diante, por data. acabou = o cliente não respondeu a tempo e as horas já estão livres. */
export async function preReservas() {
  const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' })
  const leads = await Enquiry.find({ 'bloqueio.data': { $gte: hoje }, booking: null, fase: { $nin: ['lost', 'invoiced'] } })
    .sort({ 'bloqueio.data': 1, 'bloqueio.hora': 1 }).limit(500).select('bloqueio nome apelido empresa fase').lean<any[]>()
  return leads.map(l => ({
    lead: String(l._id),
    nome: [l.nome, l.apelido].filter(Boolean).join(' '),
    empresa: (l.empresa ?? '') as string,
    data: l.bloqueio.data as string, hora: l.bloqueio.hora as string, minutos: l.bloqueio.minutos as number | undefined, campos: l.bloqueio.campos as number[] | undefined, pessoas: l.bloqueio.pessoas as number,
    ate: new Date(l.bloqueio.ate).toISOString(),
    estado: (aceite(l) ? 'aceite' : new Date(l.bloqueio.ate) > new Date() ? 'espera' : 'acabou') as 'espera' | 'aceite' | 'acabou',
    quem: (l.bloqueio.utilizador?.nome ?? '') as string,
  }))
}
export type PreReserva = Awaited<ReturnType<typeof preReservas>>[number]
