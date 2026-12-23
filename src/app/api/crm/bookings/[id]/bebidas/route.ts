import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking, { type PACKS_BEBIDAS } from '@/models/crm/Booking'
import Produto from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { registarHistorico, quem } from '@/lib/crm/historico'
import { PRODUTOS_PACK } from '@/lib/crm/grupos'
import { packsDaReserva, servidas } from '@/lib/crm/packs'
import { mexerStock } from '@/lib/crm/faturacao'

export const dynamic = 'force-dynamic'

type Ctx = { params: { id: string } }
const NOME = { 'bar-aberto': 'Bar aberto', bebidas: 'Pack de bebidas' } as const
const falha = (error: string, status: number) => NextResponse.json({ error }, { status })

// POST { comecar: true, minutos? } -> começa o bar aberto agora, com a duração escolhida (sem ela, a do produto)
// POST { pausar: true } / { retomar: true } -> pára e continua a contagem (o tempo em pausa não conta)
// POST { parar: true } -> acaba o bar aberto antes do tempo (não se retoma)
// POST { reset: true } -> o tempo volta ao princípio, por começar (as bebidas registadas ficam)
// POST { pack: 'bar-aberto' | 'bebidas', itens: [{ produtoId, quantidade }] } -> bebidas servidas: ficam na reserva e saem do stock do Cloudware (sem fatura)
export async function POST(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const c = await req.json().catch(() => null)
  if (!mongoose.Types.ObjectId.isValid(params.id) || !c || typeof c !== 'object') return falha('invalido', 400)
  try {
    await ligarBD()
    const b: any = await Booking.findById(params.id).lean()
    if (!b) return falha('nao_encontrado', 404)
    if (['cancelled', 'no_show'].includes(b.estado)) return falha('cancelada', 409)
    const packs = await packsDaReserva(b)
    const eu = quem(sessao)

    if (c.comecar === true) {
      if (!packs.barAberto) return falha('sem_pack', 400)
      const m = Number(c.minutos)
      const minutos = Number.isInteger(m) && m >= 5 && m <= 720 ? m : packs.barAberto.minutos
      const r = await Booking.updateOne({ _id: params.id, barAbertoInicio: null }, { $set: { barAbertoInicio: new Date(), barAbertoMinutos: minutos } })
      if (r.modifiedCount) await registarHistorico('booking', params.id, 'alterado', eu, [{ campo: 'bar aberto', de: null, para: `começou (${minutos} min)` }])
      return NextResponse.json({ ok: true })
    }
    if (c.pausar === true) {
      const r = await Booking.updateOne({ _id: params.id, barAbertoInicio: { $ne: null }, barAbertoPausa: null, barAbertoFim: null }, { $set: { barAbertoPausa: new Date() } })
      if (r.modifiedCount) await registarHistorico('booking', params.id, 'alterado', eu, [{ campo: 'bar aberto', de: null, para: 'em pausa' }])
      return NextResponse.json({ ok: true })
    }
    if (c.retomar === true) {
      if (!b.barAbertoPausa) return NextResponse.json({ ok: true }) // já estava a contar (ex. dois cliques)
      const pausa = Math.max(0, Date.now() - new Date(b.barAbertoPausa).getTime())
      const r = await Booking.updateOne({ _id: params.id, barAbertoPausa: b.barAbertoPausa, barAbertoFim: null }, { $unset: { barAbertoPausa: 1 }, $inc: { barAbertoPausadoMs: pausa } })
      if (r.modifiedCount) await registarHistorico('booking', params.id, 'alterado', eu, [{ campo: 'bar aberto', de: 'em pausa', para: 'retomado' }])
      return NextResponse.json({ ok: true })
    }

    if (c.parar === true) {
      const r = await Booking.updateOne({ _id: params.id, barAbertoInicio: { $ne: null }, barAbertoFim: null }, { $set: { barAbertoFim: new Date() } })
      if (r.modifiedCount) await registarHistorico('booking', params.id, 'alterado', eu, [{ campo: 'bar aberto', de: null, para: 'terminado (STOP)' }])
      return NextResponse.json({ ok: true })
    }

    if (c.reset === true) {
      const r = await Booking.updateOne({ _id: params.id, barAbertoInicio: { $ne: null } }, { $unset: { barAbertoInicio: 1, barAbertoMinutos: 1, barAbertoPausa: 1, barAbertoPausadoMs: 1, barAbertoFim: 1 } })
      if (r.modifiedCount) await registarHistorico('booking', params.id, 'alterado', eu, [{ campo: 'bar aberto', de: null, para: 'reset ao tempo' }])
      return NextResponse.json({ ok: true })
    }

    const pack = c.pack as (typeof PACKS_BEBIDAS)[number]
    if (!(pack === 'bar-aberto' ? packs.barAberto : pack === 'bebidas' ? packs.bebidas : null)) return falha('sem_pack', 400)
    if (pack === 'bar-aberto' && !b.barAbertoInicio) return falha('nao_comecou', 409)
    const itens: any[] = Array.isArray(c.itens) ? c.itens : []
    const bom = (i: any) => mongoose.Types.ObjectId.isValid(i?.produtoId) && Number.isInteger(i.quantidade) && i.quantidade >= 1 && i.quantidade <= 100
    if (!itens.length || itens.length > 50 || !itens.every(bom)) return falha('invalido', 400)

    // Só bebidas (e não os próprios packs)
    const produtos = await Produto.find({ _id: { $in: itens.map(i => i.produtoId) }, ativo: true, categoria: 'drinks', codigo: { $nin: PRODUTOS_PACK } }).lean<any[]>()
    const novas = itens.map(i => {
      const p = produtos.find(x => String(x._id) === String(i.produtoId))
      return p && {
        _id: new mongoose.Types.ObjectId(), pack, produto: p._id, posId: p.posId, nome: p.nome as string, quantidade: i.quantidade as number,
        data: new Date(), stock: p.posId ? 'a_tirar' : 'nao_controla', utilizador: eu,
      }
    })
    if (novas.some(x => !x)) return falha('invalido', 400)
    const lista = novas as NonNullable<(typeof novas)[number]>[]
    const total = lista.reduce((s, x) => s + x.quantidade, 0)
    if (pack === 'bebidas' && servidas(b, pack) + total > packs.bebidas!.maximo) return falha('acima', 409)

    // Grava primeiro (o máximo conta com o que lá estava) e só depois mexe no stock
    const r = await Booking.updateOne({ _id: params.id, updatedAt: b.updatedAt }, { $push: { bebidasPacks: { $each: lista } } })
    if (!r.matchedCount) return falha('mudou', 409)
    await registarHistorico('booking', params.id, 'alterado', eu, [{ campo: NOME[pack].toLowerCase(), de: null, para: lista.map(x => `${x.quantidade}x ${x.nome}`).join(', ').slice(0, 500) }])

    const estado = await mexerStock(lista, 'remove', `${NOME[pack]} ${b.numero} (Office)`)
    for (const x of lista.filter(x => x.posId)) {
      await Booking.updateOne({ _id: params.id, 'bebidasPacks._id': x._id }, { $set: { 'bebidasPacks.$.stock': estado[x.posId] ?? 'falhou' } })
    }
    return NextResponse.json({ ok: true, falhou: lista.filter(x => x.posId && estado[x.posId] === 'falhou').reduce((s, x) => s + x.quantidade, 0) }, { status: 201 })
  } catch (e) {
    console.error('Erro nas bebidas do pack:', e)
    return falha('Erro', 500)
  }
}

