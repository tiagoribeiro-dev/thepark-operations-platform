// app/api/employees/unavailable/route.ts
// A "Minha Disponibilidade" de quem tem sessão: cada pessoa só lê e grava a sua.
import { NextRequest, NextResponse } from 'next/server'
import { ObjectId } from 'mongodb'
import clientPromise from '@/lib/mongodb'
import { exigirSessao } from '@/lib/permissoesServidor'

export const dynamic = 'force-dynamic'

const DATA = /^\d{4}-\d{2}-\d{2}$/
const HORA = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const MAX_SLOTS = 1000

const colecao = async () => (await clientPromise).db('horaios').collection('employees')

/** Só passam os campos conhecidos de cada indisponibilidade. */
function limparSlots(lista: unknown) {
  if (!Array.isArray(lista) || lista.length > MAX_SLOTS) return null
  const limpos = []
  for (const s of lista as any[]) {
    if (!s || !DATA.test(s.date)) return null
    const allDay = s.allDay === true
    if (!allDay && (!HORA.test(s.startTime) || !HORA.test(s.endTime))) return null
    limpos.push({
      date: s.date,
      startTime: HORA.test(s.startTime) ? s.startTime : '',
      endTime: HORA.test(s.endTime) ? s.endTime : '',
      type: 'unavailable' as const,
      allDay,
    })
  }
  return limpos
}

export async function GET() {
  const { sessao, erro } = await exigirSessao()
  if (erro) return erro
  if (!ObjectId.isValid(sessao.user.id)) return NextResponse.json({ unavailable: [] })
  try {
    const employee = await (await colecao()).findOne(
      { _id: new ObjectId(sessao.user.id) },
      { projection: { 'unavailable.specificDates': 1 } },
    )
    return NextResponse.json({ unavailable: employee?.unavailable?.specificDates || [] })
  } catch (error) {
    console.error('Erro no GET /api/employees/unavailable:', error)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  const { sessao, erro } = await exigirSessao()
  if (erro) return erro

  const body = await request.json().catch(() => null)
  const specificDates = limparSlots(body?.specificDates)
  if (!specificDates) {
    return NextResponse.json({ error: 'Dados inválidos: specificDates deve ser um array' }, { status: 400 })
  }
  if (!ObjectId.isValid(sessao.user.id)) {
    return NextResponse.json({ error: 'Funcionário não encontrado' }, { status: 404 })
  }

  try {
    const col = await colecao()
    const _id = new ObjectId(sessao.user.id)
    const atual = await col.findOne({ _id }, { projection: { unavailable: 1 } })
    if (!atual) return NextResponse.json({ error: 'Funcionário não encontrado' }, { status: 404 })

    // Se ainda não existir a estrutura "unavailable", cria-a inteira
    const update = atual.unavailable
      ? { $set: { 'unavailable.specificDates': specificDates, updatedAt: new Date() } }
      : { $set: { unavailable: { specificDates, weekdays: [] }, updatedAt: new Date() } }
    await col.updateOne({ _id }, update)

    return NextResponse.json({
      success: true,
      message: 'Indisponibilidades guardadas com sucesso!',
      slotsCount: specificDates.length,
    })
  } catch (error) {
    console.error('Erro no PUT /api/employees/unavailable:', error)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}
