import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { eGestor } from '@/lib/permissoes'
import { quem } from '@/lib/crm/historico'
import { cancelarReserva } from '@/lib/crm/cancelarReserva'

export const dynamic = 'force-dynamic'

// POST { pedidoEm, motivo, nossa, excecao, tudo } -> cancela a reserva e, se houver direito, passa o que foi pago para um voucher
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const { sessao, erro } = await exigirQuadrado('bookings')
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  try {
    await ligarBD()
    const [status, resposta] = await cancelarReserva(params.id, await req.json().catch(() => null), quem(sessao), eGestor(sessao.user.role))
    return NextResponse.json(resposta, { status })
  } catch (e) {
    console.error('Erro ao cancelar reserva:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
