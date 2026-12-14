import { NextResponse } from 'next/server'
import Cliente from '@/models/crm/Cliente'
import Enquiry from '@/models/crm/Enquiry'
import Booking from '@/models/crm/Booking'
import Contador from '@/models/crm/Contador'
import Reservation from '@/models/Reservation'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { validarCliente, mudancasConsentimento } from '@/lib/crm/clientes'
import { comEmpresa } from '@/lib/crm/empresas'
import { validarEnquiry, tituloEnquiry, ligarCliente } from '@/lib/crm/enquiries'
import { validarBooking, sincronizarReserva } from '@/lib/crm/bookings'
import { proximoNumero } from '@/lib/crm/numeracao'
import { registarHistorico, quem } from '@/lib/crm/historico'
import type { TipoImportacao } from '@/lib/crm/camposImportacao'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

// Importação única dos dados antigos (Excel/CSV do Salesforce/BookNow). Só admin.
// O browser já leu o ficheiro e manda as linhas com os nossos nomes de campo (datas AAAA-MM-DD,
// horas HH:MM, dinheiro em cêntimos). Aqui traduzem-se os valores, valida-se e grava-se sem duplicar.

const MAX_LINHAS = 500
type Autor = { id: string; nome: string }
type Linha = Record<string, unknown>
type Resultado = { criados: number; jaExistiam: number; erros: { linha: number; erro: string }[] }

const s = (v: unknown) => (v == null ? '' : String(v).trim())
const so = (v: unknown) => s(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const letras = (v: unknown) => so(v).replace(/[^a-z]/g, '')
const hoje = () => new Date().toISOString().slice(0, 10)

/** "Ana Maria Silva" -> nome "Ana", apelido "Maria Silva" (quando não há First/Last Name) */
function nomes(l: Linha) {
  let nome = s(l.nome)
  let apelido = s(l.apelido)
  if (!nome && s(l.nomeCompleto)) {
    const [n, ...r] = s(l.nomeCompleto).split(/\s+/)
    nome = n
    if (!apelido) apelido = r.join(' ')
  }
  return { nome, apelido, completo: s(l.nomeCompleto) || [nome, apelido].filter(Boolean).join(' ') }
}

const idioma = (v: unknown) => {
  const t = so(v)
  if (t.startsWith('en') || t.startsWith('ing')) return 'en'
  if (t.startsWith('es')) return 'es'
  if (t.startsWith('fr')) return 'fr'
  if (t.startsWith('nl') || t.startsWith('dut') || t.startsWith('hol')) return 'nl'
  return 'pt'
}
const tipoCliente = (v: unknown, empresa: string) => {
  const t = so(v)
  if (t.includes('b2b') || t.includes('business') || t.includes('empresa') || t.includes('corporate')) return 'B2B'
  if (t.includes('b2c')) return 'B2C'
  return empresa ? 'B2B' : 'B2C'
}

const FASES: Record<string, string> = {
  new: 'new', novo: 'new', open: 'new', contacted: 'contacted', contactado: 'contacted', offersent: 'offer_sent',
  propostaenviada: 'offer_sent', slotblocked: 'slots_blocked', slotsblocked: 'slots_blocked',
  followup: 'offer_sent', venuevisit: 'offer_sent', offeraccepted: 'offer_sent', created: 'new', // fases antigas do Salesforce
  booked: 'booked', reservado: 'booked', invoiced: 'invoiced', faturado: 'invoiced',
  aftersalesdone: 'invoiced', aftersales: 'invoiced', done: 'invoiced', lost: 'lost', closedlost: 'lost', perdido: 'lost',
}
const ESTADOS: Record<string, string> = {
  booked: 'booked', confirmed: 'booked', confirmado: 'booked', reservado: 'booked', provisional: 'provisional',
  pending: 'provisional', pendente: 'provisional', completed: 'completed', complete: 'completed', concluido: 'completed',
  noshow: 'no_show', cancelled: 'cancelled', canceled: 'cancelled', cancelado: 'cancelled',
}

function tipoEvento(texto: string, padrao: string) {
  const t = so(texto)
  const festa = t.includes('anivers') || t.includes('birthday') || t.includes('party') || t.includes('festa')
  if (festa) return 'kids_party'
  if (t.includes('team')) return 'teambuilding'
  if (t.includes('escola') || t.includes('school') || t.includes('atl') || t.includes('colegio')) return 'school'
  if (t.includes('sala') || t.includes('room') || t.includes('meeting')) return 'room_rental'
  if (t.includes('gift') || t.includes('presente') || t.includes('voucher')) return 'gift_card'
  if (t.includes('experi') || t.includes('jump') || t.includes('vr') || t.includes('mission') || t.includes('escape')) return 'experience'
  return texto ? padrao : ''
}
function origem(v: unknown, lead: boolean) {
  const t = so(v)
  if (!t) return ''
  if (lead && ['meta', 'facebook', 'instagram', 'social'].some(p => t.includes(p))) return 'meta'
  if (lead && t.includes('google')) return 'google_ads'
  if (lead && t.includes('linkedin')) return 'linkedin'
  if (lead && t.includes('cold')) return 'cold_lead'
  if (t.includes('web') || t.includes('online') || t.includes('site')) return 'website'
  if (!lead && t.includes('whats')) return 'whatsapp'
  if (t.includes('phone') || t.includes('telef')) return 'phone'
  if (t.includes('mail')) return 'email'
  if (t.includes('walk') || t.includes('balcao') || t.includes('loja')) return 'walk_in'
  return 'other'
}
function motivoPerda(v: unknown) {
  const t = so(v)
  if (!t) return ''
  if (['preco', 'price', 'budget', 'caro', 'expensive', 'cost', 'orcamento'].some(p => t.includes(p))) return 'price'
  if (t.includes('dat') || t.includes('availab') || t.includes('disponi')) return 'date_unavailable'
  if (t.includes('respo') || t.includes('response') || t.includes('reply')) return 'no_response'
  if (t.includes('compet') || t.includes('outro sitio') || t.includes('elsewhere')) return 'competitor'
  if (t.includes('cancel')) return 'event_cancelled'
  return 'other'
}
const inteiro = (v: unknown) => {
  const n = Math.round(Number(String(v ?? '').replace(',', '.')))
  return Number.isFinite(n) ? n : 0
}
const centimos = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0)

