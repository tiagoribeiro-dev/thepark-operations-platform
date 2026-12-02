import { NextResponse } from 'next/server'
import Reservation from '@/models/Reservation'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'

export const dynamic = 'force-dynamic'

const DATA = /^\d{4}-\d{2}-\d{2}$/

// GET /api/reservations/date?date=AAAA-MM-DD -> reservas desse dia (Check-in Diário)
export async function GET(req: Request) {
  const { erro } = await exigirQuadrado('checkin')
  if (erro) return erro

  const date = new URL(req.url).searchParams.get('date') ?? ''
  if (!DATA.test(date)) {
    return NextResponse.json({ error: 'Data obrigatória' }, { status: 400 })
  }

  try {
    await ligarBD()
    // As reservas existem em dois formatos: { date: "AAAA-MM-DD" } e { datetime: "AAAA-MM-DDTHH:MM" }
    const reservations = await Reservation.find({
      $or: [{ date }, { datetime: { $regex: `^${date}` } }],
    }).sort({ startTime: 1, datetime: 1 })

    const normalizadas = reservations.map((res: any) => ({
      ...res.toObject(),
      _id: res._id.toString(),
      datetime: res.datetime || `${res.date}T${res.startTime}`,
      adults: res.adults || res.people || 0,
      children: res.children || 0,
      // No check-in só interessa quem já se registou (nome), não os contactos
      clients: (res.clients ?? []).map((c: any) => ({ firstName: c.firstName, lastName: c.lastName })),
    }))
    return NextResponse.json(normalizadas)
  } catch (error) {
    console.error('Erro ao buscar reservas do dia:', error)
    return NextResponse.json({ error: 'Erro ao buscar reservas' }, { status: 500 })
  }
}
