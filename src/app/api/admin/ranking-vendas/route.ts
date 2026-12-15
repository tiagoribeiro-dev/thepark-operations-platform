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

// GET -> o ranking por pontos para o Criar Horários: { mes, lista, atual, pontos }
// mes/lista = o mês passado (dá as horas a mais no horário); atual = este mês até agora (só para ver).
// Mostra pontos, nunca o dinheiro que cada um vendeu.
export async function GET() {
  const { erro } = await exigirQuadrado('criarHorarios')
  if (erro) return erro
  try {
    const esteMes = diaLisboa(new Date()).slice(0, 7)
    const mes = outroMes(esteMes, -1)
    await ligarBD()
    const [pessoas, produtos] = await Promise.all([getEmployees(), Produto.find().select('categoria codigo comissao').lean()])
    const noHorario = pessoas.filter(p => !foraDoHorario(p.role))
    const porId = new Map(produtos.map((p: any) => [String(p._id), p]))
    const produtoDe = (p: unknown) => porId.get(String(p))
    const [lista, atual] = await Promise.all([rankingDoMes(mes, noHorario, produtoDe), rankingDoMes(esteMes, noHorario, produtoDe)])
    return NextResponse.json({ mes, lista, atual: { mes: esteMes, lista: atual }, pontos: PONTOS })
  } catch (e) {
    console.error('Erro no ranking:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
