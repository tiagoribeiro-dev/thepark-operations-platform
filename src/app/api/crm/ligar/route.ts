import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Enquiry, { FASES_FECHADAS } from '@/models/crm/Enquiry'
import Atividade from '@/models/crm/Atividade'
import Booking from '@/models/crm/Booking'
import { ligarBD } from '@/lib/ligarBD'
import { exigirGestorCrm } from '@/lib/permissoesServidor'
import { adiadasNoFim, MOTIVOS_A_LIGAR, umaPorPessoa } from '@/lib/crm/ligar'
import { quem, registarHistorico } from '@/lib/crm/historico'

export const dynamic = 'force-dynamic'

// GET -> a quem telefonar: leads perdidas com a data ainda por vir (quadrado "Leads por ligar" do Início do CRM).
// O que se responde a cada chamada grava-se nas rotas da lead (atividades e PATCH).
export async function GET() {
  const { erro } = await exigirGestorCrm()
  if (erro) return erro
  try {
    await ligarBD()
    const agora = new Date()
    const hoje = agora.toISOString().slice(0, 10)
    const umAno = `${agora.getFullYear() + 1}${hoje.slice(4)}` // datas mais longe são enganos (há uma de 2040)
    const leads = await Enquiry.find({
      fase: 'lost', dataPretendida: { $gt: hoje, $lte: umAno }, motivoPerda: { $in: MOTIVOS_A_LIGAR }, telefone: { $gt: '' }, naoLigar: { $exists: false },
    }).select('nome apelido email telefone tipoEvento dataPretendida dataLimite motivoPerda').lean<any[]>()
    const emails = leads.map(l => l.email).filter(Boolean)
    const [comOutra, comReserva, chamadas] = await Promise.all([
      // A mesma pessoa já está a ser tratada noutra lead, já marcou, já disse que não, ou foi removida daqui
      Enquiry.distinct('email', {
        email: { $in: emails },
        $or: [
          { fase: { $nin: FASES_FECHADAS } },
          { fase: { $in: ['booked', 'invoiced'] }, dataPretendida: { $gt: hoje } },
          { fase: 'lost', dataPretendida: { $gt: hoje }, motivoPerda: { $nin: MOTIVOS_A_LIGAR } },
          { dataPretendida: { $gt: hoje }, naoLigar: { $exists: true } },
        ],
      }),
      Booking.distinct('emailCliente', { emailCliente: { $in: emails }, data: { $gte: hoje }, estado: { $nin: ['cancelled', 'no_show'] } }),
      Atividade.find({ entidade: 'enquiry', tipo: 'call', entidadeId: { $in: leads.map(l => String(l._id)) } }).sort({ createdAt: 1 }).select('entidadeId resultado createdAt utilizador.nome').lean<any[]>(),
    ])
    const porLead = new Map<string, { n: number; resultado: string; quando: Date; quem: string }>() // a última chamada e quantas foram
    for (const c of chamadas) porLead.set(c.entidadeId, { n: (porLead.get(c.entidadeId)?.n ?? 0) + 1, resultado: c.resultado, quando: c.createdAt, quem: c.utilizador?.nome ?? '' })
    return NextResponse.json(adiadasNoFim(umaPorPessoa(leads, [...comOutra, ...comReserva]), hoje).map(l => ({
      _id: String(l._id), nome: [l.nome, l.apelido].filter(Boolean).join(' '), telefone: l.telefone, tipoEvento: l.tipoEvento, data: l.dataPretendida,
      dataLimite: l.dataLimite, motivoPerda: l.motivoPerda, chamadas: porLead.get(String(l._id)),
    })))
  } catch (e) {
    console.error('Erro nas leads por ligar:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// POST { id, remover } -> tira a lead do quadrado, ou volta a pô-la (Anular). A lead fica igual no CRM.
export async function POST(req: Request) {
  const { sessao, erro } = await exigirGestorCrm()
  if (erro) return erro
  const { id, remover } = (await req.json().catch(() => null)) ?? {}
  if (typeof id !== 'string' || !mongoose.Types.ObjectId.isValid(id) || typeof remover !== 'boolean') return NextResponse.json({ error: 'invalido' }, { status: 400 })
  try {
    await ligarBD()
    const autor = quem(sessao)
    const r = await Enquiry.updateOne(
      { _id: id, naoLigar: { $exists: !remover } },
      remover ? { $set: { naoLigar: { por: autor, em: new Date() } } } : { $unset: { naoLigar: 1 } },
    )
    if (r.matchedCount) await registarHistorico('enquiry', id, 'alterado', autor, [{ campo: 'naoLigar', de: !remover, para: remover }])
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro a tirar das leads por ligar:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
