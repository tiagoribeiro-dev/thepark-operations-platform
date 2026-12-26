import { NextResponse } from 'next/server'
import Booking from '@/models/crm/Booking'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { eGestor } from '@/lib/permissoes'
import { quem } from '@/lib/crm/historico'
import { arrumarCodigo } from '@/lib/crm/cartoes'
import { ErroCartao, pedirCartoes } from '@/lib/crm/cartoesSite'

export const dynamic = 'force-dynamic'

// Um código é dinheiro: os funcionários só veem o cartão de que sabem o código e só podem descontar. O resto é para admins e managers.
const ACOES = ['criar', 'saldo', 'prazo', 'bloquear', 'desbloquear', 'meses']
const falha = (error: string, status: number) => NextResponse.json({ error }, { status })

async function noSite(pedido: object) {
  try {
    const { meses, cartoes } = await pedirCartoes(pedido)
    // A venda que cada um tem no Office: a compra no site, ou a venda daqui que criou o código
    await ligarBD()
    const refs = cartoes.flatMap(c => (c.encomenda ? [`woo-${c.encomenda.id}-presente`] : []))
    const codigos = cartoes.filter(c => !c.encomenda).map(c => c.codigo)
    const vendas: any[] = cartoes.length ? await Booking.find({ $or: [{ referenciaExterna: { $in: refs } }, { 'cartoes.codigo': { $in: codigos } }] }).select('numero referenciaExterna cartoes.codigo').lean() : []
    for (const c of cartoes) {
      const v = vendas.find(x => (c.encomenda ? x.referenciaExterna === `woo-${c.encomenda.id}-presente` : x.cartoes?.some((y: any) => y.codigo === c.codigo)))
      if (v) c.venda = { id: String(v._id), numero: v.numero }
    }
    return NextResponse.json({ meses, cartoes })
  } catch (e) {
    if (e instanceof ErroCartao) return falha(e.motivo, e.status)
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
