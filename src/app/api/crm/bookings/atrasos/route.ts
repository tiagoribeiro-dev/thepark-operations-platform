import { NextResponse } from 'next/server'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { pagamentosEmAtraso } from '@/lib/crm/lembretes'

export const dynamic = 'force-dynamic'

// GET -> as reservas com o pagamento em atraso, para o aviso da página Hoje
export async function GET() {
  const { erro } = await exigirQuadrado('bookings')
  if (erro) return erro
  try {
    await ligarBD()
    return NextResponse.json(await pagamentosEmAtraso())
  } catch (e) {
    console.error('Erro nos pagamentos em atraso:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
