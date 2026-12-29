import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import '@/models/crm/Cliente' // regista o modelo para o populate('cliente')
import Enquiry from '@/models/crm/Enquiry'
import Historico from '@/models/crm/Historico'
import Atividade from '@/models/crm/Atividade'
import Reservation from '@/models/Reservation'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { eGestor } from '@/lib/permissoes'
import { totais, sincronizarReserva, SEM_FATURA } from '@/lib/crm/bookings'
import { emConta, porAcertar } from '@/lib/crm/contaCorrente'
import { emVoucher, faturas, porFaturar } from '@/lib/crm/faturacao'
import { editarBooking } from '@/lib/crm/editarBooking'
import { opcoesCodigos } from '@/lib/crm/codigos'
import { contaDaReserva, regrasNovas } from '@/lib/crm/regras'
import { tudoFaturado, vouchersDaReserva, vrDaReserva } from '@/lib/crm/vouchers'
import { confirmarReserva } from '@/lib/crm/emailConfirmacao'
import { waitUntil } from '@vercel/functions'
import { packsDaReserva } from '@/lib/crm/packs'
import { cartoesPorCriar, cartoesVisiveis } from '@/lib/crm/cartoes'
import { produtosCartao } from '@/lib/crm/cartoesSite'
import { registarHistorico, quem } from '@/lib/crm/historico'

export const dynamic = 'force-dynamic'

type Ctx = { params: { id: string } }
const idValido = (id: string) => mongoose.Types.ObjectId.isValid(id)

// GET -> booking + totais + histórico + nº de check-ins feitos
export async function GET(_req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado('bookings')
  if (erro) return erro
  if (!idValido(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  try {
    await ligarBD()
    const { cartoes = [], ...booking }: any = await Booking.findById(params.id)
      .select('+cartoes -inquerito.token') // o código do link do inquérito é só do cliente
      .populate('cliente', 'nome apelido idioma')
      .populate('enquiry', 'numero')
      .populate('reservaDe', 'numero nomeCliente')
      .lean() ?? {}
    if (!booking._id) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    const [historico, reserva, tarefasAbertas, presentes, vendas, op, vr, vouchers] = await Promise.all([
      Historico.find({ entidade: 'booking', entidadeId: params.id }).sort({ createdAt: -1 }).limit(200).lean(),
      booking.reservaOperacional ? Reservation.findById(booking.reservaOperacional).select('clients.firstName clients.lastName clients.checkInTime marketingSource marketingNotes').lean() : null,
      Atividade.countDocuments({ entidade: 'booking', entidadeId: params.id, tipo: 'task', concluida: false }), // ex. nota baixa no inquérito
      produtosCartao(booking.linhas),
      Booking.find({ reservaDe: params.id, estado: { $ne: 'cancelled' } }).sort({ createdAt: 1 }).lean<any[]>(),
      opcoesCodigos(), vrDaReserva(booking), vouchersDaReserva(booking),
    ])
    const resto = porFaturar(booking)
    const conta = emConta(booking) ? porAcertar(booking) : null
    const novas = regrasNovas(booking, op)
    const somar = (tipo: RegExp) => faturas(booking).reduce((s, f) => (tipo.test(f.numero ?? '') ? s + (f.totalCentimos ?? 0) : s), 0)
    return NextResponse.json({
      booking,
      totais: totais(booking),
      faturas: faturas(booking),
      // O que ainda não está em nenhuma fatura
      porFaturar: { bruto: totais(resto).bruto - emVoucher(resto), emFalta: totais(resto).emFalta, linhas: resto.linhas.map(l => String(l._id)) },
      // Em conta-corrente: o que falta emitir
      conta: conta && { fatura: conta.fatura, credito: conta.credito, recibo: conta.recibo, erro: conta.erro },
      // A conta da reserva (lib/crm/regras). ligadas = as regras novas de 29/12/2026 estão a funcionar
      regras: {
        ligadas: !!op.vouchers && booking.tipo !== 'sale', faturado: tudoFaturado(booking), vr, vouchers,
        conta: contaDaReserva(booking, { novas, vr, faturado: somar(/^F/), creditado: somar(/^NC/), porCreditar: (conta?.credito ?? 0) + (conta?.recibo ?? 0) }),
      },
      // Vendas já pagas ligadas a esta reserva: têm as contas e a fatura delas
      vendas: vendas.map(v => ({ _id: String(v._id), numero: v.numero, hora: v.hora, descricao: v.descricao, vendedor: v.responsavel?.nome ?? '', total: totais(v).bruto, fatura: faturas(v).at(-1)?.numero ?? '' })),
      historico,
      tarefasAbertas,
      packs: await packsDaReserva(booking), // bar aberto e pack de bebidas
      cartoes: cartoesVisiveis(cartoes, sessao.user),
      cartoesPorCriar: cartoesPorCriar({ ...booking, cartoes }, presentes).length,
      checkin: reserva && { id: String((reserva as any)._id), fonte: (reserva as any).marketingSource ?? '', notas: (reserva as any).marketingNotes ?? '' },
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
  const { sessao, erro } = await exigirQuadrado('bookings')
  if (erro) return erro
  if (!idValido(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  const corpo = await req.json().catch(() => null)
  if (!corpo || typeof corpo !== 'object') return NextResponse.json({ error: 'invalido' }, { status: 400 })

  try {
    await ligarBD()
    const autor = quem(sessao)
    const [status, resposta] = await editarBooking(params.id, corpo, autor, { gestor: eGestor(sessao.user.role) })
    // Uma reserva provisória que passou a marcada: o cliente recebe agora a confirmação
    if (resposta.confirmada) waitUntil(Booking.findById(params.id).lean().then(b => confirmarReserva(b, autor)).catch(e => console.error('Erro no email de confirmação:', e)))
    return NextResponse.json(resposta, { status })
  } catch (e) {
    console.error('Erro ao editar booking:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// DELETE -> só admin (o normal é Cancelar)
export async function DELETE(_req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado('bookings')
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'Só o admin pode apagar.' }, { status: 403 })
  if (!idValido(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  try {
    await ligarBD()
    const b: any = await Booking.findById(params.id).lean()
    if (!b) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    const apagada = await Booking.deleteOne({ _id: params.id, ...SEM_FATURA, 'pagamentos.voucher': { $exists: false } }) // com vouchers ligados perdia-se o rasto do dinheiro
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
