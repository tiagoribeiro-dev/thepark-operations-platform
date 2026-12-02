import { NextResponse } from 'next/server'
import { ObjectId } from 'mongodb'
import clientPromise from '@/lib/mongodb'
import { exigirQuadrado } from '@/lib/permissoesServidor'

// GET /api/admin/unavailable/<id> -> indisponibilidades de um funcionário (Painel de Admin)
export async function GET(_req: Request, { params }: { params: { userId: string } }) {
  const { erro } = await exigirQuadrado('adminpanel')
  if (erro) return erro

  const { userId } = params
  if (!userId || !ObjectId.isValid(userId)) {
    return NextResponse.json({ error: 'ID de funcionário inválido' }, { status: 400 })
  }

  try {
    const client = await clientPromise
    const employee = await client
      .db('horaios')
      .collection('employees')
      .findOne({ _id: new ObjectId(userId) }, { projection: { 'unavailable.specificDates': 1 } })

    if (!employee) {
      return NextResponse.json({ error: 'Funcionário não encontrado' }, { status: 404 })
    }
    return NextResponse.json({ unavailable: employee.unavailable?.specificDates || [] })
  } catch (error) {
    console.error('Erro ao buscar indisponibilidades:', error)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}
