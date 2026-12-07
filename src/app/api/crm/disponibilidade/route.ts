import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { ocupacao } from '@/lib/crm/disponibilidade'

export const dynamic = 'force-dynamic'

const DATA = /^\d{4}-\d{2}-\d{2}$/

// GET ?de=AAAA-MM-DD&ate=AAAA-MM-DD&lead= -> { dias: { data: [{ hora, pessoas, nome, preReserva, bookNow: tipo }] } }
export async function GET(req: Request) {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const p = new URL(req.url).searchParams
  const de = p.get('de') ?? ''
  const ate = p.get('ate') ?? ''
  const lead = p.get('lead') ?? ''
  if (!DATA.test(de) || !DATA.test(ate) || Date.parse(ate) - Date.parse(de) > 62 * 86_400_000) {
    return NextResponse.json({ error: 'invalido' }, { status: 400 })
  }
  try {
    await ligarBD()
    return NextResponse.json({ dias: await ocupacao(de, ate, mongoose.Types.ObjectId.isValid(lead) ? lead : '') })
  } catch (e) {
    console.error('Erro na disponibilidade:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
