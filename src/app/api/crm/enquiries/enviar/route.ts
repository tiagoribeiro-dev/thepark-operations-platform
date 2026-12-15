import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { eGestor } from '@/lib/permissoes'
import { quem } from '@/lib/crm/historico'
import { enviarLeads, lerDestino } from '@/lib/crm/enviarLeads'

export const dynamic = 'force-dynamic'

const MAXIMO = 5000

// POST { ids: [...], responsavelId: <id> | 'todos' | 'ninguem' } -> envia várias leads de uma vez (admins e managers)
export async function POST(req: Request) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  if (!eGestor(sessao.user.role)) return NextResponse.json({ error: 'gestor' }, { status: 403 })
  const corpo = await req.json().catch(() => null)
  const ids: unknown[] = Array.isArray(corpo?.ids) ? corpo.ids : []
  if (!ids.length || ids.length > MAXIMO || !ids.every(id => typeof id === 'string' && mongoose.isObjectIdOrHexString(id)) || typeof corpo.responsavelId !== 'string') {
    return NextResponse.json({ error: 'invalido' }, { status: 400 })
  }
  try {
    await ligarBD()
    const destino = await lerDestino(corpo.responsavelId)
    if (!destino) return NextResponse.json({ error: 'invalido' }, { status: 400 })
    return NextResponse.json(await enviarLeads(ids as string[], destino, quem(sessao)))
  } catch (e) {
    console.error('Erro ao enviar leads:', e)
    return NextResponse.json({ error: 'Erro ao enviar' }, { status: 500 })
  }
}
