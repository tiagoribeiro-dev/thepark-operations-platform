import { NextResponse } from 'next/server'
import Shift from '@/models/Shifts'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'

const DATA = /^\d{4}-\d{2}-\d{2}$/

// GET /api/admin/get-weekly-schedule?start=AAAA-MM-DD&end=AAAA-MM-DD -> turnos dessa semana (Criar Horários)
export async function GET(req: Request) {
  const { erro } = await exigirQuadrado('criarHorarios')
  if (erro) return erro

  const { searchParams } = new URL(req.url)
  const start = searchParams.get('start') ?? ''
  const end = searchParams.get('end') ?? ''
  if (!DATA.test(start) || !DATA.test(end)) {
    return NextResponse.json({ error: 'Datas inválidas' }, { status: 400 })
  }

  try {
    await ligarBD()
    const shifts = await Shift.find({ date: { $gte: start, $lte: end } })
    return NextResponse.json({ shifts })
  } catch (error) {
    console.error('Erro ao carregar horário:', error)
    return NextResponse.json({ error: 'Erro ao carregar o horário.' }, { status: 500 })
  }
}
