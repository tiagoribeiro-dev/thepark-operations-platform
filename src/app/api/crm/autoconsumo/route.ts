import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Autoconsumo from '@/models/crm/Autoconsumo'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { linhasDosItens } from '@/lib/crm/linhas'
import { quem } from '@/lib/crm/historico'
import { getEmployeeById } from '@/lib/employeeService'

export const dynamic = 'force-dynamic'

const DATA = /^\d{4}-\d{2}-\d{2}$/

// GET ?de=&ate= -> o que os trabalhadores consumiram nesses dias
export async function GET(req: Request) {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const p = new URL(req.url).searchParams
  const de = p.get('de') ?? '', ate = p.get('ate') ?? ''
  if (!DATA.test(de) || !DATA.test(ate)) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  await ligarBD()
  return NextResponse.json(await Autoconsumo.find({ data: { $gte: de, $lte: ate } }).sort({ data: -1, hora: -1 }).limit(1000).lean())
}

// POST { itens: [{ produtoId, quantidade }], quemId } -> regista (grátis, sem limite)
export async function POST(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const b = await req.json().catch(() => null)
  if (!mongoose.Types.ObjectId.isValid(b?.quemId)) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  try {
    await ligarBD()
    const [pessoa, linhas] = await Promise.all([getEmployeeById(b.quemId), linhasDosItens(b.itens, quem(sessao))])
    if (!pessoa || !linhas?.length) return NextResponse.json({ error: 'invalido' }, { status: 400 })
    const lisboa = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Lisbon' })
    await Autoconsumo.create({
      quem: { id: b.quemId, nome: pessoa.name },
      linhas: linhas.map(l => ({ produto: l.produto, nome: l.nome, quantidade: l.quantidade, precoCentimos: l.precoCentimos })),
      data: lisboa.slice(0, 10), hora: lisboa.slice(11, 16), registadoPor: quem(sessao),
    })
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (e) {
    console.error('Erro no autoconsumo:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
