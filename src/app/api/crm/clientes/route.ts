import { NextResponse } from 'next/server'
import Cliente from '@/models/crm/Cliente'
import { ligarBD } from '@/lib/ligarBD'
import { exigirGestorCrm, exigirQuadrado } from '@/lib/permissoesServidor'
import { validarCliente, escaparRegex, mudancasConsentimento } from '@/lib/crm/clientes'
import { comEmpresa, passarParaLeads } from '@/lib/crm/empresas'
import { registarHistorico, quem } from '@/lib/crm/historico'

export const dynamic = 'force-dynamic'

const POR_PAGINA = 25

// GET /api/crm/clientes?q=&tipo=B2C|B2B&pagina=1&por=25
export async function GET(req: Request) {
  // Admins e managers no CRM; e quem faz reservas, porque a Nova reserva procura clientes que já existem
  const { erro } = (await exigirQuadrado('bookings')).erro ? await exigirGestorCrm() : { erro: undefined }
  if (erro) return erro

  const p = new URL(req.url).searchParams
  const q = (p.get('q') ?? '').trim().slice(0, 100)
  const tipo = p.get('tipo')
  const pagina = Math.max(1, Math.min(10000, parseInt(p.get('pagina') ?? '1') || 1))

  const por = Math.max(1, Math.min(1000, parseInt(p.get('por') ?? '') || POR_PAGINA))

  const filtro: Record<string, unknown> = {}
  if (tipo === 'B2C' || tipo === 'B2B') filtro.tipo = tipo
  if (q) {
    const partes = q.split(/\s+/).map(s => new RegExp(escaparRegex(s), 'i'))
    // Cada palavra tem de aparecer nalgum campo (ex. "ana silva" encontra nome Ana + apelido Silva)
    filtro.$and = partes.map(r => ({
      $or: [{ nome: r }, { apelido: r }, { email: r }, { telefone: r }, { 'empresa.nome': r }, { 'empresa.nif': r }],
    }))
  }

  try {
    await ligarBD()
    const [clientes, total] = await Promise.all([
      Cliente.find(filtro)
        .sort({ createdAt: -1, _id: -1 })
        .skip((pagina - 1) * por)
        .limit(por)
        .select('tipo nome apelido email telefone nif morada codigoPostal cidade funcao origem empresa empresaId createdAt')
        .lean(),
      Cliente.countDocuments(filtro),
    ])
    return NextResponse.json({ clientes, total, pagina, paginas: Math.max(1, Math.ceil(total / por)) })
  } catch (e) {
    console.error('Erro ao listar clientes CRM:', e)
    return NextResponse.json({ error: 'Erro ao listar clientes' }, { status: 500 })
  }
}

// POST /api/crm/clientes -> novo cliente; com { lead } fica logo ligado a essa lead
export async function POST(req: Request) {
  const { sessao, erro } = await exigirGestorCrm()
  if (erro) return erro

  const corpo = await req.json().catch(() => null)
  const v = validarCliente(corpo)
  if (!v.dados) return NextResponse.json({ error: v.erro }, { status: 400 })
  if (!v.dados.apelido) return NextResponse.json({ error: 'obrigatorio' }, { status: 400 })

  try {
    await ligarBD()
    if (v.dados.email && (await Cliente.exists({ email: v.dados.email }))) return NextResponse.json({ error: 'email_existe' }, { status: 409 })
    const autor = quem(sessao)
    const dados = await comEmpresa(v.dados, autor)
    const cliente = await Cliente.create({ ...dados, origem: 'manual', criadoPor: autor, consentimentos: mudancasConsentimento({}, dados, 'manual', autor) })
    await registarHistorico('cliente', String(cliente._id), 'criado', autor)
    await passarParaLeads(String(cliente._id), dados, autor, corpo.lead)
    return NextResponse.json({ _id: String(cliente._id) }, { status: 201 })
  } catch (e: any) {
    if (e?.code === 11000) return NextResponse.json({ error: 'email_existe' }, { status: 409 })
    console.error('Erro ao criar cliente CRM:', e)
    return NextResponse.json({ error: 'Erro ao criar cliente' }, { status: 500 })
  }
}
