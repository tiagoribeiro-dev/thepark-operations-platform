import { NextResponse } from 'next/server'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { preReservas } from '@/lib/crm/disponibilidade'

export const dynamic = 'force-dynamic'

// GET -> pré-reservas de hoje em diante (sem contactos: também as vê quem só tem os Bookings)
export async function GET() {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  try {
    await ligarBD()
    return NextResponse.json(await preReservas())
  } catch (e) {
    console.error('Erro ao listar pré-reservas:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
