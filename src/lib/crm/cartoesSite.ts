// Fala com o site sobre os cartões presente (os códigos e os saldos estão lá). Só servidor.
import Booking from '@/models/crm/Booking'
import Produto from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { registarHistorico } from './historico'
import { totais } from './precos'
import { cartoesPorCriar, lerCartao, prazoEm, type Cartao } from './cartoes'

const SITE = process.env.WORDPRESS_URL || 'https://thepark.pt'

/** Uma recusa com motivo (ver gc_erros nos textos) */
export class ErroCartao extends Error {
  constructor(public motivo: string, public status: number) { super(motivo) }
}

export async function pedirCartoes(pedido: object): Promise<{ meses: number; cartoes: Cartao[] }> {
  const r = await fetch(`${SITE}/?rest_route=/thepark/v1/cartoes`, {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(20_000),
    headers: { 'Content-Type': 'application/json', 'X-ThePark-Secret': process.env.WORDPRESS_WEBHOOK_SECRET ?? '' },
    body: JSON.stringify(pedido),
  })
  const j = await r.json()
  if (r.ok) return { meses: j.meses, cartoes: j.cartoes.map(lerCartao) }
  if ([400, 404, 409].includes(r.status) && typeof j?.error === 'string') throw new ErroCartao(j.error, r.status)
  throw new Error(`site ${r.status} ${j?.code ?? j?.error ?? ''}`)
}

/** Quais dos produtos destas linhas são cartões presente */
export async function produtosCartao(linhas: any[]): Promise<Set<string>> {
  const ids = linhas.filter(l => l.utilizador?.id && l.produto).map(l => l.produto)
  const ps = ids.length ? await Produto.find({ _id: { $in: ids }, categoria: 'gift_card' }).select('_id').lean<any[]>() : []
  return new Set(ps.map(p => String(p._id)))
}

/** Cria no site os códigos dos cartões vendidos nesta venda (ou reserva) que ainda não o têm. Só depois de tudo pago. */
export async function criarCartoes(id: string, autor: { id: string; nome: string }) {
  await ligarBD()
  // Um pedido de cada vez, para não haver dois códigos para o mesmo cartão
  const b: any = await Booking.findOneAndUpdate(
    { _id: id, estado: { $ne: 'cancelled' }, $or: [{ cartoesDesde: { $exists: false } }, { cartoesDesde: { $lt: new Date(Date.now() - 2 * 60_000) } }] },
    { $set: { cartoesDesde: new Date() } },
    { new: true },
  ).select('+cartoes').lean()
  if (!b) throw new ErroCartao('ocupado', 409)
  const feitos = [...(b.cartoes ?? [])]
  let semResposta = false // o site pode ter criado o cartão sem conseguir responder
  try {
    const porCriar = cartoesPorCriar(b, await produtosCartao(b.linhas))
    if (!porCriar.length) return feitos
    if (totais(b).emFalta > 0) throw new ErroCartao('por_pagar', 409)
    const { meses, cartoes } = await pedirCartoes({ acao: 'ver', codigo: '' })
    const validade = prazoEm(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' }), meses)
    // shortcut: um a um; mais de uns 40 cartões na mesma venda passam do minuto e é preciso carregar outra vez
    for (const x of porCriar) {
      const perdido = cartoes.find(c => c.ativo && !c.encomenda && c.valorCentimos === x.valorCentimos && !feitos.some(f => f.codigo === c.codigo) && c.movimentos.some(m => m.nota.endsWith(`: ${b.numero}`)))
      semResposta = !perdido
      const c = perdido ?? (await pedirCartoes({ acao: 'criar', valor: x.valorCentimos / 100, validade, nota: `Office, ${autor.nome}: ${b.numero}` })).cartoes[0]
      const novo = { ...x, codigo: c.codigo, validade: c.validade, data: new Date(), utilizador: autor }
      await Booking.updateOne({ _id: id }, { $push: { cartoes: novo } })
      semResposta = false
      feitos.push(novo)
      await registarHistorico('booking', id, 'alterado', autor, [{ campo: 'cartao', de: null, para: `${x.nome} (…${c.codigo.slice(-4)})` }])
    }
    return feitos
  } catch (e) {
    if (e instanceof ErroCartao) semResposta = false
    throw e
  } finally {
    // Sem resposta fica preso 2 minutos: dá tempo ao site para acabar, e a seguir encontra-se o cartão pela nota
    if (!semResposta) await Booking.updateOne({ _id: id }, { $unset: { cartoesDesde: 1 } })
  }
}
