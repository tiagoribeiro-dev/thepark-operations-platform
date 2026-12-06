import { NextResponse } from 'next/server'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { temChave, produtosPos } from '@/lib/crm/faturacao'

export const dynamic = 'force-dynamic'

// GET -> stock no Cloudware agora: { id do produto lá: quantidade } (só os que controlam stock)
export async function GET() {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!temChave()) return NextResponse.json({})
  try {
    const produtos = await produtosPos()
    return NextResponse.json(Object.fromEntries(produtos.filter(p => p.stock_control).map(p => [p.id, Number(p.stock)])))
  } catch (e) {
    console.error('Erro ao ler stock:', e)
    return NextResponse.json({ error: 'Não foi possível falar com o Cloudware.' }, { status: 502 })
  }
}
