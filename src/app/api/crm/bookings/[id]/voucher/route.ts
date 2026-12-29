import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { quem } from '@/lib/crm/historico'
import { emitirVoucher } from '@/lib/crm/vouchers'

export const dynamic = 'force-dynamic'

// POST -> passa para voucher o que o cliente tem a haver nesta reserva (o servidor é que faz a conta)
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const { sessao, erro } = await exigirQuadrado('bookings')
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  try {
    await ligarBD()
    const r = await emitirVoucher(params.id, quem(sessao))
    return 'erro' in r ? NextResponse.json({ error: r.erro }, { status: 409 }) : NextResponse.json(r, { status: 201 })
  } catch (e) {
    console.error('Erro ao emitir voucher:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
