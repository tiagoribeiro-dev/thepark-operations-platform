import { NextResponse } from 'next/server'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { temChave, modo, caixaApi, faturaSinal } from '@/lib/crm/faturacao'

export const dynamic = 'force-dynamic'

// GET -> já dá para emitir faturas? (chave + caixa do tipo API no Cloudware).
export async function GET() {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const pronta = temChave() && !!(await caixaApi().catch(e => void console.error('Erro na faturação:', e)))
  return NextResponse.json({ pronta, modo: modo(), sinal: faturaSinal() })
}
