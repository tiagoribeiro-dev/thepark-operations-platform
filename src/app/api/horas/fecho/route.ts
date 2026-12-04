import { NextResponse } from 'next/server'
import HorasMesFechado from '@/models/HorasMesFechado'
import { ligarBD, exigirAdmin, semCache } from '@/lib/horas/servidor'

export const dynamic = 'force-dynamic'

// POST { month, fechado } -> fecha (ou reabre) um mês: fechado, os funcionários já não mexem nas horas dele
export async function POST(req: Request) {
  const { sessao, erro } = await exigirAdmin()
  if (erro) return erro
  const b = await req.json().catch(() => null)
  const month = typeof b?.month === 'string' ? b.month : ''
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || typeof b?.fechado !== 'boolean') {
    return NextResponse.json({ error: 'Pedido inválido.', code: 'bad_request' }, { status: 400 })
  }
  await ligarBD()
  if (b.fechado) await HorasMesFechado.updateOne({ month }, { $set: { month, fechadoPor: sessao!.user?.name ?? '' } }, { upsert: true })
  else await HorasMesFechado.deleteOne({ month })
  return NextResponse.json({ ok: true }, { headers: semCache })
}
