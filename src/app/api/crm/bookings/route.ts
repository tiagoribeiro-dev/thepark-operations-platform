import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import { waitUntil } from '@vercel/functions'
import Booking, { ESTADOS_BOOKING } from '@/models/crm/Booking'
import Enquiry from '@/models/crm/Enquiry'
import { podeMexerNaLead } from '@/lib/crm/acessoLeads'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { escaparRegex } from '@/lib/crm/clientes'
import { validarBooking, totais, sincronizarReserva } from '@/lib/crm/bookings'
import { autores } from '@/lib/crm/autores'
import { horasBloqueadas } from '@/lib/crm/disponibilidade'
import { ligarCliente, mudancaDeFase } from '@/lib/crm/enquiries'
import { criadorDaLead, responsaveisDe } from '@/lib/crm/responsaveis'
import { linhasDosItens, lerPagamentos } from '@/lib/crm/linhas'
import { proximoNumero } from '@/lib/crm/numeracao'
import { registarHistorico, quem } from '@/lib/crm/historico'
import { confirmarReserva } from '@/lib/crm/emailConfirmacao'
import { opcoesCodigos } from '@/lib/crm/codigos'
import { deGrupo, temSinal } from '@/lib/crm/regras'

export const dynamic = 'force-dynamic'

const POR_PAGINA = 50
const DATA = /^\d{4}-\d{2}-\d{2}$/

