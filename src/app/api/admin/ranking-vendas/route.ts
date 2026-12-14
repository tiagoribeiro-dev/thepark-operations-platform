import { NextResponse } from 'next/server'
import Booking from '@/models/crm/Booking'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { getEmployees } from '@/lib/employeeService'
import { foraDoHorario } from '@/lib/permissoes'
import { diaLisboa } from '@/lib/crm/estatisticas'
import { outroMes, rankingDeVendas, vendasPagas } from '@/lib/crm/comissoes'

export const dynamic = 'force-dynamic'

// GET -> quem vendeu mais no mês passado, para o Criar Horários: { mes, lista: [{ id, nome, lugar, horas }] }
// Só o lugar e as horas a mais: o dinheiro que cada um vendeu não sai daqui.
export async function GET() {
  const { erro } = await exigirQuadrado('criarHorarios')
  if (erro) return erro
  try {
    const mes = outroMes(diaLisboa(new Date()).slice(0, 7), -1)
    await ligarBD()
    const [pessoas, bookings] = await Promise.all([
      getEmployees(),
      // um dia de folga de cada lado, por causa do fuso horário (vendasPagas vê o mês certo)
      Booking.find({ pagamentos: { $elemMatch: { data: {
        $gte: new Date(Date.parse(`${mes}-01`) - 86_400_000),
        $lt: new Date(Date.parse(`${outroMes(mes, 1)}-01`) + 86_400_000),
      } } } }).select('tipo responsavel linhas descontoCentimos pagamentos').lean(),
    ])
    const noHorario = pessoas.filter(p => !foraDoHorario(p.role))
    const vendido = Object.fromEntries(noHorario.map(p => [p.id, 0]))
    for (const v of vendasPagas(bookings as any[], () => undefined)) if (v.mes === mes && v.pessoa in vendido) vendido[v.pessoa] += v.base
    return NextResponse.json({ mes, lista: rankingDeVendas(vendido).map(x => ({ ...x, nome: noHorario.find(p => p.id === x.id)!.name })) })
  } catch (e) {
    console.error('Erro no ranking de vendas:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