/** Guarda o número antigo (ENQ-.../BKN-...) se estiver livre; senão dá um novo. */
async function numeroPara(prefixo: string, digitos: number, antigo: string, modelo: any) {
  const m = antigo.toUpperCase().match(new RegExp(`^${prefixo}-(\\d{1,12})$`))
  if (m && !(await modelo.exists({ numero: antigo.toUpperCase() }))) {
    // O contador passa à frente para os novos não chocarem com os importados
    await Contador.updateOne({ _id: prefixo }, { $max: { seq: Number(m[1]) } }, { upsert: true })
    return antigo.toUpperCase()
  }
  return proximoNumero(prefixo, digitos)
}

/** Mantém a data de criação original (para os Reports por data). */
async function dataCriacao(modelo: any, id: unknown, iso: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) await modelo.collection.updateOne({ _id: id }, { $set: { createdAt: new Date(`${iso}T12:00:00`) } })
}

async function importarAccount(l: Linha, autor: Autor): Promise<'criado' | 'existia' | string> {
  const n = nomes(l)
  const empresa = s(l.empresa)
  const v = validarCliente({
    nome: n.nome, apelido: n.apelido, email: s(l.email), telefone: s(l.telefone), dataNascimento: s(l.dataNascimento),
    cidade: s(l.cidade), idioma: idioma(l.idioma), aceitaMarketing: l.aceitaMarketing === true, notas: s(l.notas),
    tipo: tipoCliente(l.tipo, empresa), ...(empresa ? { empresa: { nome: empresa, nif: s(l.nif) } } : { nif: s(l.nif) }),
  })
  if (!v.dados) return v.erro
  const d = v.dados
  const existe = d.email ? await Cliente.exists({ email: d.email }) : await Cliente.exists({ nome: d.nome, apelido: d.apelido, telefone: d.telefone })
  if (existe) return 'existia'
  await Cliente.create({ ...(await comEmpresa(d, autor)), origem: 'importacao', criadoPor: autor, consentimentos: mudancasConsentimento({}, d, 'importacao', autor) })
  return 'criado'
}

