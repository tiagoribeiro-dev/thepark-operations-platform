import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Ocorrencia from '@/models/crm/Ocorrencia'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'

export const dynamic = 'force-dynamic'

const TIPOS: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif' }

// GET -> a foto da ocorrência (só com sessão iniciada; nunca pública)
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  await ligarBD()
  const o: any = await Ocorrencia.findById(params.id).select('+foto fotoTipo') // sem lean: assim a foto vem como Buffer
  if (!o?.foto?.length || !TIPOS[o.fotoTipo]) return NextResponse.json({ error: 'nao_encontrada' }, { status: 404 })
  return new NextResponse(new Uint8Array(o.foto), { headers: { 'Content-Type': TIPOS[o.fotoTipo], 'Cache-Control': 'private, max-age=86400' } })
}
