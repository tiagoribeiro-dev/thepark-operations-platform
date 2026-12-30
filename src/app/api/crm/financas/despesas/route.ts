import { NextResponse } from 'next/server'
import { isValidObjectId } from 'mongoose'
import { ligarBD } from '@/lib/ligarBD'
import { exigirAdmin } from '@/lib/permissoesServidor'
import { quem } from '@/lib/crm/historico'
import Despesa from '@/models/crm/Despesa'

export const dynamic = 'force-dynamic'

const eDia = (v: unknown): v is string => typeof v === 'string' && /^20\d{2}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v)
const falha = (error: string, status: number) => NextResponse.json({ error }, { status })
const erroDe = (e: any) => {
  if (e?.name === 'ValidationError') return falha('invalido', 400)
  console.error('Erro nas despesas:', e)
  return falha('Erro', 500)
}

// POST { nome, categoria, valorCentimos, taxaIva, mensal, dia } -> escreve uma despesa (só admins, como tudo aqui)
export async function POST(req: Request) {
  const { sessao, erro } = await exigirAdmin()
  if (erro) return erro
  const b = await req.json().catch(() => null)
  if (!b || typeof b.nome !== 'string' || !Number.isInteger(b.valorCentimos) || typeof b.mensal !== 'boolean' || !eDia(b.dia)) return falha('invalido', 400)
  try {
    await ligarBD()
    const { nome, categoria, valorCentimos, taxaIva, mensal, dia } = b
    await Despesa.create({ nome, categoria, valorCentimos, taxaIva, mensal, dia, criadoPor: quem(sessao) })
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (e) { return erroDe(e) }
}

// PATCH { id, fim } -> o último dia em que uma despesa mensal se pagou; os meses de trás ficam como estavam
export async function PATCH(req: Request) {
  const { erro } = await exigirAdmin()
  if (erro) return erro
  const b = await req.json().catch(() => null)
  if (!isValidObjectId(b?.id) || !eDia(b?.fim)) return falha('invalido', 400)
  try {
    await ligarBD()
    const r = await Despesa.updateOne({ _id: String(b.id), mensal: true, dia: { $lte: b.fim } }, { $set: { fim: b.fim } })
    return r.matchedCount ? NextResponse.json({ ok: true }) : falha('invalido', 400)
  } catch (e) { return erroDe(e) }
}

// DELETE ?id= -> apaga uma despesa escrita por engano
export async function DELETE(req: Request) {
  const { erro } = await exigirAdmin()
  if (erro) return erro
  const id = new URL(req.url).searchParams.get('id')
  if (!id || !isValidObjectId(id)) return falha('invalido', 400)
  try {
    await ligarBD()
    await Despesa.deleteOne({ _id: id })
    return NextResponse.json({ ok: true })
  } catch (e) { return erroDe(e) }
}
