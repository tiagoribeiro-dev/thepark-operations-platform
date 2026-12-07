import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Enquiry from '@/models/crm/Enquiry'
import Atividade, { TIPOS_ATIVIDADE, RESULTADOS_CHAMADA } from '@/models/crm/Atividade'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { quem } from '@/lib/crm/historico'
import { marcarMovimento } from '@/lib/crm/enquiries'
import { getEmployeeById } from '@/lib/employeeService'
import { podeVerLead } from '@/lib/crm/acessoLeads'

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
    if (!(await Enquiry.exists({ _id: params.id })) || !(await podeVerLead(sessao, params.id))) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    // Tarefa: quem a vai fazer (por omissão, quem a cria)
    let responsavel = quem(sessao)
    if (tipo === 'task' && typeof b.responsavelId === 'string' && b.responsavelId && b.responsavelId !== responsavel.id) {
      const emp = await getEmployeeById(b.responsavelId)
      if (!emp) return NextResponse.json({ error: 'invalido' }, { status: 400 })
      responsavel = { id: b.responsavelId, nome: emp.name }
    }
    const a = await Atividade.create({
      entidade: 'enquiry',
      entidadeId: params.id,
      tipo,
      assunto,
      descricao: txt(b.descricao, 5000),
      dataLimite: tipo === 'task' && DATA.test(b.dataLimite) ? b.dataLimite : '',
      concluida: tipo !== 'task', // chamadas e notas já aconteceram
      resultado: tipo === 'call' && (RESULTADOS_CHAMADA as readonly unknown[]).includes(b.resultado) ? b.resultado : '',
      responsavel: tipo === 'task' ? responsavel : undefined,
      utilizador: quem(sessao),
    })
    await marcarMovimento(params.id, tipo === 'call' && b.resultado === 'answered')
    return NextResponse.json({ _id: String(a._id) }, { status: 201 })
  } catch (e) {
    console.error('Erro ao criar atividade:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// PATCH { atividadeId, concluida } -> marcar tarefa como feita / por fazer
export async function PATCH(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  const b = await req.json().catch(() => null)
  if (!mongoose.Types.ObjectId.isValid(params.id) || !mongoose.Types.ObjectId.isValid(b?.atividadeId) || typeof b?.concluida !== 'boolean') {
    return NextResponse.json({ error: 'invalido' }, { status: 400 })
  }
  try {
    await ligarBD()
    if (!(await podeVerLead(sessao, params.id))) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    const r = await Atividade.updateOne(
      { _id: b.atividadeId, entidade: 'enquiry', entidadeId: params.id },
      { $set: { concluida: b.concluida } },
    )
    if (!r.matchedCount) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    await marcarMovimento(params.id)
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao atualizar atividade:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
