// Pré-reserva por email (só servidor): ao bloquear as horas, o cliente recebe um email com o botão "Aceito".
// O botão abre /pre-reserva/<token>, onde ele confirma, e nós somos avisados.
import Atividade from '@/models/crm/Atividade'
import EmailTemplate from '@/models/crm/EmailTemplate'
import Enquiry from '@/models/crm/Enquiry'
import { configEmail, enviarEmail, textoParaHtml } from '@/lib/crm/email'
import { enviarEmailDaLead } from '@/lib/crm/emailLead'
import { registarHistorico } from '@/lib/crm/historico'
import { assuntoComNumero, preencherTemplate } from '@/lib/crm/templates'

const MODELOS = {
  pt: {
    nome: 'Pré-reserva (enviado ao bloquear as horas)',
    assunto: 'Pré-reserva no The Park: {{data}}, {{horario}}',
    corpo: `Olá {{nome}},

Fizemos uma pré-reserva para si, sem compromisso:

Dia: {{data}}
Hora: {{horario}}
Pessoas: {{pessoas}}

Guardamos estas horas durante {{dias}}, até {{prazo}}. Se quiser avançar, carregue no botão:

{{botao}}

Depois de aceitar, entramos em contacto consigo para tratar do resto. Se não tivermos resposta até lá, as horas voltam a ficar livres.

Se tiver alguma dúvida, responda a este email.

Até breve,
The Park VR Porto`,
  },
  en: {
    nome: 'Pre-booking (sent when a slot is held)',
    assunto: 'Your pre-booking at The Park: {{data}}, {{horario}}',
    corpo: `Hi {{nome}},

We have made a pre-booking for you, with no commitment:

Date: {{data}}
Time: {{horario}}
People: {{pessoas}}

We will hold this slot for {{dias}}, until {{prazo}}. If you would like to go ahead, press the button:

{{botao}}

Once you accept, we will get in touch to arrange the rest. If we do not hear from you by then, the slot will be released.

If you have any questions, just reply to this email.

See you soon,
The Park VR Porto`,
  },
}

export const idiomaDe = (lead: { idioma?: string }): 'pt' | 'en' => (lead.idioma && lead.idioma !== 'pt' ? 'en' : 'pt')

/** O modelo que a equipa edita em "Modelos de email". Se ainda não existe (ou se o apagaram), cria-o. */
export const modeloPreReserva = (idioma: 'pt' | 'en') =>
  EmailTemplate.findOneAndUpdate({ uso: 'pre_reserva', idioma }, { $setOnInsert: MODELOS[idioma] }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean<any>()

const BOTAO = /\{\{\s*botao\s*\}\}/g

/** Assunto, texto e HTML do email, com o botão que leva ao endereço. */
export function montarPreReserva(modelo: { assunto: string; corpo: string }, lead: any, url: string) {
  const rotulo = idiomaDe(lead) === 'pt' ? 'Aceito' : 'I accept'
  // Sem o botão, o cliente não tinha como aceitar
  const corpo = preencherTemplate(modelo.corpo.search(BOTAO) < 0 ? `${modelo.corpo}\n\n{{botao}}` : modelo.corpo, lead)
  // Em tabela, porque o Outlook não mostra bem botões feitos de outra maneira
  const botao = `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#1c7c7a" style="border-radius:8px;mso-padding-alt:14px 36px"><a href="${url}" style="display:inline-block;padding:14px 36px;color:#ffffff;font-family:Arial,sans-serif;font-size:16px;font-weight:bold;text-decoration:none">${rotulo}</a></td></tr></table>`
  return {
    assunto: preencherTemplate(modelo.assunto, lead),
    texto: corpo.replace(BOTAO, `${rotulo}: ${url}`),
    html: textoParaHtml(corpo).replace(BOTAO, botao),
  }
}

/** Manda ao cliente o email da pré-reserva. origem = endereço do nosso site. */
export async function enviarPreReserva(lead: any, autor: { id: string; nome: string }, origem: string) {
  const modelo = await modeloPreReserva(idiomaDe(lead))
  const email = montarPreReserva(modelo, lead, `${origem}/pre-reserva/${lead.bloqueio.token}`)
  await enviarEmailDaLead(lead, autor, { ...email, para: lead.email, templateId: String(modelo._id) })
}

const TOKEN = /^[0-9a-f]{32}$/
export const leadDoToken = (token: string) => (TOKEN.test(token) ? Enquiry.findOne({ 'bloqueio.token': token }).lean<any>() : null)

/** O que o cliente vê quando abre o botão do email. */
export function estadoPreReserva(lead: any): 'inativa' | 'aceite' | 'acabou' | 'aberta' {
  if (!lead?.bloqueio || lead.booking || ['lost', 'invoiced'].includes(lead.fase)) return 'inativa'
  if (lead.bloqueio.aceiteEm) return 'aceite'
  return new Date(lead.bloqueio.ate) > new Date() ? 'aberta' : 'acabou'
}

/** O cliente aceitou: fica na lead e vai um email para a loja. Aceitar duas vezes só conta uma. */
export async function aceitarPreReserva(token: string, origem: string) {
  if (!TOKEN.test(token)) return
  const agora = new Date()
  const lead = await Enquiry.findOneAndUpdate(
    { 'bloqueio.token': token, 'bloqueio.ate': { $gt: agora }, 'bloqueio.aceiteEm': null, booking: null, fase: { $nin: ['lost', 'invoiced'] } },
    { $set: { 'bloqueio.aceiteEm': agora } },
    { new: true },
  ).lean<any>()
  if (!lead) return

  const id = String(lead._id)
  const nome = [lead.nome, lead.apelido].filter(Boolean).join(' ')
  const autor = { id: '', nome: `${nome} (cliente)` }
  const quando = preencherTemplate('{{data}}, {{horario}}', { ...lead, dataPretendida: lead.bloqueio.data })
  await registarHistorico('enquiry', id, 'alterado', autor, [{ campo: 'bloqueio', de: null, para: `Aceite pelo cliente: ${quando}` }])
  try {
    await Atividade.create({ entidade: 'enquiry', entidadeId: id, tipo: 'note', assunto: `O cliente aceitou a pré-reserva de ${quando}`, concluida: true, utilizador: autor })
    const loja = configEmail()?.utilizador
    if (!loja) return
    await enviarEmail({
      para: loja,
      assunto: assuntoComNumero(`Pré-reserva aceite: ${nome}, ${quando}`, lead.numero),
      texto: [
        `${nome} aceitou a pré-reserva.`,
        '',
        `Dia e hora: ${quando}`,
        `Pessoas: ${lead.bloqueio.pessoas}`,
        ...(lead.empresa ? [`Empresa: ${lead.empresa}`] : []),
        ...(lead.telefone ? [`Telefone: ${lead.telefone}`] : []),
        ...(lead.email ? [`Email: ${lead.email}`] : []),
        '',
        `Para fazer a reserva, abra a lead: ${origem}/crm/leads/${id}`,
      ].join('\n'),
    })
  } catch (e: any) {
    console.error('Pré-reserva aceite, mas o aviso falhou:', e?.message ?? e) // na lead já está aceite
  }
}

/** Endereço do nosso site, para os links dos emails. */
export const origemDoSite = (req: Request) => (process.env.VERCEL_ENV === 'production' ? 'https://office.thepark.pt' : new URL(req.url).origin)
