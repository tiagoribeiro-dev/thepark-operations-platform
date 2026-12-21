// Lê da base de dados o que os dashboards (e os relatórios) precisam (só servidor).
import { leadsDe } from './responsaveis'
import Enquiry, { FASES_FECHADAS, ORIGENS_ENQUIRY } from '@/models/crm/Enquiry'
import Historico from '@/models/crm/Historico'
import Atividade from '@/models/crm/Atividade'
import EmailMensagem from '@/models/crm/EmailMensagem'
import Booking, { TIPOS_BOOKING } from '@/models/crm/Booking'
import Produto from '@/models/crm/Produto'
import Autoconsumo from '@/models/crm/Autoconsumo'
import Reservation from '@/models/Reservation'
import { SEM_TESTES } from './testes'
import { diasEntre, dozeMeses, estatisticasLeads, estatisticasReservas, somarDias, type Lead, type Mudanca, type Reserva } from './estatisticas'

export type Filtros = { de: string; ate: string; tipoCliente?: string; origem?: string; responsavel?: string; tipo?: string }

/** Filtros vindos de fora (endereço ou IA): null se as datas não prestam, e o que não existe na lista não conta. */
export function lerFiltros(ler: (nome: keyof Filtros) => unknown): Filtros | null {
  const texto = (nome: keyof Filtros) => String(ler(nome) ?? '')
  const de = texto('de'), ate = texto('ate')
  const n = [de, ate].every(d => /^\d{4}-\d{2}-\d{2}$/.test(d)) ? diasEntre(de, ate) : 0
  if (!(n >= 1 && n <= 1200)) return null
  const um = (lista: readonly string[], nome: keyof Filtros) => lista.find(x => x === texto(nome))
  return { de, ate, tipoCliente: um(['B2B', 'B2C'], 'tipoCliente'), origem: um(ORIGENS_ENQUIRY, 'origem'), tipo: um(TIPOS_BOOKING, 'tipo'), responsavel: texto('responsavel').slice(0, 100) || undefined }
}

/** Primeiro dia que é preciso ler: cobre o período, o anterior (para comparar) e os 12 meses dos gráficos */
const inicio = ({ de, ate }: Filtros) => [somarDias(de, -diasEntre(de, ate)), `${dozeMeses(ate)[0]}-01`].sort()[0]
/** Datas/horas com um dia de folga de cada lado: o corte certo faz-se depois, na hora de Lisboa */
const comFolga = (de: string, ate: string) => ({ $gte: new Date(`${somarDias(de, -1)}T00:00:00Z`), $lt: new Date(`${somarDias(ate, 2)}T00:00:00Z`) })

/** visiveis = as leads que a pessoa pode ver (lib/crm/acessoLeads.ts) */
export async function dadosLeads(f: Filtros, visiveis: Record<string, unknown>) {
  const filtro: Record<string, unknown> = { ...visiveis }
  if (f.tipoCliente) filtro.tipoCliente = f.tipoCliente
  if (f.origem) filtro.origem = f.origem
  if (f.responsavel) filtro.$and = [leadsDe(f.responsavel, 'nome')]
  const campos = 'fase faseAnterior faseDesde createdAt contactadaEm ultimoMovimento dataPretendida tipoCliente tipoEvento origem motivoPerda motivoPerdaTexto nome apelido empresa responsavel.nome outrosResponsaveis.nome proveniencia'
  const [recentes, abertas, todasAtividades, todosEmails, equipa, outros] = await Promise.all([
    Enquiry.find({ ...filtro, createdAt: comFolga(inicio(f), f.ate) }).select(campos).lean<any[]>(),
    Enquiry.find({ ...filtro, fase: { $nin: FASES_FECHADAS } }).select(campos).lean<any[]>(),
    Atividade.find({ createdAt: comFolga(f.de, f.ate) }).select('tipo resultado concluida dataLimite responsavel utilizador entidade entidadeId').lean<any[]>(),
    EmailMensagem.find({ direcao: 'enviado', data: comFolga(f.de, f.ate) }).select('utilizador entidade entidadeId').lean<any[]>(),
    Enquiry.distinct('responsavel.nome'),
    Enquiry.distinct('outrosResponsaveis.nome'),
  ])
  // O que se fez em leads entretanto apagadas (as de teste) não conta como trabalho
  const mexidas = [...todasAtividades, ...todosEmails].filter(x => x.entidade === 'enquiry').map(x => x.entidadeId)
  const existem = new Set((await Enquiry.distinct('_id', { _id: { $in: mexidas } })).map(String))
  const conta = (x: any) => x.entidade !== 'enquiry' || existem.has(x.entidadeId)
  const atividades = todasAtividades.filter(conta), emails = todosEmails.filter(conta)
  const historico = await Historico.find({ entidade: 'enquiry', entidadeId: { $in: recentes.map(l => String(l._id)) }, 'alteracoes.campo': 'fase' })
    .sort({ createdAt: 1 }).select('entidadeId alteracoes createdAt').lean<any[]>()
  const mudancas = new Map<string, Mudanca[]>()
  for (const h of historico) for (const a of h.alteracoes) {
    if (a.campo !== 'fase') continue
    const lista = mudancas.get(h.entidadeId) ?? []
    lista.push({ de: a.de ?? '', para: a.para ?? '', em: h.createdAt })
    mudancas.set(h.entidadeId, lista)
  }
  const comMudancas = (l: any): Lead => ({ ...l, mudancas: mudancas.get(String(l._id)) ?? [] })

  // O que cada pessoa fez no período
  const agora = new Date()
  const hoje = agora.toISOString().slice(0, 10)
  const trabalho = new Map<string, { chamadas: number; atendidas: number; emails: number; notas: number; tarefas: number; feitas: number; atrasadas: number }>()
  const de = (nome?: string) => {
    const k = nome || '—'
    if (!trabalho.has(k)) trabalho.set(k, { chamadas: 0, atendidas: 0, emails: 0, notas: 0, tarefas: 0, feitas: 0, atrasadas: 0 })
    return trabalho.get(k)!
  }
  for (const a of atividades) {
    if (a.tipo === 'call') { const t = de(a.utilizador?.nome); t.chamadas++; if (a.resultado === 'answered') t.atendidas++ }
    if (a.tipo === 'note' && a.utilizador?.id) de(a.utilizador.nome).notas++ // sem id foi o cliente, ao aceitar a pré-reserva
    if (a.tipo === 'task') {
      const t = de(a.responsavel?.nome ?? a.utilizador?.nome)
      t.tarefas++
      if (a.concluida) t.feitas++
      else if (a.dataLimite && a.dataLimite < hoje) t.atrasadas++
    }
  }
  for (const e of emails) de(e.utilizador?.nome).emails++

  return {
    ...estatisticasLeads(recentes.map(comMudancas), abertas.map(comMudancas), f.de, f.ate, agora),
    trabalho: Array.from(trabalho, ([nome, t]) => ({ nome, ...t })),
    equipa: Array.from(new Set([...equipa, ...outros] as string[])).filter(Boolean).sort(),
  }
}

