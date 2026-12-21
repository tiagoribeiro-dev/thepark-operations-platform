import { NextResponse } from 'next/server'
import OpcoesCodigos from '@/models/crm/OpcoesCodigos'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { quem } from '@/lib/crm/historico'
import { opcoesCodigos } from '@/lib/crm/codigos'

export const dynamic = 'force-dynamic'

// GET -> os interruptores dos códigos (todos veem)
export async function GET() {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  await ligarBD()
  return NextResponse.json(await opcoesCodigos())
}

// PUT { site?, lembrete?, lembretePercentagem?, lembreteDias? } -> muda só o que vier (só admin)
export async function PUT(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'admin' }, { status: 403 })
  const b = await req.json().catch(() => null)
  const $set: Record<string, unknown> = { alteradoPor: quem(sessao) }
  for (const k of ['site', 'lembrete'] as const) if (typeof b?.[k] === 'boolean') $set[k] = b[k]
  const pct = Number(b?.lembretePercentagem), dias = Number(b?.lembreteDias)
  if (b?.lembretePercentagem !== undefined) {
    if (!Number.isInteger(pct) || pct < 1 || pct > 50) return NextResponse.json({ error: 'invalido' }, { status: 400 })
    $set.lembretePercentagem = pct
  }
  if (b?.lembreteDias !== undefined) {
    if (!Number.isInteger(dias) || dias < 1 || dias > 60) return NextResponse.json({ error: 'invalido' }, { status: 400 })
    $set.lembreteDias = dias
  }
  await ligarBD()
  const o = await OpcoesCodigos.findOneAndUpdate({ _id: 'codigos' }, { $set }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean()
  return NextResponse.json(o)
}
