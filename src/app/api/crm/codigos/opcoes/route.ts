import { NextResponse } from 'next/server'
import CodigoPromo from '@/models/crm/CodigoPromo'
import Voucher from '@/models/crm/Voucher'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { quem } from '@/lib/crm/historico'
import { opcoesCodigos } from '@/lib/crm/codigos'

export const dynamic = 'force-dynamic'

// GET -> os interruptores dos códigos (todos veem)
export async function GET() {
  const { erro } = await exigirQuadrado('bookings')
  if (erro) return erro
  await ligarBD()
  return NextResponse.json(await opcoesCodigos())
}

// PUT { site?, lembrete?, lembretePercentagem?, lembreteDias?, inquerito?, inqueritoCodigo?, inqueritoDias?, vouchers? } -> muda só o que vier (só admin)
export async function PUT(req: Request) {
  const { sessao, erro } = await exigirQuadrado('bookings')
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'admin' }, { status: 403 })
  const b = await req.json().catch(() => null)
  const $set: Record<string, unknown> = { alteradoPor: quem(sessao) }
  for (const k of ['site', 'lembrete', 'inquerito', 'vouchers'] as const) if (typeof b?.[k] === 'boolean') $set[k] = b[k]
  const pct = Number(b?.lembretePercentagem), dias = Number(b?.lembreteDias)
  if (b?.lembretePercentagem !== undefined) {
    if (!Number.isInteger(pct) || pct < 1 || pct > 50) return NextResponse.json({ error: 'invalido' }, { status: 400 })
    $set.lembretePercentagem = pct
  }
  if (b?.lembreteDias !== undefined) {
    if (!Number.isInteger(dias) || dias < 1 || dias > 60) return NextResponse.json({ error: 'invalido' }, { status: 400 })
    $set.lembreteDias = dias
  }
  if (b?.inqueritoDias !== undefined) {
    const n = Number(b.inqueritoDias)
    if (!Number.isInteger(n) || n < 1 || n > 365) return NextResponse.json({ error: 'invalido' }, { status: 400 })
    $set.inqueritoDias = n
  }
  await ligarBD()
  // As regras novas valem para as reservas criadas a partir de agora. Ligar outra vez não muda a data se já saiu algum voucher
  if (b?.vouchers === true && !(await opcoesCodigos()).vouchers && !(await Voucher.exists({}))) $set.vouchersDesde = new Date()
  // O código de agradecimento tem de existir (vazio = sem código)
  if (b?.inqueritoCodigo !== undefined) {
    const codigo = String(b.inqueritoCodigo ?? '').trim().toUpperCase().slice(0, 30)
    if (codigo && !(await CodigoPromo.exists({ codigo }))) return NextResponse.json({ error: 'codigo' }, { status: 400 })
    $set.inqueritoCodigo = codigo
  }
  return NextResponse.json(await opcoesCodigos($set))
}
