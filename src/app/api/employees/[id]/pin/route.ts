import { NextResponse } from 'next/server'
import { ObjectId } from 'mongodb'
import { gravarPin, lerPin } from '@/lib/employeeService'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'

export const dynamic = 'force-dynamic'

async function soAdmin(id: string) {
  const { sessao, erro } = await exigirQuadrado('funcionarios')
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'Só um admin pode ver os PINs.', code: 'forbidden' }, { status: 403 })
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: 'Funcionário não encontrado' }, { status: 404 })
}

// GET: ver o PIN de um funcionário
export async function GET(_: Request, { params }: { params: { id: string } }) {
  return (await soAdmin(params.id)) ?? NextResponse.json({ pin: await lerPin(params.id) })
}

// DELETE: apagar o PIN (da próxima vez que entrar, a pessoa cria outro com a password)
export async function DELETE(_: Request, { params }: { params: { id: string } }) {
  const erro = await soAdmin(params.id)
  if (erro) return erro
  await gravarPin(params.id, null)
  return NextResponse.json({ success: true })
}
