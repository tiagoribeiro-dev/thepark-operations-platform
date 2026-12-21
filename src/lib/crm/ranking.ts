// Ranking por pontos para o Criar Horários (reservas criadas, leads criadas e vendas no bar). Só servidor.
import Booking from '@/models/crm/Booking'
import Enquiry from '@/models/crm/Enquiry'
import { SEM_TESTES } from './testes'
import { outroMes, pontuacoes, rankingDeVendas, vendasPagas } from './comissoes'

// Um dia de folga de cada lado por causa do fuso horário; o mês certo vê-se depois em hora de Lisboa
const intervalo = (mes: string) => ({ $gte: new Date(Date.parse(`${mes}-01`) - 86_400_000), $lt: new Date(Date.parse(`${outroMes(mes, 1)}-01`) + 86_400_000) })

/** Quantos documentos cada pessoa criou nesse mês (hora de Lisboa) */
async function criados(modelo: typeof Booking, mes: string, ids: string[], extra: Record<string, unknown>) {
  const l = await modelo.aggregate([
    { $match: { createdAt: intervalo(mes), 'criadoPor.id': { $in: ids }, ...SEM_TESTES, ...extra } },
    { $match: { $expr: { $eq: [{ $dateToString: { date: '$createdAt', format: '%Y-%m', timezone: 'Europe/Lisbon' } }, mes] } } },
    { $group: { _id: '$criadoPor.id', n: { $sum: 1 } } },
  ])
  return Object.fromEntries(l.map(x => [x._id, x.n])) as Record<string, number>
}

export async function rankingDoMes(mes: string, pessoas: { id: string; name: string }[], produtoDe: (p: unknown) => any) {
  const ids = pessoas.map(p => p.id)
  const [reservas, leads, pagas] = await Promise.all([
    criados(Booking, mes, ids, { tipo: { $ne: 'sale' }, estado: { $ne: 'cancelled' } }),
    criados(Enquiry as any, mes, ids, { email: { $not: /@example\.com$/ } }), // as leads de demonstração não contam
    Booking.find({ pagamentos: { $elemMatch: { data: intervalo(mes) } }, ...SEM_TESTES }).select('tipo responsavel partilha criadoPor criouLead linhas descontoCentimos pagamentos').lean(),
  ])
  const barCentimos: Record<string, number> = {}
  for (const v of vendasPagas(pagas as any[], produtoDe)) if (v.mes === mes && v.tipo === 'bar') barCentimos[v.pessoa] = (barCentimos[v.pessoa] ?? 0) + v.base
  const pontos = pontuacoes(ids, { reservas, leads, barCentimos })
  const porId = new Map(pontos.map(p => [p.id, p]))
  return rankingDeVendas(Object.fromEntries(pontos.map(p => [p.id, p.pontos])))
    .map(x => ({ ...x, ...porId.get(x.id)!, nome: pessoas.find(p => p.id === x.id)!.name }))
}

