import { NextResponse } from 'next/server'
import { unstable_cache } from 'next/cache'
import Booking from '@/models/crm/Booking'
import Produto from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { getEmployees } from '@/lib/employeeService'
import { foraDoHorario } from '@/lib/permissoes'
import { quem } from '@/lib/crm/historico'
import { SEM_TESTES } from '@/lib/crm/testes'
import { diaLisboa } from '@/lib/crm/estatisticas'
import { faturadoNoMes } from '@/lib/crm/faturacao'
import { PLANO_COMISSOES, anoDeComissoes, comComissao, escalaoDe, vendasPagas } from '@/lib/crm/comissoes'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const MES = /^20\d{2}-(0[1-9]|1[0-2])$/
const falha = (error: string, status: number) => NextResponse.json({ error }, { status })
const mesAtual = () => diaLisboa(new Date()).slice(0, 7)

/** O Cloudware leva uns 7 segundos a dar um mês: guarda-se 10 minutos o mês atual e um dia os que já acabaram. */
const faturado = (mes: string) => {
  const validade = mes >= mesAtual() ? 600 : 86_400
  return unstable_cache(() => faturadoNoMes(mes), ['faturado', mes, String(Math.floor(Date.now() / 1000 / validade))], { revalidate: validade })()
}

/** As vendas pagas desde o início do ano com a comissão de cada uma, e o que o The Park faturou no mês. Sem pessoa = da equipa toda. */
async function dadosDoAno(mes: string, pessoa?: string) {
  const ano = mes.slice(0, 4)
  const [bookings, produtos]: any[] = await Promise.all([
    // Conta quando o cliente paga, por isso procura-se pelos pagamentos (desde o dia anterior, por causa do fuso horário)
    Booking.find({ ...SEM_TESTES, 'pagamentos.data': { $gte: new Date(Date.parse(`${ano}-01-01`) - 86_400_000) } })
      .select('numero nomeCliente tipo origem responsavel partilha criadoPor criouLead linhas descontoCentimos pagamentos documentos fatura.numero faturasAntigas.numero').lean(),
    Produto.find().select('categoria codigo comissao').lean(),
  ])
  const porId = new Map(produtos.map((x: any) => [String(x._id), x]))
  const vendas = vendasPagas(bookings, produto => porId.get(String(produto)) as any).filter(v => v.mes.startsWith(ano) && (!pessoa || v.pessoa === pessoa))
  // O bar é sempre a mesma percentagem: só os meses com experiências precisam do que se faturou
  const meses = Array.from(new Set([mes, ...vendas.filter(v => v.tipo !== 'bar' && v.tipo !== 'fora').map(v => v.mes)]))
  const porMes = Object.fromEntries(await Promise.all(meses.map(async m => [m, await faturado(m)] as const)))
  return { total: porMes[mes].reduce((s, d) => s + d.centimos, 0), vendas: comComissao(vendas, porMes) }
}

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
