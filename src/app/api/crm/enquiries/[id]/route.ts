import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Enquiry from '@/models/crm/Enquiry'
import '@/models/crm/Booking' // regista o modelo para o populate('booking')
import Historico from '@/models/crm/Historico'
import Atividade from '@/models/crm/Atividade'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { validarEnquiry, tituloEnquiry, ligarCliente } from '@/lib/crm/enquiries'
import { registarHistorico, diferencas, quem } from '@/lib/crm/historico'
import { getEmployeeById } from '@/lib/employeeService'

export const dynamic = 'force-dynamic'

type Ctx = { params: { id: string } }
const idValido = (id: string) => mongoose.Types.ObjectId.isValid(id)

// GET -> enquiry + atividades + histórico
export async function GET(_req: Request, { params }: Ctx) {
  const { erro } = await exigirQuadrado('crm')
  if (erro) return erro
  if (!idValido(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  try {
    await ligarBD()
    const enquiry = await Enquiry.findById(params.id).populate('cliente', 'nome apelido').populate('booking', 'numero estado').lean()
    if (!enquiry) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    const [atividades, historico] = await Promise.all([
      Atividade.find({ entidade: 'enquiry', entidadeId: params.id }).sort({ createdAt: -1 }).limit(200).lean(),
      Historico.find({ entidade: 'enquiry', entidadeId: params.id }).sort({ createdAt: -1 }).limit(200).lean(),
    ])
    return NextResponse.json({ enquiry, atividades, historico })
  } catch (e) {
    console.error('Erro ao ler enquiry:', e)
    return NextResponse.json({ error: 'Erro ao ler' }, { status: 500 })
  }
}

// PATCH -> editar tudo, ou só alguns campos (ex. { fase } a partir do "Path").
// O corpo é juntado ao registo atual e depois validado como um todo.
export async function PATCH(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  if (!idValido(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  const corpo = await req.json().catch(() => null)
  if (!corpo || typeof corpo !== 'object') return NextResponse.json({ error: 'invalido' }, { status: 400 })

  try {
    await ligarBD()
    const antes: any = await Enquiry.findById(params.id).lean()
    if (!antes) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })

    const v = validarEnquiry({ ...antes, ...corpo })
    if (!v.dados) return NextResponse.json({ error: v.erro }, { status: 400 })
    const d = v.dados
    const autor = quem(sessao)

    const novo: Record<string, unknown> = { ...d, titulo: tituloEnquiry(d) }
    // Mudar o email liga a enquiry ao cliente certo
    if (d.email !== antes.email) novo.cliente = (await ligarCliente(d, 'manual', autor)) ?? null

    // Owner: só aceita um funcionário que exista
    if (typeof corpo.responsavelId === 'string' && corpo.responsavelId !== antes.responsavel?.id) {
      const emp = mongoose.Types.ObjectId.isValid(corpo.responsavelId) ? await getEmployeeById(corpo.responsavelId) : null
      if (!emp) return NextResponse.json({ error: 'invalido' }, { status: 400 })
      novo.responsavel = { id: corpo.responsavelId, nome: emp.name }
    }

    await Enquiry.updateOne({ _id: params.id }, { $set: novo }, { runValidators: true })

    const campos = Object.keys(d).concat('responsavel')
    const pick = (o: any) => Object.fromEntries(campos.map(k => [k, k === 'responsavel' ? o?.[k]?.nome : o?.[k]]))
    await registarHistorico('enquiry', params.id, 'alterado', autor, diferencas(pick(antes), pick({ ...antes, ...novo })))
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao editar enquiry:', e)
    return NextResponse.json({ error: 'Erro ao editar' }, { status: 500 })
  }
}

// DELETE -> só admin
export async function DELETE(_req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'Só o admin pode apagar.' }, { status: 403 })
  if (!idValido(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  try {
    await ligarBD()
    const r = await Enquiry.deleteOne({ _id: params.id })
    if (!r.deletedCount) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    await Atividade.deleteMany({ entidade: 'enquiry', entidadeId: params.id })
    await registarHistorico('enquiry', params.id, 'apagado', quem(sessao))
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao apagar enquiry:', e)
    return NextResponse.json({ error: 'Erro ao apagar' }, { status: 500 })
  }
}
