import { NextResponse } from 'next/server'
import { getEmployees } from '@/lib/employeeService'

export const dynamic = 'force-dynamic'

// GET: os nomes para o ecrã de entrada. É público (ainda ninguém entrou), por isso só leva o nome.
export async function GET() {
  const pessoas = await getEmployees()
  if (!pessoas.length) return NextResponse.json({ error: 'Sem ligação à base de dados' }, { status: 500 })
  return NextResponse.json(
    pessoas
      .map(p => ({ id: p.id, nome: p.name, temPin: !!p.temPin }))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { sensitivity: 'base' })),
  )
}
