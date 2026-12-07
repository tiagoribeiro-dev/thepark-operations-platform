import { NextResponse } from 'next/server'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { leadsVisiveis } from '@/lib/crm/acessoLeads'
import { dadosLeads, dadosReservas, lerFiltros } from '@/lib/crm/dadosDashboards'

export const dynamic = 'force-dynamic'

// GET ?que=leads|reservas&de=AAAA-MM-DD&ate=AAAA-MM-DD&tipoCliente=&origem=&responsavel=&tipo=
// As reservas têm a faturação: só para admins.
export async function GET(req: Request) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  const p = new URL(req.url).searchParams
  const f = lerFiltros(nome => p.get(nome))
  if (!f) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  const reservas = p.get('que') === 'reservas'
  if (reservas && !eAdmin(sessao)) return NextResponse.json({ error: 'admin' }, { status: 403 })
  try {
    await ligarBD()
    return NextResponse.json(reservas ? await dadosReservas(f) : await dadosLeads(f, await leadsVisiveis(sessao)))
  } catch (e) {
    console.error('Erro nos dashboards:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
