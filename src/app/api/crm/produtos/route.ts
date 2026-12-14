import { NextResponse } from 'next/server'
import Booking from '@/models/crm/Booking'
import Produto from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { eAdmin, exigirGestor, exigirQuadrado } from '@/lib/permissoesServidor'
import { nossasCategorias, validarProduto } from '@/lib/crm/produtos'
import { temChave, criarProdutoPos, ErroPos } from '@/lib/crm/faturacao'

export const dynamic = 'force-dynamic'

// GET -> produtos (?ativos=1 só os ativos, com as vezes que se venderam nos últimos 3 meses)
export async function GET(req: Request) {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  try {
    await ligarBD()
    const ativos = new URL(req.url).searchParams.get('ativos') === '1'
    const [produtos, vezes] = await Promise.all([
      Produto.find(ativos ? { ativo: true } : {}).sort({ categoria: 1, nome: 1 }).lean<any[]>(),
      ativos
        ? Booking.aggregate<{ _id: unknown; n: number }>([
            { $match: { createdAt: { $gte: new Date(Date.now() - 90 * 86_400_000) }, estado: { $ne: 'cancelled' } } },
            { $unwind: '$linhas' },
            { $group: { _id: '$linhas.produto', n: { $sum: 1 } } },
          ])
        : [],
    ])
    const n = new Map(vezes.map(v => [String(v._id), v.n]))
    return NextResponse.json(ativos ? produtos.map(p => ({ ...p, vendas: n.get(String(p._id)) ?? 0 })) : produtos)
  } catch (e) {
    console.error('Erro ao listar produtos:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// POST { ...produto, pos?: { categoriaId, controlarStock, stock } } -> com pos, cria-o primeiro no Cloudware
export async function POST(req: Request) {
  const { sessao, erro } = await exigirGestor(['bookings', 'crm'])
  if (erro) return erro
  const corpo = await req.json().catch(() => null)
  try {
    await ligarBD()
    const p = validarProduto(corpo, await nossasCategorias())
    if (!p) return NextResponse.json({ error: 'obrigatorio' }, { status: 400 })
    if (!eAdmin(sessao)) delete p.comissao // a comissão de cada produto só o admin muda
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
