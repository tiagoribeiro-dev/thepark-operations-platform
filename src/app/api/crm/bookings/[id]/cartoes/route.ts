import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { quem } from '@/lib/crm/historico'
import { cartoesVisiveis } from '@/lib/crm/cartoes'
import { criarCartoes, ErroCartao } from '@/lib/crm/cartoesSite'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Ctx = { params: { id: string } }

// POST -> cria os códigos dos cartões presente vendidos aqui (os que já existem não se repetem) e devolve-os
export async function POST(_req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  try {
    return NextResponse.json({ cartoes: cartoesVisiveis(await criarCartoes(params.id, quem(sessao)), sessao.user) }, { status: 201 })
  } catch (e) {
    if (e instanceof ErroCartao) return NextResponse.json({ error: e.motivo }, { status: e.status })
    console.error('Erro ao criar os cartões presente:', e)
    return NextResponse.json({ error: 'site' }, { status: 502 })
  }
}
