import { NextResponse } from 'next/server'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { dadosLeads, dadosReservas } from '@/lib/crm/dadosDashboards'
import { diasEntre } from '@/lib/crm/estatisticas'
import { TIPOS_BOOKING } from '@/models/crm/Booking'
import { ORIGENS_ENQUIRY } from '@/models/crm/Enquiry'

export const dynamic = 'force-dynamic'

const DATA = /^\d{4}-\d{2}-\d{2}$/

// GET ?que=leads|reservas&de=AAAA-MM-DD&ate=AAAA-MM-DD&tipoCliente=&origem=&responsavel=&tipo=
// As reservas têm a faturação: só para admins.
export async function GET(req: Request) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  const p = new URL(req.url).searchParams
  const de = p.get('de') ?? ''
  const ate = p.get('ate') ?? ''
  if (!DATA.test(de) || !DATA.test(ate) || !(diasEntre(de, ate) >= 1 && diasEntre(de, ate) <= 1200)) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  const um = (lista: readonly string[], nome: string) => (lista.includes(p.get(nome) ?? '') ? p.get(nome)! : undefined)
  const f = {
    de, ate, tipoCliente: um(['B2B', 'B2C'], 'tipoCliente'), origem: um(ORIGENS_ENQUIRY, 'origem'), tipo: um(TIPOS_BOOKING, 'tipo'),
    responsavel: (p.get('responsavel') ?? '').slice(0, 100) || undefined,
  }
  const reservas = p.get('que') === 'reservas'
  if (reservas && !eAdmin(sessao)) return NextResponse.json({ error: 'admin' }, { status: 403 })
  try {
    await ligarBD()
    return NextResponse.json(reservas ? await dadosReservas(f) : await dadosLeads(f))
  } catch (e) {
    console.error('Erro nos dashboards:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
