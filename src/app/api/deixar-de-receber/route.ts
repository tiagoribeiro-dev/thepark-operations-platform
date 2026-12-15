import { NextResponse } from 'next/server'
import { ligarBD } from '@/lib/ligarBD'
import { deixarDeReceber } from '@/lib/crm/campanhas'

export const dynamic = 'force-dynamic'

// POST ?t=TOKEN (o botão da página e o «cancelar subscrição» do Gmail/Outlook) -> deixa de receber as campanhas.
// Só POST: os antivírus do email abrem os links (GET) e iam tirar as pessoas da lista sem elas quererem.
export async function POST(req: Request) {
  const t = new URL(req.url).searchParams.get('t') ?? ''
  try {
    await ligarBD()
    return (await deixarDeReceber(t)) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'link' }, { status: 404 })
  } catch (e) {
    console.error('Erro ao deixar de receber:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
