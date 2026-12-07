import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import CodigoPromo from '@/models/crm/CodigoPromo'
import { CATEGORIAS_PRODUTO } from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { quem } from '@/lib/crm/historico'
import { nossasCategorias } from '@/lib/crm/produtos'

export const dynamic = 'force-dynamic'

const hojeLisboa = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' })
const limpar = (v: unknown) => (typeof v === 'string' ? v.trim().toUpperCase().slice(0, 30) : '')

// GET ?codigo=X -> o código, se ainda serve (404 se não); sem ?codigo -> todos
export async function GET(req: Request) {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const codigo = limpar(new URL(req.url).searchParams.get('codigo') ?? '')
  try {
    await ligarBD()
    if (!codigo) return NextResponse.json(await CodigoPromo.find().sort({ createdAt: -1 }).limit(500).lean())
    const c: any = await CodigoPromo.findOne({ codigo, ativo: true }).lean()
    if (!c || (c.ate && c.ate < hojeLisboa())) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    return NextResponse.json({ codigo: c.codigo, emPercentagem: c.emPercentagem, valor: c.valor, categorias: c.categorias })
  } catch (e) {
    console.error('Erro nos códigos:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// POST { codigo, emPercentagem, valor, categorias, ate, nota } -> novo código (só admin)
export async function POST(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'admin' }, { status: 403 })
  const b = await req.json().catch(() => null)
  const codigo = limpar(b?.codigo)
  const emPercentagem = b?.emPercentagem !== false
  const valor = Number(b?.valor)
  if (!/^[A-Z0-9_-]{3,30}$/.test(codigo) || !(valor > 0 && valor <= (emPercentagem ? 100 : 10_000_000))) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  try {
    await ligarBD()
    const categorias: string[] = [...CATEGORIAS_PRODUTO, ...(await nossasCategorias())]
    await CodigoPromo.create({
      codigo, emPercentagem, valor: emPercentagem ? valor : Math.round(valor),
      categorias: (Array.isArray(b.categorias) ? b.categorias : []).filter((c: any) => categorias.includes(c)),
      ate: /^\d{4}-\d{2}-\d{2}$/.test(b.ate) ? b.ate : '',
      nota: typeof b.nota === 'string' ? b.nota.trim().slice(0, 200) : '',
      criadoPor: quem(sessao),
    })
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (e: any) {
    if (e?.code === 11000) return NextResponse.json({ error: 'existe' }, { status: 409 })
    console.error('Erro ao criar código:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// PATCH { id, ativo } -> ligar ou desligar (só admin)
export async function PATCH(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'admin' }, { status: 403 })
  const b = await req.json().catch(() => null)
  if (!mongoose.Types.ObjectId.isValid(b?.id)) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  await ligarBD()
  await CodigoPromo.updateOne({ _id: b.id }, { $set: { ativo: b.ativo === true } })
  return NextResponse.json({ ok: true })
}
