import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import '@/models/crm/Cliente' // regista o modelo para o populate('cliente')
import Enquiry from '@/models/crm/Enquiry'
import Historico from '@/models/crm/Historico'
import Produto from '@/models/crm/Produto'
import Reservation from '@/models/Reservation'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { validarBooking, totais, sincronizarReserva, estaFaturada, SEM_EMISSAO, SEM_FATURA } from '@/lib/crm/bookings'
import { camposDoGrupo } from '@/lib/crm/campos'
import { horasBloqueadas } from '@/lib/crm/disponibilidade'
import { emVoucher, faturas, porFaturar } from '@/lib/crm/faturacao'
import { mudarParticipantes } from '@/lib/crm/participantes'
import { packsDaReserva } from '@/lib/crm/packs'
import { registarHistorico, diferencas, quem } from '@/lib/crm/historico'

export const dynamic = 'force-dynamic'

type Ctx = { params: { id: string } }
// O que ocupa nos campos de jogo: se isto não mudar, não é preciso ver se as horas estão bloqueadas
const lugar = (b: any) => JSON.stringify([b.tipo, b.data, b.hora, b.pessoas, b.horasMarcadas ? b.horas : 0, b.campos ?? [], ['cancelled', 'no_show'].includes(b.estado)])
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
    const resto = porFaturar(booking)
    return NextResponse.json({
      booking,
      totais: totais(booking),
      faturas: faturas(booking),
      // O que ainda não está em nenhuma fatura
      porFaturar: { bruto: totais(resto).bruto - emVoucher(resto), emFalta: totais(resto).emFalta, linhas: resto.linhas.map(l => String(l._id)) },
      historico,
      packs: await packsDaReserva(booking), // bar aberto e pack de bebidas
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

// PATCH -> editar campos (o corpo junta-se ao registo atual e é validado como um todo).
// Se mudar o nº de pessoas, os produtos por pessoa mudam com ele e a resposta diz o que ficou por pagar ou por acertar.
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

    const bloqueada = lugar(d) === lugar(antes) ? null : await horasBloqueadas(d, { lead: String(antes.enquiry ?? ''), booking: params.id })
    if (bloqueada) return NextResponse.json({ error: 'pre_reserva', nome: bloqueada.nome }, { status: 409 })

    const novo: Record<string, unknown> = { ...d }
    if (d.descontoCentimos === antes.descontoCentimos) delete novo.descontoCentimos
    if (d.estado === 'cancelled' && antes.estado !== 'cancelled') novo.dataCancelamento = new Date()
    const mudouPessoas = antes.tipo !== 'sale' && d.pessoas !== (antes.pessoas ?? 0)
    let mudanca = { linhas: antes.linhas, nomes: [] as string[], sobram: 0 }
    if (mudouPessoas) {
      const porPessoa = await Produto.find({ _id: { $in: antes.linhas.map((l: any) => l.produto).filter(Boolean) }, porPessoa: true }).lean<any[]>()
      const livres = porFaturar(antes).linhas
      const t = totais(antes)
      mudanca = mudarParticipantes(antes.linhas, antes.pessoas ?? 0, d.pessoas, porPessoa, l => !livres.includes(l), t.bruto > 0 && t.emFalta <= 0)
      novo.linhas = mudanca.linhas
      novo.descricao = mudanca.nomes.reduce((s, n) => s.replace(`${antes.pessoas}x ${n}`, `${d.pessoas}x ${n}`), d.descricao)
    }
    const r = await Booking.updateOne({ _id: params.id, ...(mudouPessoas ? { updatedAt: antes.updatedAt, ...SEM_EMISSAO } : {}) }, { $set: novo }, { runValidators: true })
    if (!r.matchedCount) return NextResponse.json({ error: 'mudou' }, { status: 409 })

    const depois: any = await Booking.findById(params.id).lean()
    const reserva = await sincronizarReserva(depois)
    if (String(reserva ?? '') !== String(depois.reservaOperacional ?? '')) {
      await Booking.updateOne({ _id: params.id }, reserva ? { $set: { reservaOperacional: reserva } } : { $unset: { reservaOperacional: 1 } })
    }

    const campos = Object.keys(d)
    const pick = (o: any) => Object.fromEntries(campos.map(k => [k, o?.[k]]))
    await registarHistorico('booking', params.id, 'alterado', autor, diferencas(pick(antes), pick(depois)))

    // Cancelar a Booking de uma Enquiry não mexe na Enquiry (fica o registo de que chegou a Booked)
    if (!mudouPessoas) return NextResponse.json({ ok: true })
    const precisam = camposDoGrupo(d.pessoas).campos
    return NextResponse.json({
      ok: true,
      participantes: {
        de: antes.pessoas ?? 0, para: d.pessoas, emFalta: totais(depois).emFalta, sobram: mudanca.sobram,
        semProdutos: antes.linhas.length > 0 && !mudanca.nomes.length,
        campos: precisam > camposDoGrupo(antes.pessoas || 1).campos || (d.campos.length > 0 && precisam > d.campos.length) ? precisam : 0,
      },
    })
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
