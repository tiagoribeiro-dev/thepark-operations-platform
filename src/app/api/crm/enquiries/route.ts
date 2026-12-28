import { NextResponse } from 'next/server'
import Enquiry, { FASES, FASES_FECHADAS, ORIGENS_ENQUIRY, TIPOS_EVENTO } from '@/models/crm/Enquiry'
import '@/models/crm/Cliente' // regista o modelo para o populate('cliente')
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { escaparRegex } from '@/lib/crm/clientes'
import { validarEnquiry, tituloEnquiry, ligarCliente } from '@/lib/crm/enquiries'
import { empresaDaLead } from '@/lib/crm/empresas'
import { proximoNumero } from '@/lib/crm/numeracao'
import { registarHistorico, quem } from '@/lib/crm/historico'
import { leadsDe } from '@/lib/crm/responsaveis'
import { equipaCrm, leadsVisiveis } from '@/lib/crm/acessoLeads'
import { eGestor } from '@/lib/permissoes'
import { eAdmin } from '@/lib/permissoesServidor'
import { inicio } from '@/lib/crm/alterarReserva'
import { CAMPOS_ORDEM, ordenarLeads } from '@/lib/crm/ordenarLeads'
import { FILTRO_TIPO } from '@/lib/crm/tipoLead'
import { lerFiltro } from '@/lib/crm/filtroLeads'

export const dynamic = 'force-dynamic'

const POR_PAGINA = 50 // a lista vai pedindo mais à medida que se desce

const DIAS_PARADA = 3

// GET /api/crm/enquiries?q=&fase=&origem=&vista=abertas|todas|minhas|atrasadas|paradas&pagina=1&por=50
//   &criadaDe=&criadaAte=&experienciaDe=&experienciaAte= (AAAA-MM-DD) &responsavel=<id>|nenhum (só admin)
//   &tipoCliente=B2B|B2C|ST (School trip) &tipoEvento= &parada=<dias sem ninguém mexer>
//   fase, origem, tipoCliente, tipoEvento e responsavel aceitam vários, separados por vírgulas; com ! à frente são todas menos essas (fase=!new,lost)
//   &ordem=nome | -nome (ao contrário), e o mesmo para as outras colunas da lista
//   &so=ids -> só os ids de todas as que passam nos filtros (para as escolher de uma vez)
export async function GET(req: Request) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro

  const p = new URL(req.url).searchParams
  const q = (p.get('q') ?? '').trim().slice(0, 100)
  // Os valores escolhidos num filtro, só os que existem
  const varios = (k: string, permitidos: readonly string[]) => lerFiltro(p.get(k)).valores.filter(v => permitidos.includes(v))
  const operador = (k: string) => (lerFiltro(p.get(k)).diferente ? '$nin' : '$in')
  const fases = varios('fase', FASES)
  const vista = p.get('vista') ?? 'abertas'
  const pagina = Math.max(1, Math.min(10000, parseInt(p.get('pagina') ?? '1') || 1))
  const por = Math.max(1, Math.min(5000, parseInt(p.get('por') ?? '') || POR_PAGINA))

  const filtro: Record<string, any> = {}
  const e: Record<string, any>[] = [] // condições que têm de ser todas verdade
  if (fases.length) filtro.fase = { [operador('fase')]: fases }
  // "Igual a" mostra as fases pedidas mesmo que estejam fechadas; "diferente de" só tira mais fases à vista
  if (!filtro.fase?.$in && vista !== 'todas' && vista !== 'apagadas') filtro.fase = { $nin: [...FASES_FECHADAS, ...fases] }
  if (vista === 'apagadas') {
    if (!eGestor(sessao.user.role)) return NextResponse.json({ error: 'Sem acesso' }, { status: 403 })
  }
  if (vista === 'minhas') e.push(leadsDe(String(sessao.user.id)))
  if (vista === 'paradas') filtro.ultimoMovimento = { $lt: new Date(Date.now() - DIAS_PARADA * 86_400_000) }
  const origens = varios('origem', ORIGENS_ENQUIRY)
  if (origens.length) filtro.origem = { [operador('origem')]: origens }
  const tipos = varios('tipoCliente', Object.keys(FILTRO_TIPO))
  if (tipos.length) filtro[operador('tipoCliente') === '$in' ? '$or' : '$nor'] = tipos.map(x => FILTRO_TIPO[x])
  const eventos = varios('tipoEvento', TIPOS_EVENTO)
  if (eventos.length) filtro.tipoEvento = { [operador('tipoEvento')]: eventos }
  const parada = Math.min(3650, parseInt(p.get('parada') ?? '') || 0)
  if (parada > 0) filtro.ultimoMovimento = { $lt: new Date(Date.now() - parada * 86_400_000) }
  if (vista === 'atrasadas') filtro.dataLimite = { $gt: '', $lt: new Date().toISOString().slice(0, 10) }
  const dia = (k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(p.get(k) ?? '') ? p.get(k)! : '')
  const [criadaDe, criadaAte, expDe, expAte] = [dia('criadaDe'), dia('criadaAte'), dia('experienciaDe'), dia('experienciaAte')]
  // Dias de Lisboa: "até" inclui o dia todo
  const diaSeguinte = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
  if (criadaDe || criadaAte) filtro.createdAt = { ...(criadaDe ? { $gte: inicio(criadaDe, '00:00') } : {}), ...(criadaAte ? { $lt: inicio(diaSeguinte(criadaAte), '00:00') } : {}) }
  if (expDe || expAte) filtro.dataPretendida = { $gt: '', ...(expDe ? { $gte: expDe } : {}), ...(expAte ? { $lte: expAte } : {}) }
  const responsaveis = lerFiltro((p.get('responsavel') ?? '').slice(0, 2000)).valores
  if (responsaveis.length && eAdmin(sessao)) {
    const sem = operador('responsavel') === '$nin'
    const pessoas = responsaveis.filter(r => r !== 'nenhum')
    const condicoes = [
      { 'responsavel.id': { [operador('responsavel')]: [...pessoas, ...(responsaveis.includes('nenhum') ? [null, ''] : [])] } },
      { 'outrosResponsaveis.id': { [operador('responsavel')]: pessoas } },
    ]
    e.push(sem ? { $and: condicoes } : { $or: condicoes })
  }
  if (q) {
    e.push(...q.split(/\s+/).map(s => {
      const r = new RegExp(escaparRegex(s), 'i')
      return { $or: [{ numero: r }, { titulo: r }, { nome: r }, { apelido: r }, { email: r }, { telefone: r }, { empresa: r }] }
    }))
  }
  if (e.length) filtro.$and = e

  try {
    await ligarBD()
    // "apagada" tem de ficar cá em cima: é aí que o modelo vê se a pesquisa pede as leads apagadas
    const visiveis = { $and: [await leadsVisiveis(sessao), filtro], ...(vista === 'apagadas' ? { apagada: { $exists: true } } : {}) }
    if (p.get('so') === 'ids') return NextResponse.json({ ids: (await Enquiry.find(visiveis).select('_id').lean<any[]>()).map(e => String(e._id)) })
    // O _id desempata as que têm a mesma data: sem ele, ao ler por blocos faltavam umas e repetiam-se outras
    const porDefeito: Record<string, 1 | -1> = { ...(vista === 'paradas' ? { ultimoMovimento: 1 } : vista === 'apagadas' ? { 'apagada.em': -1 } : { createdAt: -1 }), _id: -1 }
    const salto = (pagina - 1) * por
    // shortcut: ordenar por uma coluna lê todas as leads que passam nos filtros; passar para a base de dados se chegarem às 20 mil
    const ordem = p.get('ordem') ?? ''
    const ordenadas = ordem ? ordenarLeads(await Enquiry.find(visiveis).sort(porDefeito).select(CAMPOS_ORDEM).lean<any[]>(), ordem) : null
    const ids = ordenadas?.slice(salto, salto + por).map(l => String(l._id))
    const pesquisa = ids ? Enquiry.find({ ...visiveis, _id: { $in: ids } }) : Enquiry.find(visiveis).sort(porDefeito).skip(salto).limit(por)
    const [enquiries, total] = await Promise.all([
      pesquisa
        .select('numero titulo fase nome apelido tipoEvento dataPretendida pessoas responsavel outrosResponsaveis criadoPor dataLimite origem createdAt email telefone empresa tipoCliente faseAnterior ultimoMovimento bloqueio cliente enviada.todos apagada')
        .populate('cliente', 'empresaId')
        .lean<any[]>(),
      ordenadas ? ordenadas.length : Enquiry.countDocuments(visiveis),
    ])
    if (ids) enquiries.sort((a, b) => ids.indexOf(String(a._id)) - ids.indexOf(String(b._id)))
    for (const l of enquiries) delete l.bloqueio?.token // o código do link do cliente não sai daqui
    return NextResponse.json({ enquiries, total, pagina, paginas: Math.max(1, Math.ceil(total / por)) })
  } catch (e) {
    console.error('Erro ao listar enquiries:', e)
    return NextResponse.json({ error: 'Erro ao listar' }, { status: 500 })
  }
}

