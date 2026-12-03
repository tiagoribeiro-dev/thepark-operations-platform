import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import EmailTemplate from '@/models/crm/EmailTemplate'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { validarTemplate } from '@/lib/crm/validarTemplate'

export const dynamic = 'force-dynamic'

type Ctx = { params: { id: string } }

export async function PATCH(req: Request, { params }: Ctx) {
  const { erro } = await exigirQuadrado('crm')
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  const t = validarTemplate(await req.json().catch(() => null))
  if (!t) return NextResponse.json({ error: 'obrigatorio' }, { status: 400 })
  try {
    await ligarBD()
    const r = await EmailTemplate.updateOne({ _id: params.id }, { $set: t })
    if (!r.matchedCount) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao editar template:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { erro } = await exigirQuadrado('crm')
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  try {
    await ligarBD()
    await EmailTemplate.deleteOne({ _id: params.id })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao apagar template:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