// DELETE ?bebida=<id> -> anula uma bebida registada por engano; se tinha saído do stock, volta a entrar
export async function DELETE(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const bebida = new URL(req.url).searchParams.get('bebida') ?? ''
  if (!mongoose.Types.ObjectId.isValid(params.id) || !mongoose.Types.ObjectId.isValid(bebida)) return falha('invalido', 400)
  try {
    await ligarBD()
    const b: any = await Booking.findOne({ _id: params.id, 'bebidasPacks._id': bebida }).lean()
    const x = b?.bebidasPacks.find((y: any) => String(y._id) === bebida)
    if (!x) return falha('nao_encontrado', 404)
    const r = await Booking.updateOne({ _id: params.id }, { $pull: { bebidasPacks: { _id: bebida } } })
    if (!r.modifiedCount) return falha('nao_encontrado', 404) // já tinha sido anulada (ex. dois cliques)
    await registarHistorico('booking', params.id, 'alterado', quem(sessao), [{ campo: NOME[x.pack as keyof typeof NOME].toLowerCase(), de: `${x.quantidade}x ${x.nome}`, para: null }])
    if (x.stock !== 'saiu') return NextResponse.json({ ok: true })
    const estado = await mexerStock([x], 'add', `Anulado: ${NOME[x.pack as keyof typeof NOME]} ${b.numero} (Office)`)
    return NextResponse.json({ ok: true, falhou: estado[x.posId] === 'saiu' ? 0 : 1 })
  } catch (e) {
    console.error('Erro ao anular bebida do pack:', e)
    return falha('Erro', 500)
  }
}