// POST -> nova enquiry (manual)
export async function POST(req: Request) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  const corpo = await req.json().catch(() => null)
  const v = validarEnquiry(corpo)
  if (!v.dados) return NextResponse.json({ error: v.erro }, { status: 400 })
  const d = v.dados
  if (!d.apelido || corpo.tipoCliente !== d.tipoCliente) return NextResponse.json({ error: 'obrigatorio' }, { status: 400 })

  try {
    await ligarBD()
    const autor = quem(sessao)
    // Um funcionário a registar: os admins e managers são avisados. As B2B ficam só com eles, até as enviarem a alguém.
    const gestor = eGestor(sessao.user.role)
    const cliente = await ligarCliente(d, 'manual', autor)
    const enquiry = await Enquiry.create({
      ...d,
      numero: await proximoNumero('ENQ', 6),
      titulo: tituloEnquiry(d),
      cliente,
      dataPrimeiroContacto: d.dataPrimeiroContacto || new Date().toISOString().slice(0, 10),
      responsavel: gestor || d.tipoCliente === 'B2C' ? autor : undefined,
      porVer: gestor ? undefined : (await equipaCrm()).gestores,
      criadoPor: autor,
    })
    await registarHistorico('enquiry', String(enquiry._id), 'criado', autor)
    // A lead já ficou: se a empresa falhar, não se perde o pedido
    if (d.empresa) await empresaDaLead(d.empresa, cliente, autor).catch(e => console.error('Erro ao ligar a empresa da lead:', e))
    return NextResponse.json({ _id: String(enquiry._id) }, { status: 201 })
  } catch (e) {
    console.error('Erro ao criar enquiry:', e)
    return NextResponse.json({ error: 'Erro ao criar' }, { status: 500 })
  }
}
