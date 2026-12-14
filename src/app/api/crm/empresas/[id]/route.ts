import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import Cliente from '@/models/crm/Cliente'
import Empresa, { limparNif } from '@/models/crm/Empresa'
import Enquiry from '@/models/crm/Enquiry'
import { ligarBD } from '@/lib/ligarBD'
import { exigirGestorCrm, eAdmin } from '@/lib/permissoesServidor'
import { lerEmpresa } from '@/lib/crm/clientes'
import { leadsVisiveis } from '@/lib/crm/acessoLeads'
import { copiarParaPessoas, mesmoNome } from '@/lib/crm/empresas'
import { diferencas, quem, registarHistorico } from '@/lib/crm/historico'

export const dynamic = 'force-dynamic'

type Ctx = { params: { id: string } }
const naoExiste = () => NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })

// GET -> a empresa, quem lá trabalha e as leads e reservas dessas pessoas
export async function GET(_req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirGestorCrm()
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return naoExiste()
  try {
    await ligarBD()
    const empresa = await Empresa.findById(params.id).lean()
    if (!empresa) return naoExiste()
    const pessoas: any[] = await Cliente.find({ empresaId: params.id }).sort({ nome: 1 }).select('nome apelido funcao email telefone').lean()
    const delas = { cliente: { $in: pessoas.map(p => p._id) } }
    const [leads, bookings] = await Promise.all([
      Enquiry.find({ ...delas, ...(await leadsVisiveis(sessao)) }).sort({ createdAt: -1 }).limit(50).select('numero nome apelido fase').lean(),
      Booking.find(delas).sort({ data: -1 }).limit(50).select('data hora descricao').lean(),
    ])
    return NextResponse.json({ empresa, pessoas, leads, bookings })
  } catch (e) {
    console.error('Erro ao ler empresa:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// PATCH -> muda os dados da empresa (e nas contas de quem lá trabalha)
export async function PATCH(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirGestorCrm()
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return naoExiste()
  const dados = lerEmpresa(await req.json().catch(() => null))
  if (!dados.nome) return NextResponse.json({ error: 'nome_empresa' }, { status: 400 })
  try {
    await ligarBD()
    if (await Empresa.exists({ nome: mesmoNome(dados.nome), _id: { $ne: params.id } })) return NextResponse.json({ error: 'empresa_existe' }, { status: 409 })
    if (limparNif(dados.nif) && (await Empresa.exists({ nif: limparNif(dados.nif), _id: { $ne: params.id } }))) return NextResponse.json({ error: 'nif_existe' }, { status: 409 })
    const antes: any = await Empresa.findByIdAndUpdate(params.id, { $set: dados }, { runValidators: true }).lean()
    if (!antes) return naoExiste()
    await copiarParaPessoas({ _id: antes._id, ...dados }, antes.nome)
    await registarHistorico('empresa', params.id, 'alterado', quem(sessao), diferencas(Object.fromEntries(Object.keys(dados).map(k => [k, antes[k]])), dados))
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao editar empresa:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// DELETE -> só admin; as pessoas ficam, deixam é de estar ligadas a ela
export async function DELETE(_req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirGestorCrm()
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'Só o admin pode apagar.' }, { status: 403 })
  if (!mongoose.Types.ObjectId.isValid(params.id)) return naoExiste()
  try {
    await ligarBD()
    const r = await Empresa.deleteOne({ _id: params.id })
    if (!r.deletedCount) return naoExiste()
    await Cliente.updateMany({ empresaId: params.id }, { $unset: { empresaId: 1, empresa: 1 } })
    await registarHistorico('empresa', params.id, 'apagado', quem(sessao))
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao apagar empresa:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
