import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { registarHistorico, quem } from '@/lib/crm/historico'
import { SEM_FATURA } from '@/lib/crm/bookings'
import { lerPagamento } from '@/lib/crm/linhas'

export const dynamic = 'force-dynamic'

type Ctx = { params: { id: string } }
const euros = (c: number) => `${(c / 100).toFixed(2)} €`

// POST { valorCentimos, metodo, nota, fatura } -> regista um pagamento (valor negativo = reembolso)
export async function POST(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const b = await req.json().catch(() => null)
  const autor = quem(sessao)
  const p = lerPagamento(b, autor)
  if (!mongoose.Types.ObjectId.isValid(params.id) || !p.pagamento) return NextResponse.json({ error: p.erro ?? 'invalido' }, { status: 400 })
  const { pagamento } = p
  try {
    await ligarBD()
    const r = await Booking.updateOne({ _id: params.id }, { $push: { pagamentos: pagamento } })
    if (!r.matchedCount) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    await registarHistorico('booking', params.id, 'alterado', autor, [{ campo: pagamento.valorCentimos > 0 ? 'pagamento' : 'reembolso', de: null, para: `${euros(pagamento.valorCentimos)} (${pagamento.metodo})${pagamento.fatura ? ` · ${pagamento.fatura}` : ''}` }])
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (e) {
    console.error('Erro ao registar pagamento:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// DELETE ?pagamento=<id> -> anular um pagamento registado por engano (só admin)
export async function DELETE(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'Só o admin pode anular pagamentos.' }, { status: 403 })
  const pagamentoId = new URL(req.url).searchParams.get('pagamento') ?? ''
  if (!mongoose.Types.ObjectId.isValid(params.id) || !mongoose.Types.ObjectId.isValid(pagamentoId)) {
    return NextResponse.json({ error: 'invalido' }, { status: 400 })
  }
  try {
    await ligarBD()
    const b: any = await Booking.findOne({ _id: params.id, 'pagamentos._id': pagamentoId }, { 'pagamentos.$': 1 }).lean()
    if (!b) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    const r = await Booking.updateOne({ _id: params.id, ...SEM_FATURA }, { $pull: { pagamentos: { _id: pagamentoId } } })
    if (!r.matchedCount) return NextResponse.json({ error: 'faturada' }, { status: 409 })
    const p = b.pagamentos[0]
    await registarHistorico('booking', params.id, 'alterado', quem(sessao), [{ campo: 'pagamento anulado', de: `${euros(p.valorCentimos)} (${p.metodo})`, para: null }])
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao anular pagamento:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
