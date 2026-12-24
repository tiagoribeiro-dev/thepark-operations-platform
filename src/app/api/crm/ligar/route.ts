import { NextResponse } from 'next/server'
import Enquiry, { FASES_FECHADAS } from '@/models/crm/Enquiry'
import Atividade from '@/models/crm/Atividade'
import Booking from '@/models/crm/Booking'
import Historico from '@/models/crm/Historico'
import { ligarBD } from '@/lib/ligarBD'
import { exigirGestorCrm } from '@/lib/permissoesServidor'
import { MOTIVOS_A_LIGAR, separarParaLigar } from '@/lib/crm/ligar'
import { totais } from '@/lib/crm/precos'

export const dynamic = 'force-dynamic'

// GET -> a quem telefonar: leads perdidas com a data ainda por vir, e quantas já voltaram e marcaram.
// O que se responde a cada chamada grava-se nas rotas da lead (atividades e PATCH).
export async function GET() {
  const { erro } = await exigirGestorCrm()
  if (erro) return erro
  try {
    await ligarBD()
    const agora = new Date()
    const hoje = agora.toISOString().slice(0, 10)
    const umAno = `${agora.getFullYear() + 1}${hoje.slice(4)}` // datas mais longe são enganos (há uma de 2040)
    const [leads, voltaram] = await Promise.all([
      Enquiry.find({ fase: 'lost', dataPretendida: { $gt: hoje, $lte: umAno }, motivoPerda: { $in: MOTIVOS_A_LIGAR }, telefone: { $gt: '' } })
        .select('nome apelido empresa email telefone tipoEvento dataPretendida pessoas dataLimite motivoPerda createdAt').lean<any[]>(),
      Historico.distinct('entidadeId', { entidade: 'enquiry', alteracoes: { $elemMatch: { campo: 'fase', de: 'lost', para: 'booked' } } }),
    ])
    const emails = leads.map(l => l.email).filter(Boolean)
    const [comOutra, comReserva, chamadas, ganhas] = await Promise.all([
      // A mesma pessoa já está a ser tratada noutra lead, já marcou, ou já disse que não
      Enquiry.distinct('email', {
        email: { $in: emails },
        $or: [
          { fase: { $nin: FASES_FECHADAS } },
          { fase: { $in: ['booked', 'invoiced'] }, dataPretendida: { $gt: hoje } },
          { fase: 'lost', dataPretendida: { $gt: hoje }, motivoPerda: { $nin: MOTIVOS_A_LIGAR } },
        ],
      }),
      Booking.distinct('emailCliente', { emailCliente: { $in: emails }, data: { $gte: hoje }, estado: { $nin: ['cancelled', 'no_show'] } }),
      Atividade.find({ entidade: 'enquiry', tipo: 'call', entidadeId: { $in: leads.map(l => String(l._id)) } }).sort({ createdAt: 1 }).select('entidadeId resultado createdAt utilizador.nome').lean<any[]>(),
      Booking.find({ enquiry: { $in: voltaram }, estado: { $nin: ['cancelled', 'no_show'] } }).select('linhas descontoCentimos pagamentos').lean<any[]>(),
    ])
    const porLead = new Map<string, { n: number; resultado: string; quando: Date; quem: string }>()
    for (const c of chamadas) porLead.set(c.entidadeId, { n: (porLead.get(c.entidadeId)?.n ?? 0) + 1, resultado: c.resultado, quando: c.createdAt, quem: c.utilizador?.nome ?? '' })
    const comChamadas = leads.map(({ _id, ...l }) => ({ ...l, _id: String(_id), chamadas: porLead.get(String(_id)) }))
    return NextResponse.json({
      ...separarParaLigar(comChamadas, [...comOutra, ...comReserva], hoje),
      marcaram: { n: ganhas.length, centimos: ganhas.reduce((s, b) => s + totais(b).bruto, 0) },
    })
  } catch (e) {
    console.error('Erro na lista para ligar:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
