import { NextResponse } from 'next/server'
import Cliente from '@/models/crm/Cliente'
import Enquiry, { FASES_FECHADAS } from '@/models/crm/Enquiry'
import Atividade from '@/models/crm/Atividade'
import EmailMensagem from '@/models/crm/EmailMensagem'
import Booking from '@/models/crm/Booking'
import { nomesResponsaveis } from '@/lib/crm/responsaveis'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { sincronizarEmails } from '@/lib/crm/sincronizarEmails'
import { leadsMinhas } from '@/lib/crm/acessoLeads'
import { eGestor } from '@/lib/permissoes'

export const dynamic = 'force-dynamic'

const DIA = 86_400_000
const DIAS_PARADA = 3
const nome = (l: any) => (l ? [l.nome, l.apelido].filter(Boolean).join(' ') : '')

// GET -> tudo o que precisa de atenção na página inicial do CRM. Com ?emails=1 vai antes à caixa de correio buscar respostas.
export async function GET(req: Request) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  try {
    await ligarBD()
    if (new URL(req.url).searchParams.get('emails') === '1') {
      await sincronizarEmails().catch(e => console.error('Erro ao sincronizar emails:', e?.message ?? e))
    }
    const hoje = new Date().toISOString().slice(0, 10)
    const minhas = await leadsMinhas(sessao)
    const abertas = { ...minhas, fase: { $nin: FASES_FECHADAS } }
    const gestor = eGestor(sessao.user.role)
    const reais = { email: { $not: /@example\.com$/ } } // as fichas de demonstração não contam
    const eu = String(sessao.user.id)
    const delas = gestor ? {} : { entidadeId: { $in: (await Enquiry.distinct('_id', minhas)).map(String) } }
    const paradas = { ...abertas, ultimoMovimento: { $lt: new Date(Date.now() - DIAS_PARADA * DIA) } }
    const [clientes, novos30, nAbertas, nNovas, nParadas, listaParadas, followUps, bloqueios, tarefas, emails] = await Promise.all([
      gestor ? Cliente.countDocuments(reais) : 0,
      gestor ? Cliente.countDocuments({ ...reais, createdAt: { $gte: new Date(Date.now() - 30 * DIA) } }) : 0,
      Enquiry.countDocuments(abertas),
      Enquiry.countDocuments({ ...minhas, fase: 'new' }),
      Enquiry.countDocuments(paradas),
      Enquiry.find(paradas).sort({ ultimoMovimento: 1 }).limit(12).select('nome apelido empresa fase ultimoMovimento responsavel outrosResponsaveis').lean<any[]>(),
      Enquiry.find({ ...abertas, dataLimite: { $gt: '', $lte: hoje } }).sort({ dataLimite: 1 }).limit(12).select('nome apelido empresa fase dataLimite telefone').lean<any[]>(),
      Enquiry.find({ ...minhas, fase: 'slots_blocked', booking: null, bloqueio: { $exists: true } }).sort({ 'bloqueio.aceiteEm': -1, 'bloqueio.ate': 1 }).limit(12).select('nome apelido empresa bloqueio').lean<any[]>(),
      Atividade.find({ ...(gestor ? {} : { $or: [{ 'responsavel.id': eu }, { responsavel: null, 'utilizador.id': eu }] }), tipo: 'task', concluida: false }).sort({ dataLimite: 1 }).limit(50).lean<any[]>(),
      EmailMensagem.find({ ...delas, direcao: 'recebido', lido: false }).sort({ data: -1 }).limit(12).select('entidade entidadeId de assunto texto data').lean<any[]>(),
    ])
    const leads = await Enquiry.find({ _id: { $in: [...tarefas, ...emails].map(x => x.entidadeId) } }).select('nome apelido').lean<any[]>()
    const porId = new Map(leads.map(l => [String(l._id), nome(l)]))
    // Tarefas de reservas (ex. nota baixa no inquérito de satisfação)
    const reservas = await Booking.find({ _id: { $in: tarefas.filter(x => x.entidade === 'booking').map(x => x.entidadeId) } }).select('nomeCliente').lean<any[]>()
    for (const r of reservas) porId.set(String(r._id), r.nomeCliente ?? '')
    const daLeadQueExiste = (x: any) => x.entidade !== 'enquiry' || porId.has(x.entidadeId) // as das leads apagadas não aparecem
    return NextResponse.json({
      eu,
      clientes, novos30, abertas: nAbertas, novas: nNovas, paradas: nParadas,
      listaParadas: listaParadas.map(l => ({ _id: String(l._id), nome: nome(l), empresa: l.empresa, fase: l.fase, ultimoMovimento: l.ultimoMovimento, responsavel: nomesResponsaveis(l) })),
      followUps: followUps.map(l => ({ _id: String(l._id), nome: nome(l), empresa: l.empresa, fase: l.fase, dataLimite: l.dataLimite, telefone: l.telefone })),
      bloqueios: bloqueios.map(l => ({ _id: String(l._id), nome: nome(l), empresa: l.empresa, ...l.bloqueio, token: undefined })),
      tarefas: tarefas.filter(daLeadQueExiste).map(x => ({ _id: String(x._id), entidade: x.entidade, leadId: x.entidadeId, lead: porId.get(x.entidadeId) ?? '', assunto: x.assunto, dataLimite: x.dataLimite, quem: x.responsavel?.nome ?? x.utilizador?.nome ?? '', quemId: x.responsavel?.id ?? x.utilizador?.id ?? '' })),
      emails: emails.filter(daLeadQueExiste).map(x => ({ _id: String(x._id), leadId: x.entidadeId, lead: porId.get(x.entidadeId) || x.de, assunto: x.assunto, texto: String(x.texto ?? '').slice(0, 160), data: x.data })),
    })
  } catch (e) {
    console.error('Erro no resumo CRM:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
