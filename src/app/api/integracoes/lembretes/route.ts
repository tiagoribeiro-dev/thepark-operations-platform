import { NextResponse } from 'next/server'
import { ligarBD } from '@/lib/ligarBD'
import { doAgendador } from '@/lib/crm/segredo'
import { enviarLembretes } from '@/lib/crm/lembretes'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

// POST -> manda aos grupos os lembretes do número de pessoas e do pagamento. A Vercel chama isto de 15 em 15 minutos (vercel.json, "schedules"),
// mas só sai alguma coisa com as regras novas ligadas na página Códigos. Só aceita quem traz a CRON_SECRET.
export async function POST(req: Request) {
  if (!doAgendador(req)) return NextResponse.json({ error: 'sem_chave' }, { status: 401 })
  try {
    await ligarBD()
    return NextResponse.json({ enviados: await enviarLembretes() })
  } catch (e) {
    console.error('Erro ao enviar lembretes:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
