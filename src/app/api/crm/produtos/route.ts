import { NextResponse } from 'next/server'
import Produto from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { validarProduto } from '@/lib/crm/produtos'
import { temChave, criarProdutoPos, ErroPos } from '@/lib/crm/faturacao'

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

// POST { ...produto, pos?: { categoriaId, controlarStock, stock } } -> com pos, cria-o primeiro no Cloudware
export async function POST(req: Request) {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const corpo = await req.json().catch(() => null)
  const p = validarProduto(corpo)
  if (!p) return NextResponse.json({ error: 'obrigatorio' }, { status: 400 })
  try {
    await ligarBD()
    const novo = new Produto(p)
    let stockOk = true
    if (corpo.pos) {
      const falha = (error: string, status: number) => NextResponse.json({ error }, { status })
      const stock = Math.round(Number(corpo.pos.stock) || 0)
      if (!temChave()) return falha('Falta a chave do Cloudware.', 503)
      if (p.precoCentimos <= 0) return falha('Para criar no Cloudware é preciso um preço.', 400)
      if (stock < 0 || stock > 100_000) return falha('O stock não é válido.', 400)
      try {
        novo.codigo = p.codigo || `TP-${String(novo._id).slice(-10).toUpperCase()}`
        const r = await criarProdutoPos({ ...p, referencia: novo.codigo, categoriaId: Number(corpo.pos.categoriaId), controlarStock: corpo.pos.controlarStock === true, stock })
        novo.posId = r.id
        novo.subcategoria = r.categoria
        stockOk = r.stockOk
      } catch (e) {
        console.error('Erro ao criar no Cloudware:', e)
        return falha(e instanceof ErroPos ? `O Cloudware não aceitou: ${e.message}` : 'O Cloudware não respondeu. Veja lá se o produto foi criado antes de tentar outra vez.', 502)
      }
    }
    await novo.save()
    return NextResponse.json({ _id: String(novo._id), stockOk }, { status: 201 })
  } catch (e) {
    console.error('Erro ao criar produto:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
