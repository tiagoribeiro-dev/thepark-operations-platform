import Booking from '@/models/crm/Booking'
import Produto from '@/models/crm/Produto'
import { validarBooking, totais, sincronizarReserva, estaFaturada, SEM_EMISSAO } from './bookings'
import { camposDoGrupo } from './campos'
import { cabeNosCampos, horasBloqueadas } from './disponibilidade'
import { aTempo } from './alterarReserva'
import { docsDaConta, podeCreditar } from './contaCorrente'
import { porFaturar } from './faturacao'
import { mudarParticipantes } from './participantes'
import { registarHistorico, diferencas } from './historico'

// O que ocupa nos campos de jogo: se isto não mudar, não é preciso ver se as horas estão bloqueadas
const lugar = (b: any) => JSON.stringify([b.tipo, b.data, b.hora, b.pessoas, b.horasMarcadas ? b.horas : 0, b.campos ?? [], ['cancelled', 'no_show'].includes(b.estado)])

/** Editar uma reserva (a equipa no Office, ou o cliente na página de alterar a reserva). O corpo junta-se ao registo atual e é validado como um todo.
 *  Se mudar o nº de pessoas, os produtos por pessoa mudam com ele. Devolve [estado HTTP, resposta]. */
export async function editarBooking(id: string, corpo: Record<string, any>, autor: { id: string; nome: string }): Promise<[number, Record<string, unknown>]> {
  const antes: any = await Booking.findById(id).lean()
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
  const menosNaConta = d.pessoas < (antes.pessoas ?? 0) && docsDaConta(antes, 'FT').length > 0
  const dentroDoPrazo = aTempo(antes.data, antes.hora)
  let mudanca = { linhas: antes.linhas, nomes: [] as string[], sobram: 0 }
  if (mudouPessoas) {
    const porPessoa = await Produto.find({ _id: { $in: antes.linhas.map((l: any) => l.produto).filter(Boolean) }, porPessoa: true }).lean<any[]>()
    const livres = porFaturar(antes).linhas
    const t = totais(antes)
    mudanca = mudarParticipantes(antes.linhas, antes.pessoas ?? 0, d.pessoas, porPessoa, (l: any) => (menosNaConta ? !dentroDoPrazo || (!livres.includes(l) && !podeCreditar(antes, l._id)) : !livres.includes(l)), t.bruto > 0 && t.emFalta <= 0)
    novo.linhas = mudanca.linhas
    novo.descricao = mudanca.nomes.reduce((s, n) => s.replace(`${antes.pessoas}x ${n}`, `${d.pessoas}x ${n}`), d.descricao)
  }
  const r = await Booking.updateOne({ _id: id, ...(mudouPessoas ? { updatedAt: antes.updatedAt, ...SEM_EMISSAO } : {}) }, { $set: novo }, { runValidators: true })
  if (!r.matchedCount) return [409, { error: 'mudou' }]

  const depois: any = await Booking.findById(id).lean()
  const reserva = await sincronizarReserva(depois)
  if (String(reserva ?? '') !== String(depois.reservaOperacional ?? '')) {
    await Booking.updateOne({ _id: id }, reserva ? { $set: { reservaOperacional: reserva } } : { $unset: { reservaOperacional: 1 } })
  }

  const campos = Object.keys(d)
  const pick = (o: any) => Object.fromEntries(campos.map(k => [k, o?.[k]]))
  await registarHistorico('booking', id, 'alterado', autor, diferencas(pick(antes), pick(depois)))

  // Cancelar a Booking de uma Enquiry não mexe na Enquiry (fica o registo de que chegou a Booked)
  if (!mudouPessoas) return [200, { ok: true }]
  const precisam = camposDoGrupo(d.pessoas).campos
  return [200, {
    ok: true,
    participantes: {
      de: antes.pessoas ?? 0, para: d.pessoas, emFalta: totais(depois).emFalta, sobram: mudanca.sobram,
      semProdutos: antes.linhas.length > 0 && !mudanca.nomes.length,
      campos: temLugar ? 0 : precisam,
      foraDoPrazo: menosNaConta && !dentroDoPrazo,
    },
  }]
}
