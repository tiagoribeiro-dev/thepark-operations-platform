import { NextResponse } from 'next/server'
import { ligarBD } from '@/lib/ligarBD'
import { exigirAdmin } from '@/lib/permissoesServidor'
import { diaLisboa } from '@/lib/crm/estatisticas'
import { contasDe, mesesDe, periodos, porTempo, sinais } from '@/lib/crm/financas'
import { lerFiltros } from '@/lib/crm/dadosDashboards'
import FaturaCloudware from '@/models/crm/FaturaCloudware'
import { atualizarFaturas, lerDados, produtosMaisVendidos } from '@/lib/crm/financasServidor'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// GET ?de=AAAA-MM-DD&ate=AAAA-MM-DD -> as contas do período, do anterior e do ano passado, os 12 meses e o que se destaca (só admins)
export async function GET(req: Request) {
  const { erro } = await exigirAdmin()
  if (erro) return erro
  const q = new URL(req.url).searchParams
  const f = lerFiltros(nome => (nome === 'de' || nome === 'ate' ? q.get(nome) : null))
  if (!f) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  try {
    await ligarBD()
    const hoje = diaLisboa(new Date())
    const p = periodos(f.de, f.ate, hoje)
    // Os 12 meses que acabam no fim do período começam sempre depois de "homologo"
    const desde = [p.antes.de, p.homologo.de, `${Number(p.atual.ate.slice(0, 4)) - 1}-${p.atual.ate.slice(5, 7)}-01`].sort()[0]
    const [d, produtos, vista] = await Promise.all([
      lerDados(desde, p.atual.ate), produtosMaisVendidos(p.atual.de, p.atual.ate),
      FaturaCloudware.findOne().sort({ vistaEm: -1 }).select('vistaEm').lean<any>(),
    ])
    const [atual, antes, homologo] = [p.atual, p.antes, p.homologo].map(x => contasDe(d, x))
    return NextResponse.json({
      atual, antes, homologo, sinais: sinais(atual, antes, homologo, d, hoje), meses: mesesDe(d, p.atual.ate),
      tempo: { dia: porTempo(d.vendas, p.atual, 'dia'), semana: porTempo(d.vendas, p.atual, 'semana'), mes: porTempo(d.vendas, p.atual, 'mes') },
      produtos, porReceber: d.porReceber, despesas: d.despesas, vistaEm: vista?.vistaEm ?? null,
    })
  } catch (e) {
    console.error('Erro na Gestão Financeira:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// POST -> vai ao Cloudware buscar as faturas novas (no máximo de 10 em 10 minutos). { novas }: se foi mesmo lá
export async function POST() {
  const { erro } = await exigirAdmin()
  if (erro) return erro
  try {
    await ligarBD()
    const agora = new Date()
    return NextResponse.json({ novas: (await atualizarFaturas(agora)) === agora })
  } catch (e) {
    console.error('Erro ao ler as faturas do Cloudware:', e)
    return NextResponse.json({ error: 'cloudware' }, { status: 502 })
  }
}

export type DadosFinancas = {
  atual: ReturnType<typeof contasDe>; antes: ReturnType<typeof contasDe>; homologo: ReturnType<typeof contasDe>
  sinais: ReturnType<typeof sinais>; meses: ReturnType<typeof mesesDe>; tempo: Record<'dia' | 'semana' | 'mes', ReturnType<typeof porTempo>>
  produtos: Awaited<ReturnType<typeof produtosMaisVendidos>>; vistaEm: string | null
} & Pick<Awaited<ReturnType<typeof lerDados>>, 'porReceber' | 'despesas'>
