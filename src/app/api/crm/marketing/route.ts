import { NextResponse } from 'next/server'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import Enquiry from '@/models/crm/Enquiry'
import Booking from '@/models/crm/Booking'
import { CANAIS, linhasDoOffice } from '@/lib/crm/marketing'

export const dynamic = 'force-dynamic'

// GET: as linhas da página Marketing (uma por dia, sítio e campanha), com os pedidos e as reservas do Office.
export async function GET() {
  const { erro } = await exigirQuadrado('marketing')
  if (erro) return erro
  try {
    await ligarBD()
    const [leads, reservas] = await Promise.all([
      Enquiry.find({ origem: { $in: CANAIS } }).select('createdAt origem fase proveniencia.campanha linhas').lean(),
      Booking.find({ 'proveniencia.canal': { $in: CANAIS } }).select('createdAt estado proveniencia linhas descontoCentimos').lean(),
    ])
    return NextResponse.json(linhasDoOffice(leads as any[], reservas as any[]))
  } catch (e) {
    console.error('Erro no Marketing:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