// GET /api/crm/bookings?de=AAAA-MM-DD&ate=AAAA-MM-DD&estado=&q=&pagina=&por=50&ordem=desc
export async function GET(req: Request) {
  const { erro } = await exigirQuadrado('bookings')
  if (erro) return erro
  const p = new URL(req.url).searchParams
  const de = p.get('de') ?? ''
  const ate = p.get('ate') ?? ''
  const estado = p.get('estado') ?? ''
  const q = (p.get('q') ?? '').trim().slice(0, 100)
  const pagina = Math.max(1, Math.min(10000, parseInt(p.get('pagina') ?? '1') || 1))
  const sentido = p.get('ordem') === 'desc' ? -1 : 1
  // Diário/semana: com ?todas=1 e um intervalo de datas vêm todas de uma vez (até 1000)
  const porPagina = p.get('todas') === '1' && DATA.test(de) && DATA.test(ate) ? 1000 : Math.max(1, Math.min(1000, parseInt(p.get('por') ?? '') || POR_PAGINA))

  const filtro: Record<string, any> = {}
  if (DATA.test(de) || DATA.test(ate)) {
    filtro.data = {}
    if (DATA.test(de)) filtro.data.$gte = de
    if (DATA.test(ate)) filtro.data.$lte = ate
  }
  // As vendas ao balcão só vêm quando se pedem (?vendas=1 também, ?vendas=so só elas)
  const vendas = p.get('vendas')
  if (vendas === 'so') filtro.tipo = 'sale'
  else if (vendas !== '1') filtro.tipo = { $ne: 'sale' }
  if ((ESTADOS_BOOKING as readonly string[]).includes(estado)) filtro.estado = estado
  if (q) {
    filtro.$and = q.split(/\s+/).map(s => {
      const r = new RegExp(escaparRegex(s), 'i')
      return { $or: [{ numero: r }, { nomeCliente: r }, { emailCliente: r }, { telefoneCliente: r }, { descricao: r }, { 'empresa.nome': r }] }
    })
  }

  try {
    await ligarBD()
    const [bookings, total] = await Promise.all([
      Booking.find(filtro)
        .sort({ data: sentido, hora: sentido, _id: sentido })
        .skip((pagina - 1) * porPagina)
        .limit(porPagina)
        .select('numero estado tipo data hora horas pessoas descricao nomeCliente telefoneCliente origem linhas descontoCentimos pagamentos festa.aniversariante festa.idade empresa.nome mensagens.texto mensagens.importante encomenda.numero criadoPor.nome fatura.estado fatura.utilizador.nome')
        .lean(),
      Booking.countDocuments(filtro),
    ])
    const lista = bookings.map((b: any) => {
      const { linhas, pagamentos, descontoCentimos, mensagens = [], criadoPor, fatura, ...resto } = b
      const t = totais({ linhas, pagamentos, descontoCentimos })
      const importante = mensagens.find((m: any) => m.importante)?.texto ?? ''
      return { ...resto, autores: autores({ criadoPor, pagamentos, fatura }), total: t.bruto, emFalta: resto.estado === 'cancelled' ? 0 : t.emFalta, nMensagens: mensagens.length, importante: importante.slice(0, 140) }
    })
    return NextResponse.json({ bookings: lista, total, pagina, paginas: Math.max(1, Math.ceil(total / porPagina)) })
  } catch (e) {
    console.error('Erro ao listar bookings:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// POST -> nova Booking; itens e pagamento gravam-se logo com ela. Com { enquiryId } é o "Make Booking": copia os dados da Enquiry e passa-a a Booked.
export async function POST(req: Request) {
  const { sessao, erro } = await exigirQuadrado('bookings')
  if (erro) return erro
  const corpo = await req.json().catch(() => null)
  if (!corpo || typeof corpo !== 'object') return NextResponse.json({ error: 'invalido' }, { status: 400 })

  try {
    await ligarBD()
    const autor = quem(sessao)

    let enquiry: any = null
    if (corpo.enquiryId) {
      if (!mongoose.Types.ObjectId.isValid(corpo.enquiryId)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
      enquiry = await Enquiry.findById(corpo.enquiryId).lean()
      if (!enquiry || !(await podeMexerNaLead(sessao, corpo.enquiryId))) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
      if (enquiry.booking) return NextResponse.json({ _id: String(enquiry.booking), jaExistia: true })
    }

    // Dados da Enquiry como base; o que vier no corpo sobrepõe-se
    const base = enquiry
      ? {
          tipo: ['kids_party', 'teambuilding', 'school', 'experience', 'room_rental'].includes(enquiry.tipoEvento) ? enquiry.tipoEvento : 'other',
          origem: 'enquiry',
          data: enquiry.dataPretendida,
          hora: enquiry.horaPretendida,
          pessoas: enquiry.pessoas,
          descricao: enquiry.pacote,
          nomeCliente: [enquiry.nome, enquiry.apelido].filter(Boolean).join(' '),
          emailCliente: enquiry.email,
          telefoneCliente: enquiry.telefone,
          tipoCliente: enquiry.tipoCliente,
          codigoPromocional: enquiry.voucher,
          empresa: { nome: enquiry.empresa },
          notas: enquiry.notas,
        }
      : {}
    const v = validarBooking({ ...base, ...corpo })
    if (!v.dados) return NextResponse.json({ error: v.erro }, { status: 400 })
    const d = v.dados

    // Por cima da pré-reserva de outra lead só se a equipa confirmar (forcar); horas fechadas nunca
    const bloqueada = await horasBloqueadas(d, { lead: enquiry ? String(enquiry._id) : '' })
    if (bloqueada && (bloqueada.fechado || corpo.forcar !== true)) return NextResponse.json({ error: bloqueada.fechado ? 'fechado' : 'pre_reserva', nome: bloqueada.nome }, { status: 409 })

    const linhas = corpo.itens ? await linhasDosItens(corpo.itens, autor, d.hora) : []
    const p = corpo.pagamento ? lerPagamentos(corpo.pagamento, autor) : null
    if (!linhas || (p && !p.pagamentos)) return NextResponse.json({ error: p?.erro ?? 'invalido' }, { status: 400 })

    const [nome, ...resto] = d.nomeCliente.split(/\s+/)
    const cliente = enquiry?.cliente ?? (await ligarCliente(
      { nome, apelido: resto.join(' '), email: d.emailCliente, telefone: d.telefoneCliente, idioma: 'pt', tipoCliente: d.tipoCliente as 'B2C' | 'B2B', empresa: d.empresa.nome },
      'manual',
      autor,
    ))

    // Regras novas: um grupo ou uma empresa só fica com a reserva marcada depois de pagar os primeiros 50%
    const t = totais({ linhas, pagamentos: p?.pagamentos, descontoCentimos: d.descontoCentimos })
    if ((await opcoesCodigos()).vouchers && d.estado === 'booked' && deGrupo(d) && t.bruto > 0 && !temSinal(t)) d.estado = 'provisional'

    const booking = await Booking.create({
      ...d,
      valorInicialCentimos: t.bruto,
      numero: await proximoNumero('BKN', 10),
      cliente,
      enquiry: enquiry?._id,
      linhas,
      pagamentos: p?.pagamentos ?? [],
      responsavel: autor,
      partilha: enquiry?.outrosResponsaveis?.length ? responsaveisDe(enquiry) : undefined,
      criouLead: enquiry ? criadorDaLead(enquiry) : undefined,
      criadoPor: autor,
    })
    const reserva = await sincronizarReserva(booking.toObject())
    if (reserva) await Booking.updateOne({ _id: booking._id }, { $set: { reservaOperacional: reserva } })
    await registarHistorico('booking', String(booking._id), 'criado', autor)

    if (enquiry) {
      const fase = mudancaDeFase(enquiry, 'booked')
      await Enquiry.updateOne({ _id: enquiry._id }, { $set: { booking: booking._id, motivoPerda: '', motivoPerdaTexto: '', ultimoMovimento: new Date(), ...fase }, $unset: { bloqueio: 1 } })
      await registarHistorico('enquiry', String(enquiry._id), 'alterado', autor, [
        ...('fase' in fase ? [{ campo: 'fase', de: enquiry.fase, para: 'booked' }] : []),
        { campo: 'booking', de: null, para: booking.numero },
      ])
    }
    waitUntil(confirmarReserva(booking.toObject(), autor).catch(e => console.error('Erro no email de confirmação:', e)))
    return NextResponse.json({ _id: String(booking._id) }, { status: 201 })
  } catch (e) {
    console.error('Erro ao criar booking:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
