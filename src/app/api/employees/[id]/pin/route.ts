import { NextResponse } from 'next/server'
import { ObjectId } from 'mongodb'
import { getEmployeeById, gravarPin, lerPin } from '@/lib/employeeService'
import { deOnde, registar } from '@/lib/registarSeguranca'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'

export const dynamic = 'force-dynamic'

async function soAdmin(req: Request, id: string, fez: string) {
  const { sessao, erro } = await exigirQuadrado('funcionarios')
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'Só um admin pode ver os PINs.', code: 'forbidden' }, { status: 403 })
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: 'Funcionário não encontrado' }, { status: 404 })
  await registar('conta', { ...deOnde(Object.fromEntries(req.headers)), nome: sessao.user.name ?? '', texto: `${fez} o PIN de ${(await getEmployeeById(id))?.name ?? '?'}` })
}

// GET: ver o PIN de um funcionário
export async function GET(req: Request, { params }: { params: { id: string } }) {
  return (await soAdmin(req, params.id, 'Viu')) ?? NextResponse.json({ pin: await lerPin(params.id) })
}

// DELETE: apagar o PIN (da próxima vez que entrar, a pessoa cria outro com a password)
export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const erro = await soAdmin(req, params.id, 'Apagou')
  if (erro) return erro
  await gravarPin(params.id, null)
  return NextResponse.json({ success: true })
}
