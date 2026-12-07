import { NextResponse } from 'next/server'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { eGestor } from '@/lib/permissoes'
import { temChave, modo, caixaApi } from '@/lib/crm/faturacao'

export const dynamic = 'force-dynamic'

// GET -> já dá para emitir faturas? (chave + caixa do tipo API no Cloudware). As de teste são só para admins e managers.
export async function GET() {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const pronta = temChave() && (modo() === 'normal' || eGestor(sessao.user.role)) && !!(await caixaApi().catch(e => void console.error('Erro na faturação:', e)))
  return NextResponse.json({ pronta, modo: modo() })
}
