import { NextResponse } from 'next/server'
import Shift from '@/models/Shifts'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'

const DATA = /^\d{4}-\d{2}-\d{2}$/
const HORA = /^\d{2}:\d{2}$/
const MAX_TURNOS = 2000

const somarDias = (data: string, dias: number) => {
  const d = new Date(data + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

// POST /api/admin/save-schedule
// Corpo: { weekStart: "AAAA-MM-DD" (segunda-feira), shifts: [{ employeeCode, date, startTime, endTime, totalHours }] }
// Substitui TODOS os turnos dessa semana (segunda a domingo) pelos enviados.
export async function POST(req: Request) {
  const { erro } = await exigirQuadrado('criarHorarios')
  if (erro) return erro

  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Pedido inválido.' }, { status: 400 })
  }

  const weekStart = String(body?.weekStart ?? '')
  const shifts = body?.shifts
  if (!DATA.test(weekStart) || new Date(weekStart + 'T00:00:00Z').getUTCDay() !== 1) {
    return NextResponse.json({ success: false, message: 'Semana inválida.' }, { status: 400 })
  }
  if (!Array.isArray(shifts) || shifts.length > MAX_TURNOS) {
    return NextResponse.json({ success: false, message: 'Turnos inválidos.' }, { status: 400 })
  }
  const weekEnd = somarDias(weekStart, 6)

  // Só passam os campos conhecidos, e só datas desta semana
  const limpos = []
  for (const s of shifts) {
    const employeeCode = typeof s?.employeeCode === 'string' ? s.employeeCode.trim().slice(0, 10) : ''
    const totalHours = Number(s?.totalHours)
    if (
      !employeeCode ||
      !DATA.test(s?.date) || s.date < weekStart || s.date > weekEnd ||
      !HORA.test(s?.startTime) || !HORA.test(s?.endTime) ||
      !Number.isFinite(totalHours) || totalHours <= 0 || totalHours > 24
    ) {
      return NextResponse.json({ success: false, message: 'Há turnos com dados inválidos.' }, { status: 400 })
    }
    limpos.push({ employeeCode, date: s.date, startTime: s.startTime, endTime: s.endTime, totalHours })
  }

  try {
    await ligarBD()
    // Apaga a semana inteira e volta a escrever: quem foi tirado do horário sai da base de dados
    await Shift.deleteMany({ date: { $gte: weekStart, $lte: weekEnd } })
    if (limpos.length) await Shift.insertMany(limpos)
    return NextResponse.json({ success: true, message: 'Horário oficial guardado com sucesso!' })
  } catch (error) {
    console.error('Erro ao guardar horário:', error)
    return NextResponse.json({ success: false, message: 'Erro ao guardar o horário.' }, { status: 500 })
  }
}
