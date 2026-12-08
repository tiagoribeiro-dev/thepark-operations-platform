import { NextResponse } from 'next/server'
import Booking from '@/models/crm/Booking'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { eGestor } from '@/lib/permissoes'
import { quem } from '@/lib/crm/historico'
import { arrumarCodigo, lerCartao, type Cartao } from '@/lib/crm/cartoes'

export const dynamic = 'force-dynamic'

// Um código é dinheiro: os funcionários só veem o cartão de que sabem o código e só podem descontar. O resto é para admins e managers.
const SITE = process.env.WORDPRESS_URL || 'https://thepark.pt'
const ACOES = ['criar', 'saldo', 'prazo', 'bloquear', 'desbloquear', 'meses']
const falha = (error: string, status: number) => NextResponse.json({ error }, { status })

async function noSite(pedido: object) {
  try {
    const r = await fetch(`${SITE}/?rest_route=/thepark/v1/cartoes`, {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(20_000),
      headers: { 'Content-Type': 'application/json', 'X-ThePark-Secret': process.env.WORDPRESS_WEBHOOK_SECRET ?? '' },
      body: JSON.stringify(pedido),
    })
    const j = await r.json()
    if (!r.ok) {
      if ([400, 404, 409].includes(r.status) && typeof j?.error === 'string') return falha(j.error, r.status)
      throw new Error(`site ${r.status} ${j?.code ?? j?.error ?? ''}`)
    }
    const cartoes: Cartao[] = j.cartoes.map(lerCartao)
    // A venda que cada um tem no Office
    await ligarBD()
    const refs = cartoes.flatMap(c => (c.encomenda ? [`woo-${c.encomenda.id}-presente`] : []))
    const vendas: any[] = refs.length ? await Booking.find({ referenciaExterna: { $in: refs } }).select('numero referenciaExterna').lean() : []
    for (const c of cartoes) {
      const v = vendas.find(x => c.encomenda && x.referenciaExterna === `woo-${c.encomenda.id}-presente`)
      if (v) c.venda = { id: String(v._id), numero: v.numero }
    }
    return NextResponse.json({ meses: j.meses, cartoes })
  } catch (e) {
    console.error('Erro nos cartões presente:', e)
    return falha('site', 502)
  }
}

// GET -> todos; ?codigo=X -> só esse
export async function GET(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const codigo = arrumarCodigo(new URL(req.url).searchParams.get('codigo'))
  if (!codigo && !eGestor(sessao.user.role)) return falha('forbidden', 403)
  return noSite({ acao: 'ver', codigo })
}

// POST { acao, codigo, valorCentimos, validade, meses, nota }; em 'saldo' o valor é negativo para descontar
export async function POST(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const b = await req.json().catch(() => null)
  const codigo = arrumarCodigo(b?.codigo)
  const valor = Math.round(Number(b?.valorCentimos ?? 0))
  if (!ACOES.includes(b?.acao) || !Number.isFinite(valor) || (!codigo && !['criar', 'meses'].includes(b.acao))) return falha('invalido', 400)
  if (!eGestor(sessao.user.role) && !(b.acao === 'saldo' && valor < 0)) return falha('forbidden', 403)
  const nota = typeof b.nota === 'string' ? b.nota.trim().slice(0, 200) : ''
  return noSite({
    acao: b.acao, codigo, valor: valor / 100, meses: Math.round(Number(b.meses)) || 0,
    validade: typeof b.validade === 'string' ? b.validade : '',
    nota: [`Office, ${quem(sessao).nome}`, nota].filter(Boolean).join(': '),
  })
}
