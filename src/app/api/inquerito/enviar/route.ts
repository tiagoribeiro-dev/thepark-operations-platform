import { NextResponse } from 'next/server'
import { ligarBD } from '@/lib/ligarBD'
import { chaveCerta } from '@/lib/crm/segredo'
import { enviarInqueritos } from '@/lib/crm/inquerito'
import { origemDoSite } from '@/lib/crm/preReserva'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

// POST -> manda os emails de depois da visita que estão na hora. A Vercel chama isto de 15 em 15 minutos (vercel.json, "schedules"),
// mas só sai alguma coisa com o interruptor "Email depois da visita" ligado na página Códigos.
// Se houver CRON_SECRET na Vercel, só aceita quem o traz. Sem ele, chamar isto só adianta o que já estava na hora.
export async function POST(req: Request) {
  if (process.env.CRON_SECRET && !chaveCerta(req.headers.get('authorization'), `Bearer ${process.env.CRON_SECRET}`)) {
    return NextResponse.json({ error: 'sem_chave' }, { status: 401 })
  }
  try {
    await ligarBD()
    return NextResponse.json({ enviados: await enviarInqueritos(origemDoSite(req)) })
  } catch (e) {
    console.error('Erro ao enviar inquéritos:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
