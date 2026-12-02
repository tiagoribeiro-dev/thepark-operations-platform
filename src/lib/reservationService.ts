import clientPromise from './mongodb'

export interface Reservation {
  id: string
  eventType: string
  date: string // YYYY-MM-DD
  startTime: string // HH:MM
  endTime: string // HH:MM
  people: number
  createdAt: Date
  updatedAt: Date
}

const DB_NAME = 'horaios'
const COLLECTION = 'reservations'

const TIPOS = ['walkin', 'teambuilding', 'birthday', 'vrlocal', 'experiencia']
const DATA = /^\d{4}-\d{2}-\d{2}$/
const HORA = /^\d{2}:\d{2}$/
const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const inteiro = (v: unknown) => {
  const n = Number(v)
  return Number.isInteger(n) && n >= 0 && n <= 1000 ? n : null
}

/**
 * Valida uma reserva vinda do browser (importação do Excel no Criar Horários).
 * Só passam os campos conhecidos, para ninguém conseguir gravar outra coisa na base de dados.
 */
export function validarReserva(input: any) {
  if (!input || typeof input !== 'object') return null
  const date = texto(input.date, 10)
  const startTime = texto(input.startTime, 5)
  const endTime = texto(input.endTime, 5)
  const people = inteiro(input.people)
  const adults = inteiro(input.adults ?? input.people)
  const children = inteiro(input.children ?? 0)
  if (!DATA.test(date) || !HORA.test(startTime) || !HORA.test(endTime)) return null
  if (people === null || people === 0 || adults === null || children === null) return null
  if (!TIPOS.includes(input.eventType)) return null
  return {
    eventType: input.eventType as string,
    date,
    startTime,
    endTime,
    people,
    datetime: `${date}T${startTime}`,
    adults,
    children,
    customerName: texto(input.customerName, 150) || 'Cliente',
  }
}

// Buscar todas as reservas
export async function getReservations(): Promise<Reservation[]> {
  try {
    const client = await clientPromise
    const db = client.db(DB_NAME)
    const reservations = await db
      .collection(COLLECTION)
      .find({})
      .sort({ date: 1, startTime: 1 })
      .toArray()

    return reservations.map(res => ({
      id: res._id.toString(),
      eventType: res.eventType,
      date: res.date,
      startTime: res.startTime,
      endTime: res.endTime,
      people: res.people,
      createdAt: res.createdAt,
      updatedAt: res.updatedAt
    })) as Reservation[]
  } catch (error) {
    console.error('Erro ao buscar reservas:', error)
    return []
  }
}

// Criar reserva (recebe dados já validados por validarReserva)
export async function createReservation(reservation: NonNullable<ReturnType<typeof validarReserva>>): Promise<string> {
  const client = await clientPromise
  const db = client.db(DB_NAME)
  const result = await db
    .collection(COLLECTION)
    .insertOne({
      ...reservation,
      createdAt: new Date(),
      updatedAt: new Date()
    })
  return result.insertedId.toString()
}
