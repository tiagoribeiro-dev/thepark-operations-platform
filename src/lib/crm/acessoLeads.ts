// Que leads cada pessoa vê (só servidor).
import type { Session } from 'next-auth'
import Atividade from '@/models/crm/Atividade'
import Enquiry from '@/models/crm/Enquiry'
import { getEmployees } from '@/lib/employeeService'
import { eGestor, podeVer } from '@/lib/permissoes'
import { leadsDe, soParaVer } from './responsaveis'

/** Filtro das leads que a pessoa pode ver: toda a equipa do CRM vê todas (as que só pode ver: soParaVer). */
export async function leadsVisiveis(_sessao: Session): Promise<Record<string, any>> {
  return {}
}

/** As leads que são da pessoa (resumo da página inicial do CRM). Admins e managers: todas. Os funcionários: as B2C que são deles,
 *  as que um admin lhes enviou (a eles ou a todos) e as que têm uma tarefa por fazer para eles. */
export async function leadsMinhas(sessao: Session): Promise<Record<string, any>> {
  if (eGestor(sessao.user.role)) return {}
  const eu = String(sessao.user.id)
  const comTarefa = await Atividade.distinct('entidadeId', { entidade: 'enquiry', tipo: 'task', concluida: false, 'responsavel.id': eu })
  return {
    $or: [
      { tipoCliente: { $ne: 'B2B' }, $or: [{ 'criadoPor.id': eu }, leadsDe(eu)] },
      { ...leadsDe(eu), 'enviada.em': { $exists: true } },
      { 'enviada.todos': true },
      { _id: { $in: comTarefa } },
    ],
  }
}

export async function podeVerLead(sessao: Session, id: string) {
  return eGestor(sessao.user.role) || !!(await Enquiry.exists({ $and: [{ _id: id }, await leadsVisiveis(sessao)] }))
}

/** Para as rotas que mudam uma lead (dados, fase, tarefas, emails, pré-reserva, reserva). */
export async function podeMexerNaLead(sessao: Session, id: string) {
  const l = await Enquiry.findById(id).select('tipoCliente tipoEvento pessoas enviada responsavel outrosResponsaveis').lean<any>()
  return !!l && !soParaVer(l, sessao.user.role, String(sessao.user.id))
}

/** Quem tem o CRM: os que gerem (recebem as leads dos funcionários) e os funcionários (a quem se enviam). */
export async function equipaCrm() {
  const todos = (await getEmployees()).filter(e => podeVer(e.role, e.permissions, 'crm'))
  return { gestores: todos.filter(e => eGestor(e.role)).map(e => e.id), funcionarios: todos.filter(e => !eGestor(e.role)).map(e => e.id) }
}