const TIPO_ANTIGO: Record<string, string> = { birthday: 'kids_party', teambuilding: 'teambuilding', experiencia: 'experience' }

export async function dadosReservas(f: Filtros) {
  const filtro: Record<string, unknown> = { ...SEM_TESTES }
  if (f.tipoCliente) filtro.tipoCliente = f.tipoCliente
  if (f.tipo) filtro.tipo = f.tipo
  const desde = inicio(f)
  const [bookings, antigas, produtos, consumos, clientes] = await Promise.all([
    Booking.find({ ...filtro, $or: [{ data: { $gte: desde, $lte: f.ate } }, { 'pagamentos.data': comFolga(f.de, f.ate) }] })
      .select('estado tipo origem data hora pessoas tipoCliente linhas descontoCentimos pagamentos criadoPor.nome cliente createdAt codigoPromocional').lean<any[]>(),
    // As do BookNow não dizem se são de empresa ou particular
    f.tipoCliente ? [] : Reservation.find({ bookingId: { $exists: false }, date: { $gte: desde, $lte: f.ate } }).select('eventType date startTime people').lean<any[]>(),
    Produto.find().select('codigo categoria').lean<any[]>(),
    Autoconsumo.find({ data: { $gte: f.de, $lte: f.ate } }).select('quem linhas').lean<any[]>(),
    Booking.aggregate([
      { $match: { ...SEM_TESTES, cliente: { $ne: null }, tipo: { $ne: 'sale' }, estado: { $nin: ['cancelled', 'no_show'] }, data: { $lte: f.ate } } },
      { $group: { _id: '$cliente', primeira: { $min: '$data' }, ultima: { $max: '$data' } } },
      { $match: { ultima: { $gte: f.de } } },
    ]),
  ])
  const reservas: Reserva[] = [
    ...bookings.map(b => ({ ...b, linhas: b.linhas ?? [], pagamentos: b.pagamentos ?? [] })),
    ...antigas.map(r => ({ estado: 'completed', tipo: TIPO_ANTIGO[r.eventType] ?? 'other', data: r.date ?? '', hora: r.startTime ?? '', pessoas: r.people ?? 0, linhas: [], pagamentos: [], antiga: true }))
      .filter(r => !f.tipo || r.tipo === f.tipo),
  ]
  const equipa = new Map<string, { qtd: number; valor: number }>()
  for (const c of consumos) for (const l of c.linhas) {
    const x = equipa.get(c.quem?.nome ?? '') ?? { qtd: 0, valor: 0 }
    equipa.set(c.quem?.nome ?? '', { qtd: x.qtd + l.quantidade, valor: x.valor + l.quantidade * (l.precoCentimos ?? 0) })
  }
  return {
    ...estatisticasReservas(reservas, new Map(produtos.map(p => [String(p._id), p])), f.de, f.ate),
    clientes: { novos: clientes.filter(c => c.primeira >= f.de).length, voltaram: clientes.filter(c => c.primeira < f.de).length },
    autoconsumo: Array.from(equipa, ([nome, x]) => ({ nome, ...x })).sort((a, b) => b.valor - a.valor),
  }
}

export type DadosLeads = Awaited<ReturnType<typeof dadosLeads>>
export type DadosReservas = Awaited<ReturnType<typeof dadosReservas>>
