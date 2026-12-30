// Lê o que é preciso para as comissões (só servidor). Usado na página das comissões e na Gestão Financeira.
import { unstable_cache } from 'next/cache'
import Booking from '@/models/crm/Booking'
import Produto from '@/models/crm/Produto'
import { SEM_TESTES } from './testes'
import { diaLisboa } from './estatisticas'
import { faturadoNoMes } from './faturacao'
import { comComissao, vendasPagas, type Faturado } from './comissoes'

export const mesAtual = () => diaLisboa(new Date()).slice(0, 7)

/** O Cloudware leva uns 7 segundos a dar um mês: guarda-se 10 minutos o mês atual e um dia os que já acabaram. */
const faturado = (mes: string) => {
  const validade = mes >= mesAtual() ? 600 : 86_400
  return unstable_cache(() => faturadoNoMes(mes), ['faturado', mes, String(Math.floor(Date.now() / 1000 / validade))], { revalidate: validade })()
}

/** As vendas pagas desde o início do ano com a comissão de cada uma, e o que o The Park faturou no mês. Sem pessoa = da equipa toda. */
export async function dadosDoAno(mes: string, pessoa?: string, lerFaturado: (mes: string) => Promise<Faturado> = faturado) {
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
  const porMes = Object.fromEntries(await Promise.all(meses.map(async m => [m, await lerFaturado(m)] as const)))
  return { total: porMes[mes].reduce((s, d) => s + d.centimos, 0), vendas: comComissao(vendas, porMes) }
}
