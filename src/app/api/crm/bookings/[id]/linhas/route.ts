import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import Produto from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { registarHistorico, quem } from '@/lib/crm/historico'
import { SEM_FATURA } from '@/lib/crm/bookings'

export const dynamic = 'force-dynamic'

type Ctx = { params: { id: string } }
const HORA = /^\d{2}:\d{2}$/

// POST { produtoId, quantidade, hora } -> junta um produto à Booking (preço e IVA vêm do produto)
export async function POST(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const b = await req.json().catch(() => null)
  const quantidade = Math.round(Number(b?.quantidade))
  if (!mongoose.Types.ObjectId.isValid(params.id) || !mongoose.Types.ObjectId.isValid(b?.produtoId) || !(quantidade >= 1 && quantidade <= 10000)) {
    return NextResponse.json({ error: 'invalido' }, { status: 400 })
  }
  try {
    await ligarBD()
    const produto: any = await Produto.findOne({ _id: b.produtoId, ativo: true }).lean()
    if (!produto) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    const linha = {
      produto: produto._id,
      nome: produto.nome,
      quantidade,
      precoCentimos: produto.precoCentimos,
      taxaIva: produto.taxaIva,
      hora: typeof b.hora === 'string' && HORA.test(b.hora) ? b.hora : '',
    }
    const r = await Booking.updateOne({ _id: params.id, ...SEM_FATURA }, { $push: { linhas: linha } })
    if (!r.matchedCount) {
      if (await Booking.exists({ _id: params.id })) return NextResponse.json({ error: 'faturada' }, { status: 409 })
      return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    }
    await registarHistorico('booking', params.id, 'alterado', quem(sessao), [{ campo: 'produtos', de: null, para: `+ ${quantidade}x ${produto.nome}` }])
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (e) {
    console.error('Erro ao juntar produto:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// DELETE ?linha=<id> -> tira um produto da Booking
export async function DELETE(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const linhaId = new URL(req.url).searchParams.get('linha') ?? ''
  if (!mongoose.Types.ObjectId.isValid(params.id) || !mongoose.Types.ObjectId.isValid(linhaId)) {
    return NextResponse.json({ error: 'invalido' }, { status: 400 })
  }
  try {
    await ligarBD()
    const b: any = await Booking.findOne({ _id: params.id, 'linhas._id': linhaId }, { 'linhas.$': 1 }).lean()
    if (!b) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    const r = await Booking.updateOne({ _id: params.id, ...SEM_FATURA }, { $pull: { linhas: { _id: linhaId } } })
    if (!r.matchedCount) return NextResponse.json({ error: 'faturada' }, { status: 409 })
    const l = b.linhas[0]
    await registarHistorico('booking', params.id, 'alterado', quem(sessao), [{ campo: 'produtos', de: `${l.quantidade}x ${l.nome}`, para: null }])
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao tirar produto:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
