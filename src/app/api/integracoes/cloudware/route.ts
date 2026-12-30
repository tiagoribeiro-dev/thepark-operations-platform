import { NextResponse } from 'next/server'
import { ligarBD } from '@/lib/ligarBD'
import { doAgendador } from '@/lib/crm/segredo'
import { contaLigada } from '@/lib/crm/contaCorrente'
import { sincronizarContas } from '@/lib/crm/sincronizarConta'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

// POST -> traz para as reservas em conta-corrente os recibos feitos à mão no Cloudware.
// A Vercel chama isto de 15 em 15 minutos (vercel.json, "schedules"). Sem CONTA_CORRENTE=1 não faz nada.
export async function POST(req: Request) {
  if (!doAgendador(req)) return NextResponse.json({ error: 'sem_chave' }, { status: 401 })
  if (!contaLigada()) return NextResponse.json({ entraram: null })
  try {
    await ligarBD()
    return NextResponse.json({ entraram: await sincronizarContas() })
  } catch (e) {
    console.error('Erro ao ler as contas-correntes do Cloudware:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
