import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import Produto from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { registarHistorico, quem } from '@/lib/crm/historico'
import { temChave, modo, produtosPos, metodosPos, caixaApi, pdfDocumento, procurarFatura, emitir, prepararFatura, ErroPos } from '@/lib/crm/faturacao'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Ctx = { params: { id: string } }
const falha = (error: string, status: number) => NextResponse.json({ error }, { status })

// Produtos do Cloudware já ligados: id da linha -> id no Cloudware
async function ligacoesGuardadas(b: any): Promise<Record<string, number>> {
  const ps: any[] = await Produto.find({ _id: { $in: b.linhas.map((l: any) => l.produto).filter(Boolean) }, posId: { $exists: true } }).select('posId').lean()
  const mapa = new Map(ps.map(p => [String(p._id), p.posId as number]))
  return Object.fromEntries(b.linhas.flatMap((l: any) => (mapa.has(String(l.produto)) ? [[String(l._id), mapa.get(String(l.produto))!]] : [])))
}

// GET -> o que é preciso para faturar; GET ?pdf=1 -> PDF da fatura emitida
export async function GET(req: Request, { params }: Ctx) {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return falha('nao_encontrado', 404)
  if (!temChave()) return falha('A faturação ainda não está ligada (falta a chave do Cloudware).', 503)
  try {
    await ligarBD()
    const b: any = await Booking.findById(params.id).lean()
    if (!b) return falha('nao_encontrado', 404)
    if (new URL(req.url).searchParams.get('pdf')) {
      if (b.fatura?.estado !== 'emitida') return falha('nao_encontrado', 404)
      const r = await pdfDocumento(b.fatura.id, b.fatura.modo)
      if (!r.ok || !r.headers.get('content-type')?.includes('pdf')) return falha('O Cloudware não devolveu o PDF.', 502)
      return new NextResponse(r.body, { headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'private, no-store' } })
    }
    const [produtos, caixa, ligacoes] = await Promise.all([produtosPos(), caixaApi(), ligacoesGuardadas(b)])
    return NextResponse.json({
      modo: modo(),
      temCaixa: !!caixa,
      ligacoes,
      produtos: produtos.map(p => ({ id: p.id, nome: p.title, preco: p.gross_price })).sort((x, y) => x.nome.localeCompare(y.nome, 'pt')),
    })
  } catch (e) {
    console.error('Erro na faturação:', e)
    return falha('Não foi possível falar com o Cloudware.', 502)
  }
}

// POST { nif, nome, ligacoes } -> emite a fatura-recibo
export async function POST(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return falha('nao_encontrado', 404)
  if (!temChave()) return falha('A faturação ainda não está ligada (falta a chave do Cloudware).', 503)
  const c = await req.json().catch(() => null)
  const nif = typeof c?.nif === 'string' ? c.nif.replace(/\s/g, '') : ''
  const nome = typeof c?.nome === 'string' ? c.nome.trim().slice(0, 200) : ''
  const m = modo()
  let preso = false
  let podeTerEmitido = false
  const soltar = () => Booking.updateOne({ _id: params.id, 'fatura.estado': 'a_emitir' }, { $unset: { fatura: 1 } })

  try {
    await ligarBD()
    const [produtos, metodos, caixa] = await Promise.all([produtosPos(), metodosPos(), caixaApi()])
    if (!caixa) return falha('Falta criar no Cloudware uma caixa do tipo API.', 409)

    // Marca primeiro: dois cliques ao mesmo tempo não emitem duas faturas. A partir daqui a reserva não muda.
    const b: any = await Booking.findOneAndUpdate(
      {
        _id: params.id,
        $or: [
          { fatura: { $exists: false } },
          { 'fatura.estado': 'emitida', 'fatura.modo': 'tests' },
          { 'fatura.estado': 'a_emitir', 'fatura.data': { $lt: new Date(Date.now() - 2 * 60_000) } },
        ],
      },
      { $set: { fatura: { estado: 'a_emitir', modo: m, data: new Date() } } },
      { new: true },
    ).lean()
    if (!b) return falha('Esta reserva já tem fatura, ou está a ser faturada agora. Se a última tentativa falhou, espere 2 minutos.', 409)
    preso = true

    const ligacoes = await ligacoesGuardadas(b)
    const novas: { produto: unknown; posId: number }[] = []
    for (const l of b.linhas) {
      const posId = Number(c?.ligacoes?.[String(l._id)])
      if (!produtos.some(p => p.id === posId)) continue
      if (l.produto && ligacoes[String(l._id)] !== posId) novas.push({ produto: l.produto, posId })
      ligacoes[String(l._id)] = posId
    }

    // Se uma tentativa anterior ficou a meio, a fatura pode já existir lá (as de teste podem repetir-se)
    let doc = await procurarFatura(b.numero)
    if (!doc) {
      const r = prepararFatura({ booking: b, ligacoes, produtos, metodos, caixa: caixa.id, nif, nome, modo: m })
      if ('erro' in r) {
        await soltar()
        return falha(r.erro, 400)
      }
      podeTerEmitido = true
      doc = await emitir(r.corpo)
    }

    const totalCentimos = Math.round(Number(doc.amount_gross) * 100)
    await Booking.updateOne({ _id: b._id }, { $set: { fatura: { estado: 'emitida', modo: m, id: doc.id, numero: doc.number, totalCentimos, data: new Date(), utilizador: quem(sessao) } } })
    await Promise.all(novas.map(n => Produto.updateOne({ _id: n.produto }, { $set: { posId: n.posId } })))
    await registarHistorico('booking', params.id, 'alterado', quem(sessao), [{ campo: 'fatura', de: null, para: `${doc.number}${m === 'tests' ? ' (teste)' : ''}` }])
    return NextResponse.json({ ok: true, numero: doc.number }, { status: 201 })
  } catch (e) {
    console.error('Erro ao faturar:', e)
    if (e instanceof ErroPos) {
      if (preso) await soltar()
      return falha(`O Cloudware recusou: ${e.message}`, 502)
    }
    // Sem resposta: não se sabe se saiu. Fica preso 2 minutos; a próxima tentativa procura-a antes de emitir.
    if (preso && !podeTerEmitido) await soltar().catch(() => {})
    return falha(podeTerEmitido ? 'O Cloudware não respondeu a tempo. Tente outra vez daqui a 2 minutos (não sai em duplicado).' : 'Não foi possível falar com o Cloudware.', 502)
  }
}
