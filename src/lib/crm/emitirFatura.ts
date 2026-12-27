// Emite no Cloudware a fatura-recibo de uma reserva. Só servidor.
// Serve o botão do Office e as reservas pagas no site (saem sozinhas).
import Booking from '@/models/crm/Booking'
import Produto from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { registarHistorico } from './historico'
import { formatoTalao } from './impressao'
import { modo, produtosPos, metodosPos, caixaDaReserva, pagaNoSite, procurarFatura, emitir, prepararFatura, porFaturar, sinalPorTaxa, pagamentosDaFatura, refFatura, documentosDaReserva, ErroPos } from './faturacao'

type Pedido = { nif: string; nome: string; po?: string; ligacoes?: Record<string, unknown>; utilizador: { id: string; nome: string } }
type Doc = NonNullable<Awaited<ReturnType<typeof procurarFatura>>>

/** Produtos do Cloudware já ligados: id da linha -> id no Cloudware */
export async function ligacoesGuardadas(b: any): Promise<Record<string, number>> {
  const ps: any[] = await Produto.find({ _id: { $in: b.linhas.map((l: any) => l.produto).filter(Boolean) }, posId: { $exists: true } }).select('posId').lean()
  const mapa = new Map(ps.map(p => [String(p._id), p.posId as number]))
  return Object.fromEntries(b.linhas.flatMap((l: any) => (mapa.has(String(l.produto)) ? [[String(l._id), mapa.get(String(l.produto))!]] : [])))
}

/** Fatura o que ainda não foi faturado nesta reserva. Dois pedidos ao mesmo tempo não emitem duas. */
export async function faturarReserva(id: string, p: Pedido): Promise<{ doc: Doc; modo: string; formato: string } | { erro: string; status: number }> {
  const m = modo()
  let preso = false
  let podeTerEmitido = false
  let anterior: any = null // a fatura que já lá estava
  const soltar = () => Booking.updateOne({ _id: id, 'fatura.estado': 'a_emitir' }, anterior ? { $set: { fatura: anterior }, $pull: { faturasAntigas: { id: anterior.id } } } : { $unset: { fatura: 1 } })

  try {
    await ligarBD()
    const antes: any = await Booking.findById(id).lean()
    if (!antes) return { erro: 'nao_encontrado', status: 404 }
    const porPagar = porFaturar(antes, m)
    const [produtos, metodos, caixa] = await Promise.all([produtosPos(), metodosPos(), caixaDaReserva(porPagar)])
    if (!caixa) return { erro: pagaNoSite(porPagar) ? 'A caixa "Website/Booking" não está ligada no Cloudware.' : 'Falta criar no Cloudware uma caixa do tipo API para o balcão.', status: 409 }

    // Marca primeiro: dois cliques ao mesmo tempo não emitem duas faturas. A partir daqui a reserva não muda.
    if (antes.fatura?.estado === 'emitida') anterior = antes.fatura
    const b: any = await Booking.findOneAndUpdate(
      {
        _id: id,
        ...(anterior
          ? { 'fatura.estado': 'emitida', 'fatura.id': anterior.id }
          : { $or: [{ fatura: { $exists: false } }, { 'fatura.estado': 'a_emitir', 'fatura.data': { $lt: new Date(Date.now() - 2 * 60_000) } }] }),
      },
      { $set: { fatura: { estado: 'a_emitir', modo: m, data: new Date() }, ...(p.po !== undefined ? { 'empresa.po': p.po } : {}) }, ...(anterior ? { $push: { faturasAntigas: anterior } } : {}) },
      { new: true },
    ).lean()
    if (!b) return { erro: 'Esta reserva está a ser faturada agora. Se a última tentativa falhou, espere 2 minutos.', status: 409 }
    preso = true

    // Só o que ainda não está noutra fatura
    const resto: ReturnType<typeof porFaturar> & { numero: string } = { ...porFaturar(b, m), numero: refFatura(b, m) }
    // Um orçamento ou uma pró-forma juntados à reserva podem já ter virado fatura no Cloudware (as anuladas não contam)
    if (b.documentos?.length) resto.documentos = (await documentosDaReserva({ pagamentos: [], documentos: b.documentos })).flatMap(d => [d, ...d.ligados]).filter(d => !d.anulado).map(d => d.numero)
    const ligacoes = await ligacoesGuardadas(b)
    const novas: { produto: unknown; posId: number }[] = []
    for (const l of b.linhas) {
      const posId = Number(p.ligacoes?.[String(l._id)])
      if (!produtos.some(x => x.id === posId)) continue
      if (l.produto && ligacoes[String(l._id)] !== posId) novas.push({ produto: l.produto, posId })
      ligacoes[String(l._id)] = posId
    }

    // Se uma tentativa anterior ficou a meio, a fatura pode já existir lá (as de teste podem repetir-se)
    let doc = await procurarFatura(resto.numero)
    if (doc) resto.pagamentos = pagamentosDaFatura(resto.pagamentos, Math.round(Number(doc.amount_gross) * 100))
    const formato = await formatoTalao()
    if (!doc) {
      const r = prepararFatura({ booking: resto, ligacoes, produtos, metodos, caixa: caixa.id, nif: p.nif, nome: p.nome, modo: m, formato, atendente: p.utilizador.id ? p.utilizador.nome : '' })
      if ('erro' in r) {
        await soltar()
        return { erro: r.erro, status: 400 }
      }
      podeTerEmitido = true
      doc = await emitir(r.corpo)
    }

    const totalCentimos = Math.round(Number(doc.amount_gross) * 100)
    const sinal = sinalPorTaxa(resto) // o sinal não fecha nenhuma linha: elas vão todas na última fatura, que o desconta
    await Booking.updateOne({ _id: b._id }, { $set: { fatura: { estado: 'emitida', modo: m, id: doc.id, numero: doc.number, totalCentimos, data: new Date(), utilizador: p.utilizador, ...(sinal ? { sinal } : {}), linhas: sinal ? [] : resto.linhas.map(l => l._id), pagamentos: resto.pagamentos.map(x => x._id) } } })
    await Promise.all(novas.map(n => Produto.updateOne({ _id: n.produto }, { $set: { posId: n.posId } })))
    await registarHistorico('booking', id, 'alterado', p.utilizador, [{ campo: sinal ? 'fatura do sinal' : 'fatura', de: null, para: `${doc.number}${m === 'tests' ? ' (teste)' : ''}` }])
    return { doc, modo: m, formato }
  } catch (e) {
    console.error('Erro ao faturar:', e)
    if (e instanceof ErroPos) {
      if (preso) await soltar()
      return { erro: `O Cloudware recusou: ${e.message}`, status: 502 }
    }
    // Sem resposta: não se sabe se saiu. Fica preso 2 minutos; a próxima tentativa procura-a antes de emitir.
    if (preso && !podeTerEmitido) await soltar().catch(() => {})
    return { erro: podeTerEmitido ? 'O Cloudware não respondeu a tempo. Tente outra vez daqui a 2 minutos (não sai em duplicado).' : 'Não foi possível falar com o Cloudware.', status: 502 }
  }
}
