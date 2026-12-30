import { NextResponse } from 'next/server'
import { createHmac } from 'crypto'
import { chaveCerta } from '@/lib/crm/segredo'
import { registar } from '@/lib/registarSeguranca'

export const dynamic = 'force-dynamic'

// POST: aviso de gastos da Vercel (Spend Management, aos 50%, 75% e 100% do limite), assinado com a VERCEL_AVISOS_KEY. Aparece na página Segurança.
export async function POST(req: Request) {
  const corpo = await req.text()
  const chave = process.env.VERCEL_AVISOS_KEY
  if (!chaveCerta(req.headers.get('x-vercel-signature'), chave && createHmac('sha1', chave).update(corpo).digest('hex'))) {
    return NextResponse.json({ error: 'sem_chave' }, { status: 401 })
  }
  const { type, payload: p } = JSON.parse(corpo)
  if (type === 'budget.reached') await registar('gasto', { texto: `${Number(p.currentSpend)} $ de ${Number(p.budgetAmount)} $ (${Number(p.thresholdPercent)}%)` })
  return NextResponse.json({ ok: true })
}
