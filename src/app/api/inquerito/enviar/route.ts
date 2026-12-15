import { NextResponse } from 'next/server'
import { ligarBD } from '@/lib/ligarBD'
import { chaveCerta } from '@/lib/crm/segredo'
import { enviarInqueritos } from '@/lib/crm/inquerito'
import { origemDoSite } from '@/lib/crm/preReserva'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

// POST -> manda os inquéritos que estão na hora. Para ser chamado pelo Vercel de 15 em 15 minutos (vercel.json, "schedules": ainda desligado,
// à espera do OK do chefe ao texto do email).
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
