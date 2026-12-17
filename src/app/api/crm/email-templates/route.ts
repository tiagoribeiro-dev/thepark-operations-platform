import { NextResponse } from 'next/server'
import EmailTemplate from '@/models/crm/EmailTemplate'
import { ligarBD } from '@/lib/ligarBD'
import { exigirGestorCrm, exigirQuadrado } from '@/lib/permissoesServidor'
import { eGestor } from '@/lib/permissoes'
import { quem } from '@/lib/crm/historico'
import { validarTemplate } from '@/lib/crm/validarTemplate'

export const dynamic = 'force-dynamic'

// GET -> todos os templates (?ativos=1 só os ativos, para escrever emails). Quem não é gestor nunca recebe os inativos.
export async function GET(req: Request) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  try {
    await ligarBD()
    const filtro = new URL(req.url).searchParams.get('ativos') === '1' || !eGestor(sessao.user.role) ? { ativo: true, uso: null } : {}
    return NextResponse.json(await EmailTemplate.find(filtro).sort({ nome: 1 }).lean())
  } catch (e) {
    console.error('Erro ao listar templates:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const { sessao, erro } = await exigirGestorCrm()
  if (erro) return erro
  const t = validarTemplate(await req.json().catch(() => null))
  if (!t) return NextResponse.json({ error: 'obrigatorio' }, { status: 400 })
  try {
    await ligarBD()
    const novo = await EmailTemplate.create({ ...t, criadoPor: quem(sessao) })
    return NextResponse.json({ _id: String(novo._id) }, { status: 201 })
  } catch (e) {
    console.error('Erro ao criar template:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
