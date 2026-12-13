import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import { ligarBD } from '@/lib/ligarBD'
import { encomendaDoToken, horasCheiasSem, TIPOS_ALTERAVEIS } from '@/lib/crm/alterarReserva'

export const dynamic = 'force-dynamic'

// GET ?t=<link>&b=<reserva>&data=AAAA-MM-DD&pessoas=N -> { cheias: ["15:00", ...] } para a página onde o cliente muda a reserva
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams
  const id = encomendaDoToken(p.get('t') ?? '')
  const b = p.get('b') ?? ''
  const data = p.get('data') ?? ''
  const pessoas = Number(p.get('pessoas'))
  if (!id || !mongoose.Types.ObjectId.isValid(b)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !Number.isInteger(pessoas) || pessoas < 1 || pessoas > 100) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  try {
    await ligarBD()
    if (!(await Booking.exists({ _id: b, 'encomenda.id': id, tipo: { $in: TIPOS_ALTERAVEIS } }))) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    return NextResponse.json({ cheias: await horasCheiasSem(data, pessoas, b) })
  } catch (e) {
    console.error('Erro nas horas para alterar a reserva:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
