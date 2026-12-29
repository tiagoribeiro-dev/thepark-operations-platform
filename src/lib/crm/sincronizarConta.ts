// Traz do Cloudware os recibos que a equipa ou a contabilidade fizeram lá, para a reserva ficar paga também no Office. Só servidor.
import Booking from '@/models/crm/Booking'
import { inicio } from './alterarReserva'
import { SEM_EMISSAO } from './bookings'
import { contaLigada, docsDaConta, porAcertar, queSomam } from './contaCorrente'
import { semEspacos } from './documentos'
import { estaAnulado, eur, lerDocumento, metodoDoPos, metodosPos, modo, procurarDocumento } from './faturacao'
import { confirmarSePagou } from './emailConfirmacao'
import { registarHistorico } from './historico'
import { totais } from './precos'

const CLOUDWARE = { id: '', nome: 'Cloudware' }

/** Os recibos das faturas a crédito (FT) desta reserva, as do Office e as juntadas à mão. Devolve quantos entraram.
 *  Se o valor não bater certo com a reserva não mexe em nada: fica para a equipa ver. */
export async function sincronizarConta(id: string): Promise<number> {
  const b: any = await Booking.findOne({ _id: id, ...SEM_EMISSAO }).lean()
  if (!b) return 0
  const m = modo()
  const juntadas = await Promise.all((b.documentos ?? []).filter((n: string) => /^FT/.test(semEspacos(n))).map(procurarDocumento))
  const fts = (await Promise.all([
    ...docsDaConta(b, 'FT', m).map(async f => ({ modo: f.modo as string, d: await lerDocumento(f.id, f.modo) })),
    ...juntadas.map(async (d: any) => ({ modo: 'normal', d: d && (await lerDocumento(d.id, 'normal')) })),
  ])).filter(f => f.d && !estaAnulado(f.d))
  const daReserva = new Set(fts.map(f => semEspacos(f.d.number)))
  const vistos = new Set([...docsDaConta(b, 'RG', m), ...b.pagamentos.map((p: any) => ({ numero: p.fatura }))].map(x => semEspacos(x.numero ?? '')))
  const novos = fts.flatMap(f => (f.d.related_docs ?? []).filter((r: any) => /^RG/.test(r.number) && !estaAnulado(r) && !vistos.has(semEspacos(r.number))).map((r: any) => ({ id: r.id as number, modo: f.modo })))

  for (const { id: recibo, modo: doRecibo } of novos) {
    const r = await lerDocumento(recibo, doRecibo)
    // Um recibo que também paga faturas de outras reservas: não se sabe quanto é desta
    if (!(r.related_docs ?? []).every((x: any) => daReserva.has(semEspacos(x.number)))) continue
    const centimos = Math.round(Number(r.amount_gross) * 100)
    const { semRecibo } = porAcertar(b, m)
    const certos = queSomam(semRecibo, centimos)
    const metodos = await metodosPos()
    const partes = (r.payments ?? []).map((p: any) => ({ metodo: metodoDoPos(p.id, metodos), valorCentimos: Math.round(Number(p.amount) * 100) }))
    const entram = partes.reduce((s: number, p: any) => s + p.valorCentimos, 0) === centimos ? partes : [{ metodo: partes[0]?.metodo ?? 'other', valorCentimos: centimos }]
    const quando = r.local_time ? inicio(r.local_time.slice(0, 10), r.local_time.slice(11, 16)) : new Date()
    // O pagamento já estava registado (fica com o nº do recibo) ou ainda não
    if (!certos.length && (semRecibo.length || centimos > totais(b).emFalta)) continue
    const escrito = await Booking.updateOne(
      { _id: b._id, updatedAt: b.updatedAt, ...SEM_EMISSAO },
      certos.length
        ? { $set: { 'pagamentos.$[p].fatura': r.number } }
        : { $push: { pagamentos: { $each: entram.map((p: any) => ({ ...p, data: quando, nota: 'Recibo feito no Cloudware', fatura: r.number, utilizador: CLOUDWARE })) } } },
      certos.length ? { arrayFilters: [{ 'p._id': { $in: certos.map(p => p._id) } }] } : {},
    )
    if (!escrito.modifiedCount) return 0 // alguém mexeu na reserva agora: fica para a próxima
    await registarHistorico('booking', String(b._id), 'alterado', CLOUDWARE, [{ campo: 'pagamento', de: null, para: `${eur(centimos)} € · ${r.number}` }])
    await confirmarSePagou(id, CLOUDWARE).catch(e => console.error('Erro ao confirmar a reserva:', e))
    return 1 + (await sincronizarConta(id))
  }
  return 0
}

/** Todas as reservas com faturas a crédito por pagar (de 15 em 15 minutos, ver vercel.json). */
// shortcut: uma de cada vez, chega para dezenas de contas abertas; passar a ler os recibos do dia de uma só vez se forem centenas
export async function sincronizarContas() {
  if (!contaLigada()) return null
  const abertas: any[] = await Booking.find({ estado: { $ne: 'cancelled' }, $or: [{ 'fatura.numero': /^FT/ }, { 'faturasAntigas.numero': /^FT/ }, { documentos: /^FT/ }] })
    .select('estado tipo linhas descontoCentimos pagamentos documentos fatura faturasAntigas').lean()
  let entraram = 0
  for (const b of abertas.filter(x => totais(x).emFalta > 0 || porAcertar(x).recibo > 0)) {
    entraram += await sincronizarConta(String(b._id)).catch(e => { console.error('Erro ao ler a conta no Cloudware:', b._id, e?.message ?? e); return 0 })
  }
  return entraram
}
