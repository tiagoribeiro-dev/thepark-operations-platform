import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Cliente from '@/models/crm/Cliente'
import Enquiry from '@/models/crm/Enquiry'
import Booking from '@/models/crm/Booking'
import Historico from '@/models/crm/Historico'
import Reservation from '@/models/Reservation'
import { ligarBD } from '@/lib/ligarBD'
import { exigirGestorCrm, eAdmin } from '@/lib/permissoesServidor'
import { validarCliente, mudancasConsentimento } from '@/lib/crm/clientes'
import { leadsVisiveis } from '@/lib/crm/acessoLeads'
import { comEmpresa, passarParaLeads } from '@/lib/crm/empresas'
import { registarHistorico, diferencas, quem } from '@/lib/crm/historico'
import { anonimizarPessoa, dadosDaPessoa } from '@/lib/crm/dadosPessoa'

export const dynamic = 'force-dynamic'

type Ctx = { params: { id: string } }
const idValido = (id: string) => mongoose.Types.ObjectId.isValid(id)

// GET -> cliente + histórico + visitas (check-ins com o mesmo email)
// ?exportar=1 -> ficheiro com tudo o que temos da pessoa (RGPD: pedido de acesso); fica no histórico quem exportou
export async function GET(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirGestorCrm()
  if (erro) return erro
  if (!idValido(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })

  try {
    await ligarBD()
    if (new URL(req.url).searchParams.has('exportar')) {
      const dados = await dadosDaPessoa(params.id)
      if (!dados) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
      await registarHistorico('cliente', params.id, 'exportado', quem(sessao))
      return new NextResponse(JSON.stringify(dados, null, 2), {
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="dados-${params.id}.json"` },
      })
    }
    const cliente: any = await Cliente.findById(params.id).lean()
    if (!cliente) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })

    const [leads, bookings, historico, reservas] = await Promise.all([
      Enquiry.find({ cliente: params.id, ...(await leadsVisiveis(sessao)) }).sort({ createdAt: -1 }).limit(50).select('numero fase tipoEvento createdAt').lean(),
      Booking.find({ cliente: params.id }).sort({ data: -1 }).limit(50).select('numero data hora estado descricao').lean(),
      Historico.find({ entidade: 'cliente', entidadeId: params.id }).sort({ createdAt: -1 }).limit(100).lean(),
      cliente.email
        ? Reservation.find({ 'clients.email': cliente.email })
            .select('eventType date datetime')
            .sort({ date: -1, datetime: -1 })
            .limit(100)
            .lean()
        : [],
    ])
    const visitas = (reservas as any[]).map(r => ({
      _id: String(r._id),
      data: r.date || (r.datetime ? String(r.datetime).split('T')[0] : ''),
      tipo: r.eventType ?? '',
    }))
    return NextResponse.json({ cliente, leads, bookings, historico, visitas })
  } catch (e) {
    console.error('Erro ao ler cliente CRM:', e)
    return NextResponse.json({ error: 'Erro ao ler cliente' }, { status: 500 })
  }
}

// PATCH -> editar (substitui os campos editáveis); com { lead } essa lead fica com os mesmos dados
export async function PATCH(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirGestorCrm()
  if (erro) return erro
  if (!idValido(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })

  const corpo = await req.json().catch(() => null)
  const v = validarCliente(corpo)
  if (!v.dados) return NextResponse.json({ error: v.erro }, { status: 400 })
  try {
    await ligarBD()
    const antes: any = await Cliente.findById(params.id).lean()
    if (!antes) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })

    const autor = quem(sessao)
    const { empresaId, ...dados }: typeof v.dados & { empresaId?: unknown } = await comEmpresa(v.dados, autor)
    const novo: Record<string, unknown> = { ...dados, empresaId }
    const unset: Record<string, 1> = {}
    if (!dados.email) { delete novo.email; unset.email = 1 }
    if (!dados.empresa) { delete novo.empresa; delete novo.empresaId; unset.empresa = unset.empresaId = 1 }
    const provas = mudancasConsentimento(antes, dados, 'manual', autor)
    await Cliente.updateOne({ _id: params.id }, {
      $set: novo,
      ...(Object.keys(unset).length ? { $unset: unset } : {}),
      ...(provas.length ? { $push: { consentimentos: { $each: provas } } } : {}),
    }, { runValidators: true })

    const campos = Object.keys(dados).concat('email', 'empresa')
    const pick = (o: any) => Object.fromEntries(campos.map(k => [k, o?.[k]]))
    await registarHistorico('cliente', params.id, 'alterado', autor, diferencas(pick(antes), pick(dados)))
    await passarParaLeads(params.id, dados, autor, corpo.lead)
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    if (e?.code === 11000) return NextResponse.json({ error: 'email_existe' }, { status: 409 })
    console.error('Erro ao editar cliente CRM:', e)
    return NextResponse.json({ error: 'Erro ao editar cliente' }, { status: 500 })
  }
}

// POST { acao: 'anonimizar' } -> só admin; não dá para desfazer
export async function POST(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirGestorCrm()
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'Só o admin pode anonimizar.' }, { status: 403 })
  if (!idValido(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  const corpo = await req.json().catch(() => null)
  if (corpo?.acao !== 'anonimizar') return NextResponse.json({ error: 'acao_invalida' }, { status: 400 })
  try {
    await ligarBD()
    if (!(await anonimizarPessoa(params.id, quem(sessao)))) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao anonimizar cliente CRM:', e)
    return NextResponse.json({ error: 'Erro ao anonimizar' }, { status: 500 })
  }
}

// DELETE -> só admin
export async function DELETE(_req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirGestorCrm()
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'Só o admin pode apagar.' }, { status: 403 })
  if (!idValido(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })

  try {
    await ligarBD()
    const r = await Cliente.deleteOne({ _id: params.id })
    if (!r.deletedCount) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    await registarHistorico('cliente', params.id, 'apagado', quem(sessao))
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao apagar cliente CRM:', e)
    return NextResponse.json({ error: 'Erro ao apagar cliente' }, { status: 500 })
  }
}
