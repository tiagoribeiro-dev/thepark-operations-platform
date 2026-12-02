import { NextResponse } from 'next/server'
import Shifts from '@/models/Shifts'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'

// GET /api/admin/shifts/<código> -> todos os turnos de um funcionário (Painel de Admin), mais recentes primeiro
export async function GET(_req: Request, { params }: { params: { employeeCode: string } }) {
  const { erro } = await exigirQuadrado('adminpanel')
  if (erro) return erro
  try {
    const code = String(params.employeeCode ?? '').slice(0, 10)
    await ligarBD()
    const shifts = await Shifts.find({ employeeCode: code }).sort({ date: -1 })
    return NextResponse.json({ shifts })
  } catch (error) {
    console.error('Erro ao buscar turnos:', error)
    return NextResponse.json({ shifts: [], error: 'Erro ao buscar turnos' }, { status: 500 })
  }
}
