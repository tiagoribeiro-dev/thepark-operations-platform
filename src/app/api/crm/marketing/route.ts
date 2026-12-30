import { NextResponse } from 'next/server'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import Enquiry from '@/models/crm/Enquiry'
import Booking from '@/models/crm/Booking'
import CampanhaAnuncio from '@/models/crm/CampanhaAnuncio'
import GastoAnuncio from '@/models/crm/GastoAnuncio'
import RetratoAnuncios from '@/models/crm/RetratoAnuncios'
import { CANAIS, SITIOS, comValorDaReserva, ganha, linhasDoOffice } from '@/lib/crm/marketing'

export const dynamic = 'force-dynamic'

// GET: a página Marketing. linhas = os pedidos e as reservas do Office, e o gasto e os cliques das contas dos anúncios; campanhas = todas, com o estado; linkedin = o que lá se leu à mão.
export async function GET() {
  const { erro } = await exigirQuadrado('marketing')
  if (erro) return erro
  try {
    await ligarBD()
    const [leads, reservas, gastos, campanhas, retrato] = await Promise.all([
      Enquiry.find({ origem: { $in: SITIOS } }).select('createdAt origem fase cliente proveniencia.campanha proveniencia.formulario linhas').lean<any[]>(),
      Booking.find({ $or: [{ origem: 'website' }, { 'proveniencia.canal': { $in: CANAIS } }] }).select('createdAt estado origem tipo referenciaExterna proveniencia linhas descontoCentimos').lean<any[]>(),
      GastoAnuncio.find().select('-_id').lean<any[]>(),
      CampanhaAnuncio.find().select('-_id').lean<any[]>(),
      RetratoAnuncios.findOne({ canal: 'linkedin' }).lean<any>(),
    ])
    const semPreco = leads.filter(l => ganha(l) && !l.linhas?.length && l.cliente).map(l => l.cliente)
    const seguintes = semPreco.length
      ? await Booking.find({ cliente: { $in: semPreco }, estado: { $ne: 'cancelled' } }).select('cliente createdAt linhas descontoCentimos').lean<any[]>()
      : []
    return NextResponse.json({
      linhas: [
        ...linhasDoOffice(comValorDaReserva(leads, seguintes), reservas),
        ...gastos.map(g => ({ ...g, leads: 0, reservas: 0, retorno: 0, liquido: 0, semValor: 0 })),
      ],
      campanhas,
      linkedin: retrato?.dados ?? null,
    })
  } catch (e) {
    console.error('Erro no Marketing:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
