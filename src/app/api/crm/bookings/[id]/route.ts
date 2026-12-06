import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import Enquiry from '@/models/crm/Enquiry'
import Historico from '@/models/crm/Historico'
import Reservation from '@/models/Reservation'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { validarBooking, totais, sincronizarReserva, estaFaturada, SEM_FATURA } from '@/lib/crm/bookings'
import { registarHistorico, diferencas, quem } from '@/lib/crm/historico'

export const dynamic = 'force-dynamic'

type Ctx = { params: { id: string } }
const idValido = (id: string) => mongoose.Types.ObjectId.isValid(id)

// GET -> booking + totais + histórico + nº de check-ins feitos
export async function GET(_req: Request, { params }: Ctx) {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!idValido(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  try {
    await ligarBD()
    const booking: any = await Booking.findById(params.id)
      .populate('cliente', 'nome apelido')
      .populate('enquiry', 'numero')
      .lean()
    if (!booking) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    const [historico, reserva] = await Promise.all([
      Historico.find({ entidade: 'booking', entidadeId: params.id }).sort({ createdAt: -1 }).limit(200).lean(),
      booking.reservaOperacional ? Reservation.findById(booking.reservaOperacional).select('clients.firstName clients.lastName clients.checkInTime').lean() : null,
    ])
    return NextResponse.json({
      booking,
      totais: totais(booking),
      historico,
      checkins: (reserva as any)?.clients?.length ?? 0,
      // Só o nome e a hora (o resto do registo de check-in fica no módulo de check-in)
      listaCheckins: ((reserva as any)?.clients ?? []).map((c: any) => ({
        nome: [c.firstName, c.lastName].filter(Boolean).join(' '),
        hora: c.checkInTime ?? null,
      })),
    })
  } catch (e) {
    console.error('Erro ao ler booking:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// PATCH -> editar campos (o corpo junta-se ao registo atual e é validado como um todo)
export async function PATCH(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!idValido(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  const corpo = await req.json().catch(() => null)
  if (!corpo || typeof corpo !== 'object') return NextResponse.json({ error: 'invalido' }, { status: 400 })

  try {
    await ligarBD()
    const antes: any = await Booking.findById(params.id).lean()
    if (!antes) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    const v = validarBooking({
      ...antes,
      ...corpo,
      festa: { ...antes.festa, ...(corpo.festa ?? {}) },
      empresa: { ...antes.empresa, ...(corpo.empresa ?? {}) },
    })
    if (!v.dados) return NextResponse.json({ error: v.erro }, { status: 400 })
    const d = v.dados
    const autor = quem(sessao)

    if (estaFaturada(antes) && d.descontoCentimos !== (antes.descontoCentimos ?? 0)) return NextResponse.json({ error: 'faturada' }, { status: 409 })

    const novo: Record<string, unknown> = { ...d }
    if (d.descontoCentimos === antes.descontoCentimos) delete novo.descontoCentimos
    if (d.estado === 'cancelled' && antes.estado !== 'cancelled') novo.dataCancelamento = new Date()
    await Booking.updateOne({ _id: params.id }, { $set: novo }, { runValidators: true })

    const depois: any = await Booking.findById(params.id).lean()
    const reserva = await sincronizarReserva(depois)
    if (String(reserva ?? '') !== String(depois.reservaOperacional ?? '')) {
      await Booking.updateOne({ _id: params.id }, reserva ? { $set: { reservaOperacional: reserva } } : { $unset: { reservaOperacional: 1 } })
    }

    const campos = Object.keys(d)
    const pick = (o: any) => Object.fromEntries(campos.map(k => [k, o?.[k]]))
    await registarHistorico('booking', params.id, 'alterado', autor, diferencas(pick(antes), pick(depois)))

    // Cancelar a Booking de uma Enquiry não mexe na Enquiry (fica o registo de que chegou a Booked)
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao editar booking:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// DELETE -> só admin (o normal é Cancelar)
export async function DELETE(_req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'Só o admin pode apagar.' }, { status: 403 })
  if (!idValido(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  try {
    await ligarBD()
    const b: any = await Booking.findById(params.id).lean()
    if (!b) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    const apagada = await Booking.deleteOne({ _id: params.id, ...SEM_FATURA })
    if (!apagada.deletedCount) return NextResponse.json({ error: 'faturada' }, { status: 409 })
    await sincronizarReserva({ ...b, estado: 'cancelled' })
    if (b.enquiry) await Enquiry.updateOne({ _id: b.enquiry, booking: b._id }, { $unset: { booking: 1 } })
    await registarHistorico('booking', params.id, 'apagado', quem(sessao))
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao apagar booking:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
