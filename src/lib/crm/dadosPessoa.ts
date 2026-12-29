import Cliente from '@/models/crm/Cliente'
import Enquiry, { TAMBEM_APAGADAS } from '@/models/crm/Enquiry'
import Booking from '@/models/crm/Booking'
import Historico from '@/models/crm/Historico'
import Atividade from '@/models/crm/Atividade'
import EmailMensagem from '@/models/crm/EmailMensagem'
import Reservation from '@/models/Reservation'
import Voucher from '@/models/crm/Voucher'
import { registarHistorico } from '@/lib/crm/historico'

// RGPD: tudo o que o Office tem de uma pessoa (pedido de acesso) e a anonimização (pedido de apagamento).
// As faturas ficam no Cloudware (a lei obriga a guardá-las); o site, o Stripe e a caixa de email tratam-se à parte.

const ANON = 'Anonimizado'
// Campos do histórico que podem ter dados da pessoa (o "de" e o "para" guardam os valores antigos)
const PESSOAIS = /^(nome|apelido|email|telefone|dataNascimento|nif|morada|codigoPostal|cidade|funcao|notas|comentario|titulo|motivoPerdaTexto|nomeCliente|emailCliente|telefoneCliente|empresa|consentimentos|festa\.(aniversariante|dietas|extras)|encomenda\.notaCliente|documento enviado|voucher enviado|email_confirmacao|lembrete_)/

async function daPessoa(id: string) {
  const cliente: any = await Cliente.findById(id).lean()
  if (!cliente) return null
  const [leads, bookings] = await Promise.all([
    Enquiry.find({ cliente: id, ...TAMBEM_APAGADAS }).select('-bloqueio.token').lean<any[]>(),
    Booking.find({ cliente: id }).select('-inquerito.token').lean<any[]>(),
  ])
  const ids = (l: any[]) => l.map(x => String(x._id))
  // Emails, atividades e histórico ligados à pessoa, às leads e às reservas dela
  const ligados = {
    $or: [
      { entidade: 'cliente', entidadeId: id },
      { entidade: 'enquiry', entidadeId: { $in: ids(leads) } },
      { entidade: { $in: ['booking', 'reserva'] }, entidadeId: { $in: ids(bookings) } },
    ],
  }
  return { cliente, leads, bookings, ligados }
}

/** Tudo o que temos da pessoa, para lhe entregar (null se não existe). */
export async function dadosDaPessoa(id: string) {
  const p = await daPessoa(id)
  if (!p) return null
  const email = p.cliente.email
  const [emails, atividades, historico, reservas, vouchers] = await Promise.all([
    EmailMensagem.find(p.ligados).select('-html').sort({ data: 1 }).lean(),
    Atividade.find(p.ligados).sort({ createdAt: 1 }).lean(),
    Historico.find(p.ligados).sort({ createdAt: 1 }).lean(),
    email ? Reservation.find({ 'clients.email': email }).select('eventType date startTime datetime clients').lean<any[]>() : [],
    Voucher.find({ reserva: { $in: p.bookings.map(b => b._id) } }).lean(),
  ])
  // Dos check-ins só vai o registo desta pessoa: os outros participantes da mesma reserva ficam de fora
  const checkins = reservas.map(r => ({
    data: r.date ?? r.datetime, hora: r.startTime, tipo: r.eventType,
    registos: (r.clients ?? []).filter((c: any) => c.email === email),
  }))
  return { exportadoEm: new Date(), cliente: p.cliente, leads: p.leads, reservas: p.bookings, vouchers, checkins, emails, atividades, historico }
}

/** Tira o nome e os contactos da pessoa de todo o lado; ficam os números (datas, valores, participantes). */
export async function anonimizarPessoa(id: string, autor: { id: string; nome: string }) {
  const p = await daPessoa(id)
  if (!p) return false
  const email = p.cliente.email
  const vazio = (campos: string[]) => Object.fromEntries(campos.map(c => [c, '']))
  await Promise.all([
    Cliente.updateOne({ _id: id }, {
      $set: {
        nome: ANON, aceitaMarketing: false, aceitaSms: false, aceitaWhatsapp: false, anonimizado: { em: new Date(), por: autor },
        ...vazio(['apelido', 'telefone', 'dataNascimento', 'nif', 'morada', 'codigoPostal', 'cidade', 'funcao', 'notas']),
      },
      $unset: { email: 1, empresa: 1, empresaId: 1, consentimentos: 1, naoContactar: 1 },
    }),
    // updateMany não esconde as leads apagadas: apanha-as também
    Enquiry.updateMany({ cliente: id }, {
      $set: { nome: ANON, titulo: ANON, ...vazio(['apelido', 'email', 'telefone', 'dataNascimento', 'empresa', 'comentario', 'notas', 'motivoPerdaTexto']) },
    }),
    Booking.updateMany({ cliente: id }, {
      $set: {
        nomeCliente: ANON, 'mensagens.$[m].texto': ANON,
        ...vazio(['emailCliente', 'telefoneCliente', 'notas', 'festa.aniversariante', 'festa.dietas', 'festa.extras',
          'empresa.nome', 'empresa.email', 'empresa.morada', 'empresa.cidade', 'empresa.codigoPostal', 'empresa.nif', 'empresa.po']),
      },
    }, { arrayFilters: [{ 'm.tipo': 'cliente' }] }), // só as mensagens escritas pelo cliente no site
    // Só nas que vieram do site: noutras criava um "encomenda" vazio
    Booking.updateMany({ cliente: id, encomenda: { $exists: true } }, { $set: { 'encomenda.notaCliente': '' } }),
    Reservation.updateMany({ _id: { $in: p.bookings.map(b => b.reservaOperacional).filter(Boolean) } }, { $set: { customerName: ANON } }),
    email && Reservation.updateMany({ 'clients.email': email }, {
      $set: { 'clients.$[c].firstName': ANON, ...vazio(['lastName', 'email', 'phone', 'dob', 'city'].map(c => `clients.$[c].${c}`)) },
    }, { arrayFilters: [{ 'c.email': email }] }),
    Voucher.updateMany({ reserva: { $in: p.bookings.map(b => b._id) } }, { $unset: { enviadoPara: 1 } }),
    EmailMensagem.deleteMany(p.ligados),
    Atividade.updateMany(p.ligados, { $set: { assunto: ANON, descricao: '' } }),
    Historico.updateMany(p.ligados, { $pull: { alteracoes: { campo: { $regex: PESSOAIS } } } }),
  ])
  await registarHistorico('cliente', id, 'anonimizado', autor)
  return true
}
