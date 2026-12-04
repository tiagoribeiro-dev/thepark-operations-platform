import { NextResponse } from 'next/server'
import HorasLivro from '@/models/HorasLivro'
import { ligarBD, exigirAdmin, semCache } from '@/lib/horas/servidor'

export const dynamic = 'force-dynamic'

// DELETE /api/horas/livro?month=2026-10&employeeId=13 -> apaga um livro importado por engano
export async function DELETE(req: Request) {
  const { erro } = await exigirAdmin()
  if (erro) return erro

  const { searchParams } = new URL(req.url)
  const month = searchParams.get('month') ?? ''
  const employeeId = Number(searchParams.get('employeeId'))
  if (!/^\d{4}-\d{2}$/.test(month) || !Number.isSafeInteger(employeeId)) {
    return NextResponse.json({ error: 'Pedido inválido.', code: 'bad_request' }, { status: 400 })
  }
  try {
    await ligarBD()
    await HorasLivro.deleteOne({ month, employeeId })
    return NextResponse.json({ ok: true }, { headers: semCache })
  } catch (e) {
    console.error('Erro ao apagar livro de ponto:', e)
    return NextResponse.json({ error: 'Não foi possível apagar.', code: 'delete_failed' }, { status: 500 })
  }
}
