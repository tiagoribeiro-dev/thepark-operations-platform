// Emite no Cloudware a fatura-recibo de uma reserva ou, em conta-corrente, a fatura, as notas de crédito e os recibos. Só servidor.
// Serve o botão do Office e as reservas pagas no site (saem sozinhas).
import Booking from '@/models/crm/Booking'
import Produto from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { registarHistorico } from './historico'
import { formatoTalao } from './impressao'
import { docsDaConta, emConta, porAcertar, prepararNota, prepararRecibo, queSomam } from './contaCorrente'
import { sincronizarConta } from './sincronizarConta'
import { modo, produtosPos, metodosPos, caixaApi, caixaDaReserva, pagaNoSite, procurarFatura, emitir, prepararFatura, porFaturar, refFatura, documentosDaReserva, lerDocumento, estaAnulado, eur, ErroPos } from './faturacao'
import { eFatura, semEspacos } from './documentos'

type Pedido = { nif: string; nome: string; po?: string; ligacoes?: Record<string, unknown>; utilizador: { id: string; nome: string } }
type Doc = NonNullable<Awaited<ReturnType<typeof procurarFatura>>>

/** Produtos do Cloudware já ligados: id da linha -> id no Cloudware */
export async function ligacoesGuardadas(b: any): Promise<Record<string, number>> {
  const ps: any[] = await Produto.find({ _id: { $in: b.linhas.map((l: any) => l.produto).filter(Boolean) }, posId: { $exists: true } }).select('posId').lean()
  const mapa = new Map(ps.map(p => [String(p._id), p.posId as number]))
  return Object.fromEntries(b.linhas.flatMap((l: any) => (mapa.has(String(l.produto)) ? [[String(l._id), mapa.get(String(l.produto))!]] : [])))
}

/** Fatura o que ainda não foi faturado nesta reserva. Em conta-corrente saem os que faltarem: fatura, nota de crédito e recibo.
 *  falhou = saiu pelo menos um documento, mas não todos. */
export async function faturarReserva(id: string, p: Pedido): Promise<{ docs: Doc[]; modo: string; formato: string; falhou?: string } | { erro: string; status: number }> {
  const docs: Doc[] = []
  let formato = 'html'
  while (docs.length < 3) {
    const r = await emitirProximo(id, p, !docs.length)
    if (!r) break
    if ('erro' in r) return docs.length ? { docs, modo: modo(), formato, falhou: r.erro } : r
    docs.push(r.doc)
    formato = r.formato
    if (!r.haMais) break
  }
  return docs.length ? { docs, modo: modo(), formato } : { erro: 'Não há nada por faturar nesta reserva.', status: 400 }
}

/** O que o Cloudware diz que falta pagar em cada fatura da conta, se bater certo com o Office. */
async function dividaNaConta(b: any, m: string, porReceber: number): Promise<{ numero: string; centimos: number }[] | { erro: string }> {
  const centimos = (v: unknown) => Math.round(Number(v) * 100)
  const la = await Promise.all(docsDaConta(b, 'FT').map(f => lerDocumento(f.id, m)))
  const divida = la.map(d => ({ numero: d.number as string, centimos: centimos(d.debt?.unpaid) }))
  const falta = divida.reduce((s, d) => s + d.centimos, 0)
  const abatido = la.reduce((s, d) => s + centimos(d.amount_gross) - centimos(d.debt?.total), 0)
  const notas = docsDaConta(b, 'NC').reduce((s, f) => s + f.totalCentimos, 0)
  if (!la.some(estaAnulado) && Math.abs(abatido - notas) <= 2 && Math.abs(falta - Math.max(0, porReceber)) <= 2) return divida
  return { erro: `A conta desta reserva não bate certo com o Cloudware: lá faltam pagar ${eur(falta)} € e aqui ${eur(Math.max(0, porReceber))} €. Faça lá o acerto.` }
}

