// Regras das Bookings: validação, totais (com IVA) e cópia para "reservations"
// (a coleção que o check-in e o Criar Horários já usam).
import mongoose from 'mongoose'
import Reservation from '@/models/Reservation'
import { lerCampos } from './campos'
import { faturas } from './faturacao'
import { ESTADOS_BOOKING, TIPOS_BOOKING, ORIGENS_BOOKING } from '@/models/crm/Booking'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DATA = /^\d{4}-\d{2}-\d{2}$/
const HORA = /^\d{2}:\d{2}$/

const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const lista = (v: unknown, max: number): any[] => (Array.isArray(v) ? v.slice(0, max) : [])
const formato = (re: RegExp, v: unknown) => (typeof v === 'string' && re.test(v) ? v : '')
const umDe = <T extends readonly string[]>(lista: T, v: unknown, padrao: T[number]) =>
  ((lista as readonly unknown[]).includes(v) ? v : padrao) as T[number]
const inteiro = (v: unknown, min: number, max: number) => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min
}

/** Campos editáveis de uma Booking (sem linhas nem pagamentos, que têm rotas próprias). */
export function validarBooking(b: any) {
  if (!b || typeof b !== 'object') return { erro: 'invalido' as const }
  const email = txt(b.emailCliente, 200).toLowerCase()
  if (email && !EMAIL.test(email)) return { erro: 'email' as const }
  const horas = Number(b.horas)
  const idade = Number(b.festa?.idade)
  const dados = {
    estado: umDe(ESTADOS_BOOKING, b.estado, 'booked'),
    tipo: umDe(TIPOS_BOOKING, b.tipo, 'experience'),
    origem: umDe(ORIGENS_BOOKING, b.origem, 'other'),
    data: formato(DATA, b.data),
    hora: formato(HORA, b.hora),
    horas: Number.isFinite(horas) && horas >= 0 ? Math.min(24, Math.round(horas * 4) / 4) : 1,
    horasMarcadas: b.horasMarcadas === true,
    campos: lerCampos(b.campos),
    pessoas: inteiro(b.pessoas, 0, 10000),
    descricao: txt(b.descricao, 500),
    nomeCliente: txt(b.nomeCliente, 160),
    emailCliente: email,
    telefoneCliente: txt(b.telefoneCliente, 30),
    tipoCliente: b.tipoCliente === 'B2B' ? 'B2B' : 'B2C',
    codigoPromocional: txt(b.codigoPromocional, 50).toUpperCase(),
    descontoCentimos: inteiro(b.descontoCentimos, 0, 10_000_000),
    festa: {
      aniversariante: txt(b.festa?.aniversariante, 100),
      idade: Number.isFinite(idade) && idade > 0 ? Math.min(150, Math.round(idade)) : undefined,
      horaChegada: formato(HORA, b.festa?.horaChegada),
      comida: txt(b.festa?.comida, 1000),
      dietas: txt(b.festa?.dietas, 1000),
      extras: txt(b.festa?.extras, 1000),
    },
    empresa: {
      nome: txt(b.empresa?.nome, 200),
      email: txt(b.empresa?.email, 200).toLowerCase(),
      morada: txt(b.empresa?.morada, 300),
      cidade: txt(b.empresa?.cidade, 80),
      codigoPostal: txt(b.empresa?.codigoPostal, 20),
      nif: txt(b.empresa?.nif, 30),
      po: txt(b.empresa?.po, 50),
      pais: formato(/^[A-Z]{2}$/, b.empresa?.pais) || 'PT',
    },
    notas: txt(b.notas, 5000),
    motivoCancelamento: txt(b.motivoCancelamento, 500),
    equipa: lista(b.equipa, 20).map(p => ({ id: txt(p?.id, 40), nome: txt(p?.nome, 100) })).filter(p => p.id && p.nome),
    contactos: lista(b.contactos, 10)
      .map(c => ({ nome: txt(c?.nome, 100), telefone: txt(c?.telefone, 30), email: txt(c?.email, 200).toLowerCase(), funcao: txt(c?.funcao, 60) }))
      .filter(c => c.nome || c.telefone || c.email),
  }
  if (dados.contactos.some(c => c.email && !EMAIL.test(c.email))) return { erro: 'email' as const }
  if (!dados.data || !dados.hora) return { erro: 'data_hora' as const }
  if (!dados.nomeCliente) return { erro: 'obrigatorio' as const }
  return { dados }
}
export type DadosBooking = NonNullable<ReturnType<typeof validarBooking>['dados']>

export { totais } from './precos'

// Enquanto uma fatura está a ser emitida não se mexe na reserva. Depois só fica preso o que está nela (porFaturar).
export const SEM_EMISSAO = { 'fatura.estado': { $ne: 'a_emitir' } }
// Reserva que se pode apagar: sem nenhuma fatura a sério
export const SEM_FATURA = { ...SEM_EMISSAO, 'fatura.modo': { $ne: 'normal' }, 'faturasAntigas.modo': { $ne: 'normal' } }
export const estaFaturada = (b: any) => b?.fatura?.estado === 'a_emitir' || faturas(b).some(f => !f.sinal)

// Tipo da Booking -> eventType das reservas antigas (check-in, estatísticas, Criar Horários)
const EVENTO: Record<string, string> = {
  experience: 'experiencia', kids_party: 'birthday',
  teambuilding: 'teambuilding', school: 'teambuilding', room_rental: 'teambuilding', other: 'teambuilding',
}

const somarMinutos = (hora: string, minutos: number) => {
  const [h, m] = hora.split(':').map(Number)
  const t = (h * 60 + m + minutos) % 1440
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

/** Cria/atualiza a cópia da Booking em "reservations"; numa Booking cancelada, apaga-a.
 *  Os check-ins já feitos (clients[]) mantêm-se. Devolve o _id da reserva (ou null). */
export async function sincronizarReserva(b: any): Promise<mongoose.Types.ObjectId | null> {
  const ativa = b.tipo !== 'sale' && !['cancelled', 'no_show'].includes(b.estado)
  if (!ativa) {
    if (b.reservaOperacional) {
      // Só apaga se ninguém fez check-in nela
      await Reservation.deleteOne({ _id: b.reservaOperacional, 'clients.0': { $exists: false } })
    }
    return null
  }
  const campos = {
    eventType: EVENTO[b.tipo] ?? 'teambuilding',
    date: b.data,
    startTime: b.hora,
    endTime: somarMinutos(b.hora, Math.max(30, Math.round((b.horas || 1.5) * 60))),
    people: b.pessoas || 1,
    customerName: b.nomeCliente,
    bookingId: String(b._id),
    bookingNumero: b.numero,
  }
  if (b.reservaOperacional) {
    const r = await Reservation.updateOne({ _id: b.reservaOperacional }, { $set: campos })
    if (r.matchedCount) return b.reservaOperacional
  }
  const nova = await Reservation.create(campos)
  return nova._id as mongoose.Types.ObjectId
}
