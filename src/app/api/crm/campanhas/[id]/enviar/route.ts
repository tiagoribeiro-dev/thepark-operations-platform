import { NextResponse } from 'next/server'
import { isValidObjectId } from 'mongoose'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { enviarLote } from '@/lib/crm/campanhas'
import { origemDoSite } from '@/lib/crm/preReserva'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

// POST -> envia o próximo lote da campanha. A página chama até falta = 0 (ou até a OVH recusar: continua-se depois).
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const { erro } = await exigirQuadrado('marketing')
  if (erro) return erro
  if (!isValidObjectId(params.id)) return NextResponse.json({ error: 'nao_encontrada' }, { status: 404 })
  await ligarBD()
  const r = await enviarLote(params.id, origemDoSite(req))
  if ('ocupada' in r) return NextResponse.json({ error: 'ocupada' }, { status: 409 })
  return NextResponse.json(r)
}
