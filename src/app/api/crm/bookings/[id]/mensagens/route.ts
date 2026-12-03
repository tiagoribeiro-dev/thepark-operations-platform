import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { quem } from '@/lib/crm/historico'

export const dynamic = 'force-dynamic'
type Ctx = { params: { id: string } }

// POST { texto, importante } -> deixa uma mensagem na reserva (ex. "Fatura FT 2026/123", "Traz bolo sem glúten")
export async function POST(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const b = await req.json().catch(() => null)
  const texto = typeof b?.texto === 'string' ? b.texto.trim().slice(0, 2000) : ''
  if (!mongoose.Types.ObjectId.isValid(params.id) || !texto) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  try {
    await ligarBD()
    const mensagem = { texto, tipo: 'equipa', importante: b.importante === true, data: new Date(), utilizador: quem(sessao) }
    const r = await Booking.updateOne({ _id: params.id }, { $push: { mensagens: mensagem } })
    if (!r.matchedCount) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (e) {
    console.error('Erro ao guardar mensagem:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// PATCH { mensagemId, importante } -> marcar/desmarcar como importante
export async function PATCH(req: Request, { params }: Ctx) {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const b = await req.json().catch(() => null)
  if (!mongoose.Types.ObjectId.isValid(params.id) || !mongoose.Types.ObjectId.isValid(b?.mensagemId)) {
    return NextResponse.json({ error: 'invalido' }, { status: 400 })
  }
  await ligarBD()
  await Booking.updateOne({ _id: params.id, 'mensagens._id': b.mensagemId }, { $set: { 'mensagens.$.importante': b.importante === true } })
  return NextResponse.json({ ok: true })
}

// DELETE ?mensagem=<id> -> apaga (quem a escreveu ou o admin; as do cliente/sistema só o admin)
export async function DELETE(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const mid = new URL(req.url).searchParams.get('mensagem') ?? ''
  if (!mongoose.Types.ObjectId.isValid(params.id) || !mongoose.Types.ObjectId.isValid(mid)) {
    return NextResponse.json({ error: 'invalido' }, { status: 400 })
  }
  await ligarBD()
  const filtro = eAdmin(sessao) ? { _id: mid } : { _id: mid, tipo: 'equipa', 'utilizador.id': sessao.user.id }
  const r = await Booking.updateOne({ _id: params.id }, { $pull: { mensagens: filtro } })
  if (!r.modifiedCount) return NextResponse.json({ error: 'Só quem escreveu a mensagem (ou o admin) a pode apagar.' }, { status: 403 })
  return NextResponse.json({ ok: true })
}
