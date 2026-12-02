import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Shifts from '@/models/Shifts'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'

const HORA = /^(?:[01]\d|2[0-3]):[0-5]\d$/

// --- EDITAR TURNO (PUT) --- Painel de Admin
export async function PUT(req: Request) {
  const { erro } = await exigirQuadrado('adminpanel')
  if (erro) return erro
  try {
    const { id, startTime, endTime } = await req.json()

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'ID inválido ou não fornecido.' }, { status: 400 })
    }
    if (!HORA.test(startTime) || !HORA.test(endTime)) {
      return NextResponse.json({ error: 'Horas inválidas.' }, { status: 400 })
    }

    const [startH, startM] = startTime.split(':').map(Number)
    const [endH, endM] = endTime.split(':').map(Number)
    let totalMinutes = endH * 60 + endM - (startH * 60 + startM)
    if (totalMinutes < 0) totalMinutes += 24 * 60
    const totalHours = Number((totalMinutes / 60).toFixed(2))

    await ligarBD()
    const updatedShift = await Shifts.findByIdAndUpdate(id, { startTime, endTime, totalHours }, { new: true })
    if (!updatedShift) {
      return NextResponse.json({ error: 'Turno não encontrado na base de dados.' }, { status: 404 })
    }
    return NextResponse.json({ success: true, shift: updatedShift })
  } catch (error) {
    console.error('Erro ao editar turno:', error)
    return NextResponse.json({ error: 'Erro interno do servidor.' }, { status: 500 })
  }
}

// --- APAGAR TURNO OU TURNOS (DELETE) --- Painel de Admin
// ?id=<id> apaga um, ?ids=<id1,id2,...> apaga vários
export async function DELETE(req: Request) {
  const { erro } = await exigirQuadrado('adminpanel')
  if (erro) return erro
  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')
    const ids = searchParams.get('ids')

    await ligarBD()

    if (ids) {
      const idList = ids.split(',').filter(i => mongoose.Types.ObjectId.isValid(i))
      if (idList.length === 0) {
        return NextResponse.json({ error: 'Nenhum ID válido fornecido.' }, { status: 400 })
      }
      const result = await Shifts.deleteMany({ _id: { $in: idList } })
      return NextResponse.json({ success: true, count: result.deletedCount })
    }

    if (id) {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return NextResponse.json({ error: 'ID inválido.' }, { status: 400 })
      }
      const result = await Shifts.findByIdAndDelete(id)
      if (!result) return NextResponse.json({ error: 'Turno não encontrado.' }, { status: 404 })
      return NextResponse.json({ success: true })
    }

    return NextResponse.json({ error: 'Nenhum ID fornecido.' }, { status: 400 })
  } catch (error) {
    console.error('Erro ao apagar turno:', error)
    return NextResponse.json({ error: 'Erro interno.' }, { status: 500 })
  }
}