async function importarEnquiry(l: Linha, autor: Autor): Promise<'criado' | 'existia' | string> {
  const n = nomes(l)
  const empresa = s(l.empresa)
  const fase = FASES[letras(l.fase)] ?? 'new'
  const v = validarEnquiry({
    nome: n.nome, apelido: n.apelido, email: s(l.email), telefone: s(l.telefone), idioma: idioma(l.idioma),
    tipoCliente: tipoCliente(l.tipoCliente, empresa), empresa, origem: origem(l.origem, true) || 'other',
    comentario: s(l.comentario), notas: s(l.notas), dataPrimeiroContacto: s(l.dataPrimeiroContacto), dataLimite: s(l.dataLimite),
    tipoEvento: tipoEvento(s(l.tipoEvento), 'other'), dataPretendida: s(l.dataPretendida), horaPretendida: s(l.horaPretendida),
    pessoas: inteiro(l.pessoas), pacote: s(l.pacote), fase,
    motivoPerda: fase === 'lost' ? motivoPerda(l.motivoPerda) || 'other' : '',
    motivoPerdaTexto: [s(l.motivoPerdaTexto), fase === 'lost' && motivoPerda(l.motivoPerda) === 'other' ? s(l.motivoPerda) : ''].filter(Boolean).join(' — '),
  })
  if (!v.dados) return v.erro
  const d = v.dados
  const antigo = s(l.numero)
  const ref = `importacao-${antigo || [d.email || d.telefone, d.dataPrimeiroContacto, d.dataPretendida, d.nome].join('|')}`.slice(0, 300)
  if (await Enquiry.exists({ referenciaExterna: ref })) return 'existia'

  const e = await Enquiry.create({
    ...d,
    numero: await numeroPara('ENQ', 6, antigo, Enquiry),
    titulo: tituloEnquiry(d),
    cliente: await ligarCliente(d, 'importacao', autor),
    responsavel: autor,
    criadoPor: autor,
    referenciaExterna: ref,
  })
  await dataCriacao(Enquiry, e._id, d.dataPrimeiroContacto)
  if (d.dataPrimeiroContacto) await Enquiry.updateOne({ _id: e._id }, { $set: { ultimoMovimento: new Date(`${d.dataPrimeiroContacto}T12:00:00`) } })
  await registarHistorico('enquiry', String(e._id), 'criado', autor, [{ campo: 'importacao', de: null, para: antigo || 'Excel' }])
  return 'criado'
}

