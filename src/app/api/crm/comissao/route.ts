import { NextResponse } from 'next/server'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { getEmployees } from '@/lib/employeeService'
import { foraDoHorario } from '@/lib/permissoes'
import { quem } from '@/lib/crm/historico'
import { dadosDoAno, mesAtual } from '@/lib/crm/comissoesDoAno'
import { PLANO_COMISSOES, anoDeComissoes, escalaoDe } from '@/lib/crm/comissoes'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const MES = /^20\d{2}-(0[1-9]|1[0-2])$/
const falha = (error: string, status: number) => NextResponse.json({ error }, { status })

// GET ?mes=AAAA-MM -> a comissão de quem pergunta (nunca a dos outros), as vendas do mês e o ano mês a mês; sem mes é o atual.
// O total do The Park não vai (só o admin o vê), só o escalão e a percentagem em que o mês vai.
// GET ?mes=AAAA-MM&equipa=1 -> { total faturado no mês, pessoas: o mês e o ano de cada funcionário } (só admin). Admins, managers e marketing não recebem comissão
export async function GET(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const p = new URL(req.url).searchParams
  const pedido = p.get('mes') ?? ''
  const mes = MES.test(pedido) ? pedido : mesAtual()
  const equipa = p.get('equipa') === '1'
  if (equipa && !eAdmin(sessao)) return falha('admin', 403)
  try {
    await ligarBD()
    if (equipa) {
      const [pessoas, { total, vendas }] = await Promise.all([getEmployees(), dadosDoAno(mes)])
      return NextResponse.json({ total, pessoas: pessoas.filter(p => !foraDoHorario(p.role)).map(({ id, name }) => {
        const ano = anoDeComissoes(mes.slice(0, 4), vendas.filter(v => v.pessoa === id))
        return { id, nome: name, ...ano.find(m => m.mes === mes)!, ano: ano.reduce((s, m) => s + m.valor, 0) }
      }) })
    }
    const { total, vendas } = await dadosDoAno(mes, quem(sessao).id)
    const ano = anoDeComissoes(mes.slice(0, 4), vendas)
    const escalao = escalaoDe(total)
    return NextResponse.json({ ...ano.find(m => m.mes === mes), escalao, percentagem: PLANO_COMISSOES[escalao].percentagem, itens: vendas.filter(v => v.mes === mes), ano })
  } catch (e) {
    console.error('Erro na comissão:', e)
    return falha('Erro', 500)
  }
}
