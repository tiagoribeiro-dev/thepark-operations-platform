import { NextResponse } from 'next/server'
import HorasLivroNome from '@/models/HorasLivroNome'
import { ligarBD, exigirAdmin, semCache } from '@/lib/horas/servidor'
import { normalizarNome, estaExcluido } from '@/lib/horas/regras'

export const dynamic = 'force-dynamic'

// POST { nome, employeeId } -> liga o nome de um login ao funcionário do relógio (fica guardado para sempre)
export async function POST(req: Request) {
  const { erro } = await exigirAdmin()
  if (erro) return erro
  const b = await req.json().catch(() => null)
  const nome = typeof b?.nome === 'string' ? normalizarNome(b.nome).slice(0, 150) : ''
  const employeeId = Number(b?.employeeId)
  if (!nome || !Number.isSafeInteger(employeeId) || employeeId < 0 || estaExcluido(employeeId)) {
    return NextResponse.json({ error: 'Pedido inválido.', code: 'bad_request' }, { status: 400 })
  }
  await ligarBD()
  await HorasLivroNome.updateOne({ nome }, { $set: { nome, employeeId } }, { upsert: true })
  return NextResponse.json({ ok: true }, { headers: semCache })
}
