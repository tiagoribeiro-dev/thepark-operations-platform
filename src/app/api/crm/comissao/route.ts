import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import Comissao from '@/models/crm/Comissao'
import Produto from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { getEmployeeById } from '@/lib/employeeService'
import { quem } from '@/lib/crm/historico'
import { comissao } from '@/lib/crm/precos'
import { CATEGORIAS_BAR, diaLisboa, vendasPagas } from '@/lib/crm/comissoes'

export const dynamic = 'force-dynamic'

// GET ?mes=AAAA-MM -> a comissão de quem pergunta (nunca a dos outros) e cada venda que conta; sem mes é o atual.
// GET ?todas=1 -> percentagens de toda a gente (só admin), para a página onde se definem.
export async function GET(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const p = new URL(req.url).searchParams
  try {
    await ligarBD()
    if (p.get('todas') === '1') {
      if (!eAdmin(sessao)) return NextResponse.json({ error: 'admin' }, { status: 403 })
      const todas: any[] = await Comissao.find().lean()
      return NextResponse.json(Object.fromEntries(todas.map(c => [c._id, c.escaloes])))
    }
    const eu = quem(sessao).id
    const pedido = p.get('mes') ?? ''
    const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(pedido) ? pedido : diaLisboa(new Date()).slice(0, 7)
    const [minha, bookings, doBar]: any[] = await Promise.all([
      Comissao.findById(eu).lean(),
      // Conta quando o cliente paga, por isso procura-se pelos pagamentos (desde o dia anterior, por causa do fuso horário)
      Booking.find({ $or: [{ 'responsavel.id': eu }, { 'linhas.utilizador.id': eu }], 'pagamentos.data': { $gte: new Date(Date.parse(`${mes}-01`) - 86_400_000) } })
        .select('numero nomeCliente tipo responsavel linhas descontoCentimos pagamentos').lean(),
      Produto.find({ categoria: { $in: CATEGORIAS_BAR } }).select('_id').lean(),
    ])
    const bar = new Set(doBar.map((x: any) => String(x._id)))
    const itens = vendasPagas(eu, bookings, mes, produto => bar.has(String(produto)))
    const escaloes = minha?.escaloes ?? []
    const base = itens.reduce((s, x) => s + x.base, 0)
    return NextResponse.json({ mes, base, ...comissao(base, escaloes), escaloes, itens })
  } catch (e) {
    console.error('Erro na comissão:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// PUT { id, escaloes: [{ de, percentagem }] } -> percentagens de um trabalhador (só admin); lista vazia = sem comissão
export async function PUT(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'admin' }, { status: 403 })
  const b = await req.json().catch(() => null)
  if (!mongoose.Types.ObjectId.isValid(b?.id) || !Array.isArray(b.escaloes) || b.escaloes.length > 20) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  const escaloes = b.escaloes.map((e: any) => ({ de: Math.round(Number(e?.de)), percentagem: Number(e?.percentagem) }))
  if (escaloes.some((e: any) => !(e.de >= 0 && e.percentagem > 0 && e.percentagem <= 100))) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  try {
    if (!(await getEmployeeById(b.id))) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    await ligarBD()
    escaloes.sort((x: any, y: any) => x.de - y.de)
    await Comissao.updateOne({ _id: b.id }, { $set: { escaloes, alteradoPor: quem(sessao) } }, { upsert: true })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao gravar comissão:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
