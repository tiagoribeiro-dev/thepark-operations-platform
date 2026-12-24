import { NextResponse } from 'next/server'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { origemDoSite } from '@/lib/crm/preReserva'
import { dadosResumo, emailResumo, enviarResumo } from '@/lib/crm/resumoManha'
import { chaveCerta } from '@/lib/crm/segredo'
import { comMarca } from '@/lib/crm/templates'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// GET ?dia=AAAA-MM-DD -> ver no browser o email de hoje (ou desse dia), sem enviar nada (só admins: leva o faturado)
export async function GET(req: Request) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'admin' }, { status: 403 })
  const dia = new URL(req.url).searchParams.get('dia') ?? ''
  try {
    await ligarBD()
    const { assunto, html } = emailResumo(await dadosResumo(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(dia) ? dia : undefined), origemDoSite(req))
    return new Response(`<!doctype html><html lang="pt"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${assunto}</title><body style="margin:0;padding:20px;background:#fff">${comMarca(html)}</body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' } })
  } catch (e) {
    console.error('Erro ao ver o resumo da manhã:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// POST -> manda o resumo da manhã. A Vercel chama isto às 9h de Lisboa e outra vez a cada 15 minutos até às 10h, para o caso de falhar: só sai um por dia (vercel.json, "schedules"). Sem RESUMO_EMAILS não faz nada.
export async function POST(req: Request) {
  if (process.env.CRON_SECRET && !chaveCerta(req.headers.get('authorization'), `Bearer ${process.env.CRON_SECRET}`)) {
    return NextResponse.json({ error: 'sem_chave' }, { status: 401 })
  }
  try {
    await ligarBD()
    return NextResponse.json({ enviados: await enviarResumo(origemDoSite(req)) })
  } catch (e) {
    console.error('Erro ao enviar o resumo da manhã:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
