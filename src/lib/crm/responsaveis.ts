// Uma lead pode estar com várias pessoas: "responsavel" é a primeira e "outrosResponsaveis" as outras (partilhado entre o browser e o servidor).
import { eGestor } from '@/lib/permissoes'

export type Pessoa = { id: string; nome: string }
type ComResponsaveis = { responsavel?: { id?: string; nome?: string } | null; outrosResponsaveis?: { id?: string; nome?: string }[] | null }

export const responsaveisDe = (l: ComResponsaveis) => [l.responsavel, ...(l.outrosResponsaveis ?? [])].filter((r): r is Pessoa => !!r?.nome)
export const nomesResponsaveis = (l: ComResponsaveis) => responsaveisDe(l).map(r => r.nome).join(', ')
/** Pesquisa das leads que estão com esta pessoa, sozinha ou com outras */
export const leadsDe = (valor: string, campo: 'id' | 'nome' = 'id') => ({ $or: [{ [`responsavel.${campo}`]: valor }, { [`outrosResponsaveis.${campo}`]: valor }] })

type LeadAcesso = ComResponsaveis & { tipoCliente?: string; tipoEvento?: string; pessoas?: number; enviada?: { todos?: boolean; em?: unknown } | null }
/** Toda a equipa do CRM vê todas as leads. As B2B com mais de 30 pessoas que não são School Trip só se veem:
 *  mexem os gestores e quem as recebeu de um gestor (a ela ou a todos). */
export const soParaVer = (l: LeadAcesso, role: unknown, eu?: string) =>
  !eGestor(role) && l.tipoCliente === 'B2B' && l.tipoEvento !== 'school' && (l.pessoas ?? 0) > 30 &&
  !l.enviada?.todos && !(l.enviada?.em && responsaveisDe(l).some(r => r.id === eu))

/** Quem assina as leads criadas pelo bot de WhatsApp */
export const BOT_WHATSAPP = { id: '', nome: 'WhatsApp' }

const CAMPANHAS = ['meta', 'google_ads', 'linkedin', 'chatgpt']
/** Quem fica com os 30% da comissão de uma lead (guarda-se na reserva, em criouLead). Sem ninguém = 100% para quem fecha: leads das
 *  redes sociais e de campanhas, e as antigas do Salesforce. Com o id vazio = pedido do cliente no site ou ao bot de WhatsApp: quem fecha só leva os 70%. */
export function criadorDaLead(l: { origem?: string; criadoPor?: { id?: string; nome?: string } | null }) {
  if (CAMPANHAS.includes(l.origem ?? '')) return undefined
  return l.criadoPor?.id || l.origem === 'website' || l.criadoPor?.nome === BOT_WHATSAPP.nome ? l.criadoPor ?? { id: '', nome: 'Website' } : undefined
}

/** Por quem se divide a comissão das experiências de uma reserva de uma lead (ver vendasPagas): 30% de quem criou a lead (criadorDaLead)
 *  e 70% de quem a fecha, em partes iguais. '' se for tudo de quem vende. */
export function textoDivisao(criou: { id?: string; nome?: string } | undefined, fecham: Pessoa[]) {
  const nomes = fecham.map(p => p.nome).join(', ')
  if (criou && !criou.id) return `${nomes} 70%`
  if (criou?.id && !(fecham.length === 1 && fecham[0].id === criou.id)) return `${criou.nome} 30% · ${nomes} 70%`
  return fecham.length > 1 ? nomes : ''
}
