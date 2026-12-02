import { NextRequest, NextResponse } from 'next/server'
import { getReservations, createReservation, validarReserva } from '@/lib/reservationService'
import { exigirQuadrado } from '@/lib/permissoesServidor'

export const dynamic = 'force-dynamic'

// GET - todas as reservas (usadas para gerar o horário no Criar Horários)
export async function GET() {
  const { erro } = await exigirQuadrado('criarHorarios')
  if (erro) return erro
  try {
    return NextResponse.json(await getReservations())
  } catch (error) {
    console.error('Erro ao buscar reservas:', error)
    return NextResponse.json({ error: 'Erro ao buscar reservas' }, { status: 500 })
  }
}

// POST - criar reserva (importação do Excel de reservas no Criar Horários)
export async function POST(request: NextRequest) {
  const { erro } = await exigirQuadrado('criarHorarios')
  if (erro) return erro
  try {
    const reserva = validarReserva(await request.json().catch(() => null))
    if (!reserva) {
      return NextResponse.json({ error: 'Reserva inválida' }, { status: 400 })
    }
    const id = await createReservation(reserva)
    return NextResponse.json({ id }, { status: 201 })
  } catch (error) {
    console.error('Erro ao criar reserva:', error)
    return NextResponse.json({ error: 'Erro ao criar reserva' }, { status: 500 })
  }
}