async function importarBooking(l: Linha, autor: Autor): Promise<'criado' | 'existia' | string> {
  const n = nomes(l)
  const empresa = s(l.empresa)
  const descricao = s(l.descricao)
  const v = validarBooking({
    estado: ESTADOS[letras(l.estado)] ?? 'booked',
    tipo: tipoEvento(`${s(l.tipo)} ${descricao}`, 'experience') || 'experience',
    origem: origem(l.origem, false) || 'other',
    data: s(l.data), hora: s(l.hora), horas: Number(String(l.horas ?? '').replace(',', '.')) || 1, pessoas: inteiro(l.pessoas),
    descricao, nomeCliente: n.completo, emailCliente: s(l.emailCliente), telefoneCliente: s(l.telefoneCliente),
    tipoCliente: tipoCliente(l.tipoCliente, empresa), codigoPromocional: s(l.codigoPromocional), notas: s(l.notas),
    festa: { aniversariante: s(l.aniversariante), idade: inteiro(l.idade) || undefined, horaChegada: s(l.horaChegada) },
    empresa: { nome: empresa, nif: s(l.nif) },
  })
  if (!v.dados) return v.erro
  const d = v.dados
  const antigo = s(l.numero)
  const ref = `importacao-${antigo || [d.data, d.hora, d.nomeCliente, d.pessoas].join('|')}`.slice(0, 300)
  if (await Booking.exists({ referenciaExterna: ref })) return 'existia'

  // Sem produtos no ficheiro: uma linha com o total, para os saldos baterem certo
  const total = centimos(l.total)
  const liquido = centimos(l.liquido)
  const taxa = liquido > 0 && total > liquido
    ? [23, 13, 6, 0].reduce((m, x) => (Math.abs(total / liquido - 1 - x / 100) < Math.abs(total / liquido - 1 - m / 100) ? x : m), 23)
    : 23
  const pago = centimos(l.pago)

  const b = await Booking.create({
    ...d,
    numero: await numeroPara('BKN', 10, antigo, Booking),
    cliente: await ligarCliente(
      { nome: n.nome, apelido: n.apelido, email: d.emailCliente, telefone: d.telefoneCliente, idioma: 'pt', tipoCliente: d.tipoCliente as 'B2C' | 'B2B', empresa },
      'importacao', autor,
    ),
    linhas: total > 0 ? [{ nome: descricao || 'Importado', quantidade: 1, precoCentimos: total, taxaIva: taxa, hora: '' }] : [],
    pagamentos: pago ? [{ valorCentimos: pago, metodo: 'other', data: new Date(), nota: 'Importado', utilizador: autor }] : [],
    responsavel: autor,
    criadoPor: autor,
    referenciaExterna: ref,
  })

  // Reservas futuras vão para os horários/check-in. Se o Criar Horários já tem essa reserva
  // (importada do Excel do BookNow), liga-se a ela em vez de criar outra.
  if (d.data >= hoje() && !['cancelled', 'no_show'].includes(d.estado)) {
    const ja = await Reservation.findOne({
      date: d.data, startTime: d.hora, bookingId: { $exists: false },
      $or: [{ people: d.pessoas || 1 }, { customerName: d.nomeCliente }],
    }).select('_id').lean()
    if (ja) await Reservation.updateOne({ _id: (ja as any)._id }, { $set: { bookingId: String(b._id), bookingNumero: b.numero } })
    const reserva = ja ? (ja as any)._id : await sincronizarReserva(b.toObject())
    if (reserva) await Booking.updateOne({ _id: b._id }, { $set: { reservaOperacional: reserva } })
  }
  await dataCriacao(Booking, b._id, s(l.criadoEm))
  await registarHistorico('booking', String(b._id), 'criado', autor, [{ campo: 'importacao', de: null, para: antigo || 'Excel' }])
  return 'criado'
}

const IMPORTADORES: Record<TipoImportacao, (l: Linha, a: Autor) => Promise<string>> = {
  accounts: importarAccount,
  enquiries: importarEnquiry,
  bookings: importarBooking,
}

// POST { tipo, inicio, linhas: [...] } -> { criados, jaExistiam, erros: [{ linha, erro }] }
export async function POST(req: Request) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'Só o admin pode importar.' }, { status: 403 })
  const b = await req.json().catch(() => null)
  const importar = IMPORTADORES[b?.tipo as TipoImportacao]
  if (!importar || !Array.isArray(b.linhas) || b.linhas.length > MAX_LINHAS) {
    return NextResponse.json({ error: 'invalido' }, { status: 400 })
  }
  const inicio = Math.max(0, Number(b.inicio) || 0)

  await ligarBD()
  const autor = quem(sessao)
  const r: Resultado = { criados: 0, jaExistiam: 0, erros: [] }
  for (let i = 0; i < b.linhas.length; i++) {
    const l = b.linhas[i]
    try {
      const res = l && typeof l === 'object' ? await importar(l, autor) : 'invalido'
      if (res === 'criado') r.criados++
      else if (res === 'existia') r.jaExistiam++
      else r.erros.push({ linha: inicio + i, erro: res })
    } catch (e) {
      console.error('Erro ao importar linha:', e)
      r.erros.push({ linha: inicio + i, erro: 'erro' })
    }
  }
  return NextResponse.json(r)
}
