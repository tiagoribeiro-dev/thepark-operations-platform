import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import Produto from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { proximoNumero } from '@/lib/crm/numeracao'
import { registarHistorico, quem } from '@/lib/crm/historico'
import { totais } from '@/lib/crm/bookings'

export const dynamic = 'force-dynamic'

const METODOS = ['cash', 'card', 'mbway']

// POST { itens: [{ produtoId, quantidade }], metodo, descontoCentimos } -> venda ao balcão, já paga.
// Fica guardada como Booking do tipo "sale" (sem cliente, sem campos ocupados), para usar a mesma fatura.
export async function POST(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const b = await req.json().catch(() => null)
  const itens = b?.itens
  const desconto = Math.round(Number(b?.descontoCentimos ?? 0))
  if (
    !Array.isArray(itens) || !itens.length || itens.length > 100 || !METODOS.includes(b.metodo) || !(desconto >= 0) ||
    !itens.every(i => mongoose.Types.ObjectId.isValid(i?.produtoId) && Number.isInteger(i.quantidade) && i.quantidade >= 1 && i.quantidade <= 1000)
  ) {
    return NextResponse.json({ error: 'invalido' }, { status: 400 })
  }
  try {
    await ligarBD()
    const produtos: any[] = await Produto.find({ _id: { $in: itens.map(i => i.produtoId) }, ativo: true }).lean()
    const linhas = []
    for (const i of itens) {
      const p = produtos.find(x => String(x._id) === String(i.produtoId))
      if (!p) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
      linhas.push({ produto: p._id, nome: p.nome, quantidade: i.quantidade, precoCentimos: p.precoCentimos, taxaIva: p.taxaIva })
    }
    const { bruto } = totais({ linhas, descontoCentimos: desconto })
    if (bruto <= 0) return NextResponse.json({ error: 'invalido' }, { status: 400 })

    const autor = quem(sessao)
    const agora = new Date()
    const lisboa = agora.toLocaleString('sv-SE', { timeZone: 'Europe/Lisbon' }) // "2026-12-06 17:45:00"
    const venda = await Booking.create({
      numero: await proximoNumero('VND', 6),
      estado: 'completed',
      tipo: 'sale',
      origem: 'walk_in',
      data: lisboa.slice(0, 10),
      hora: lisboa.slice(11, 16),
      nomeCliente: 'Consumidor Final',
      descricao: linhas.map(l => `${l.quantidade}x ${l.nome}`).join(', ').slice(0, 500),
      linhas,
      descontoCentimos: desconto,
      pagamentos: [{ valorCentimos: bruto, metodo: b.metodo, data: agora, utilizador: autor }],
      responsavel: autor,
      criadoPor: autor,
    })
    await registarHistorico('booking', String(venda._id), 'criado', autor)
    return NextResponse.json({ _id: String(venda._id), numero: venda.numero, total: bruto }, { status: 201 })
  } catch (e) {
    console.error('Erro ao registar venda:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
