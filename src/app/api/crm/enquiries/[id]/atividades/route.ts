import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Enquiry from '@/models/crm/Enquiry'
import Atividade, { TIPOS_ATIVIDADE } from '@/models/crm/Atividade'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { quem } from '@/lib/crm/historico'

export const dynamic = 'force-dynamic'

type Ctx = { params: { id: string } }
const DATA = /^\d{4}-\d{2}-\d{2}$/
const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

// POST -> nova atividade (tarefa, chamada, nota) na enquiry
export async function POST(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })

  const b = await req.json().catch(() => null)
  const tipo = (TIPOS_ATIVIDADE as readonly string[]).includes(b?.tipo) && b.tipo !== 'email' ? b.tipo : null
  const assunto = txt(b?.assunto, 200)
  if (!tipo || !assunto) return NextResponse.json({ error: 'obrigatorio' }, { status: 400 })

  try {
    await ligarBD()
    if (!(await Enquiry.exists({ _id: params.id }))) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    const a = await Atividade.create({
      entidade: 'enquiry',
      entidadeId: params.id,
      tipo,
      assunto,
      descricao: txt(b.descricao, 5000),
      dataLimite: tipo === 'task' && DATA.test(b.dataLimite) ? b.dataLimite : '',
      concluida: tipo !== 'task', // chamadas e notas já aconteceram
      utilizador: quem(sessao),
    })
    return NextResponse.json({ _id: String(a._id) }, { status: 201 })
  } catch (e) {
    console.error('Erro ao criar atividade:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// PATCH { atividadeId, concluida } -> marcar tarefa como feita / por fazer
export async function PATCH(req: Request, { params }: Ctx) {
  const { erro } = await exigirQuadrado('crm')
  if (erro) return erro
  const b = await req.json().catch(() => null)
  if (!mongoose.Types.ObjectId.isValid(b?.atividadeId) || typeof b?.concluida !== 'boolean') {
    return NextResponse.json({ error: 'invalido' }, { status: 400 })
  }
  try {
    await ligarBD()
    const r = await Atividade.updateOne(
      { _id: b.atividadeId, entidade: 'enquiry', entidadeId: params.id },
      { $set: { concluida: b.concluida } },
    )
    if (!r.matchedCount) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao atualizar atividade:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
