import { NextResponse } from 'next/server'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { temChave, categoriasPos } from '@/lib/crm/faturacao'

export const dynamic = 'force-dynamic'

// GET -> categorias do Cloudware, para criar lá produtos novos ([] = Cloudware não disponível)
export async function GET() {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!temChave()) return NextResponse.json([])
  try {
    const lista = (await categoriasPos()).filter(c => c.id > 0).map(c => ({ id: c.id, nome: c.title }))
    return NextResponse.json(lista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt')))
  } catch (e) {
    console.error('Erro ao ler categorias do Cloudware:', e)
    return NextResponse.json([])
  }
}
