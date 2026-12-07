import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import Comissao from '@/models/crm/Comissao'
import Produto from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { getEmployeeById, getEmployees } from '@/lib/employeeService'
import { quem } from '@/lib/crm/historico'
import { diaLisboa } from '@/lib/crm/estatisticas'
import { SEM_BAR, anoDeComissoes, outroMes, vendasPagas } from '@/lib/crm/comissoes'

export const dynamic = 'force-dynamic'

const MES = /^20\d{2}-(0[1-9]|1[0-2])$/
const falha = (error: string, status: number) => NextResponse.json({ error }, { status })

/** Vendas pagas desde o início do ano e as percentagens de cada pessoa, mês a mês. Sem pessoa = da equipa toda. */
async function dadosDoAno(mes: string, pessoa?: string) {
  const ano = mes.slice(0, 4)
  const [bookings, doBar, comissoes]: any[] = await Promise.all([
    // Conta quando o cliente paga, por isso procura-se pelos pagamentos (desde o dia anterior, por causa do fuso horário)
    Booking.find({
      'pagamentos.data': { $gte: new Date(Date.parse(`${ano}-01-01`) - 86_400_000) },
      ...(pessoa ? { $or: [{ 'responsavel.id': pessoa }, { 'linhas.utilizador.id': pessoa }] } : {}),
    }).select('numero nomeCliente tipo responsavel linhas descontoCentimos pagamentos').lean(),
    Produto.find({ categoria: { $nin: SEM_BAR } }).select('_id').lean(),
    Comissao.find({ mes: { $gte: outroMes(`${ano}-01`, -1), $lte: `${ano}-12` }, ...(pessoa ? { pessoa } : {}) }).lean(),
  ])
  const bar = new Set(doBar.map((x: any) => String(x._id)))
  const vendas = vendasPagas(bookings, produto => bar.has(String(produto)))
  return (id: string) => {
    const escaloes = Object.fromEntries(comissoes.filter((c: any) => c.pessoa === id).map((c: any) => [c.mes, c.escaloes]))
    const minhas = vendas.filter(v => v.pessoa === id)
    return { escaloes, vendas: minhas, ano: anoDeComissoes(ano, minhas, escaloes) }
  }
}

// GET ?mes=AAAA-MM -> a comissão de quem pergunta (nunca a dos outros), as vendas do mês e o ano mês a mês; sem mes é o atual.
// GET ?mes=AAAA-MM&equipa=1 -> o mês e o ano de toda a gente (só admin)
export async function GET(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const p = new URL(req.url).searchParams
  const pedido = p.get('mes') ?? ''
  const mes = MES.test(pedido) ? pedido : diaLisboa(new Date()).slice(0, 7)
  const equipa = p.get('equipa') === '1'
  if (equipa && !eAdmin(sessao)) return falha('admin', 403)
  try {
    await ligarBD()
    if (equipa) {
      const [pessoas, de] = await Promise.all([getEmployees(), dadosDoAno(mes)])
      return NextResponse.json(pessoas.map(({ id, name }) => {
        const d = de(id)
        return {
          id, nome: name, escaloes: d.escaloes[mes] ?? [], anteriores: d.escaloes[outroMes(mes, -1)] ?? [],
          base: d.ano.find(m => m.mes === mes)!.base,
          outrosMeses: d.ano.reduce((s, m) => s + (m.mes === mes ? 0 : m.valor), 0), // o que ganhou nos outros meses do ano
        }
      }))
    }
    const eu = quem(sessao).id
    const d = (await dadosDoAno(mes, eu))(eu)
    return NextResponse.json({ ...d.ano.find(m => m.mes === mes), escaloes: d.escaloes[mes] ?? [], itens: d.vendas.filter(v => v.mes === mes), ano: d.ano })
  } catch (e) {
    console.error('Erro na comissão:', e)
    return falha('Erro', 500)
  }
}

// PUT { id, mes, escaloes: [{ de, percentagem }] } -> a percentagem de uma pessoa num mês (só admin); lista vazia = sem comissão
export async function PUT(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!eAdmin(sessao)) return falha('admin', 403)
  const b = await req.json().catch(() => null)
  if (!mongoose.Types.ObjectId.isValid(b?.id) || !MES.test(b.mes) || !Array.isArray(b.escaloes) || b.escaloes.length > 20) return falha('invalido', 400)
  const escaloes = b.escaloes.map((e: any) => ({ de: Math.round(Number(e?.de)), percentagem: Number(e?.percentagem) }))
  if (escaloes.some((e: any) => !(e.de >= 0 && e.percentagem > 0 && e.percentagem <= 100))) return falha('invalido', 400)
  try {
    if (!(await getEmployeeById(b.id))) return falha('nao_encontrado', 404)
    await ligarBD()
    escaloes.sort((x: any, y: any) => x.de - y.de)
    await Comissao.updateOne({ _id: `${b.id}:${b.mes}` }, { $set: { pessoa: b.id, mes: b.mes, escaloes, alteradoPor: quem(sessao) } }, { upsert: true })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao gravar comissão:', e)
    return falha('Erro', 500)
  }
}
