// Enviar leads a um funcionário, a todos, ou tirá-las a quem foram enviadas (só servidor). Uma a uma na página da lead, ou várias na lista.
import Enquiry from '@/models/crm/Enquiry'
import Historico from '@/models/crm/Historico'
import { getEmployeeById } from '@/lib/employeeService'
import { equipaCrm } from '@/lib/crm/acessoLeads'

type Utilizador = { id: string; nome: string }
/** 'todos', 'ninguem' (tirá-la a quem foi enviada) ou um funcionário */
export type Destino = 'todos' | 'ninguem' | Utilizador

export async function lerDestino(responsavelId: string): Promise<Destino | null> {
  if (responsavelId === 'todos' || responsavelId === 'ninguem') return responsavelId
  const emp = await getEmployeeById(responsavelId)
  return emp && { id: responsavelId, nome: emp.name }
}

/** O que muda numa lead ao enviá-la. Quem a tinha recebido antes deixa de ter o aviso (foi enviada por engano). */
export function mudancaDeEnvio(antes: any, destino: Destino, funcionarios: string[], autor: Utilizador) {
  const todos = destino === 'todos'
  const pessoa = typeof destino === 'object' ? destino : null
  const antigos = antes.enviada ? (antes.enviada.todos ? funcionarios : [antes.responsavel?.id]) : []
  const avisar = todos ? funcionarios : pessoa ? [pessoa.id] : []
  const set: Record<string, unknown> = { porVer: Array.from(new Set([...(antes.porVer ?? []).filter((x: string) => !antigos.includes(x)), ...avisar])).filter(x => x !== autor.id) }
  const unset: Record<string, 1> = {}
  if (pessoa) set.responsavel = pessoa
  else unset.responsavel = 1
  if (destino === 'ninguem') unset.enviada = 1
  else set.enviada = { todos, por: autor, em: new Date() }
  return { set, unset }
}

/** A lead já está assim: ao enviar várias, não se mexe nela (não volta a avisar nem conta como mexida). */
export const jaEnviada = (lead: any, destino: Destino) =>
  destino === 'ninguem' ? !lead.enviada : destino === 'todos' ? !!lead.enviada?.todos : !!lead.enviada && !lead.enviada.todos && lead.responsavel?.id === destino.id

/** Como o responsável aparece no histórico */
const nomeNoHistorico = (lead: any) => (lead.enviada?.todos ? 'Todos' : lead.responsavel?.nome ?? null)

export async function enviarLeads(ids: string[], destino: Destino, autor: Utilizador) {
  const [leads, { funcionarios }] = await Promise.all([Enquiry.find({ _id: { $in: ids } }).select('porVer enviada responsavel').lean<any[]>(), equipaCrm()])
  const mudar = leads.filter(l => !jaEnviada(l, destino))
  if (mudar.length) {
    await Enquiry.bulkWrite(mudar.map(l => {
      const { set, unset } = mudancaDeEnvio(l, destino, funcionarios, autor)
      return { updateOne: { filter: { _id: l._id }, update: { $set: { ...set, ultimoMovimento: new Date() }, ...(Object.keys(unset).length ? { $unset: unset } : {}) } } }
    }))
    const para = destino === 'todos' ? 'Todos' : destino === 'ninguem' ? null : destino.nome
    await Historico.insertMany(mudar.filter(l => nomeNoHistorico(l) !== para).map(l => ({ entidade: 'enquiry', entidadeId: String(l._id), acao: 'alterado', alteracoes: [{ campo: 'responsavel', de: nomeNoHistorico(l), para }], utilizador: autor })))
      .catch(e => console.error('Erro ao registar histórico:', e)) // o histórico nunca impede o envio
  }
  return { enviadas: mudar.length, jaEstavam: leads.length - mudar.length }
}
