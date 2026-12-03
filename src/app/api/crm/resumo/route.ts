import { NextResponse } from 'next/server'
import Cliente from '@/models/crm/Cliente'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'

export const dynamic = 'force-dynamic'

// GET -> números para a página inicial do CRM
export async function GET() {
  const { erro } = await exigirQuadrado('crm')
  if (erro) return erro
  try {
    await ligarBD()
    const ha30dias = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    const [clientes, novos30, b2b, marketing] = await Promise.all([
      Cliente.countDocuments(),
      Cliente.countDocuments({ createdAt: { $gte: ha30dias } }),
      Cliente.countDocuments({ tipo: 'B2B' }),
      Cliente.countDocuments({ aceitaMarketing: true }),
    ])
    return NextResponse.json({ clientes, novos30, b2b, marketing })
  } catch (e) {
    console.error('Erro no resumo CRM:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
