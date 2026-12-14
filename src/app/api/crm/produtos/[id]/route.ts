import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Produto from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { eAdmin, exigirGestor } from '@/lib/permissoesServidor'
import { nossasCategorias, validarProduto } from '@/lib/crm/produtos'

export const dynamic = 'force-dynamic'

// PATCH -> editar. (Não há DELETE: um produto que já esteve em reservas desativa-se, não se apaga.)
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const { sessao, erro } = await exigirGestor(['bookings', 'crm'])
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  const corpo = await req.json().catch(() => null)
  try {
    await ligarBD()
    const p = validarProduto(corpo, await nossasCategorias())
    if (!p) return NextResponse.json({ error: 'obrigatorio' }, { status: 400 })
    if (!eAdmin(sessao)) delete p.comissao // a comissão de cada produto só o admin muda
    const r = await Produto.updateOne({ _id: params.id }, { $set: p })
    if (!r.matchedCount) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao editar produto:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
