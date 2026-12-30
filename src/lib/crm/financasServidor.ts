// Lê o que a Gestão Financeira precisa (só servidor).
import FaturaCloudware from '@/models/crm/FaturaCloudware'
import Despesa from '@/models/crm/Despesa'
import GastoAnuncio from '@/models/crm/GastoAnuncio'
import Booking from '@/models/crm/Booking'
import HorasMarcacao from '@/models/HorasMarcacao'
import HorasCorrecao from '@/models/HorasCorrecao'
import HorasLivro from '@/models/HorasLivro'
import HorasLivroNome from '@/models/HorasLivroNome'
import HorasRegisto from '@/models/HorasRegisto'
import { getEmployees } from '@/lib/employeeService'
import { foraDoHorario } from '@/lib/permissoes'
import { IDS_EXCLUIDOS, centimosAPagar, juntarLivros } from '@/lib/horas/regras'
import { categoriasDosProdutos, documentosEntre, lerDocumento } from './faturacao'
import { dadosDoAno } from './comissoesDoAno'
import { outroMes } from './comissoes'
import { semEspacos } from './documentos'
import { diaLisboa } from './estatisticas'
import { totais } from './precos'
import { SEM_TESTES } from './testes'
import { lerFatura, type Dados } from './financas'

/** Traz do Cloudware as faturas novas e o que mudou nas outras (anuladas, pagas). Devolve quando foi a última vez. */
export async function atualizarFaturas(agora = new Date()): Promise<Date> {
  const ultima = (await FaturaCloudware.findOne().sort({ vistaEm: -1 }).select('vistaEm').lean<any>())?.vistaEm as Date | undefined
  if (ultima && agora.getTime() - ultima.getTime() < 10 * 60_000) return ultima
  const hoje = diaLisboa(agora)
  const desde = [`${outroMes(hoje.slice(0, 7), -1)}-01`, ultima ? diaLisboa(ultima) : hoje].sort()[0]
  const [lista, categorias, guardadas, antigasPorPagar] = await Promise.all([
    documentosEntre(desde, hoje),
    categoriasDosProdutos(),
    FaturaCloudware.find({ dia: { $gte: desde } }).select('anulada porPagar').lean<any[]>(),
    FaturaCloudware.find({ dia: { $lt: desde }, porPagar: { $gt: 0 }, anulada: false }).select('_id').lean<any[]>(),
  ])
  const porId = new Map(guardadas.map(g => [g._id, g]))
  const cent = (v: unknown) => Math.round(Number(v || 0) * 100)
  const ler = lista.filter(d => /^(F[TRS]|NC)/.test(d.number)).filter(d => {
    const g = porId.get(Number(d.id))
    return !g || g.anulada !== (d.status === 'A') || (!d.number.startsWith('NC') && g.porPagar !== cent(d.total_unpaid))
  }).map(d => Number(d.id)).concat(antigasPorPagar.map(g => g._id))
  for (let i = 0; i < ler.length; i += 5) {
    const docs = await Promise.all(ler.slice(i, i + 5).map(id => lerDocumento(id, 'normal')))
    await FaturaCloudware.bulkWrite(docs.filter(Boolean).map(d => {
      const { _id, ...f } = lerFatura(d, id => categorias.get(id))
      return { updateOne: { filter: { _id }, update: { $set: f }, upsert: true } }
    }) as any)
  }
  // Só no fim: se falhar a meio, a próxima vez volta a procurar desde a última que correu bem
  await FaturaCloudware.updateMany({ dia: { $gte: desde } }, { $set: { vistaEm: agora } })
  return agora
}

/** Os minutos que a equipa trabalhou, por dia. Contam as horas que cada um escreveu; num mês em que não escreveu nenhuma, as do relógio. */
async function minutosPorDia(de: string, ate: string) {
  const dias = { $gte: de, $lte: ate }
  const [marcacoes, correcoes, livrosBD, nomes, registos] = await Promise.all([
    HorasMarcacao.find({ employeeId: { $nin: IDS_EXCLUIDOS } }).select('key employeeId name date minutes').lean<any[]>(),
    HorasCorrecao.find().select('key minutes').lean<any[]>(),
    HorasLivro.find({ employeeId: { $nin: IDS_EXCLUIDOS }, month: { $gte: de.slice(0, 7), $lte: ate.slice(0, 7) } }).lean<any[]>(),
    HorasLivroNome.find().lean<any[]>(),
    HorasRegisto.find({ date: dias }).lean<any[]>(),
  ])
  const { livros, semLigacao } = juntarLivros(marcacoes, livrosBD, nomes, registos)
  const corrigidas = new Map(correcoes.map(c => [c.key, c.minutes]))
  const soma = new Map<string, number>()
  const juntar = (dia: string, minutos: number) => { if (dia >= de && dia <= ate) soma.set(dia, (soma.get(dia) ?? 0) + minutos) }
  for (const mes of Object.values(livros)) for (const l of Object.values(mes)) for (const d of l.days) juntar(d.date, d.minutes)
  for (const l of Object.values(semLigacao)) for (const d of l) juntar(d.date, d.minutes)
  for (const m of marcacoes) if (!livros[m.date.slice(0, 7)]?.[String(m.employeeId)]) juntar(m.date, corrigidas.get(m.key) ?? m.minutes ?? 0)
  return Array.from(soma, ([dia, minutos]) => ({ dia, minutos }))
}

