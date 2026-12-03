import { NextResponse } from 'next/server'
import Produto from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { validarProduto } from '@/lib/crm/produtos'

export const dynamic = 'force-dynamic'

// GET -> produtos (?ativos=1 só os ativos)
export async function GET(req: Request) {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  try {
    await ligarBD()
    const filtro = new URL(req.url).searchParams.get('ativos') === '1' ? { ativo: true } : {}
    return NextResponse.json(await Produto.find(filtro).sort({ categoria: 1, nome: 1 }).lean())
  } catch (e) {
    console.error('Erro ao listar produtos:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const p = validarProduto(await req.json().catch(() => null))
  if (!p) return NextResponse.json({ error: 'obrigatorio' }, { status: 400 })
  try {
    await ligarBD()
    const novo = await Produto.create(p)
    return NextResponse.json({ _id: String(novo._id) }, { status: 201 })
  } catch (e) {
    console.error('Erro ao criar produto:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
