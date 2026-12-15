import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Atividade from '@/models/crm/Atividade'
import Enquiry from '@/models/crm/Enquiry'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, exigirSessao } from '@/lib/permissoesServidor'
import { marcarMovimento } from '@/lib/crm/enquiries'

export const dynamic = 'force-dynamic'

// As tarefas de quem está com sessão (qualquer trabalhador, mesmo sem acesso ao CRM: só vê as suas)

// GET -> tarefas por fazer, com o nome e o contacto do cliente
export async function GET() {
  const { sessao, erro } = await exigirSessao()
  if (erro) return erro
  try {
    await ligarBD()
    const tarefas: any[] = await Atividade.find({ tipo: 'task', concluida: false, 'responsavel.id': String(sessao.user.id) }).sort({ dataLimite: 1 }).limit(100).lean()
    const leads: any[] = await Enquiry.find({ _id: { $in: tarefas.map(x => x.entidadeId) } }).select('nome apelido telefone email numero').lean()
    const porId = new Map(leads.map(l => [String(l._id), l]))
    // Sem as das leads apagadas (essas não vêm na pesquisa acima)
    return NextResponse.json(tarefas.filter(x => x.entidade !== 'enquiry' || porId.has(x.entidadeId)).map(x => {
      const l = porId.get(x.entidadeId)
      return {
        _id: String(x._id), leadId: x.entidadeId, assunto: x.assunto, descricao: x.descricao, dataLimite: x.dataLimite, pediu: x.utilizador?.nome ?? '',
        cliente: l ? [l.nome, l.apelido].filter(Boolean).join(' ') : '', telefone: l?.telefone ?? '', email: l?.email ?? '',
      }
    }))
  } catch (e) {
    console.error('Erro ao ler tarefas:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// PATCH { id } -> tarefa feita
export async function PATCH(req: Request) {
  const { sessao, erro } = await exigirSessao()
  if (erro) return erro
  const b = await req.json().catch(() => null)
  // { booking } -> as tarefas dessa reserva ficam feitas (ex. já se falou com o cliente da nota baixa)
  if (mongoose.Types.ObjectId.isValid(b?.booking)) {
    const { erro: semAcesso } = await exigirQuadrado(['bookings', 'crm'])
    if (semAcesso) return semAcesso
    await ligarBD()
    await Atividade.updateMany({ entidade: 'booking', entidadeId: String(b.booking), tipo: 'task', concluida: false }, { $set: { concluida: true } })
    return NextResponse.json({ ok: true })
  }
  if (!mongoose.Types.ObjectId.isValid(b?.id)) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  try {
    await ligarBD()
    const a: any = await Atividade.findOneAndUpdate({ _id: b.id, tipo: 'task', 'responsavel.id': String(sessao.user.id) }, { $set: { concluida: true } }).lean()
    if (!a) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    await marcarMovimento(a.entidadeId)
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao concluir tarefa:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