/** Emite um documento. null = não falta nenhum. Dois pedidos ao mesmo tempo não emitem dois. */
async function emitirProximo(id: string, p: Pedido, primeiro: boolean): Promise<{ doc: Doc; formato: string; haMais: boolean } | { erro: string; status: number } | null> {
  const m = modo()
  let preso = false
  let podeTerEmitido = false
  let anterior: any = null // a fatura que já lá estava
  const soltar = () => Booking.updateOne({ _id: id, 'fatura.estado': 'a_emitir' }, anterior ? { $set: { fatura: anterior }, $pull: { faturasAntigas: { id: anterior.id } } } : { $unset: { fatura: 1 } })

  try {
    await ligarBD()
    let antes: any = await Booking.findById(id).lean()
    if (!antes) return { erro: 'nao_encontrado', status: 404 }
    // Um recibo feito à mão no Cloudware entra primeiro, para não sair outro
    if (primeiro && docsDaConta(antes, 'FT', m).length && (await sincronizarConta(id))) antes = await Booking.findById(id).lean()
    const deConta = emConta(antes, m)
    const falta = deConta ? porAcertar(antes, m) : null
    if (falta?.erro) return { erro: falta.erro, status: 409 }
    if (falta && !(falta.fatura > 0 || falta.credito > 0 || falta.recibo > 0)) return null
    const porPagar = porFaturar(antes, m)
    const [produtos, metodos, caixa] = await Promise.all([produtosPos(), metodosPos(), deConta ? caixaApi() : caixaDaReserva(porPagar)])
    if (!caixa) return { erro: !deConta && pagaNoSite(porPagar) ? 'A caixa "Website/Booking" não está ligada no Cloudware.' : 'Falta criar no Cloudware uma caixa do tipo API para o balcão.', status: 409 }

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

    const conta = deConta ? porAcertar(b, m) : null
    const tipo = !conta ? 'FR' : conta.fatura > 0 ? 'FT' : conta.credito > 0 ? 'NC' : 'RG'
    const formato = await formatoTalao()
    const pedido = { numero: resto.numero, caixa: caixa.id, modo: m, formato, atendente: p.utilizador.id ? p.utilizador.nome : '' }
    const daFatura = { ligacoes, produtos, metodos, caixa: caixa.id, nif: p.nif, nome: p.nome, modo: m, formato, atendente: pedido.atendente }
    const nota = conta && tipo === 'NC' ? prepararNota(pedido, conta.creditos, b.tipo === 'sale' ? 0 : b.pessoas, b.estado === 'cancelled') : null
    // Se uma tentativa anterior ficou a meio, o documento pode já existir lá (os de teste podem repetir-se)
    let doc = await procurarFatura(resto.numero, tipo)
    if (!doc) {
      const preparar = async (): Promise<{ corpo: object } | { erro: string }> => {
        if (!conta) return prepararFatura({ ...daFatura, booking: resto })
        if (tipo === 'FT') {
          const minhas = docsDaConta(b, 'FT', m).map(f => semEspacos(f.numero))
          const aMao = b.pagamentos.filter((x: any) => x.fatura && eFatura(x.fatura) && !minhas.includes(semEspacos(x.fatura)))
          return prepararFatura({
            ...daFatura, conta: conta.valor,
            booking: { ...resto, linhas: conta.novas, pagamentos: minhas.length ? aMao : [...conta.vouchers, ...aMao], documentos: resto.documentos?.filter((n: string) => !minhas.includes(semEspacos(n))) },
          })
        }
        const divida = await dividaNaConta(b, m, conta.porReceber)
        return 'erro' in divida ? divida : nota ?? prepararRecibo(pedido, conta.semRecibo, divida, metodos)
      }
      const r = await preparar()
      if ('erro' in r) {
        await soltar()
        return { erro: r.erro, status: 400 }
      }
      podeTerEmitido = true
      doc = await emitir(r.corpo)
    }

    const totalCentimos = Math.round(Number(doc.amount_gross) * 100)
    // Um recibo que já lá estava de uma tentativa a meio: só os pagamentos que ele leva
    const comRecibo = conta && queSomam(conta.semRecibo, totalCentimos)
    const conteudo = !conta ? { linhas: resto.linhas.map(l => l._id), pagamentos: resto.pagamentos.map(x => x._id) }
      : tipo === 'FT' ? { linhas: conta.novas.map(l => l._id), itens: conta.novas.map((l, i) => ({ linha: l._id, fila: i + 1, posId: ligacoes[String(l._id)], quantidade: l.quantidade, precoCentimos: l.precoCentimos, centimos: conta.valor[String(l._id)] })) }
      : nota ? { itens: nota.itens } : { pagamentos: (comRecibo?.length ? comRecibo : conta.semRecibo).map(x => x._id) }
    await Booking.updateOne({ _id: b._id }, { $set: { fatura: { estado: 'emitida', modo: m, id: doc.id, numero: doc.number, totalCentimos, data: new Date(), utilizador: p.utilizador, ...conteudo } } })
    await Promise.all(novas.map(n => Produto.updateOne({ _id: n.produto }, { $set: { posId: n.posId } })))
    await registarHistorico('booking', id, 'alterado', p.utilizador, [{ campo: 'fatura', de: null, para: `${doc.number}${m === 'tests' ? ' (teste)' : ''}` }])
    return { doc, formato, haMais: deConta }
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
