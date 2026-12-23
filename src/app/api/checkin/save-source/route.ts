import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Reservation from '@/models/Reservation'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'

// POST /api/checkin/save-source -> o staff regista de onde veio o cliente (Check-in Diário e página da reserva).
// Só para quem tem sessão: o middleware deixa /api/checkin aberto por causa do registo dos clientes.
export async function POST(req: Request) {
  const { erro } = await exigirQuadrado(['checkin', 'bookings'])
  if (erro) return erro

  const body = await req.json().catch(() => null)
  const id = body?.id
  const source = typeof body?.source === 'string' ? body.source.trim().slice(0, 100) : ''
  const notes = typeof body?.notes === 'string' ? body.notes.trim().slice(0, 1000) : ''

  if (!id || !mongoose.Types.ObjectId.isValid(id) || !source) {
    return NextResponse.json({ error: 'Dados em falta' }, { status: 400 })
  }

  try {
    await ligarBD()
    const atualizada = await Reservation.findByIdAndUpdate(id, { marketingSource: source, marketingNotes: notes })
    if (!atualizada) return NextResponse.json({ error: 'Reserva não encontrada' }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Erro ao guardar source:', error)
    return NextResponse.json({ error: 'Erro ao guardar' }, { status: 500 })
  }
}
