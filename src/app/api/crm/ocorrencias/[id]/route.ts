import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Ocorrencia from '@/models/crm/Ocorrencia'
import { ligarBD } from '@/lib/ligarBD'
import { exigirGestor, exigirQuadrado } from '@/lib/permissoesServidor'
import { quem } from '@/lib/crm/historico'

export const dynamic = 'force-dynamic'

type Ctx = { params: { id: string } }
const valido = (id: string) => mongoose.Types.ObjectId.isValid(id)

// PATCH { resolvida: true|false } -> marca como resolvida (guarda quem e quando) ou volta a abrir
export async function PATCH(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const b = await req.json().catch(() => null)
  if (!valido(params.id) || typeof b?.resolvida !== 'boolean') return NextResponse.json({ error: 'invalido' }, { status: 400 })
  await ligarBD()
  const mudanca = b.resolvida ? { $set: { resolvida: { por: quem(sessao), em: new Date() } } } : { $unset: { resolvida: 1 } }
  const r = await Ocorrencia.updateOne({ _id: params.id }, mudanca)
  return r.matchedCount ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'nao_encontrada' }, { status: 404 })
}

// DELETE -> apaga (só admins e managers)
export async function DELETE(_req: Request, { params }: Ctx) {
  const { erro } = await exigirGestor(['bookings', 'crm'])
  if (erro) return erro
  if (!valido(params.id)) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  await ligarBD()
  const r = await Ocorrencia.deleteOne({ _id: params.id })
  return r.deletedCount ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'nao_encontrada' }, { status: 404 })
}
