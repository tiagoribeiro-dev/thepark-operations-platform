// Enviar leads a um ou vários funcionários, a todos, ou tirá-las a quem foram enviadas (só servidor). Uma a uma na página da lead, ou várias na lista.
import Enquiry from '@/models/crm/Enquiry'
import Historico from '@/models/crm/Historico'
import { getEmployeeById } from '@/lib/employeeService'
import { equipaCrm } from '@/lib/crm/acessoLeads'
import { nomesResponsaveis, responsaveisDe, type Pessoa } from '@/lib/crm/responsaveis'

/** 'todos', 'ninguem' (tirá-la a quem foi enviada) ou os funcionários com quem fica (cada lead fica com todos eles) */
export type Destino = 'todos' | 'ninguem' | Pessoa[]

/** O que veio do browser: 'todos', 'ninguem', um id ou uma lista deles. null = não serve. */
export async function lerDestino(v: unknown): Promise<Destino | null> {
  if (v === 'todos' || v === 'ninguem') return v
  const ids = Array.from(new Set(Array.isArray(v) ? v : [v]))
  if (!ids.length || ids.length > 50 || !ids.every((id): id is string => typeof id === 'string')) return null
  const pessoas = await Promise.all(ids.map(async id => { const e = await getEmployeeById(id); return e && { id, nome: e.name } }))
  return pessoas.every((p): p is Pessoa => !!p) ? pessoas : null
}

/** O que muda numa lead ao enviá-la. Quem a tinha recebido antes deixa de ter o aviso (foi enviada por engano). */
export function mudancaDeEnvio(antes: any, destino: Destino, funcionarios: string[], autor: Pessoa) {
  const todos = destino === 'todos'
  const pessoas = typeof destino === 'object' ? destino : []
  const antigos = antes.enviada ? (antes.enviada.todos ? funcionarios : responsaveisDe(antes).map(r => r.id)) : []
  const avisar = todos ? funcionarios : pessoas.map(p => p.id)
  const set: Record<string, unknown> = { porVer: Array.from(new Set([...(antes.porVer ?? []).filter((x: string) => !antigos.includes(x)), ...avisar])).filter(x => x !== autor.id) }
  const unset: Record<string, 1> = {}
  if (pessoas.length) set.responsavel = pessoas[0]
  else unset.responsavel = 1
  if (pessoas.length > 1) set.outrosResponsaveis = pessoas.slice(1)
  else if (antes.outrosResponsaveis) unset.outrosResponsaveis = 1
  if (destino === 'ninguem') unset.enviada = 1
  else set.enviada = { todos, por: autor, em: new Date() }
  return { set, unset }
}

/** A lead já está assim: ao enviar várias, não se mexe nela (não volta a avisar nem conta como mexida). */
export const jaEnviada = (lead: any, destino: Destino) => {
  if (destino === 'ninguem') return !lead.enviada
  if (destino === 'todos') return !!lead.enviada?.todos
  const tem = responsaveisDe(lead).map(r => r.id)
  return !!lead.enviada && !lead.enviada.todos && tem.length === destino.length && destino.every(p => tem.includes(p.id))
}

/** Como os responsáveis aparecem no histórico */
export const nomeNoHistorico = (lead: any) => (lead.enviada?.todos ? 'Todos' : nomesResponsaveis(lead) || null)

export async function enviarLeads(ids: string[], destino: Destino, autor: Pessoa) {
  const [leads, { funcionarios }] = await Promise.all([Enquiry.find({ _id: { $in: ids } }).select('porVer enviada responsavel outrosResponsaveis').lean<any[]>(), equipaCrm()])
  const mudar = leads.filter(l => !jaEnviada(l, destino))
  if (mudar.length) {
    await Enquiry.bulkWrite(mudar.map(l => {
      const { set, unset } = mudancaDeEnvio(l, destino, funcionarios, autor)
      return { updateOne: { filter: { _id: l._id }, update: { $set: { ...set, ultimoMovimento: new Date() }, ...(Object.keys(unset).length ? { $unset: unset } : {}) } } }
    }))
    const para = destino === 'todos' ? 'Todos' : destino === 'ninguem' ? null : destino.map(p => p.nome).join(', ')
    await Historico.insertMany(mudar.filter(l => nomeNoHistorico(l) !== para).map(l => ({ entidade: 'enquiry', entidadeId: String(l._id), acao: 'alterado', alteracoes: [{ campo: 'responsavel', de: nomeNoHistorico(l), para }], utilizador: autor })))
      .catch(e => console.error('Erro ao registar histórico:', e)) // o histórico nunca impede o envio
  }
  return { enviadas: mudar.length, jaEstavam: leads.length - mudar.length }
}
