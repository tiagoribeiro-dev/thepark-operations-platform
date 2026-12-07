import { NextResponse } from 'next/server'
import Categoria from '@/models/crm/Categoria'
import CodigoPromo from '@/models/crm/CodigoPromo'
import Produto from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { exigirGestor, exigirQuadrado } from '@/lib/permissoesServidor'
import { categoriaReservada, nomeCategoria, nossasCategorias } from '@/lib/crm/produtos'

export const dynamic = 'force-dynamic'

const falha = (error: string, status: number) => NextResponse.json({ error }, { status })
// Já há uma com este nome? (sem ligar a maiúsculas nem acentos)
const igual = (nome: string) => Categoria.findById(nome).collation({ locale: 'pt', strength: 1 }).lean<{ _id: string }>()

// GET -> nomes das categorias criadas pela equipa
export async function GET() {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  try {
    await ligarBD()
    return NextResponse.json(await nossasCategorias())
  } catch (e) {
    console.error('Erro ao listar categorias:', e)
    return falha('Erro', 500)
  }
}

// POST { nome } -> criar
export async function POST(req: Request) {
  const { erro } = await exigirGestor(['bookings', 'crm'])
  if (erro) return erro
  const nome = nomeCategoria((await req.json().catch(() => null))?.nome)
  if (!nome) return falha('obrigatorio', 400)
  try {
    await ligarBD()
    if (categoriaReservada(nome) || (await igual(nome))) return falha('existe', 409)
    await Categoria.create({ _id: nome })
    return NextResponse.json({ nome }, { status: 201 })
  } catch (e) {
    console.error('Erro ao criar categoria:', e)
    return falha('Erro', 500)
  }
}

// PATCH { de, para } -> mudar o nome, também nos produtos e nos códigos promocionais que a usam
export async function PATCH(req: Request) {
  const { erro } = await exigirGestor(['bookings', 'crm'])
  if (erro) return erro
  const b = await req.json().catch(() => null)
  const de = typeof b?.de === 'string' ? b.de : ''
  const para = nomeCategoria(b?.para)
  if (!para) return falha('obrigatorio', 400)
  try {
    await ligarBD()
    if (!(await Categoria.exists({ _id: de }))) return falha('nao_encontrado', 404)
    if (para === de) return NextResponse.json({ nome: para })
    const outra = await igual(para)
    if (categoriaReservada(para) || (outra && outra._id !== de)) return falha('existe', 409)
    // Primeiro a nova e só no fim apagar a antiga: se falhar a meio, nenhum produto fica sem categoria
    await Categoria.create({ _id: para })
    await Produto.updateMany({ categoria: de }, { $set: { categoria: para } })
    await CodigoPromo.updateMany({ categorias: de }, { $set: { 'categorias.$': para } })
    await Categoria.deleteOne({ _id: de })
    return NextResponse.json({ nome: para })
  } catch (e) {
    console.error('Erro ao mudar categoria:', e)
    return falha('Erro', 500)
  }
}

// DELETE ?nome= -> apagar, só se nenhum produto nem código a usar
export async function DELETE(req: Request) {
  const { erro } = await exigirGestor(['bookings', 'crm'])
  if (erro) return erro
  const nome = new URL(req.url).searchParams.get('nome') ?? ''
  try {
    await ligarBD()
    if ((await Produto.exists({ categoria: nome })) || (await CodigoPromo.exists({ categorias: nome, ativo: true }))) return falha('em_uso', 409)
    await Categoria.deleteOne({ _id: nome })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao apagar categoria:', e)
    return falha('Erro', 500)
  }
}
