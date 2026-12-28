import { NextResponse } from 'next/server'
import Produto from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { getEmployees } from '@/lib/employeeService'
import { foraDoHorario } from '@/lib/permissoes'
import { diaLisboa } from '@/lib/crm/estatisticas'
import { PONTOS, outroMes } from '@/lib/crm/comissoes'
import { rankingDoMes } from '@/lib/crm/ranking'

export const dynamic = 'force-dynamic'

// GET ?mes=AAAA-MM -> o ranking por pontos para o Criar Horários: { mes, lista, anterior, pontos }
// mes/lista = o mês da semana do horário, até agora (dá as horas a mais); anterior = o mês antes desse (só para ver). Sem mes é o atual.
// Mostra pontos, nunca o dinheiro que cada um vendeu.
export async function GET(req: Request) {
  const { erro } = await exigirQuadrado('criarHorarios')
  if (erro) return erro
  try {
    const pedido = new URL(req.url).searchParams.get('mes') ?? ''
    const mes = /^20\d{2}-(0[1-9]|1[0-2])$/.test(pedido) ? pedido : diaLisboa(new Date()).slice(0, 7)
    const antes = outroMes(mes, -1)
    await ligarBD()
    const [pessoas, produtos] = await Promise.all([getEmployees(), Produto.find().select('categoria codigo comissao').lean()])
    const noHorario = pessoas.filter(p => !foraDoHorario(p.role))
    const porId = new Map(produtos.map((p: any) => [String(p._id), p]))
    const produtoDe = (p: unknown) => porId.get(String(p))
    const [lista, anterior] = await Promise.all([rankingDoMes(mes, noHorario, produtoDe), rankingDoMes(antes, noHorario, produtoDe)])
    return NextResponse.json({ mes, lista, anterior: { mes: antes, lista: anterior }, pontos: PONTOS })
  } catch (e) {
    console.error('Erro no ranking:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
