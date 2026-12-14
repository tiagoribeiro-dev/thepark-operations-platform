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
import { CATEGORIAS_COMISSAO, anoDeComissoes, outroMes, vendasPagas, type Percentagens } from '@/lib/crm/comissoes'

export const dynamic = 'force-dynamic'

const MES = /^20\d{2}-(0[1-9]|1[0-2])$/
const falha = (error: string, status: number) => NextResponse.json({ error }, { status })

/** Vendas pagas desde o início do ano e as percentagens de cada pessoa, mês a mês. Sem pessoa = da equipa toda. */
async function dadosDoAno(mes: string, pessoa?: string) {
  const ano = mes.slice(0, 4)
  const [bookings, produtos, comissoes]: any[] = await Promise.all([
    // Conta quando o cliente paga, por isso procura-se pelos pagamentos (desde o dia anterior, por causa do fuso horário)
    Booking.find({
      'pagamentos.data': { $gte: new Date(Date.parse(`${ano}-01-01`) - 86_400_000) },
      ...(pessoa ? { $or: [{ 'responsavel.id': pessoa }, { 'linhas.utilizador.id': pessoa }] } : {}),
    }).select('numero nomeCliente tipo responsavel linhas descontoCentimos pagamentos').lean(),
    Produto.find().select('categoria codigo').lean(),
    Comissao.find({ mes: { $gte: outroMes(`${ano}-01`, -1), $lte: `${ano}-12` }, ...(pessoa ? { pessoa } : {}) }).lean(),
  ])
  const porId = new Map(produtos.map((x: any) => [String(x._id), x]))
  const vendas = vendasPagas(bookings, produto => porId.get(String(produto)) as any)
  return (id: string) => {
    const percentagens: Record<string, Percentagens> = Object.fromEntries(comissoes.filter((c: any) => c.pessoa === id).map((c: any) => [c.mes, c.percentagens ?? {}]))
    const minhas = vendas.filter(v => v.pessoa === id)
    return { percentagens, vendas: minhas, ano: anoDeComissoes(ano, minhas, percentagens) }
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
        const esteMes = d.ano.find(m => m.mes === mes)!
        return {
          id, nome: name, percentagens: d.percentagens[mes] ?? {}, anteriores: d.percentagens[outroMes(mes, -1)] ?? {},
          base: esteMes.base, bases: esteMes.bases,
          outrosMeses: d.ano.reduce((s, m) => s + (m.mes === mes ? 0 : m.valor), 0), // o que ganhou nos outros meses do ano
        }
      }))
    }
    const eu = quem(sessao).id
    const d = (await dadosDoAno(mes, eu))(eu)
    return NextResponse.json({ ...d.ano.find(m => m.mes === mes), percentagens: d.percentagens[mes] ?? {}, itens: d.vendas.filter(v => v.mes === mes), ano: d.ano })
  } catch (e) {
    console.error('Erro na comissão:', e)
    return falha('Erro', 500)
  }
}

// PUT { id, mes, percentagens: { experiencias, festas, teambuilding, play_again, bar } } -> as percentagens de uma pessoa num mês (só admin); vazio ou 0 = não ganha nesse tipo
export async function PUT(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!eAdmin(sessao)) return falha('admin', 403)
  const b = await req.json().catch(() => null)
  if (!mongoose.Types.ObjectId.isValid(b?.id) || !MES.test(b.mes) || typeof b.percentagens !== 'object' || !b.percentagens) return falha('invalido', 400)
  const lidas = CATEGORIAS_COMISSAO.map(c => [c, Number(b.percentagens[c] ?? 0)] as const)
  if (lidas.some(([, v]) => !(v >= 0 && v <= 100))) return falha('invalido', 400)
  const percentagens = Object.fromEntries(lidas.filter(([, v]) => v > 0))
  try {
    if (!(await getEmployeeById(b.id))) return falha('nao_encontrado', 404)
    await ligarBD()
    await Comissao.updateOne({ _id: `${b.id}:${b.mes}` }, { $set: { pessoa: b.id, mes: b.mes, percentagens, alteradoPor: quem(sessao) }, $unset: { escaloes: 1 } }, { upsert: true })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao gravar comissão:', e)
    return falha('Erro', 500)
  }
}
