// Enviar emails pela conta Gmail (Google Workspace) da The Park, por SMTP.
// Configuração no .env.local (nunca no código):
//   EMAIL_UTILIZADOR=porto@theparkplayground.com
//   EMAIL_APP_PASSWORD=palavra-passe de aplicação do Google (16 letras)
//   EMAIL_NOME=The Park VR Porto
import nodemailer from 'nodemailer'

export function configEmail() {
  const utilizador = process.env.EMAIL_UTILIZADOR
  const password = process.env.EMAIL_APP_PASSWORD
  if (!utilizador || !password) return null
  return { utilizador, password, nome: process.env.EMAIL_NOME || 'The Park VR Porto' }
}

const escapar = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Texto simples -> HTML (mantém parágrafos e quebras de linha). */
export const textoParaHtml = (texto: string) =>
  `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5">${escapar(texto).replace(/\r?\n/g, '<br>')}</div>`

export async function enviarEmail(m: {
  para: string
  cc?: string
  assunto: string
  texto: string
  inReplyTo?: string
  references?: string[]
  anexos?: { filename: string; content: Buffer; contentType?: string }[]
}) {
  const cfg = configEmail()
  if (!cfg) throw new Error('Email não configurado')
  const transporte = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user: cfg.utilizador, pass: cfg.password },
  })
  const html = textoParaHtml(m.texto)
  const info = await transporte.sendMail({
    from: { name: cfg.nome, address: cfg.utilizador },
    to: m.para,
    cc: m.cc || undefined,
    subject: m.assunto,
    text: m.texto,
    html,
    inReplyTo: m.inReplyTo || undefined,
    references: m.references?.length ? m.references : undefined,
    attachments: m.anexos,
  })
  return { messageId: info.messageId as string, de: `${cfg.nome} <${cfg.utilizador}>`, html }
}
