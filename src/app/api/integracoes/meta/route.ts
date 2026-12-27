import { NextResponse } from 'next/server'
import { ligarBD } from '@/lib/ligarBD'
import { chaveCerta } from '@/lib/crm/segredo'
import { diaLisboa } from '@/lib/crm/estatisticas'
import { buscarCampanhasDaMeta, buscarGastosDaMeta, buscarLeadsDaMeta } from '@/lib/crm/meta'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

// POST -> vai à Meta buscar os pedidos dos formulários do Facebook (viram leads) e as campanhas com o gasto delas (página Marketing).
// A Vercel chama isto de 15 em 15 minutos (vercel.json, "schedules"). Sem META_TOKEN não faz nada.
export async function POST(req: Request) {
  if (process.env.CRON_SECRET && !chaveCerta(req.headers.get('authorization'), `Bearer ${process.env.CRON_SECRET}`)) {
    return NextResponse.json({ error: 'sem_chave' }, { status: 401 })
  }
  if (!process.env.META_TOKEN) return NextResponse.json({ ligado: false })
  try {
    await ligarBD()
    // Uma parte com erro não pode impedir a outra
    const partes = await Promise.allSettled([buscarLeadsDaMeta(), buscarGastosDaMeta(diaLisboa(new Date())), buscarCampanhasDaMeta()])
    for (const r of partes) if (r.status === 'rejected') console.error('Erro na ligação à Meta:', r.reason?.message ?? r.reason)
    const [leads, gastos, campanhas] = partes.map(r => (r.status === 'fulfilled' ? r.value : null))
    return NextResponse.json({ ligado: true, leads, gastos, campanhas }, { status: partes.some(r => r.status === 'rejected') ? 502 : 200 })
  } catch (e) {
    console.error('Erro na ligação à Meta:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
