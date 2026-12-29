import { NextResponse } from 'next/server'
import Booking from '@/models/crm/Booking'
import '@/models/crm/Cliente' // regista o modelo para o populate('cliente')
import Voucher from '@/models/crm/Voucher'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { eGestor } from '@/lib/permissoes'
import { quem } from '@/lib/crm/historico'
import { configEmail, enderecos } from '@/lib/crm/email'
import { diaLisboa } from '@/lib/crm/estatisticas'
import { arrumarVoucher, estadoVoucher } from '@/lib/crm/regras'
import { cancelarVoucher, enviarVoucher, textoVoucher } from '@/lib/crm/vouchers'

export const dynamic = 'force-dynamic'
const falha = (error: string, status: number) => NextResponse.json({ error }, { status })

// Como nos cartões presente, um código é dinheiro: os funcionários só veem o voucher de que sabem o código.
// GET -> todos (gestores); ?codigo=X -> só esse
export async function GET(req: Request) {
  const { sessao, erro } = await exigirQuadrado('bookings')
  if (erro) return erro
  const pedido = new URL(req.url).searchParams.get('codigo')
  if (pedido === null && !eGestor(sessao.user.role)) return falha('forbidden', 403)
  try {
    await ligarBD()
    // shortcut: os 1000 mais recentes; pôr páginas se algum dia passarem disso
    const l: any[] = await Voucher.find(pedido === null ? {} : { codigo: arrumarVoucher(pedido) }).sort({ createdAt: -1 }).limit(1000).lean()
    const bs: any[] = await Booking.find({ _id: { $in: l.map(v => v.reserva) } }).select('nomeCliente emailCliente telefoneCliente cliente').populate('cliente', 'idioma').lean()
    const de = new Map(bs.map(b => [String(b._id), b]))
    const hoje = diaLisboa(new Date())
    return NextResponse.json({
      vouchers: l.map(v => {
        const b = de.get(String(v.reserva))
        return { ...v, _id: String(v._id), reserva: String(v.reserva), estado: estadoVoucher(v, hoje), cliente: b?.nomeCliente ?? '', email: b?.emailCliente ?? '', telefone: b?.telefoneCliente ?? '', texto: textoVoucher(v, b?.nomeCliente ?? '', b?.cliente?.idioma ?? 'pt') }
      }),
    })
  } catch (e) {
    console.error('Erro ao ler vouchers:', e)
    return falha('Erro', 500)
  }
}

// POST { acao: 'enviar', codigo, para } -> manda o voucher por email; { acao: 'cancelar', codigo, motivo } -> só gestores, e só se nunca foi usado
export async function POST(req: Request) {
  const { sessao, erro } = await exigirQuadrado('bookings')
  if (erro) return erro
  const c = await req.json().catch(() => null)
  const codigo = arrumarVoucher(String(c?.codigo ?? ''))
  if (!codigo) return falha('voucher_nao_existe', 404)
  try {
    await ligarBD()
    if (c.acao === 'cancelar') {
      if (!eGestor(sessao.user.role)) return falha('forbidden', 403)
      const r = await cancelarVoucher(codigo, typeof c.motivo === 'string' ? c.motivo.trim().slice(0, 300) : '', quem(sessao))
      return 'erro' in r ? falha(r.erro, 409) : NextResponse.json(r)
    }
    if (c.acao !== 'enviar') return falha('invalido', 400)
    const para = enderecos(c.para)
    if (!para?.length) return falha('email', 400)
    if (!configEmail()) return falha('sem_email', 503)
    const v: any = await Voucher.findOne({ codigo }).lean()
    if (!v) return falha('voucher_nao_existe', 404)
    const estado = estadoVoucher(v, diaLisboa(new Date()))
    if (estado !== 'ativo' && estado !== 'parcial') return falha(`voucher_${estado}`, 409)
    await enviarVoucher(v, para.join(', '), quem(sessao))
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro no voucher:', e)
    return falha('Erro', 502)
  }
}
