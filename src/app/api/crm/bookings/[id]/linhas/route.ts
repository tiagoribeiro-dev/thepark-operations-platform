import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { registarHistorico, quem } from '@/lib/crm/historico'
import { SEM_EMISSAO } from '@/lib/crm/bookings'
import { porFaturar } from '@/lib/crm/faturacao'
import { podeCreditar } from '@/lib/crm/contaCorrente'
import { aTempo } from '@/lib/crm/alterarReserva'
import { linhasDosItens } from '@/lib/crm/linhas'

export const dynamic = 'force-dynamic'

type Ctx = { params: { id: string } }

// POST { itens: [{ produtoId, quantidade, descontoCentimos }] } -> junta produtos à Booking (preço e IVA vêm do produto)
export async function POST(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const b = await req.json().catch(() => null)
  if (!mongoose.Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  try {
    await ligarBD()
    const linhas = await linhasDosItens(b?.itens, quem(sessao))
    if (!linhas?.length) return NextResponse.json({ error: 'invalido' }, { status: 400 })
    const r = await Booking.updateOne({ _id: params.id, ...SEM_EMISSAO }, { $push: { linhas: { $each: linhas } } })
    if (!r.matchedCount) {
      if (await Booking.exists({ _id: params.id })) return NextResponse.json({ error: 'faturada' }, { status: 409 })
      return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    }
    await registarHistorico('booking', params.id, 'alterado', quem(sessao), [{ campo: 'produtos', de: null, para: `+ ${linhas.map(l => `${l.quantidade}x ${l.nome}`).join(', ')}`.slice(0, 500) }])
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
    const b: any = await Booking.findOne({ _id: params.id, 'linhas._id': linhaId }).select('+cartoes').lean()
    if (!b) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    if (b.cartoes?.some((c: any) => String(c.linha) === linhaId)) return NextResponse.json({ error: 'cartao' }, { status: 409 }) // o código já foi dado
    // As que já estão numa fatura não saem. Em conta-corrente saem até 48 horas antes, com nota de crédito.
    const l = (podeCreditar(b, linhaId) && aTempo(b.data, b.hora) ? b : porFaturar(b)).linhas.find((x: any) => String(x._id) === linhaId)
    const r = l && (await Booking.updateOne({ _id: params.id, updatedAt: b.updatedAt, ...SEM_EMISSAO }, { $pull: { linhas: { _id: linhaId } } }))
    if (!r?.matchedCount) return NextResponse.json({ error: 'faturada' }, { status: 409 })
    await registarHistorico('booking', params.id, 'alterado', quem(sessao), [{ campo: 'produtos', de: `${l.quantidade}x ${l.nome}`, para: null }])
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao tirar produto:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
