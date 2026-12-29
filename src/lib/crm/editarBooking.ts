import Booking from '@/models/crm/Booking'
import Produto from '@/models/crm/Produto'
import { validarBooking, totais, sincronizarReserva, estaFaturada, SEM_EMISSAO } from './bookings'
import { camposDoGrupo } from './campos'
import { cabeNosCampos, horasBloqueadas } from './disponibilidade'
import { docsDaConta, podeCreditar } from './contaCorrente'
import { porFaturar } from './faturacao'
import { mudarParticipantes } from './participantes'
import { MIN_GRUPO } from './grupos'
import { opcoesCodigos } from './codigos'
import { aTempo, deGrupo, lerPedido, porDevolver, regrasNovas, temSinal } from './regras'
import { registarHistorico, diferencas } from './historico'

// O que ocupa nos campos de jogo: se isto não mudar, não é preciso ver se as horas estão bloqueadas
const lugar = (b: any) => JSON.stringify([b.tipo, b.data, b.hora, b.pessoas, b.horasMarcadas ? b.horas : 0, b.campos ?? [], ['cancelled', 'no_show'].includes(b.estado)])

/** Editar uma reserva (a equipa no Office, ou o cliente na página de alterar a reserva). O corpo junta-se ao registo atual e é validado como um todo.
 *  Se mudar o nº de pessoas, os produtos por pessoa mudam com ele. Devolve [estado HTTP, resposta].
 *  Com as regras novas ligadas (./regras), a menos de 48 horas do início o valor e o dia ficam presos: corpo.prazo = 'manter' (mudam só as pessoas)
 *  ou 'baixar' (exceção de um gestor), corpo.excecao = um gestor deixa mudar o dia, corpo.pedidoEm = quando o cliente pediu. */
