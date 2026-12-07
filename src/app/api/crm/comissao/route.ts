import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import Comissao from '@/models/crm/Comissao'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { getEmployeeById } from '@/lib/employeeService'
import { quem } from '@/lib/crm/historico'
import { comissao, totais } from '@/lib/crm/precos'

export const dynamic = 'force-dynamic'

const diaLisboa = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' })

// GET -> a comissão deste mês de quem pergunta (nunca a dos outros); null se não tiver percentagem.
// GET ?todas=1 -> percentagens de toda a gente (só admin), para a página onde se definem.
export async function GET(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  try {
    await ligarBD()
    if (new URL(req.url).searchParams.get('todas') === '1') {
      if (!eAdmin(sessao)) return NextResponse.json({ error: 'admin' }, { status: 403 })
      const todas: any[] = await Comissao.find().lean()
      return NextResponse.json(Object.fromEntries(todas.map(c => [c._id, c.escaloes])))
    }
    const eu = quem(sessao).id
    const minha: any = await Comissao.findById(eu).lean()
    if (!minha?.escaloes?.length) return NextResponse.json(null)

    // Conta quando o cliente paga: os pagamentos deste mês das reservas de que é responsável, sem o IVA de cada reserva
    const mes = diaLisboa(new Date()).slice(0, 7)
    const bookings: any[] = await Booking.find({ 'responsavel.id': eu, tipo: { $ne: 'sale' }, 'pagamentos.data': { $gte: new Date(Date.parse(`${mes}-01`) - 86_400_000) } })
      .select('linhas descontoCentimos pagamentos').lean()
    let base = 0
    for (const b of bookings) {
      const t = totais(b)
      const doMes = totais({ pagamentos: b.pagamentos.filter((p: any) => diaLisboa(new Date(p.data)).startsWith(mes)) }).pago
      if (t.bruto > 0) base += (doMes * t.liquido) / t.bruto
    }
    return NextResponse.json({ base: Math.round(base), ...comissao(Math.round(base), minha.escaloes) })
  } catch (e) {
    console.error('Erro na comissão:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// PUT { id, escaloes: [{ de, percentagem }] } -> percentagens de um trabalhador (só admin); lista vazia = sem comissão
export async function PUT(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'admin' }, { status: 403 })
  const b = await req.json().catch(() => null)
  if (!mongoose.Types.ObjectId.isValid(b?.id) || !Array.isArray(b.escaloes) || b.escaloes.length > 20) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  const escaloes = b.escaloes.map((e: any) => ({ de: Math.round(Number(e?.de)), percentagem: Number(e?.percentagem) }))
  if (escaloes.some((e: any) => !(e.de >= 0 && e.percentagem > 0 && e.percentagem <= 100))) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  try {
    if (!(await getEmployeeById(b.id))) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    await ligarBD()
    escaloes.sort((x: any, y: any) => x.de - y.de)
    await Comissao.updateOne({ _id: b.id }, { $set: { escaloes, alteradoPor: quem(sessao) } }, { upsert: true })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao gravar comissão:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
