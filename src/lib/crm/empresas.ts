// Empresas onde trabalham as pessoas das contas (só servidor).
import mongoose from 'mongoose'
import Cliente from '@/models/crm/Cliente'
import Empresa, { limparNif } from '@/models/crm/Empresa'
import Enquiry, { FASES_FECHADAS } from '@/models/crm/Enquiry'
import { escaparRegex, type DadosCliente, type DadosEmpresa } from './clientes'
import { tituloEnquiry } from './enquiries'
import { diferencas, registarHistorico } from './historico'

type Autor = { id: string; nome: string }

const copia = (e: any): DadosEmpresa => ({ nome: e.nome, nif: e.nif ?? '', email: e.email ?? '', morada: e.morada ?? '', codigoPostal: e.codigoPostal ?? '', cidade: e.cidade ?? '', pais: e.pais ?? '' })
export const mesmoNome = (nome: string) => new RegExp(`^${escaparRegex(nome)}$`, 'i')

/** Os dados da empresa mudam em todas as pessoas que lá trabalham (e nas leads delas, se mudou de nome). */
export async function copiarParaPessoas(e: any, nomeAntigo = e.nome) {
  await Cliente.updateMany({ empresaId: e._id }, { $set: { empresa: copia(e) } })
  if (nomeAntigo !== e.nome) await Enquiry.updateMany({ cliente: { $in: await Cliente.distinct('_id', { empresaId: e._id }) }, empresa: nomeAntigo }, { $set: { empresa: e.nome } })
}

/** Encontra a empresa ou cria-a. O NIF é a chave: com NIF encontra-se por ele (e fica com o nome que já tinha),
 *  ou pelo nome se essa ainda não tem NIF; sem NIF, só pelo nome (maiúsculas não contam). O que vier preenchido completa o que ela já tem.
 *  Devolve o que se grava na conta da pessoa. */
export async function ligarEmpresa(dados: Partial<DadosEmpresa> & { nome: string }, autor: Autor) {
  const { nome, ...resto } = Object.fromEntries(Object.entries({ ...dados, nif: limparNif(dados.nif) }).filter(([, v]) => v)) as DadosEmpresa
  const opcoes = { new: true, runValidators: true }
  const existe = (resto.nif ? await Empresa.findOneAndUpdate({ nif: resto.nif }, { $set: resto }, opcoes) : null)
    ?? (await Empresa.findOneAndUpdate({ nome: mesmoNome(nome), ...(resto.nif ? { nif: { $in: ['', null] } } : {}) }, { $set: resto }, opcoes))
  if (existe) await copiarParaPessoas(existe)
  const e = existe ?? (await Empresa.create({ nome, ...resto, criadoPor: autor }))
  return { empresaId: e._id, empresa: copia(e) }
}

/** Lead nova com empresa: a empresa fica criada, se ainda não existir, e a pessoa ligada a ela, se ainda não tiver nenhuma. */
export async function empresaDaLead(nome: string, cliente: unknown, autor: Autor) {
  const ligada = await ligarEmpresa({ nome }, autor)
  if (cliente) await Cliente.updateOne({ _id: cliente, empresaId: null }, { $set: ligada })
}

/** Os dados de uma conta, já com a empresa ligada. */
export const comEmpresa = async (d: DadosCliente, autor: Autor) => (d.empresa ? { ...d, ...(await ligarEmpresa(d.empresa, autor)) } : d)

/** A conta mudou: as leads em aberto da pessoa ficam com a mesma conta e empresa. lead = a lead onde se criou a conta, que fica com os dados todos. */
export async function passarParaLeads(cliente: string, d: DadosCliente, autor: Autor, lead: unknown) {
  await Enquiry.updateMany({ cliente, fase: { $nin: FASES_FECHADAS } }, { $set: { tipoCliente: d.tipo, ...(d.empresa ? { empresa: d.empresa.nome } : {}) } })
  if (typeof lead !== 'string' || !mongoose.Types.ObjectId.isValid(lead)) return
  const antes: any = await Enquiry.findById(lead).lean()
  if (!antes) return
  const novo = { nome: d.nome, apelido: d.apelido, email: d.email ?? '', telefone: d.telefone, idioma: d.idioma, dataNascimento: d.dataNascimento, tipoCliente: d.tipo, empresa: d.empresa?.nome ?? '' }
  await Enquiry.updateOne({ _id: lead }, { $set: { ...novo, cliente, titulo: tituloEnquiry({ ...antes, ...novo }), ultimoMovimento: new Date() } })
  await registarHistorico('enquiry', lead, 'alterado', autor, diferencas(Object.fromEntries(Object.keys(novo).map(k => [k, antes[k]])), novo))
}