/** O mesmo que faturadoNoMes, mas da cópia: o Cloudware leva uns 6 segundos a responder */
export const faturadoGuardado = async (mes: string) =>
  (await FaturaCloudware.find({ dia: { $gte: `${mes}-01`, $lte: `${mes}-31` }, anulada: false }).select('numero quando liquido').lean<any[]>())
    .map(f => ({ quando: f.quando as string, centimos: f.liquido as number, numero: semEspacos(f.numero) }))

/** As comissões de quem as recebe (os hosts), no dia em que o cliente pagou. O Office só as conta desde dezembro de 2026. */
async function comissoes(de: string, ate: string) {
  const anos: string[] = []
  for (let a = Math.max(2026, Number(de.slice(0, 4))); a <= Number(ate.slice(0, 4)); a++) anos.push(String(a))
  const [equipa, ...porAno] = await Promise.all([getEmployees(), ...anos.map(a => dadosDoAno(a === ate.slice(0, 4) ? ate.slice(0, 7) : `${a}-12`, undefined, faturadoGuardado))])
  const recebem = new Set(equipa.filter(e => !foraDoHorario(e.role)).map(e => e.id))
  return porAno.flatMap(a => a.vendas).filter(v => v.valor && recebem.has(v.pessoa)).map(v => ({ dia: v.pagoEm, custo: 'comissoes' as const, valor: v.valor }))
}

export async function lerDados(de: string, ate: string): Promise<Dados> {
  const dias = { $gte: de, $lte: ate }
  const validas = { dia: dias, anulada: false }
  const [vendas, iva, porReceber, anuncios, despesas, reservas, horas, dasComissoes] = await Promise.all([
    FaturaCloudware.aggregate([{ $match: validas }, { $unwind: '$itens' }, { $group: { _id: { dia: '$dia', grupo: '$itens.grupo' }, bruto: { $sum: '$itens.bruto' }, liquido: { $sum: '$itens.liquido' } } }]),
    FaturaCloudware.aggregate([{ $match: validas }, { $unwind: '$taxas' }, { $group: { _id: { dia: '$dia', taxa: '$taxas.taxa' }, base: { $sum: '$taxas.base' }, iva: { $sum: '$taxas.iva' } } }]),
    FaturaCloudware.find({ porPagar: { $gt: 0 }, anulada: false }).sort({ vence: 1 }).select('numero dia vence porPagar').lean<any[]>(),
    GastoAnuncio.aggregate([{ $match: { dia: dias, gasto: { $gt: 0 } } }, { $group: { _id: '$dia', valor: { $sum: '$gasto' } } }]),
    Despesa.find().sort({ mensal: -1, dia: -1 }).select('nome categoria valorCentimos taxaIva mensal dia fim').lean<any[]>(),
    Booking.find({ ...SEM_TESTES, data: dias, estado: { $nin: ['cancelled', 'no_show'] }, tipo: { $ne: 'sale' } }).select('data tipo pessoas linhas.quantidade linhas.precoCentimos linhas.taxaIva linhas.descontoCentimos descontoCentimos').lean<any[]>(),
    minutosPorDia(de, ate),
    comissoes(de, ate),
  ])
  return {
    vendas: vendas.map(({ _id, ...v }) => ({ ..._id, ...v })),
    iva: iva.map(({ _id, ...v }) => ({ ..._id, ...v })),
    porReceber: porReceber.map(f => ({ numero: f.numero, dia: f.dia, vence: f.vence, valor: f.porPagar })),
    custos: [...horas.map(h => ({ dia: h.dia, custo: 'horas' as const, valor: centimosAPagar(h.minutos) })), ...dasComissoes, ...anuncios.map(a => ({ dia: a._id, custo: 'anuncios' as const, valor: a.valor }))],
    horas,
    despesas: despesas.map(d => ({ ...d, _id: String(d._id) })),
    reservas: reservas.map(r => ({ dia: r.data, tipo: r.tipo, pessoas: r.pessoas ?? 0, valor: totais(r).liquido })),
  }
}

/** Os produtos que mais se venderam num período, sem IVA */
export const produtosMaisVendidos = async (de: string, ate: string): Promise<{ titulo: string; grupo: string; qtd: number; liquido: number }[]> =>
  (await FaturaCloudware.aggregate([
    { $match: { dia: { $gte: de, $lte: ate }, anulada: false } }, { $unwind: '$itens' },
    { $group: { _id: { titulo: '$itens.titulo', grupo: '$itens.grupo' }, qtd: { $sum: '$itens.qtd' }, liquido: { $sum: '$itens.liquido' } } },
    { $match: { liquido: { $gt: 0 } } }, { $sort: { liquido: -1 } }, { $limit: 20 },
  ])).map(({ _id, ...x }) => ({ ..._id, ...x }))
