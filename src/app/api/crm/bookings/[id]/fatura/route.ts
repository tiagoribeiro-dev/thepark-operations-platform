import { NextResponse } from 'next/server'
import { waitUntil } from '@vercel/functions'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { quem } from '@/lib/crm/historico'
import { porNaFila } from '@/lib/crm/impressao'
import { enviarDaConta } from '@/lib/crm/enviarDocumento'
import { faturarReserva, ligacoesGuardadas } from '@/lib/crm/emitirFatura'
import { temChave, modo, produtosPos, caixaDaReserva, pdfDocumento, faturas, porFaturar, documentoDaReserva, documentosDaReserva } from '@/lib/crm/faturacao'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Ctx = { params: { id: string } }
const falha = (error: string, status: number) => NextResponse.json({ error }, { status })

// GET -> o que é preciso para faturar; GET ?docs=1 -> faturas, recibos e notas de crédito; GET ?pdf=<id> -> PDF de um deles
export async function GET(req: Request, { params }: Ctx) {
  const { erro } = await exigirQuadrado('bookings')
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return falha('nao_encontrado', 404)
  if (!temChave()) return falha('A faturação ainda não está ligada (falta a chave do Cloudware).', 503)
  try {
    await ligarBD()
    const b: any = await Booking.findById(params.id).lean()
    if (!b) return falha('nao_encontrado', 404)
    const pdf = new URL(req.url).searchParams.get('pdf')
    if (new URL(req.url).searchParams.has('docs')) return NextResponse.json({ docs: await documentosDaReserva(b) })
    if (pdf) {
      const f = await documentoDaReserva(b, pdf)
      if (!f) return falha('nao_encontrado', 404)
      const r = await pdfDocumento(f.id, f.modo)
      if (!r.ok || !r.headers.get('content-type')?.includes('pdf')) return falha('O Cloudware não devolveu o PDF.', 502)
      return new NextResponse(r.body, { headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'private, no-store' } })
    }
    const [produtos, caixa, ligacoes] = await Promise.all([produtosPos(), caixaDaReserva(porFaturar(b)), ligacoesGuardadas(b)])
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

// POST { nif, nome, po, ligacoes, impressora } -> emite o que falta (a fatura-recibo ou, em conta-corrente, a fatura, a nota de crédito e o recibo) e imprime (impressora: o IP)
export async function POST(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado('bookings')
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return falha('nao_encontrado', 404)
  if (!temChave()) return falha('A faturação ainda não está ligada (falta a chave do Cloudware).', 503)
  const c = await req.json().catch(() => null)
  const nif = typeof c?.nif === 'string' ? c.nif.replace(/\s/g, '') : ''
  const nome = typeof c?.nome === 'string' ? c.nome.trim().slice(0, 200) : ''
  const r = await faturarReserva(params.id, { nif, nome, po: typeof c?.po === 'string' ? c.po.trim().slice(0, 50) : undefined, ligacoes: c?.ligacoes, utilizador: quem(sessao) })
  if ('erro' in r) return falha(r.erro, r.status)
  const { docs, modo: m, formato, falhou } = r
  waitUntil(enviarDaConta(params.id, docs, m, quem(sessao)).catch(e => console.error('Erro ao enviar os documentos:', e)))
  let impressora = true
  for (const doc of docs) impressora = (await porNaFila({ doc: doc.id, numero: doc.number, modo: m, ...(doc.output ? { formato, talao: doc.output } : {}) }, c?.impressora)) && impressora
  return NextResponse.json({ ok: true, numero: docs.map(d => d.number).join(' + '), falhou, impressora }, { status: 201 })
}

// PUT { doc, impressora } -> imprime outra vez uma fatura desta reserva
export async function PUT(req: Request, { params }: Ctx) {
  const { erro } = await exigirQuadrado('bookings')
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return falha('nao_encontrado', 404)
  const c = await req.json().catch(() => null)
  await ligarBD()
  const b: any = await Booking.findById(params.id).lean()
  const f = b && faturas(b, 'tests').find(x => x.id === c?.doc)
  if (!f) return falha('nao_encontrado', 404)
  return NextResponse.json({ impressora: await porNaFila({ doc: f.id, numero: f.numero, modo: f.modo }, c?.impressora) })
}