export async function editarBooking(id: string, corpo: Record<string, any>, autor: { id: string; nome: string }, { gestor = false, cancelar = false } = {}): Promise<[number, Record<string, unknown>]> {
  const [op, antes]: any[] = await Promise.all([opcoesCodigos(), Booking.findById(id).lean()])
  if (!antes) return [404, { error: 'nao_encontrado' }]
  const v = validarBooking({
    ...antes,
    ...corpo,
    // Uma reserva feita no site não dá comissão: a origem "website" não se tira nem se põe à mão
    origem: [antes.origem, corpo.origem].includes('website') ? antes.origem : corpo.origem ?? antes.origem,
    festa: { ...antes.festa, ...(corpo.festa ?? {}) },
    empresa: { ...antes.empresa, ...(corpo.empresa ?? {}) },
  })
  if (!v.dados) return [400, { error: v.erro }]
  const d = v.dados

  if (estaFaturada(antes) && d.descontoCentimos !== (antes.descontoCentimos ?? 0)) return [409, { error: 'faturada' }]

  const novas = regrasNovas(antes, op)
  const deixouDeEstar = antes.estado === 'cancelled' && d.estado !== 'cancelled'
  if (deixouDeEstar && (antes.cancelamento?.emitido > 0 || docsDaConta(antes, 'NC').length)) return [409, { error: 'reativar' }]
  if (op.vouchers && !cancelar && antes.tipo !== 'sale' && d.estado === 'cancelled' && antes.estado !== 'cancelled') return [409, { error: 'usar_cancelar' }]
  const confirmada = novas && antes.estado === 'provisional' && d.estado === 'booked'
  if (confirmada && deGrupo(antes) && !temSinal(totais(antes)) && !gestor) return [409, { error: 'sinal' }]

  const pedido = lerPedido(corpo.pedidoEm, antes)
  if (pedido === null) return [400, { error: 'pedido' }]
  const dentroDoPrazo = aTempo(antes.data, antes.hora, pedido)
  const menosPessoas = antes.tipo !== 'sale' && d.pessoas < (antes.pessoas ?? 0)
  const preso = novas && !dentroDoPrazo && (deGrupo(antes) || antes.pagamentos.length > 0 || estaFaturada(antes))
  const manter = preso && menosPessoas && corpo.prazo === 'manter'
  const baixar = preso && menosPessoas && corpo.prazo === 'baixar' && gestor
  if (preso && menosPessoas && !manter && !baixar) return [409, { error: 'prazo', gestor }]
  const outroDia = preso && d.data !== antes.data
  if (outroDia && !(gestor && corpo.excecao === true)) return [409, { error: 'prazo_dia', gestor }]

  const mudouLugar = lugar(d) !== lugar(antes)
  const bloqueada = !mudouLugar ? null : await horasBloqueadas(d, { lead: String(antes.enquiry ?? ''), booking: id })
  if (bloqueada && (bloqueada.fechado || corpo.forcar !== true)) return [409, { error: bloqueada.fechado ? 'fechado' : 'pre_reserva', nome: bloqueada.nome }]

  const novo: Record<string, unknown> = { ...d }
  if (d.descontoCentimos === antes.descontoCentimos) delete novo.descontoCentimos
  if (d.estado === 'cancelled' && antes.estado !== 'cancelled') novo.dataCancelamento = new Date()
  const mudouPessoas = antes.tipo !== 'sale' && d.pessoas !== (antes.pessoas ?? 0)
  // Noutra hora ou com mais pessoas pode não haver campos livres: a equipa confirma (forcar) ou desiste
  const soMenosPessoas = d.pessoas < (antes.pessoas ?? 0) && lugar({ ...d, pessoas: antes.pessoas }) === lugar(antes)
  const temLugar = !mudouLugar || soMenosPessoas || (await cabeNosCampos(d, { lead: String(antes.enquiry ?? ''), booking: id }))
  if (!temLugar && corpo.forcar !== true) return [409, { error: 'sem_espaco' }]
  // Há lugar: os campos escolhidos à mão já não chegam, fica com os livres que precisar
  if (mudouPessoas && temLugar && d.campos.length > 0 && d.campos.length < camposDoGrupo(d.pessoas).campos) novo.campos = []
  // Já com a fatura do total (conta-corrente): menos pessoas só contam se avisarem até 48 horas antes, e o valor acerta-se com nota de crédito
  const menosNaConta = menosPessoas && docsDaConta(antes, 'FT').length > 0
  let mudanca = { linhas: antes.linhas, nomes: [] as string[], sobram: 0 }
  if (mudouPessoas && !manter) {
    const porPessoa = await Produto.find({ _id: { $in: antes.linhas.map((l: any) => l.produto).filter(Boolean) }, porPessoa: true }).lean<any[]>()
    const livres = porFaturar(antes).linhas
    const t = totais(antes)
    // Regras novas: o que já foi faturado também desce, ao preço da fatura, e a diferença fica a favor do cliente
    const descem = novas && menosPessoas && !menosNaConta
    // As festas e os team buildings pagam sempre o mínimo contratado
    const doProduto = (p: any) => antes.linhas.reduce((s: number, l: any) => (String(l.produto) === String(p._id) ? s + l.quantidade : s), 0)
    const minimo = novas && ['kids_party', 'teambuilding'].includes(antes.tipo) && porPessoa.some(p => doProduto(p) >= MIN_GRUPO) ? MIN_GRUPO : 0
    mudanca = mudarParticipantes(
      antes.linhas, Math.max(minimo, antes.pessoas ?? 0), Math.max(minimo, d.pessoas), porPessoa,
      (l: any) => (menosNaConta ? !(dentroDoPrazo || baixar) || (!livres.includes(l) && !podeCreditar(antes, l._id)) : !descem && !livres.includes(l)),
      t.bruto > 0 && t.emFalta <= 0, (l: any) => descem && !livres.includes(l),
    )
    novo.linhas = mudanca.linhas
    novo.descricao = mudanca.nomes.reduce((s, n) => s.replace(`${antes.pessoas}x ${n}`, `${d.pessoas}x ${n}`), d.descricao)
  }
  const r = await Booking.updateOne({ _id: id, ...(mudouPessoas ? { updatedAt: antes.updatedAt, ...SEM_EMISSAO } : {}) }, { $set: novo, ...(deixouDeEstar && antes.cancelamento ? { $unset: { cancelamento: 1 } } : {}) }, { runValidators: true })
  if (!r.matchedCount) return [409, { error: 'mudou' }]

  const depois: any = await Booking.findById(id).lean()
  const reserva = await sincronizarReserva(depois)
  if (String(reserva ?? '') !== String(depois.reservaOperacional ?? '')) {
    await Booking.updateOne({ _id: id }, reserva ? { $set: { reservaOperacional: reserva } } : { $unset: { reservaOperacional: 1 } })
  }

  const campos = Object.keys(d)
  const pick = (o: any) => Object.fromEntries(campos.map(k => [k, o?.[k]]))
  await registarHistorico('booking', id, 'alterado', autor, [
    ...diferencas(pick(antes), pick(depois)),
    ...(corpo.pedidoEm && (menosPessoas || outroDia) ? [{ campo: 'pedido_recebido', de: null, para: new Date(pedido).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Lisbon' }) }] : []),
    ...(baixar || outroDia ? [{ campo: 'excecao', de: null, para: baixar ? 'Baixou o valor a menos de 48 horas' : 'Mudou o dia a menos de 48 horas' }] : []),
  ])

  // Cancelar a Booking de uma Enquiry não mexe na Enquiry (fica o registo de que chegou a Booked)
  if (!mudouPessoas) return [200, { ok: true, ...(confirmada ? { confirmada: true } : {}) }]
  const precisam = camposDoGrupo(d.pessoas).campos
  return [200, {
    ok: true,
    participantes: {
      de: antes.pessoas ?? 0, para: d.pessoas, emFalta: totais(depois).emFalta, sobram: mudanca.sobram,
      semProdutos: antes.linhas.length > 0 && !mudanca.nomes.length,
      campos: temLugar ? 0 : precisam,
      foraDoPrazo: manter || (menosNaConta && !dentroDoPrazo && !baixar),
      saldo: porDevolver(depois, novas, 0),
    },
  }]
}
