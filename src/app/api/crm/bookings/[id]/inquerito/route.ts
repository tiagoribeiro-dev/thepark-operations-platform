import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { enviarInquerito } from '@/lib/crm/inquerito'
import { origemDoSite } from '@/lib/crm/preReserva'

export const dynamic = 'force-dynamic'

// POST -> manda já o inquérito de satisfação desta reserva (botão "Enviar agora")
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  try {
    await ligarBD()
    const b = await Booking.findById(params.id).select('numero data nomeCliente emailCliente cliente inquerito reservaOperacional').lean<any>()
    if (!b) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    if (!b.emailCliente) return NextResponse.json({ error: 'sem_email' }, { status: 400 })
    try {
      await enviarInquerito(b, origemDoSite(req), true)
    } catch (e) {
      // Não foi: se nunca tinha ido, volta a ficar por enviar
      if (!b.inquerito?.enviadoEm) await Booking.updateOne({ _id: b._id }, { $unset: { 'inquerito.enviadoEm': 1 } })
      throw e
    }
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao enviar o inquérito:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
