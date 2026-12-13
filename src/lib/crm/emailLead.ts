// Emails enviados ao cliente de uma lead (só servidor).
import Atividade from '@/models/crm/Atividade'
import EmailMensagem from '@/models/crm/EmailMensagem'
import { enviarEmail } from '@/lib/crm/email'
import { marcarMovimento } from '@/lib/crm/enquiries'
import { assuntoComNumero } from '@/lib/crm/templates'

/** Envia o email e guarda-o na conversa da lead. Um email automático (contacto: false) não conta como contacto da equipa. */
export async function enviarEmailDaLead(
  lead: { _id: unknown; numero: string },
  autor: { id: string; nome: string },
  { templateId, ...m }: Parameters<typeof enviarEmail>[0] & { templateId?: string },
  { contacto = true } = {},
) {
  const entidadeId = String(lead._id)
  const assunto = assuntoComNumero(m.assunto, lead.numero)
  const enviado = await enviarEmail({ ...m, assunto })
  await EmailMensagem.create({
    entidade: 'enquiry',
    entidadeId,
    direcao: 'enviado',
    de: enviado.de,
    para: m.para,
    cc: m.cc,
    bcc: m.bcc,
    assunto,
    texto: m.texto,
    html: enviado.html,
    anexos: (m.anexos ?? []).map(a => ({ nome: a.filename.slice(0, 200), tamanho: a.content.length })),
    messageId: enviado.messageId,
    inReplyTo: m.inReplyTo,
    data: new Date(),
    lido: true,
    utilizador: autor,
    templateId,
  })
  if (!contacto) return
  await Atividade.create({ entidade: 'enquiry', entidadeId, tipo: 'email', assunto: assunto.slice(0, 200), concluida: true, utilizador: autor })
  await marcarMovimento(entidadeId, true)
}
