import { NextResponse } from 'next/server'
import Cliente from '@/models/crm/Cliente'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { validarCliente, escaparRegex } from '@/lib/crm/clientes'
import { registarHistorico, quem } from '@/lib/crm/historico'

export const dynamic = 'force-dynamic'

const POR_PAGINA = 25

// GET /api/crm/clientes?q=&tipo=B2C|B2B&pagina=1
export async function GET(req: Request) {
  // bookings também: o New Booking procura clientes que já existem
  const { erro } = await exigirQuadrado(['crm', 'bookings'])
  if (erro) return erro

  const p = new URL(req.url).searchParams
  const q = (p.get('q') ?? '').trim().slice(0, 100)
  const tipo = p.get('tipo')
  const pagina = Math.max(1, Math.min(10000, parseInt(p.get('pagina') ?? '1') || 1))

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
        .sort({ createdAt: -1 })
        .skip((pagina - 1) * POR_PAGINA)
        .limit(POR_PAGINA)
        .select('tipo nome apelido email telefone cidade origem empresa.nome createdAt')
        .lean(),
      Cliente.countDocuments(filtro),
    ])
    return NextResponse.json({ clientes, total, pagina, paginas: Math.max(1, Math.ceil(total / POR_PAGINA)) })
  } catch (e) {
    console.error('Erro ao listar clientes CRM:', e)
    return NextResponse.json({ error: 'Erro ao listar clientes' }, { status: 500 })
  }
}

// POST /api/crm/clientes -> novo cliente
export async function POST(req: Request) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro

  const v = validarCliente(await req.json().catch(() => null))
  if (!v.dados) return NextResponse.json({ error: v.erro }, { status: 400 })
  if (!v.dados.apelido) return NextResponse.json({ error: 'obrigatorio' }, { status: 400 })

  try {
    await ligarBD()
    const cliente = await Cliente.create({ ...v.dados, origem: 'manual', criadoPor: quem(sessao) })
    await registarHistorico('cliente', String(cliente._id), 'criado', quem(sessao))
    return NextResponse.json({ _id: String(cliente._id) }, { status: 201 })
  } catch (e: any) {
    if (e?.code === 11000) return NextResponse.json({ error: 'email_existe' }, { status: 409 })
    console.error('Erro ao criar cliente CRM:', e)
    return NextResponse.json({ error: 'Erro ao criar cliente' }, { status: 500 })
  }
}
