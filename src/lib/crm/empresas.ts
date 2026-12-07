// Empresas onde trabalham as pessoas das contas (só servidor).
import mongoose from 'mongoose'
import Cliente from '@/models/crm/Cliente'
import Empresa from '@/models/crm/Empresa'
import Enquiry, { FASES_FECHADAS } from '@/models/crm/Enquiry'
import { escaparRegex, type DadosCliente, type DadosEmpresa } from './clientes'
import { tituloEnquiry } from './enquiries'
import { diferencas, registarHistorico } from './historico'

type Autor = { id: string; nome: string }

const copia = (e: any): DadosEmpresa => ({ nome: e.nome, nif: e.nif ?? '', email: e.email ?? '', morada: e.morada ?? '', codigoPostal: e.codigoPostal ?? '', cidade: e.cidade ?? '' })
export const mesmoNome = (nome: string) => new RegExp(`^${escaparRegex(nome)}$`, 'i')

/** Os dados da empresa mudam em todas as pessoas que lá trabalham (e nas leads delas, se mudou de nome). */
export async function copiarParaPessoas(e: any, nomeAntigo = e.nome) {
  await Cliente.updateMany({ empresaId: e._id }, { $set: { empresa: copia(e) } })
  if (nomeAntigo !== e.nome) await Enquiry.updateMany({ cliente: { $in: await Cliente.distinct('_id', { empresaId: e._id }) }, empresa: nomeAntigo }, { $set: { empresa: e.nome } })
}

/** A empresa com este nome (maiúsculas não contam): encontra-a ou cria-a. O que vier preenchido completa o que ela já tem.
 *  Devolve o que se grava na conta da pessoa. */
export async function ligarEmpresa(dados: Partial<DadosEmpresa> & { nome: string }, autor: Autor) {
  const { nome, ...resto } = Object.fromEntries(Object.entries(dados).filter(([, v]) => v)) as DadosEmpresa
  const existe = await Empresa.findOneAndUpdate({ nome: mesmoNome(nome) }, { $set: resto }, { new: true, runValidators: true })
  if (existe) await copiarParaPessoas(existe)
  const e = existe ?? (await Empresa.create({ nome, ...resto, criadoPor: autor }))
  return { empresaId: e._id, empresa: copia(e) }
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
