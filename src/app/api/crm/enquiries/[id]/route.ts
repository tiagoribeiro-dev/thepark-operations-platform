import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Enquiry, { TAMBEM_APAGADAS } from '@/models/crm/Enquiry'
import Cliente from '@/models/crm/Cliente'
import '@/models/crm/Booking' // regista o modelo para o populate('booking')
import Historico from '@/models/crm/Historico'
import Atividade from '@/models/crm/Atividade'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { validarEnquiry, tituloEnquiry, ligarCliente, mudancaDeFase } from '@/lib/crm/enquiries'
import { ligarEmpresa } from '@/lib/crm/empresas'
import { registarHistorico, diferencas, quem } from '@/lib/crm/historico'
import { getEmployeeById } from '@/lib/employeeService'
import { equipaCrm, podeVerLead } from '@/lib/crm/acessoLeads'
import { eGestor } from '@/lib/permissoes'

export const dynamic = 'force-dynamic'

type Ctx = { params: { id: string } }
const idValido = (id: string) => mongoose.Types.ObjectId.isValid(id)

// GET -> enquiry + atividades + histórico
export async function GET(_req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  if (!idValido(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  try {
    await ligarBD()
    // Os admins e managers também abrem as apagadas, para as poderem recuperar
    const enquiry = await Enquiry.findOne({ _id: params.id, ...(eGestor(sessao.user.role) ? TAMBEM_APAGADAS : {}) }).populate('cliente', 'tipo nome apelido email nif morada codigoPostal cidade funcao empresa empresaId').populate('booking', 'numero estado').lean()
    if (!enquiry || !(await podeVerLead(sessao, params.id))) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    await Enquiry.updateOne({ _id: params.id }, { $pull: { porVer: String(sessao.user.id) } }, { timestamps: false }) // o aviso já não é novidade
    const [atividades, historico] = await Promise.all([
      Atividade.find({ entidade: 'enquiry', entidadeId: params.id }).sort({ createdAt: -1 }).limit(200).lean(),
      Historico.find({ entidade: 'enquiry', entidadeId: params.id }).sort({ createdAt: -1 }).limit(200).lean(),
    ])
    return NextResponse.json({ enquiry, atividades, historico })
  } catch (e) {
    console.error('Erro ao ler enquiry:', e)
    return NextResponse.json({ error: 'Erro ao ler' }, { status: 500 })
  }
}

// PATCH -> editar tudo, ou só alguns campos (ex. { fase } a partir do "Path").
// O corpo é juntado ao registo atual e depois validado como um todo.
export async function PATCH(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  if (!idValido(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  const corpo = await req.json().catch(() => null)
  if (!corpo || typeof corpo !== 'object') return NextResponse.json({ error: 'invalido' }, { status: 400 })

  try {
    await ligarBD()
    const antes: any = await Enquiry.findById(params.id).lean()
    if (!antes || !(await podeVerLead(sessao, params.id))) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })

    const v = validarEnquiry({ ...antes, ...corpo })
    if (!v.dados) return NextResponse.json({ error: v.erro }, { status: 400 })
    const d = v.dados
    const autor = quem(sessao)

    // "Slot blocked" faz-se com a pré-reserva (rota /bloqueio), para nunca ficar sem horas bloqueadas
    if (d.fase === 'slots_blocked' && antes.fase !== 'slots_blocked') return NextResponse.json({ error: 'bloqueio' }, { status: 400 })

    const novo: Record<string, unknown> = { ...d, titulo: tituloEnquiry(d), ultimoMovimento: new Date(), ...mudancaDeFase(antes, d.fase) }
    // Mudar o email liga a enquiry ao cliente certo
    if (d.email !== antes.email) novo.cliente = (await ligarCliente(d, 'manual', autor)) ?? null

    // Perdida: as horas da pré-reserva ficam logo livres
    const tirar: Record<string, 1> = d.fase === 'lost' ? { bloqueio: 1 } : {}

    // Enviar a lead a um funcionário (passa a ser o responsável), a todos, ou tirá-la a quem foi enviada ("ninguem"): só admins e managers.
    // Quem a tinha recebido antes deixa de ter o aviso (foi enviada por engano).
    if (typeof corpo.responsavelId === 'string') {
      if (!eGestor(sessao.user.role)) return NextResponse.json({ error: 'gestor' }, { status: 403 })
      const todos = corpo.responsavelId === 'todos', ninguem = corpo.responsavelId === 'ninguem'
      const emp = todos || ninguem ? null : await getEmployeeById(corpo.responsavelId)
      if (!todos && !ninguem && !emp) return NextResponse.json({ error: 'invalido' }, { status: 400 })
      const funcionarios = todos || antes.enviada?.todos ? (await equipaCrm()).funcionarios : []
      const antigos = antes.enviada ? (antes.enviada.todos ? funcionarios : [antes.responsavel?.id]) : []
      const avisar = todos ? funcionarios : emp ? [corpo.responsavelId] : []
      novo.porVer = Array.from(new Set([...(antes.porVer ?? []).filter((x: string) => !antigos.includes(x)), ...avisar])).filter(x => x !== autor.id)
      if (emp) novo.responsavel = { id: corpo.responsavelId, nome: emp.name }
      else tirar.responsavel = 1
      if (ninguem) tirar.enviada = 1
      else novo.enviada = { todos, por: autor, em: new Date() }
    }

    await Enquiry.updateOne({ _id: params.id }, { $set: novo, ...(Object.keys(tirar).length ? { $unset: tirar } : {}) }, { runValidators: true })

    // Os dados da pessoa mudam também na conta dela
    if (antes.cliente && d.email === antes.email) {
      const daConta: Record<string, unknown> = {}
      for (const [k, conta] of [['nome', 'nome'], ['apelido', 'apelido'], ['telefone', 'telefone'], ['idioma', 'idioma'], ['dataNascimento', 'dataNascimento'], ['tipoCliente', 'tipo']] as const) {
        if (d[k] && d[k] !== (antes[k] ?? '')) daConta[conta] = d[k]
      }
      const empresa = d.empresa && d.empresa !== antes.empresa ? await ligarEmpresa({ nome: d.empresa }, autor) : null
      if (empresa || Object.keys(daConta).length) {
        await Cliente.updateOne({ _id: antes.cliente }, { $set: { ...daConta, ...empresa } })
        if (empresa) daConta['empresa.nome'] = empresa.empresa.nome
        await registarHistorico('cliente', String(antes.cliente), 'alterado', autor, Object.entries(daConta).map(([campo, para]) => ({ campo, de: null, para })))
      }
    }

    const campos = Object.keys(d).concat('responsavel')
    const pick = (o: any) => Object.fromEntries(campos.map(k => [k, k !== 'responsavel' ? o?.[k] : o?.enviada?.todos ? 'Todos' : o?.[k]?.nome]))
    const depois = { ...antes, ...novo }
    for (const k of Object.keys(tirar)) delete depois[k]
    await registarHistorico('enquiry', params.id, 'alterado', autor, diferencas(pick(antes), pick(depois)))
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao editar enquiry:', e)
    return NextResponse.json({ error: 'Erro ao editar' }, { status: 500 })
  }
}

// DELETE -> eliminar (admins e managers): não sai da base, vai para "Leads apagadas"; POST -> recuperá-la
export const DELETE = (_req: Request, { params }: Ctx) => apagarOuRecuperar(params.id, true)
export const POST = (_req: Request, { params }: Ctx) => apagarOuRecuperar(params.id, false)

async function apagarOuRecuperar(id: string, apagar: boolean) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  if (!eGestor(sessao.user.role)) return NextResponse.json({ error: 'Só os admins e managers podem eliminar leads.' }, { status: 403 })
  if (!idValido(id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  try {
    await ligarBD()
    const autor = quem(sessao)
    const r = await Enquiry.updateOne(
      { _id: id, apagada: { $exists: !apagar } },
      apagar ? { $set: { apagada: { por: autor, em: new Date() } } } : { $unset: { apagada: 1 } },
    )
    if (!r.matchedCount) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    if (apagar) await registarHistorico('enquiry', id, 'apagado', autor)
    else await registarHistorico('enquiry', id, 'alterado', autor, [{ campo: 'apagada', de: true, para: false }])
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao eliminar/recuperar enquiry:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
